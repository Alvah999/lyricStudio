import * as THREE from '../vendor/three/three.module.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function voxelMesh(positions, colors, size = 0.42) {
  const geo = new THREE.BoxGeometry(size, size, size);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.08,
    transparent: true,
    opacity: 1,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, positions.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  positions.forEach((p, i) => {
    dummy.position.set(p[0], p[1], p[2]);
    dummy.rotation.set(0, p[3] || 0, 0);
    dummy.scale.setScalar(p[4] || 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    color.set(colors[i]);
    mesh.setColorAt(i, color);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

function addBlock(positions, colors, x, y, z, color, scale = 1, rot = 0) {
  positions.push([x, y, z, rot, scale]);
  colors.push(color);
}

function inLyricKeepOut(x, y, z) {
  return Math.abs(x) < 4.4 && y > -2.3 && y < 2.4 && z > -5.2;
}

function fillBox(positions, colors, x0, x1, y0, y1, z0, z1, color, step = 0.46) {
  for (let x = x0; x <= x1; x += step) {
    for (let y = y0; y <= y1; y += step) {
      for (let z = z0; z <= z1; z += step) addBlock(positions, colors, x, y, z, color);
    }
  }
}

export function buildEmberShrine() {
  const group = new THREE.Group();
  group.name = 'emberShrine';
  const positions = [];
  const colors = [];
  const rand = rng(19);
  const stone = ['#2a211c', '#3a2b24', '#1c1614', '#4a3428'];
  for (let x = -16; x <= 16; x += 0.5) {
    for (let z = -18; z <= 10; z += 0.5) {
      const r = Math.hypot(x, z + 2);
      if (r > 15.5) continue;
      const h = r < 4.2 ? -1.55 : -1.85 - (r - 4.2) * 0.04;
      addBlock(positions, colors, x, h, z, stone[Math.floor(rand() * stone.length)], 1.05);
      if (rand() > 0.93) addBlock(positions, colors, x, h + 0.42, z, '#5a3a28', 0.7);
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * 7.4;
    const z = Math.sin(a) * 7.4 - 1.5;
    fillBox(positions, colors, x - 0.4, x + 0.4, -1.4, 3.6, z - 0.4, z + 0.4, i % 2 ? '#3d2a22' : '#2b201b');
    addBlock(positions, colors, x, 3.95, z, '#c9843a', 0.85);
  }
  fillBox(positions, colors, -3.6, -2.8, -1.4, 4.4, -8.6, -7.8, '#241914');
  fillBox(positions, colors, 2.8, 3.6, -1.4, 4.4, -8.6, -7.8, '#241914');
  fillBox(positions, colors, -3.8, 3.8, 4.3, 4.9, -8.7, -7.7, '#5a2e1c');
  fillBox(positions, colors, -2.2, 2.2, 5.0, 5.5, -8.5, -7.9, '#8a3d22');
  // Original moth-wing reliefs flanking the lyric stage.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const t = i / 17;
      const x = side * (4.6 + Math.sin(t * Math.PI) * 2.4);
      const y = 0.4 + Math.cos(t * Math.PI) * 1.8;
      const z = -5.4 - t * 0.8;
      addBlock(positions, colors, x, y, z, side < 0 ? '#6a2a22' : '#7a3324', 0.7 + t * 0.2);
      addBlock(positions, colors, x + side * 0.35, y - 0.4, z + 0.2, '#c45a32', 0.55);
    }
  }
  group.add(voxelMesh(positions, colors, 0.44));

  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ffb15a',
    emissive: '#ff7a2a',
    emissiveIntensity: 2.4,
    roughness: 0.3,
  });
  const lanterns = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.2), lanternMat);
    lantern.position.set(Math.cos(a) * 7.6, 3.15 + (i % 3) * 0.18, Math.sin(a) * 7.6 - 4.2);
    lantern.userData.baseY = lantern.position.y;
    lantern.userData.phase = i * 0.7;
    group.add(lantern);
    lanterns.push(lantern);
    const light = new THREE.PointLight('#ff8a3a', 1.6, 8, 2);
    light.position.copy(lantern.position);
    group.add(light);
  }
  group.userData.lanterns = lanterns;
  group.userData.kind = 'ember';
  return group;
}

export function buildVortexAbyss() {
  const group = new THREE.Group();
  group.name = 'vortexAbyss';
  const positions = [];
  const colors = [];
  const rand = rng(77);
  for (let i = 0; i < 920; i++) {
    const t = i / 920;
    const angle = t * Math.PI * 18;
    const radius = 3.6 + t * 9.2;
    const y = 3.2 - t * 16;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius - 3.4;
    const shade = t < 0.45 ? '#163044' : t < 0.75 ? '#0e2233' : '#0a1824';
    if (!inLyricKeepOut(x, y, z)) addBlock(positions, colors, x, y, z, shade, 0.85 + rand() * 0.4, angle);
    if (i % 11 === 0 && !inLyricKeepOut(x * 0.92, y + 0.3, z * 0.92)) addBlock(positions, colors, x * 0.92, y + 0.3, z * 0.92, '#3ec7d8', 0.45);
  }
  for (let ring = 0; ring < 7; ring++) {
    const y = 1.6 - ring * 1.7;
    const radius = 3.2 + ring * 1.15;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + ring * 0.2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius - 3.4;
      if (!inLyricKeepOut(x, y, z)) addBlock(positions, colors, x, y, z, ring % 2 ? '#1b3d52' : '#122838', 0.95);
    }
  }
  for (let i = 0; i < 40; i++) {
    const x = (rand() - 0.5) * 18;
    const y = 4 + rand() * 5;
    const z = (rand() - 0.5) * 16 - 2;
    if (!inLyricKeepOut(x, y, z)) addBlock(positions, colors, x, y, z, '#1a3344', 0.5 + rand() * 0.5);
  }
  group.add(voxelMesh(positions, colors, 0.4));
  const core = new THREE.PointLight('#5ce1ff', 4.5, 18, 2);
  core.position.set(0, -2.4, -3.4);
  group.add(core);
  const rim = new THREE.PointLight('#7ad7ff', 2.2, 14, 2);
  rim.position.set(0, 3.4, 3);
  group.add(rim);
  group.userData.kind = 'vortex';
  return group;
}

export function createAtmosphere() {
  const ash = new THREE.BufferGeometry();
  const count = 700;
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 22;
    pos[i * 3 + 1] = Math.random() * 12 - 3;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 22;
    seed[i] = Math.random();
  }
  ash.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  ash.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const material = new THREE.PointsMaterial({
    color: '#ffd2a1',
    size: 0.055,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  const points = new THREE.Points(ash, material);
  points.frustumCulled = false;
  return points;
}

export function updateWorlds(ember, abyss, ash, time, morph) {
  ember.visible = morph < 0.72;
  abyss.visible = morph > 0.08;
  ember.traverse((obj) => {
    if (obj.material && obj.material.opacity != null && obj.isMesh) obj.material.opacity = 1 - morph;
    if (obj.material && obj.isInstancedMesh) obj.material.opacity = 1 - morph;
  });
  abyss.traverse((obj) => {
    if (obj.material && obj.material.opacity != null && obj.isMesh) obj.material.opacity = morph;
    if (obj.material && obj.isInstancedMesh) obj.material.opacity = morph;
  });
  ember.position.y = -morph * 3.4;
  abyss.position.y = (1 - morph) * -4.2;
  abyss.rotation.y = time * 0.08;
  (ember.userData.lanterns || []).forEach((lantern) => {
    lantern.position.y = lantern.userData.baseY + Math.sin(time * 1.4 + lantern.userData.phase) * 0.08;
  });
  const attr = ash.geometry.getAttribute('position');
  const seed = ash.geometry.getAttribute('seed');
  for (let i = 0; i < attr.count; i++) {
    let y = attr.getY(i) + 0.012 + seed.getX(i) * 0.01;
    if (y > 9) y = -3;
    attr.setY(i, y);
    attr.setX(i, attr.getX(i) + Math.sin(time * 0.6 + seed.getX(i) * 12) * 0.004);
  }
  attr.needsUpdate = true;
  ash.material.color.set(morph > 0.5 ? '#9fe7ff' : '#ffd2a1');
  ash.material.opacity = 0.45 + morph * 0.2;
}

export function morphAmount(time) {
  const a = 26.7;
  const b = 29.4;
  if (time <= a) return 0;
  if (time >= b) return 1;
  const t = (time - a) / (b - a);
  return t * t * (3 - 2 * t);
}
