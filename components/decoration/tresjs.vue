<script setup lang="ts">
import { TresCanvas } from '@tresjs/core';
import {
  Shape, ExtrudeGeometry, Mesh, MeshStandardMaterial, DoubleSide, PerspectiveCamera,
 } from 'three';

import { shallowRef, watch, ref, onMounted, onBeforeUnmount } from 'vue';
import { OrbitControls } from '@tresjs/cientos';
import gsap from 'gsap';

// Define props
const props = defineProps<{
  isSpinning?: boolean
}>();

function isWebGLAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (c.getContext('webgl') || c.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}
const webGL = ref(false)

const heptagon = shallowRef();
const isLoading = ref(true);

// Create a heptagon shape
const heptagonShape = new Shape();
const sides = 7;
const radius = 1;

const points = [];
for (let i = 0; i < sides; i++) {
  const theta = (i / sides) * Math.PI * 2;
  const x = radius * Math.cos(theta);
  const y = radius * Math.sin(theta);
  points.push({ x, y });
}

for (let i = 0; i < points.length; i++) {
  const current = points[i]!;
  const next = points[(i + 1) % points.length!];

  if (i === 0) {
    heptagonShape.moveTo(current.x, current.y);
  }

  heptagonShape.lineTo(next.x, next.y);
}

// Single shared geometry (was rebuilt per mount before)
const extrudeSettings = {
  depth: 0.001,
  bevelEnabled: true,
  bevelThickness: 0.05,
  bevelSize: 0.3,
  bevelSegments: 2,
  curveSegments: 1,
};

const heptagonGeometry = new ExtrudeGeometry(heptagonShape, extrudeSettings);

const borderMaterial = new MeshStandardMaterial({
  color: 0xff0000,
  metalness: 0.5,
  roughness: 0.5,
  transparent: true,
  opacity: 0.1
});

const faceMaterial = new MeshStandardMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.7,
  side: DoubleSide
});

const heptagonMesh = new Mesh(heptagonGeometry, [borderMaterial, faceMaterial]);

watch(heptagon, () => {
  gsap.to(heptagonMesh.rotation, {
    z: Math.PI,
    duration: 10,
    repeat: -1,
    yoyo: true,
    ease: 'power1.inOut',
  });

  gsap.to(isLoading, {
    value: false,
    duration: 1,
    ease: 'power2.inOut'
  });
});

watch(() => props.isSpinning, (newValue) => {
  if (newValue && heptagonMesh) {
    gsap.killTweensOf(heptagonMesh.rotation);
    gsap.killTweensOf(heptagonMesh.scale);

    gsap.to(heptagonMesh.rotation, {
      z: heptagonMesh.rotation.z + Math.PI * 4,
      duration: 0.5,
      ease: 'power2.inOut',
      onComplete: () => {
        gsap.to(heptagonMesh.rotation, {
          z: Math.PI,
          duration: 10,
          repeat: -1,
          yoyo: true,
          ease: 'power1.inOut',
        });
      }
    });

    gsap.to(heptagonMesh.scale, {
      x: 0.6,
      y: 0.6,
      z: 0.6,
      duration: 0.75,
      ease: 'power2.in',
      yoyo: true,
      repeat: 1
    });
  }
});

onMounted(() => {
  webGL.value = isWebGLAvailable();
});

onBeforeUnmount(() => {
  // dispose geometry + materials directly (tresjs `dispose()` helper is
  // incompatible with this three.js version's Object3D API)
  heptagonGeometry.dispose()
  borderMaterial.dispose()
  faceMaterial.dispose()
});

// real camera instance (TresJS expects a THREE.Camera in the `camera` prop;
// plain option objects trigger an internal removeFromParent crash)
const camera = new PerspectiveCamera(45, 1, 0.1, 1000)
camera.position.set(0, 0, 3)
camera.lookAt(0, 0, 0)
</script>

<template>
  <TresCanvas
    v-if="webGL"
    class="opacity-simple-animation"
    :class="{ 'opacity-simple-animation-100': !isLoading, 'opacity-simple-animation-0': isLoading }"
    :dpr="[1, 1.5]"
    render-mode="on-demand"
    :camera="camera"
  >
    <OrbitControls />
    <primitive ref="heptagon" :object="heptagonMesh" :position="[0, 0, 0]" />
    <TresGridHelper :args="[30, 30, 0x444444, 'teal']" :position="[0, -2, 0]" />
    <TresAmbientLight :intensity="1" />
    <TresDirectionalLight :position="[5, 5, 5]" :intensity="2" />
  </TresCanvas>
</template>

<style lang="css">
.opacity-simple-animation,
.opacity-simple-animation-0 {
  opacity: 0;
  transition: opacity 1s ease;
  transform-style: preserve-3d;
}

.opacity-simple-animation-100 {
  opacity: 1;
  transition: opacity 1s ease;
  transform-style: preserve-3d;
}
</style>
