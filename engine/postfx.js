import * as THREE from '../vendor/three/three.module.js';
import { EffectComposer } from '../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from '../vendor/three/addons/postprocessing/BokehPass.js';
import { AfterimagePass } from '../vendor/three/addons/postprocessing/AfterimagePass.js';
import { ShaderPass } from '../vendor/three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from '../vendor/three/addons/postprocessing/OutputPass.js';

const MotionBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    velocity: { value: new THREE.Vector2(0, 0) },
    strength: { value: 0.65 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 velocity;
    uniform float strength;
    varying vec2 vUv;
    void main() {
      vec2 dir = velocity * strength;
      vec4 color = vec4(0.0);
      color += texture2D(tDiffuse, vUv - dir * 0.5);
      color += texture2D(tDiffuse, vUv - dir * 0.25);
      color += texture2D(tDiffuse, vUv);
      color += texture2D(tDiffuse, vUv + dir * 0.25);
      color += texture2D(tDiffuse, vUv + dir * 0.5);
      gl_FragColor = color / 5.0;
    }
  `,
};

export function createPostFX(renderer, scene, camera, width, height) {
  const composer = new EffectComposer(renderer);
  composer.setSize(width, height);
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.48, 0.42, 0.28);
  const bokeh = new BokehPass(scene, camera, { focus: 10.6, aperture: 0.00009, maxblur: 0.008 });
  const afterimage = new AfterimagePass(0.42);
  const motion = new ShaderPass(MotionBlurShader);
  const output = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloom);
  composer.addPass(bokeh);
  composer.addPass(afterimage);
  composer.addPass(motion);
  composer.addPass(output);
  return { composer, bloom, bokeh, afterimage, motion };
}

export function resizePostFX(fx, width, height) {
  fx.composer.setSize(width, height);
  fx.bloom.setSize(width, height);
}

export function updatePostFX(fx, camera, lyricTarget, previousPosition) {
  const distance = camera.position.distanceTo(lyricTarget);
  fx.bokeh.uniforms.focus.value = distance;
  fx.bokeh.uniforms.aperture.value = 0.00016;
  const delta = previousPosition ? camera.position.clone().sub(previousPosition) : new THREE.Vector3();
  fx.motion.uniforms.velocity.value.set(delta.x * 0.08, delta.y * 0.08);
  fx.motion.uniforms.strength.value = Math.min(0.7, delta.length() * 4.2);
}
