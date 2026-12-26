import * as THREE from '../vendor/three/three.module.js';
import { loadLyricFonts, buildLyricVoxels, createLyricMesh, writeLyricInstances, PROTOTYPE_START, PROTOTYPE_END } from './glyphs.js';
import { buildEmberShrine, buildVortexAbyss, createAtmosphere, updateWorlds, morphAmount } from './worlds.js';
import { createCamera, updateCamera } from './camera.js';
import { poseVoxel, transitionMix, linePhase } from './choreography.js';
import { createPostFX, resizePostFX, updatePostFX } from './postfx.js';

const lyricCache = new Map();
let state = null;

function cacheKey(line) {
  return JSON.stringify([line.zh, line.py, line.mn]);
}

function voxelsFor(line) {
  const key = cacheKey(line);
  if (!lyricCache.has(key)) lyricCache.set(key, buildLyricVoxels(line));
  return lyricCache.get(key);
}

function ensurePlate(scene) {
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 2.9),
    new THREE.MeshStandardMaterial({
      color: '#07060b',
      transparent: true,
      opacity: 0.62,
      roughness: 1,
      metalness: 0,
    })
  );
  plate.position.set(0, 0.02, -0.32);
  return plate;
}

async function mount(canvas) {
  if (state?.canvas === canvas) return api;
  if (state) dispose();
  await loadLyricFonts();
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.setSize(canvas.width, canvas.height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor('#07060a', 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#120b0c', 0.045);
  const camera = createCamera();
  const hemi = new THREE.HemisphereLight('#ffd7b0', '#12080c', 0.85);
  const key = new THREE.DirectionalLight('#ffe1c2', 1.35);
  key.position.set(4, 8, 6);
  const fill = new THREE.DirectionalLight('#7aa7ff', 0.35);
  fill.position.set(-6, 2, 3);
  scene.add(hemi, key, fill);

  const ember = buildEmberShrine();
  const abyss = buildVortexAbyss();
  const ash = createAtmosphere();
  scene.add(ember, abyss, ash);
  const lyricStage = new THREE.Group();
  const plate = ensurePlate(scene);
  const lyricMesh = createLyricMesh();
  const outgoingMesh = createLyricMesh();
  lyricStage.add(plate, lyricMesh, outgoingMesh);
  scene.add(lyricStage);

  const fx = createPostFX(renderer, scene, camera, canvas.width, canvas.height);
  state = {
    canvas,
    renderer,
    scene,
    camera,
    ember,
    abyss,
    ash,
    plate,
    lyricStage,
    lyricMesh,
    outgoingMesh,
    fx,
    hemi,
    key,
    fill,
    lastCamera: camera.position.clone(),
    lines: [],
  };
  return api;
}

function applyAtmosphere(time, morph) {
  const fog = state.scene.fog;
  fog.color.set(morph > 0.5 ? '#071018' : '#140b0c');
  fog.density = 0.038 + morph * 0.018;
  state.hemi.color.set(morph > 0.5 ? '#9fdfff' : '#ffd7b0');
  state.hemi.groundColor.set(morph > 0.5 ? '#041018' : '#12080c');
  state.key.color.set(morph > 0.5 ? '#d7f4ff' : '#ffe1c2');
  state.renderer.setClearColor(morph > 0.5 ? '#050910' : '#07060a', 1);
  state.plate.material.opacity = 0.58 + morph * 0.1;
}

function renderLine(mesh, line, time) {
  if (!line) {
    mesh.count = 0;
    return;
  }
  const voxels = voxelsFor(line);
  const phase = linePhase(line, time);
  writeLyricInstances(mesh, voxels, (voxel, i) => poseVoxel(voxel, phase, time, i));
}

function render(time, lines) {
  if (!state) return;
  state.lines = lines || [];
  const morph = morphAmount(time);
  updateWorlds(state.ember, state.abyss, state.ash, time, morph);
  applyAtmosphere(time, morph);
  const cam = updateCamera(state.camera, time, morph);
  state.lyricStage.rotation.set(0, Math.atan2(state.camera.position.x, state.camera.position.z), 0);
  state.lyricStage.position.y = 0.28;
  const mix = transitionMix(state.lines, time);
  const current = mix.current >= 0 ? state.lines[mix.current] : null;
  const previous = mix.previous >= 0 ? state.lines[mix.previous] : null;
  if (current) renderLine(state.lyricMesh, current, time);
  else state.lyricMesh.count = 0;
  if (previous && previous !== current) {
    const voxels = voxelsFor(previous);
    const phase = mix.previousPhase;
    writeLyricInstances(state.outgoingMesh, voxels, (voxel, i) => poseVoxel(voxel, phase, time, i));
  } else {
    state.outgoingMesh.count = 0;
  }
  updatePostFX(state.fx, state.camera, new THREE.Vector3(0, 0.1, 0), state.lastCamera);
  state.lastCamera.copy(state.camera.position);
  state.fx.composer.render();
  return cam;
}

function setSize(width, height) {
  if (!state) return;
  state.canvas.width = width;
  state.canvas.height = height;
  state.renderer.setSize(width, height, false);
  state.camera.aspect = width / height;
  state.camera.updateProjectionMatrix();
  resizePostFX(state.fx, width, height);
}

function dispose() {
  if (!state) return;
  state.renderer.dispose();
  lyricCache.clear();
  state = null;
}

function ready() {
  return !!state;
}

const api = {
  mount,
  render,
  setSize,
  dispose,
  ready,
  PROTOTYPE_START,
  PROTOTYPE_END,
};

window.LyricCinematic = api;
window.dispatchEvent(new Event('cinematic-ready'));
export default api;
