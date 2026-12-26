import * as THREE from '../vendor/three/three.module.js';

export const PALETTE = ['#C4A5FF', '#83D5FF', '#F7BE78', '#F5A6C9', '#A8E6B0', '#F5E58C'];
export const PROTOTYPE_START = 18.63;
export const PROTOTYPE_END = 33.63;

const scratch = document.createElement('canvas');
const sctx = scratch.getContext('2d', { willReadFrequently: true });

export function groups(text) {
  return String(text || '').split('|').map((part) => part.trim()).filter(Boolean);
}

export function paletteColor(index) {
  return PALETTE[((index % PALETTE.length) + PALETTE.length) % PALETTE.length];
}

export async function loadLyricFonts() {
  if (!document.fonts) return;
  await Promise.all([
    document.fonts.load('700 72px LyricSansSC'),
    document.fonts.load('500 40px LyricSans'),
    document.fonts.load('700 40px LyricSans'),
  ]);
  await document.fonts.ready;
}

function rasterize(text, font, size) {
  sctx.font = font;
  const metrics = sctx.measureText(text);
  const width = Math.max(2, Math.ceil(metrics.width) + 6);
  const height = Math.max(2, Math.ceil(size * 1.35) + 6);
  scratch.width = width;
  scratch.height = height;
  sctx.font = font;
  sctx.textBaseline = 'alphabetic';
  sctx.fillStyle = '#fff';
  sctx.clearRect(0, 0, width, height);
  sctx.fillText(text, 3, Math.round(size * 1.05));
  return { width, height, image: sctx.getImageData(0, 0, width, height), advance: metrics.width };
}

function occupy(image, step, threshold = 90) {
  const cells = [];
  const { data, width, height } = image;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      let alpha = 0;
      let samples = 0;
      for (let oy = 0; oy < step && y + oy < height; oy++) {
        for (let ox = 0; ox < step && x + ox < width; ox++) {
          alpha += data[((y + oy) * width + (x + ox)) * 4 + 3];
          samples++;
        }
      }
      if (alpha / samples >= threshold) cells.push({ x: x / step, y: y / step });
    }
  }
  return cells;
}

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function layoutRow(parts, options) {
  const { font, size, step, voxel, depth, y, z, maxWidth, colorFor } = options;
  const glyphs = [];
  let cursor = 0;
  parts.forEach((part, partIndex) => {
    const chars = Array.from(part.text);
    chars.forEach((ch, charIndex) => {
      if (ch === ' ') {
        cursor += size * 0.38;
        return;
      }
      const raster = rasterize(ch, font, size);
      const cells = occupy(raster.image, step);
      const originX = cursor;
      cells.forEach((cell, i) => {
        const seed = partIndex * 97 + charIndex * 13 + i * 0.17 + y * 10;
        glyphs.push({
          x: originX + cell.x * step,
          y: -cell.y * step,
          z: 0,
          color: colorFor(part.colorIndex),
          scatter: [
            (hash(seed) - 0.5) * 3.4,
            (hash(seed + 1.3) - 0.5) * 2.6,
            (hash(seed + 2.7) - 0.2) * 3.2,
          ],
          delay: hash(seed + 4.1) * 0.18,
          spin: (hash(seed + 5.9) - 0.5) * Math.PI,
        });
      });
      cursor += raster.advance + size * 0.06;
    });
    cursor += size * 0.22;
  });
  const widthPx = Math.max(cursor, 1);
  const scale = Math.min(1, maxWidth / (widthPx * voxel / step));
  const worldVoxel = voxel * scale;
  const offsetX = -(widthPx * worldVoxel) / (2 * step);
  return glyphs.map((g) => ({
    ...g,
    x: offsetX + g.x * worldVoxel / step,
    y: y + g.y * worldVoxel / step,
    z,
    size: worldVoxel * 0.92,
    depth: depth * scale,
  }));
}

export function buildLyricVoxels(line) {
  const zh = groups(line.zh).map((text, i) => ({ text, colorIndex: i }));
  const py = groups(line.py).map((text, i) => ({ text, colorIndex: i }));
  const mn = (line.mn || []).map(([colorIndex, text]) => ({ text: String(text || ''), colorIndex }));
  const colorFor = (index) => new THREE.Color(paletteColor(index));
  const chinese = layoutRow(zh, {
    font: '700 96px LyricSansSC, "Noto Sans SC", sans-serif',
    size: 96,
    step: 2,
    voxel: 0.078,
    depth: 0.14,
    y: 0.98,
    z: 0.08,
    maxWidth: 3.85,
    colorFor,
  });
  const pinyin = layoutRow(py, {
    font: '500 44px LyricSans, "Noto Sans", sans-serif',
    size: 44,
    step: 2,
    voxel: 0.062,
    depth: 0.09,
    y: -0.22,
    z: 0.04,
    maxWidth: 3.8,
    colorFor,
  });
  const mongolian = layoutRow(mn, {
    font: '500 40px LyricSans, "Noto Sans", sans-serif',
    size: 40,
    step: 2,
    voxel: 0.058,
    depth: 0.08,
    y: -0.82,
    z: 0.02,
    maxWidth: 3.82,
    colorFor,
  });
  return chinese.concat(pinyin, mongolian);
}

export function createLyricMesh(maxCount = 18000) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.38,
    metalness: 0.18,
    emissive: 0x111018,
    emissiveIntensity: 0.55,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, maxCount);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxCount * 3), 3);
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

const dummy = new THREE.Object3D();
const tint = new THREE.Color();

export function writeLyricInstances(mesh, voxels, pose) {
  const count = Math.min(voxels.length, mesh.instanceMatrix.count);
  for (let i = 0; i < count; i++) {
    const v = voxels[i];
    const p = pose(v, i);
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
    dummy.scale.setScalar(Math.max(0.0001, p.scale) * v.size);
    dummy.scale.z = Math.max(0.0001, p.scale) * v.depth;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    tint.copy(v.color).multiplyScalar(p.glow == null ? 1 : p.glow);
    mesh.setColorAt(i, tint);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
