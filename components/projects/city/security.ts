/**
 * Robber mini-game shared by both city views.
 * A robber sneaks along the pavement toward a secure project building.
 * Click them before they reach the door: they freeze with their hands up and
 * a police motorbike races in (siren!), the officer walks over, cuffs them and
 * rides off with the robber on the back seat. Too late → alarm + stolen data.
 */
import * as THREE from 'three'
import { animatePerson, makePerson, makeVehicle, mat, poseSeated, seeded, type CityEnv } from './kit'

export interface SecureSite {
  id: string
  title: string
  /** world-space waypoints from the spawn point to the building entrance */
  route: THREE.Vector3[]
}

/** plans the police route: drive = spawn … park point (on the road), exit = where to leave afterwards */
export type PolicePlanner = (robber: THREE.Vector3) => { drive: THREE.Vector3[], exit: THREE.Vector3[] } | null

export type SecurityEvent =
  | { type: 'spawn' | 'dispatch' | 'caught' | 'breach' | 'escaped', siteId: string, title: string }

type State = 'idle' | 'sneak' | 'breach' | 'flee' | 'surrender' | 'gone'
type PoliceState = 'drive' | 'walkTo' | 'cuff' | 'walkBack' | 'leave'

interface PoliceUnit {
  bike: THREE.Group
  officer: THREE.Group
  path: THREE.Vector3[]
  exit: THREE.Vector3[]
  seg: number
  v: number
  state: PoliceState
  timer: number
  parkAt: THREE.Vector3
}

const TMP = new THREE.Vector3()

/** move `obj` toward `target` on the ground plane; returns true when reached */
function stepTo(obj: THREE.Object3D, target: THREE.Vector3, dist: number, yawFrom: 'person' | 'vehicle') {
  TMP.subVectors(target, obj.position)
  TMP.y = 0
  const d = TMP.length()
  if (d < 1e-4) return true
  if (yawFrom === 'person') obj.rotation.y = Math.atan2(TMP.x, TMP.z)
  else obj.rotation.y = Math.atan2(-TMP.z, TMP.x)
  if (d <= dist) {
    obj.position.x = target.x
    obj.position.z = target.z
    return true
  }
  obj.position.addScaledVector(TMP, dist / d)
  return false
}

export class Security {
  readonly robber: THREE.Group
  private hit: THREE.Mesh
  private marker: THREE.Sprite
  private markerMat: THREE.SpriteMaterial
  private alertTex: THREE.Texture
  private copTex: THREE.Texture
  private sack: THREE.Mesh
  private state: State = 'idle'
  private timer = 9
  private path: THREE.Vector3[] = []
  private seg = 0
  private site: SecureSite | null = null
  private rand = seeded(4242)
  private police: PoliceUnit | null = null
  private sirenPos = new THREE.Vector3()
  enabled = true
  /**
   * when set (not undefined), robbers only target this site — `null` or a
   * non-secure id means "wait": nobody spawns off-screen
   */
  focus: string | null | undefined = undefined

  constructor(private scene: THREE.Scene, private sites: SecureSite[], private onEvent: (e: SecurityEvent) => void, private planner: PolicePlanner | null = null) {
    this.robber = makePerson(this.rand, { shirt: '111827', pants: '0a0a0a', hat: '111827', mask: true, bag: false })
    this.robber.visible = false
    this.sack = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat('a16207'))
    this.sack.position.set(0, 0.3, -0.07)
    this.sack.visible = false
    this.robber.add(this.sack)
    this.hit = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ visible: false }))
    this.hit.position.y = 0.2
    this.hit.userData.robber = true
    this.robber.add(this.hit)
    const badge = (bg: string, text: string) => {
      const c = document.createElement('canvas')
      c.width = c.height = 64
      const g = c.getContext('2d')!
      g.fillStyle = bg
      g.beginPath()
      g.arc(32, 32, 28, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = '#fff'
      g.lineWidth = 4
      g.stroke()
      g.fillStyle = '#fff'
      g.font = '900 34px system-ui'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(text, 32, 35)
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      return t
    }
    this.alertTex = badge('#ef4444', '!')
    this.copTex = badge('#2563eb', '✓')
    this.markerMat = new THREE.SpriteMaterial({ map: this.alertTex, depthTest: false, transparent: true, sizeAttenuation: false })
    this.marker = new THREE.Sprite(this.markerMat)
    this.marker.scale.setScalar(0.03) // constant on-screen size, easy to spot from far away
    this.marker.position.y = 0.62
    this.marker.renderOrder = 10
    this.robber.add(this.marker)
    scene.add(this.robber)
  }

  get hitTarget() {
    return this.hit
  }

  get active() {
    return this.state === 'sneak' || this.state === 'breach' || this.state === 'flee'
  }

  /** a robber is on screen (sneaking, fleeing or waiting for the police) */
  get visible() {
    return this.robber.visible
  }

  position(out: THREE.Vector3) {
    return out.copy(this.robber.position)
  }

  /** world position of the police bike, if any */
  policePosition(out: THREE.Vector3) {
    return this.police ? out.copy(this.police.bike.position) : null
  }

  tryCatch(env: CityEnv) {
    if (!this.active || !this.site) return false
    this.state = 'surrender'
    this.markerMat.map = this.copTex
    env.sfx.click()
    const plan = this.planner?.(this.robber.position.clone())
    if (!plan || plan.drive.length < 2) {
      // no road access: instant arrest
      this.timer = 0
      this.finishArrest(env)
      return true
    }
    const bike = makeVehicle('moto', 'f8fafc', { spin: true })
    bike.position.copy(plan.drive[0]!)
    const officer = makePerson(this.rand, { shirt: '1e40af', pants: '0f172a', hat: '0f172a', bag: false })
    officer.position.set(-0.02, 0.1, 0)
    officer.rotation.y = Math.PI / 2
    poseSeated(officer)
    bike.add(officer)
    bike.userData.siren = true
    this.scene.add(bike)
    this.police = { bike, officer, path: plan.drive, exit: plan.exit, seg: 0, v: 0, state: 'drive', timer: 0, parkAt: plan.drive[plan.drive.length - 1]!.clone() }
    env.sfx.sirenOn()
    this.onEvent({ type: 'dispatch', siteId: this.site.id, title: this.site.title })
    return true
  }

  private finishArrest(env: CityEnv) {
    env.sfx.cuffs()
    env.sfx.caught()
    if (this.site) this.onEvent({ type: 'caught', siteId: this.site.id, title: this.site.title })
  }

  private walk(env: CityEnv, speed: number) {
    const target = this.path[this.seg + 1]
    if (!target) return true
    if (stepTo(this.robber, target, speed * env.dt, 'person')) {
      this.seg++
      return this.seg >= this.path.length - 1
    }
    return false
  }

  private updatePolice(env: CityEnv) {
    const u = this.police
    if (!u) return
    const bike = u.bike
    const limbs = this.robber.userData.limbs as { armL: THREE.Object3D, armR: THREE.Object3D, legL: THREE.Object3D, legR: THREE.Object3D }
    switch (u.state) {
      case 'drive':
      case 'leave': {
        const path = u.state === 'drive' ? u.path : u.exit
        const target = path[u.seg + 1]
        const remaining = target ? bike.position.distanceTo(target) + path.slice(u.seg + 1).reduce((a, p, i, arr) => a + (arr[i + 1] ? p.distanceTo(arr[i + 1]!) : 0), 0) : 0
        const vmax = u.state === 'drive' ? 4.2 : 3.4
        const vt = u.state === 'drive' ? Math.min(vmax, remaining * 1.6 + 0.2) : vmax
        u.v += THREE.MathUtils.clamp(vt - u.v, -6 * env.dt, 2.5 * env.dt)
        if (!target || stepTo(bike, target, u.v * env.dt, 'vehicle')) u.seg++
        env.siren = this.sirenPos.copy(bike.position)
        bike.userData.siren = true
        u.officer.rotation.z = Math.sin(env.t * 30) * 0.01
        if (u.seg >= path.length - 1) {
          if (u.state === 'drive') {
            // park: officer gets off and walks to the robber
            u.state = 'walkTo'
            u.v = 0
            env.sfx.sirenOff()
            bike.remove(u.officer)
            u.officer.position.copy(bike.position).add(new THREE.Vector3(0, 0.08, 0))
            u.officer.rotation.set(0, 0, 0)
            u.officer.userData.baseY = 0.08
            this.scene.add(u.officer)
          }
          else {
            this.scene.remove(bike)
            this.police = null
            env.siren = null
            env.sfx.sirenOff()
            this.robber.visible = false
            this.state = 'idle'
            this.timer = 18 + this.rand() * 14
            return
          }
        }
        break
      }
      case 'walkTo': {
        env.siren = null
        const near = TMP.subVectors(this.robber.position, u.officer.position).setY(0)
        const target = this.robber.position.clone().sub(near.normalize().multiplyScalar(0.16))
        animatePerson(u.officer, env.t, 0, 0.5)
        if (stepTo(u.officer, target, 1.1 * env.dt, 'person')) {
          u.state = 'cuff'
          u.timer = 1.1
          this.finishArrest(env)
        }
        break
      }
      case 'cuff': {
        u.timer -= env.dt
        limbs.armL.rotation.x = 0.4
        limbs.armR.rotation.x = 0.4
        this.marker.visible = false
        animatePerson(u.officer, env.t, 0, 0)
        if (u.timer <= 0) u.state = 'walkBack'
        break
      }
      case 'walkBack': {
        const dest = u.parkAt.clone().setY(0.08)
        const done = stepTo(u.officer, dest, 0.9 * env.dt, 'person')
        animatePerson(u.officer, env.t, 0, 0.45)
        // robber follows right behind the officer
        const behind = u.officer.position.clone().add(new THREE.Vector3(Math.sin(u.officer.rotation.y), 0, Math.cos(u.officer.rotation.y)).multiplyScalar(-0.18))
        stepTo(this.robber, behind, 1.0 * env.dt, 'person')
        animatePerson(this.robber, env.t, 1, 0.45)
        limbs.armL.rotation.x = 0.4
        limbs.armR.rotation.x = 0.4
        if (done && this.robber.position.distanceTo(behind) < 0.1) {
          // both get on the bike and leave
          this.scene.remove(u.officer)
          bike.add(u.officer)
          u.officer.position.set(-0.02, 0.1, 0)
          u.officer.rotation.set(0, Math.PI / 2, 0)
          poseSeated(u.officer)
          this.scene.remove(this.robber)
          bike.add(this.robber)
          this.robber.position.set(-0.15, 0.12, 0)
          this.robber.rotation.set(0, Math.PI / 2, 0)
          poseSeated(this.robber, 0.3)
          u.exit.unshift(bike.position.clone())
          u.seg = 0
          u.state = 'leave'
          env.sfx.rev()
          env.sfx.sirenOn()
        }
        break
      }
    }
  }

  update(env: CityEnv) {
    const limbs = this.robber.userData.limbs as { armL: THREE.Object3D, armR: THREE.Object3D }
    if (this.police) this.updatePolice(env)
    switch (this.state) {
      case 'idle': {
        env.alarmId = null
        if (!this.enabled || !this.sites.length) return
        this.timer -= env.dt
        if (this.timer > 0) return
        if (this.focus !== undefined) {
          const site = this.sites.find(s => s.id === this.focus)
          if (!site) {
            // give the visitor a few seconds at the next guarded building first
            this.timer = 7
            return
          }
          this.site = site
        }
        else this.site = this.sites[Math.floor(this.rand() * this.sites.length)]!
        this.path = this.site.route.map(v => v.clone())
        this.seg = 0
        if (this.robber.parent !== this.scene) {
          this.robber.parent?.remove(this.robber)
          this.scene.add(this.robber)
        }
        this.robber.rotation.set(0, 0, 0)
        this.robber.position.copy(this.path[0]!)
        this.robber.userData.baseY = this.path[0]!.y
        this.robber.visible = true
        this.sack.visible = false
        this.marker.visible = true
        this.markerMat.map = this.alertTex
        this.state = 'sneak'
        this.onEvent({ type: 'spawn', siteId: this.site.id, title: this.site.title })
        break
      }
      case 'sneak': {
        const done = this.walk(env, 0.42)
        animatePerson(this.robber, env.t, 0, 0.25)
        this.robber.rotation.z = Math.sin(env.t * 3) * 0.06
        this.marker.position.y = 0.62 + Math.abs(Math.sin(env.t * 4)) * 0.08
        if (done) {
          this.state = 'breach'
          this.timer = 2.2
          env.alarmId = this.site!.id
          env.sfx.alarm()
          this.onEvent({ type: 'breach', siteId: this.site!.id, title: this.site!.title })
        }
        break
      }
      case 'breach': {
        env.alarmId = this.site!.id
        this.timer -= env.dt
        this.robber.rotation.y += env.dt * 4
        if (this.timer <= 0) {
          this.sack.visible = true
          this.path.reverse()
          this.seg = 0
          this.state = 'flee'
        }
        break
      }
      case 'flee': {
        env.alarmId = this.site!.id
        const done = this.walk(env, 1.25)
        animatePerson(this.robber, env.t, 0, 0.6)
        if (done) {
          this.robber.visible = false
          this.state = 'idle'
          this.timer = 22 + this.rand() * 14
          env.alarmId = null
          this.onEvent({ type: 'escaped', siteId: this.site!.id, title: this.site!.title })
        }
        break
      }
      case 'surrender': {
        env.alarmId = null
        this.robber.rotation.z = 0
        if (!this.police) {
          // instant arrest fallback
          this.timer -= env.dt
          limbs.armL.rotation.x = Math.PI
          limbs.armR.rotation.x = Math.PI
          if (this.timer <= -2.4) {
            this.robber.visible = false
            this.state = 'idle'
            this.timer = 20 + this.rand() * 14
          }
          break
        }
        if (this.police.state === 'drive' || this.police.state === 'walkTo') {
          limbs.armL.rotation.x = Math.PI
          limbs.armR.rotation.x = Math.PI
          this.robber.position.y = (this.robber.userData.baseY ?? 0) + Math.abs(Math.sin(env.t * 6)) * 0.02
          this.marker.position.y = 0.66 + Math.abs(Math.sin(env.t * 4)) * 0.05
        }
        break
      }
    }
  }
}
