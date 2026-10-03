/**
 * Small motion directives for the home page. They only use inline styles, so
 * they need no global CSS, and they do nothing under prefers-reduced-motion.
 *
 * v-reveal="delayMs"  (or { delay, distance }) fade + rise into place the first time the element
 *                     scrolls into view. Elements already on screen when they
 *                     mount are left alone (no flash, no layout shift).
 * v-tilt="maxDeg"     subtle 3D tilt that follows a fine pointer (mouse or
 *                     trackpad). It sets --tilt-gx/--tilt-gy (pointer
 *                     position) and --tilt-glare (0 or 1) for a sheen overlay.
 */
import type { ObjectDirective } from 'vue'

const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const EASE = 'cubic-bezier(.2,.7,.2,1)'

// ---------------- v-reveal ----------------
let revealIO: IntersectionObserver | null = null
const revealDelay = new WeakMap<Element, number>()

function show(el: HTMLElement) {
  const delay = revealDelay.get(el) ?? 0
  el.style.transition = `opacity .7s ${EASE} ${delay}ms, transform .7s ${EASE} ${delay}ms`
  el.style.opacity = ''
  el.style.transform = ''
  // hand transitions back to the element's own classes afterwards
  // (ignore transitions bubbling up from children, e.g. an image fading in)
  let finished = false
  const done = () => {
    if (finished) return
    finished = true
    el.removeEventListener('transitionend', onEnd)
    el.style.transition = ''
    el.style.willChange = ''
  }
  const onEnd = (e: TransitionEvent) => {
    if (e.target === el) done()
  }
  el.addEventListener('transitionend', onEnd)
  setTimeout(done, 900 + delay)
}

function revealObserver() {
  if (!revealIO) {
    revealIO = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue
        revealIO?.unobserve(en.target)
        show(en.target as HTMLElement)
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 })
  }
  return revealIO
}

/** delay in ms, or { delay, distance } (distance in px, default 28) */
type RevealValue = number | { delay?: number, distance?: number } | undefined

export const vReveal: ObjectDirective<HTMLElement, RevealValue> = {
  mounted(el, binding) {
    if (!('IntersectionObserver' in window) || prefersReduced()) return
    const r = el.getBoundingClientRect()
    // already on screen: never hide what the visitor can see
    if (r.top < window.innerHeight && r.bottom > 0 && r.left < window.innerWidth && r.right > 0) return
    const v = binding.value
    const delay = typeof v === 'number' ? v : v?.delay ?? 0
    const distance = typeof v === 'object' ? v.distance ?? 28 : 28
    revealDelay.set(el, delay)
    el.style.transition = 'none'
    el.style.opacity = '0'
    el.style.transform = `translate3d(0, ${distance}px, 0)`
    el.style.willChange = 'opacity, transform'
    revealObserver().observe(el)
  },
  beforeUnmount(el) {
    revealIO?.unobserve(el)
  },
}

// ---------------- v-tilt ----------------
interface TiltHandlers {
  move: (e: PointerEvent) => void
  leave: () => void
  cancel: () => void
}
const tiltHandlers = new WeakMap<HTMLElement, TiltHandlers>()

export const vTilt: ObjectDirective<HTMLElement, number | undefined> = {
  mounted(el, binding) {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches || prefersReduced()) return
    const max = binding.value ?? 4
    let raf = 0
    let px = 0.5
    let py = 0.5
    let active = false
    const apply = () => {
      raf = 0
      const rx = ((0.5 - py) * max * 2).toFixed(2)
      const ry = ((px - 0.5) * max * 2).toFixed(2)
      el.style.transform = active ? `perspective(1100px) rotateX(${rx}deg) rotateY(${ry}deg)` : ''
      el.style.transition = active ? `transform .12s ${EASE}` : `transform .6s ${EASE}`
      el.style.setProperty('--tilt-gx', `${(px * 100).toFixed(1)}%`)
      el.style.setProperty('--tilt-gy', `${(py * 100).toFixed(1)}%`)
      el.style.setProperty('--tilt-glare', active ? '1' : '0')
    }
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(apply)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) return
      px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
      py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))
      active = true
      queue()
    }
    const leave = () => {
      px = 0.5
      py = 0.5
      active = false
      queue()
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    tiltHandlers.set(el, { move, leave, cancel: () => cancelAnimationFrame(raf) })
  },
  beforeUnmount(el) {
    const h = tiltHandlers.get(el)
    if (!h) return
    el.removeEventListener('pointermove', h.move)
    el.removeEventListener('pointerleave', h.leave)
    h.cancel()
    tiltHandlers.delete(el)
  },
}
