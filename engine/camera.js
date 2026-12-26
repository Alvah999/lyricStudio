import * as THREE from '../vendor/three/three.module.js';

const PATH = [
  new THREE.Vector3(0.0, 1.05, 12.2),
  new THREE.Vector3(1.4, 1.3, 11.7),
  new THREE.Vector3(2.0, 1.75, 11.2),
  new THREE.Vector3(0.5, 2.15, 10.9),
  new THREE.Vector3(-1.6, 1.85, 11.3),
  new THREE.Vector3(-2.0, 1.2, 11.8),
  new THREE.Vector3(-0.6, 0.9, 12.1),
  new THREE.Vector3(1.2, 0.75, 11.8),
  new THREE.Vector3(1.7, 1.6, 11.2),
  new THREE.Vector3(0.2, 2.3, 11.0),
  new THREE.Vector3(-1.3, 1.7, 11.5),
  new THREE.Vector3(0.0, 1.15, 12.0),
];

const LOOK = [
  new THREE.Vector3(0, 0.12, 0),
  new THREE.Vector3(0.08, 0.16, 0),
  new THREE.Vector3(-0.06, 0.08, 0),
  new THREE.Vector3(0.04, 0.18, 0),
  new THREE.Vector3(0, 0.1, 0),
];

const pathCurve = new THREE.CatmullRomCurve3(PATH, true, 'catmullrom', 0.28);
const lookCurve = new THREE.CatmullRomCurve3(LOOK, true, 'catmullrom', 0.35);

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(42, 1080 / 1920, 0.1, 80);
  camera.position.copy(PATH[0]);
  camera.lookAt(0, 0.12, 0);
  return camera;
}

export function updateCamera(camera, time, morph) {
  const u = ((time * 0.024) % 1 + 1) % 1;
  const pos = pathCurve.getPointAt(u);
  const look = lookCurve.getPointAt((u + 0.06) % 1);
  pos.y += morph * 0.35;
  pos.z += morph * 0.15;
  look.y -= morph * 0.12;
  camera.position.copy(pos);
  camera.lookAt(look);
  camera.fov = 42 - morph * 1.5;
  camera.updateProjectionMatrix();
  return { position: camera.position.clone(), look };
}
