'use strict';
(function (root) {
  const PROTOTYPE_WINDOW = {start: 18.63, end: 33.63};
  const VORTEX_CUE = 27.96;
  const MORPH_START = 26.35;
  const MORPH_END = 29.85;
  const LYRIC_STAGE = {
    center: {x: 0, y: 1.58, z: 0},
    width: 3.15,
    height: 1.92,
    plateWidth: 3.55,
    plateHeight: 2.28
  };

  const SHRINE = {
    fogColor: 0x1a100c,
    fogDensity: 0.038,
    sky: 0xffc48a,
    ground: 0x1a100c,
    hemi: 0.58,
    lantern: 0xffb15a,
    rim: 0xff8a3a
  };
  const ABYSS = {
    fogColor: 0x03141c,
    fogDensity: 0.041,
    sky: 0x7ad7ff,
    ground: 0x031018,
    hemi: 0.42,
    lantern: 0x3ee0ff,
    rim: 0x1aa8c8
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function morphAmount(time) {
    return smoothstep(MORPH_START, MORPH_END, Number(time) || 0);
  }
  function mixHex(THREE, a, b, t) {
    return new THREE.Color(a).lerp(new THREE.Color(b), t);
  }

  function createRng(seed) {
    let s = seed >>> 0 || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function pushVoxel(list, x, y, z, sx, sy, sz, color, rx, ry, rz) {
    list.push({
      x, y, z,
      sx: sx == null ? 1 : sx,
      sy: sy == null ? 1 : sy,
      sz: sz == null ? 1 : sz,
      color,
      rx: rx || 0,
      ry: ry || 0,
      rz: rz || 0
    });
  }

  function fillBox(list, x0, y0, z0, x1, y1, z1, step, color, jitter, rng) {
    for (let x = x0; x <= x1 + 1e-6; x += step) {
      for (let y = y0; y <= y1 + 1e-6; y += step) {
        for (let z = z0; z <= z1 + 1e-6; z += step) {
          const j = jitter || 0;
          pushVoxel(
            list,
            x + (rng() - 0.5) * j,
            y + (rng() - 0.5) * j,
            z + (rng() - 0.5) * j,
            1, 1, 1,
            color
          );
        }
      }
    }
  }

  function fillRing(list, radius, y, step, color, thickness, rng) {
    const count = Math.max(16, Math.round((Math.PI * 2 * radius) / (step * 0.92)));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = radius + (rng() - 0.5) * (thickness || 0.06);
      pushVoxel(list, Math.cos(a) * r, y, Math.sin(a) * r, 1.08, 0.72, 1.08, color, 0, a, 0);
    }
  }

  function fillDisc(list, radius, y, step, color, rng) {
    for (let r = step; r <= radius + 1e-6; r += step) fillRing(list, r, y, step, color, 0.04, rng);
    pushVoxel(list, 0, y, 0, 1.1, 0.7, 1.1, color);
  }

  function buildShrine(rng) {
    const voxels = [];
    const lanterns = [];
    const stoneA = 0x2c2622, stoneB = 0x3d342c, stoneC = 0x1b1714, stoneD = 0x4a3c32;
    const step = 0.16;

    fillDisc(voxels, 5.55, -0.16, step, stoneC, rng);
    fillDisc(voxels, 4.7, -0.02, step, stoneA, rng);
    fillRing(voxels, 5.35, 0.04, step, stoneB, 0.08, rng);
    fillRing(voxels, 3.85, 0.14, step, stoneD, 0.06, rng);

    fillBox(voxels, -1.55, 0.12, -1.15, 1.55, 0.34, 1.15, step, stoneD, 0.02, rng);
    fillBox(voxels, -1.15, 0.36, -0.85, 1.15, 0.56, 0.85, step, stoneB, 0.02, rng);
    fillBox(voxels, -0.72, 0.58, -0.52, 0.72, 0.78, 0.52, step, stoneA, 0.015, rng);

    const pillars = [[-1.85, -1.35], [1.85, -1.35], [-1.85, 1.35], [1.85, 1.35]];
    pillars.forEach(([px, pz], pi) => {
      for (let y = 0.2; y <= 3.15; y += step) {
        const taper = y > 2.7 ? 0.82 : 1;
        const col = y > 2.4 ? stoneD : stoneB;
        pushVoxel(voxels, px, y, pz, taper, 1, taper, col);
        pushVoxel(voxels, px + (px > 0 ? step : -step), y, pz, taper * 0.92, 1, taper * 0.92, stoneC);
        pushVoxel(voxels, px, y, pz + (pz > 0 ? step : -step), taper * 0.92, 1, taper * 0.92, stoneA);
      }
      lanterns.push({x: px * 0.72, y: 2.72, z: pz * 0.72, warm: true, index: pi});
    });

    for (let x = -2.15; x <= 2.15; x += step) {
      pushVoxel(voxels, x, 3.28, -1.45, 1.15, 0.55, 0.7, stoneD);
      pushVoxel(voxels, x, 3.28, 1.45, 1.15, 0.55, 0.7, stoneD);
      pushVoxel(voxels, x, 3.48, 0, 1.05, 0.45, 2.4, stoneA);
    }
    for (let z = -1.45; z <= 1.45; z += step) {
      pushVoxel(voxels, -2.15, 3.28, z, 0.7, 0.55, 1.15, stoneB);
      pushVoxel(voxels, 2.15, 3.28, z, 0.7, 0.55, 1.15, stoneB);
    }
    for (let x = -1.4; x <= 1.4; x += step) {
      pushVoxel(voxels, x, 3.72, 0, 0.9, 0.4, 0.9, stoneC);
    }

    for (let i = 0; i < 7; i++) {
      const z = 2.05 + i * 0.28;
      const w = 1.15 - i * 0.08;
      fillBox(voxels, -w, 0.02, z, w, 0.12, z + 0.12, step, i % 2 ? stoneB : stoneA, 0.03, rng);
    }

    for (let i = 0; i < 11; i++) {
      const a = -0.7 + i * 0.14;
      pushVoxel(voxels, Math.sin(a) * 2.55, 1.15 + Math.cos(a) * 0.55, -2.35, 0.7, 0.55, 0.45, 0x3a2a22, 0, a, 0.2);
      pushVoxel(voxels, Math.sin(a) * 2.55, 1.15 + Math.cos(a) * 0.55, 2.35, 0.7, 0.55, 0.45, 0x3a2a22, 0, -a, -0.2);
    }

    lanterns.push({x: 0, y: 3.05, z: 0, warm: true, index: 4});
    lanterns.push({x: -0.95, y: 2.55, z: 0, warm: true, index: 5});
    lanterns.push({x: 0.95, y: 2.55, z: 0, warm: true, index: 6});

    fillBox(voxels, -0.28, 0.8, -0.28, 0.28, 1.05, 0.28, 0.18, 0x5a2a14, 0.01, rng);
    pushVoxel(voxels, 0, 1.12, 0, 0.7, 0.45, 0.7, 0xff6a2a);

    return {voxels, lanterns};
  }

  function buildAbyss(rng, count) {
    const voxels = [];
    const stoneA = 0x0c1c24, stoneB = 0x123040, stoneC = 0x0a2830, vein = 0x1aa8c8, glow = 0x3ee0ff;
    const rings = 42;
    for (let r = 0; r < rings; r++) {
      const t = r / (rings - 1);
      const radius = lerp(5.85, 0.95, Math.pow(t, 0.88));
      const y = lerp(0.42, -12.8, t);
      const n = Math.max(22, Math.round((Math.PI * 2 * radius) / 0.17));
      const twist = t * 7.2;
      for (let layer = 0; layer < 2; layer++) {
        const rad = radius + layer * 0.2;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + twist;
          const cyan = (i + r) % 5 === 0;
          pushVoxel(
            voxels,
            Math.cos(a) * rad,
            y - layer * 0.08,
            Math.sin(a) * rad,
            1.18, 0.95, 1.18,
            cyan ? (layer ? glow : vein) : (r % 2 ? stoneB : stoneA),
            0, a, t * 0.28
          );
        }
      }
    }
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      for (let y = 0.42; y >= -1.4; y -= 0.18) {
        pushVoxel(voxels, Math.cos(a) * 6.15, y, Math.sin(a) * 6.15, 1.2, 0.9, 1.2, stoneB, 0, a, 0);
      }
    }
    for (let i = 0; i < 160; i++) {
      const t = i / 159;
      const a = t * Math.PI * 14;
      const radius = lerp(5.1, 0.28, t);
      pushVoxel(
        voxels,
        Math.cos(a) * radius,
        lerp(0.35, -13.1, t),
        Math.sin(a) * radius,
        0.62, 0.48, 0.62,
        i % 3 === 0 ? glow : stoneC,
        0, a, 0
      );
    }
    for (let i = 0; i < 48; i++) {
      const a = rng() * Math.PI * 2;
      const radius = 1.6 + rng() * 3.8;
      pushVoxel(voxels, Math.cos(a) * radius, -0.2 - rng() * 3.4, Math.sin(a) * radius, 0.8, 0.5, 0.8, stoneB, rng() * 0.4, a, rng() * 0.4);
    }
    return voxels;
  }

  function spatialKey(v) {
    return Math.atan2(v.z, v.x) * 4 + Math.hypot(v.x, v.z) * 0.35 + v.y * 0.08;
  }

  function padVoxels(list, count, rng, fallbackColor) {
    const out = list.slice();
    while (out.length < count) {
      out.push({
        x: (rng() - 0.5) * 0.2,
        y: -14,
        z: (rng() - 0.5) * 0.2,
        sx: 0.001, sy: 0.001, sz: 0.001,
        color: fallbackColor,
        rx: 0, ry: 0, rz: 0
      });
    }
    return out.slice(0, count);
  }

  function createWorlds(THREE, options) {
    if (!THREE) throw new Error('LyricWorlds.createWorlds needs THREE');
    const opts = options || {};
    const voxelSize = opts.voxelSize || 0.18;
    const rng = createRng(opts.seed || 0x51f15e);
    const shrine = buildShrine(rng);
    const abyss = buildAbyss(rng);
    const count = Math.max(shrine.voxels.length, abyss.length, opts.minVoxels || 0);
    const shrineVoxels = padVoxels(shrine.voxels, count, rng, 0x2c2622).sort((a, b) => spatialKey(a) - spatialKey(b));
    const abyssVoxels = padVoxels(abyss, count, rng, 0x0c1c24).sort((a, b) => spatialKey(a) - spatialKey(b));

    const group = new THREE.Group();
    group.name = 'lyric-worlds';

    const geometry = new THREE.BoxGeometry(voxelSize, voxelSize, voxelSize);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.08,
      envMapIntensity: 0.4
    });
    const mesh = new THREE.InstancedMesh(geometry, stoneMat, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    group.add(mesh);

    const lanternGeo = new THREE.BoxGeometry(voxelSize * 0.85, voxelSize * 1.2, voxelSize * 0.85);
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffe0b0,
      emissive: 0xff9a3c,
      emissiveIntensity: 2.4,
      roughness: 0.35,
      metalness: 0.05
    });
    const lanternMesh = new THREE.InstancedMesh(lanternGeo, lanternMat, shrine.lanterns.length);
    lanternMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    lanternMesh.frustumCulled = false;
    group.add(lanternMesh);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const shrineColor = new THREE.Color();
    const abyssColor = new THREE.Color();

    const lyricAnchor = new THREE.Object3D();
    lyricAnchor.name = 'lyric-anchor';
    lyricAnchor.position.set(LYRIC_STAGE.center.x, LYRIC_STAGE.center.y, LYRIC_STAGE.center.z);
    group.add(lyricAnchor);

    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(LYRIC_STAGE.plateWidth, LYRIC_STAGE.plateHeight),
      new THREE.MeshBasicMaterial({
        color: 0x070605,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    plate.name = 'lyric-plate';
    plate.position.z = -0.18;
    lyricAnchor.add(plate);

    const ashCount = opts.ashCount || 420;
    const ashPos = new Float32Array(ashCount * 3);
    const ashSeed = [];
    for (let i = 0; i < ashCount; i++) {
      ashSeed.push({
        x: (rng() - 0.5) * 10,
        y: rng() * 6.5,
        z: (rng() - 0.5) * 10,
        s: 0.15 + rng() * 0.55,
        p: rng() * Math.PI * 2
      });
      ashPos[i * 3] = ashSeed[i].x;
      ashPos[i * 3 + 1] = ashSeed[i].y;
      ashPos[i * 3 + 2] = ashSeed[i].z;
    }
    const ashGeo = new THREE.BufferGeometry();
    ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
    const ashMat = new THREE.PointsMaterial({
      color: 0xffc48a,
      size: 0.045,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      sizeAttenuation: true
    });
    const ash = new THREE.Points(ashGeo, ashMat);
    ash.frustumCulled = false;
    group.add(ash);

    let morph = 0;
    const lanternWorld = shrine.lanterns.map(l => ({x: l.x, y: l.y, z: l.z}));

    function writeInstances(amount) {
      const m = clamp(amount, 0, 1);
      const swirl = m * 1.65;
      for (let i = 0; i < count; i++) {
        const a = shrineVoxels[i];
        const b = abyssVoxels[i];
        const x = lerp(a.x, b.x, m);
        const y = lerp(a.y, b.y, m);
        const z = lerp(a.z, b.z, m);
        const ang = swirl * (0.55 + 0.12 * Math.hypot(x, z));
        const cs = Math.cos(ang), sn = Math.sin(ang);
        dummy.position.set(x * cs - z * sn, y - m * 0.15, x * sn + z * cs);
        dummy.rotation.set(lerp(a.rx, b.rx, m), lerp(a.ry, b.ry, m) + ang, lerp(a.rz, b.rz, m));
        dummy.scale.set(lerp(a.sx, b.sx, m), lerp(a.sy, b.sy, m), lerp(a.sz, b.sz, m));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        shrineColor.setHex(a.color);
        abyssColor.setHex(b.color);
        color.copy(shrineColor).lerp(abyssColor, m);
        mesh.setColorAt(i, color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

      shrine.lanterns.forEach((lantern, i) => {
        const flicker = 0.92 + 0.08 * Math.sin((opts._time || 0) * 7.3 + lantern.index * 1.7);
        const drop = m * (2.4 + lantern.index * 0.18);
        dummy.position.set(lantern.x * (1 - m * 0.35), lantern.y - drop, lantern.z * (1 - m * 0.35));
        dummy.rotation.set(0, m * 1.2, 0);
        dummy.scale.setScalar((1 - m * 0.72) * flicker);
        dummy.updateMatrix();
        lanternMesh.setMatrixAt(i, dummy.matrix);
        lanternWorld[i].x = dummy.position.x;
        lanternWorld[i].y = dummy.position.y;
        lanternWorld[i].z = dummy.position.z;
      });
      lanternMesh.instanceMatrix.needsUpdate = true;
      lanternMat.emissive.copy(mixHex(THREE, 0xff9a3c, 0x3ee0ff, m));
      lanternMat.color.copy(mixHex(THREE, 0xffe0b0, 0xb8f4ff, m));
      lanternMat.emissiveIntensity = lerp(2.4, 1.7, m);
      plate.material.opacity = lerp(0.38, 0.46, m);
      plate.material.color.copy(mixHex(THREE, 0x070605, 0x031016, m));
    }

    function updateAsh(time, amount) {
      const m = clamp(amount, 0, 1);
      const pos = ash.geometry.attributes.position;
      for (let i = 0; i < ashCount; i++) {
        const s = ashSeed[i];
        const driftX = Math.sin(time * 0.35 + s.p) * 0.35;
        const driftZ = Math.cos(time * 0.28 + s.p * 1.3) * 0.35;
        const shrineY = ((s.y + time * s.s * 0.22) % 6.8);
        const abyssY = 5.4 - ((time * (0.8 + s.s) + s.y) % 12.4);
        const radius = lerp(Math.hypot(s.x, s.z), 0.4 + (i % 9) * 0.28, m);
        const ang = Math.atan2(s.z, s.x) + m * time * 0.55;
        pos.array[i * 3] = lerp(s.x + driftX, Math.cos(ang) * radius, m);
        pos.array[i * 3 + 1] = lerp(shrineY, abyssY, m);
        pos.array[i * 3 + 2] = lerp(s.z + driftZ, Math.sin(ang) * radius, m);
      }
      pos.needsUpdate = true;
      ashMat.color.copy(mixHex(THREE, 0xffc48a, 0x8fe8ff, m));
      ashMat.opacity = lerp(0.72, 0.8, m);
      ashMat.size = lerp(0.045, 0.055, m);
    }

    function getAtmosphere(amount) {
      const m = amount == null ? morph : clamp(amount, 0, 1);
      return {
        morph: m,
        fogColor: mixHex(THREE, SHRINE.fogColor, ABYSS.fogColor, m).getHex(),
        fogDensity: lerp(SHRINE.fogDensity, ABYSS.fogDensity, m),
        sky: mixHex(THREE, SHRINE.sky, ABYSS.sky, m).getHex(),
        ground: mixHex(THREE, SHRINE.ground, ABYSS.ground, m).getHex(),
        hemi: lerp(SHRINE.hemi, ABYSS.hemi, m),
        lantern: mixHex(THREE, SHRINE.lantern, ABYSS.lantern, m).getHex(),
        rim: mixHex(THREE, SHRINE.rim, ABYSS.rim, m).getHex(),
        lanterns: lanternWorld.map(p => ({x: p.x, y: p.y, z: p.z}))
      };
    }

    function faceCamera(camera) {
      if (!camera) return;
      lyricAnchor.lookAt(camera.position);
    }

    function update(time, amount, camera) {
      const t = Number(time) || 0;
      opts._time = t;
      morph = amount == null ? morphAmount(t) : clamp(amount, 0, 1);
      writeInstances(morph);
      updateAsh(t, morph);
      faceCamera(camera);
      return morph;
    }

    function setMorph(amount) {
      morph = clamp(amount, 0, 1);
      writeInstances(morph);
      return morph;
    }

    function dispose() {
      group.removeFromParent();
      geometry.dispose();
      stoneMat.dispose();
      lanternGeo.dispose();
      lanternMat.dispose();
      plate.geometry.dispose();
      plate.material.dispose();
      ashGeo.dispose();
      ashMat.dispose();
      mesh.dispose();
      lanternMesh.dispose();
    }

    writeInstances(0);
    updateAsh(PROTOTYPE_WINDOW.start, 0);

    if (opts.scene) opts.scene.add(group);

    return {
      group,
      mesh,
      lanternMesh,
      ash,
      lyricAnchor,
      lyricStage: {
        center: lyricAnchor.position,
        width: LYRIC_STAGE.width,
        height: LYRIC_STAGE.height,
        plate
      },
      voxelCount: count,
      get morph() { return morph; },
      update,
      setMorph,
      getAtmosphere,
      faceCamera,
      dispose
    };
  }

  const api = {
    PROTOTYPE_WINDOW,
    VORTEX_CUE,
    MORPH_START,
    MORPH_END,
    LYRIC_STAGE,
    morphAmount,
    createWorlds
  };
  root.LyricWorlds = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
