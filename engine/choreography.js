'use strict';
/**
 * LRC-timed lyric choreography for the cinematic 3D engine.
 * Public API is attached to globalThis.LyricChoreography:
 *   PROTOTYPE_WINDOW, DEFAULTS,
 *   resolveThree, resolveGsap, resolveGlyphs, resolveWorlds, resolveCamera,
 *   phaseAt, mapParticles, createChoreography
 *
 * createChoreography(options) returns:
 *   root, lines, timeline, window,
 *   setLines, update, seek, getState, getActiveLine, dispose
 *
 * Timing is driven by each line's LRC start/end. Voxels assemble quickly from
 * scatter at line.start, stay fully assembled and readable for most of the
 * LRC window, then dissolve into particles near line.end that reform as the
 * next sentence. Seek with update(time) so play and scrub stay locked to the
 * lyric clock.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.LyricChoreography = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PROTOTYPE_WINDOW = Object.freeze({ start: 18.63, end: 33.63 });
  const DEFAULTS = Object.freeze({
    assemble: 0.22,
    dissolve: 0.24,
    stagger: 0.08,
    scatterRadius: 2.15,
    scatterDepth: 1.35,
    floatAmp: 0.038,
    floatPulse: 0.14,
    swirl: 0.55,
    seed: 0xc4a5ff
  });

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function createRng(seed) {
    let s = (Number(seed) >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function resolveThree(explicit) {
    if (explicit) return explicit;
    if (typeof THREE !== 'undefined') return THREE;
    if (typeof globalThis !== 'undefined' && globalThis.THREE) return globalThis.THREE;
    return null;
  }

  function unwrapGsap(value) {
    if (!value) return null;
    if (typeof value.timeline === 'function') return value;
    if (value.gsap && typeof value.gsap.timeline === 'function') return value.gsap;
    if (value.default && typeof value.default.timeline === 'function') return value.default;
    return null;
  }

  function resolveGsap(explicit) {
    const direct = unwrapGsap(explicit);
    if (direct) return direct;
    if (typeof gsap !== 'undefined') {
      const fromGlobal = unwrapGsap(gsap);
      if (fromGlobal) return fromGlobal;
    }
    if (typeof globalThis !== 'undefined') {
      const fromRoot = unwrapGsap(globalThis.gsap);
      if (fromRoot) return fromRoot;
    }
    if (typeof module === 'object' && module.exports) {
      try { return unwrapGsap(require('../vendor/gsap.min.js')); } catch (err) { return null; }
    }
    return null;
  }

  function resolveGlyphs(explicit) {
    if (explicit) return explicit;
    if (typeof LyricGlyphs !== 'undefined') return LyricGlyphs;
    if (typeof globalThis !== 'undefined' && globalThis.LyricGlyphs) return globalThis.LyricGlyphs;
    if (typeof module === 'object' && module.exports) {
      try { return require('./glyphs.js'); } catch (err) { return null; }
    }
    return null;
  }

  function resolveWorlds(explicit) {
    if (explicit) return explicit;
    if (typeof LyricWorlds !== 'undefined') return LyricWorlds;
    if (typeof globalThis !== 'undefined' && globalThis.LyricWorlds) return globalThis.LyricWorlds;
    if (typeof module === 'object' && module.exports) {
      try { return require('./worlds.js'); } catch (err) { return null; }
    }
    return null;
  }

  function resolveCamera(explicit) {
    if (explicit) return explicit;
    if (typeof LyricCamera !== 'undefined') return LyricCamera;
    if (typeof globalThis !== 'undefined' && globalThis.LyricCamera) return globalThis.LyricCamera;
    if (typeof module === 'object' && module.exports) {
      try { return require('./camera.js'); } catch (err) { return null; }
    }
    return null;
  }

  function lineBounds(line, next, windowRange) {
    const start = Number(line && line.start);
    const fallbackEnd = next ? Number(next.start) : (windowRange && windowRange.end);
    const end = Number(line && line.end);
    return {
      start: Number.isFinite(start) ? start : 0,
      end: Number.isFinite(end) ? end : (Number.isFinite(fallbackEnd) ? fallbackEnd : start + 2)
    };
  }

  function phaseDurations(line, next, options) {
    const opts = options || {};
    const bounds = lineBounds(line, next, opts.window);
    const span = Math.max(0.35, bounds.end - bounds.start);
    const assemble = Math.min(opts.assemble == null ? DEFAULTS.assemble : Number(opts.assemble), span * 0.16);
    const dissolve = Math.min(opts.dissolve == null ? DEFAULTS.dissolve : Number(opts.dissolve), Math.max(0.16, span * 0.18));
    const nextStart = next ? lineBounds(next, null, opts.window).start : bounds.end;
    const windowEnd = (opts.window && Number(opts.window.end)) || bounds.end + dissolve;
    // Keep the assembled glyphs readable through the LRC window. Scatter only
    // at line.end so particles never start while the line should still be read.
    const handoff = next ? Math.min(bounds.end, nextStart) : bounds.end;
    const dissolveStart = Math.max(bounds.start + assemble, handoff);
    let dissolveEnd;
    if (next && nextStart > bounds.end + 1e-6) {
      dissolveEnd = Math.min(nextStart, bounds.end + dissolve);
    } else if (next) {
      dissolveEnd = nextStart + dissolve;
    } else {
      dissolveEnd = Math.min(windowEnd, dissolveStart + dissolve);
      if (dissolveEnd <= dissolveStart) dissolveEnd = dissolveStart + Math.max(0.12, dissolve);
    }
    return {
      start: bounds.start,
      end: bounds.end,
      assemble: assemble,
      dissolve: Math.max(0.12, dissolveEnd - dissolveStart),
      assembleEnd: bounds.start + assemble,
      dissolveStart: dissolveStart,
      dissolveEnd: dissolveEnd,
      nextStart: nextStart
    };
  }

  function phaseAt(time, lines, options) {
    const t = Number(time) || 0;
    const list = Array.isArray(lines) ? lines : [];
    const opts = options || {};
    if (!list.length) {
      return { index: -1, nextIndex: -1, phase: 'idle', progress: 0, time: t };
    }
    let index = -1;
    for (let i = 0; i < list.length; i++) {
      const start = lineBounds(list[i], list[i + 1], opts.window).start;
      if (t + 1e-6 >= start) index = i;
    }
    if (index < 0) {
      const first = phaseDurations(list[0], list[1], opts);
      return { index: -1, nextIndex: 0, phase: 'idle', progress: 0, time: t, cue: first.start };
    }
    while (index > 0) {
      const prevTiming = phaseDurations(list[index - 1], list[index], opts);
      if (t < prevTiming.dissolveEnd) index -= 1;
      else break;
    }
    const line = list[index];
    const next = list[index + 1] || null;
    const timing = phaseDurations(line, next, opts);
    if (t < timing.assembleEnd) {
      return {
        index: index,
        nextIndex: next ? index + 1 : -1,
        phase: 'assemble',
        progress: clamp((t - timing.start) / Math.max(0.001, timing.assemble), 0, 1),
        time: t,
        timing: timing
      };
    }
    if (t < timing.dissolveStart) {
      return {
        index: index,
        nextIndex: next ? index + 1 : -1,
        phase: 'float',
        progress: clamp((t - timing.assembleEnd) / Math.max(0.001, timing.dissolveStart - timing.assembleEnd), 0, 1),
        time: t,
        timing: timing
      };
    }
    if (t < timing.dissolveEnd) {
      return {
        index: index,
        nextIndex: next ? index + 1 : -1,
        phase: next ? 'transform' : 'dissolve',
        progress: clamp((t - timing.dissolveStart) / Math.max(0.001, timing.dissolve), 0, 1),
        time: t,
        timing: timing
      };
    }
    return { index: index, nextIndex: next ? index + 1 : -1, phase: next ? 'idle' : 'idle', progress: 1, time: t, timing: timing };
  }

  function voxelKey(record) {
    const rest = record.rest || record;
    const rowRank = rest.row === 'zh' || record.row === 'zh' ? 0 : rest.row === 'py' || record.row === 'py' ? 1 : 2;
    return rowRank * 1000 + (Number(rest.y) || 0) * -10 + (Number(rest.x) || 0);
  }

  function mapParticles(fromVoxels, toVoxels) {
    const from = Array.isArray(fromVoxels) ? fromVoxels.slice() : [];
    const to = Array.isArray(toVoxels) ? toVoxels.slice() : [];
    const fromOrder = from.map(function (voxel, index) { return { voxel: voxel, index: index }; })
      .sort(function (a, b) { return voxelKey(a.voxel) - voxelKey(b.voxel); });
    const toOrder = to.map(function (voxel, index) { return { voxel: voxel, index: index }; })
      .sort(function (a, b) { return voxelKey(a.voxel) - voxelKey(b.voxel); });
    const forward = new Array(from.length);
    const reverse = new Array(to.length);
    for (let i = 0; i < fromOrder.length; i++) {
      if (!toOrder.length) {
        forward[fromOrder[i].index] = -1;
        continue;
      }
      const t = fromOrder.length === 1 ? 0 : i / (fromOrder.length - 1);
      const target = toOrder[Math.round(t * (toOrder.length - 1))];
      forward[fromOrder[i].index] = target.index;
    }
    for (let i = 0; i < toOrder.length; i++) {
      if (!fromOrder.length) {
        reverse[toOrder[i].index] = -1;
        continue;
      }
      const t = toOrder.length === 1 ? 0 : i / (toOrder.length - 1);
      const source = fromOrder[Math.round(t * (fromOrder.length - 1))];
      reverse[toOrder[i].index] = source.index;
    }
    return { forward: forward, reverse: reverse };
  }

  function holderOf(record) {
    const mesh = record && record.mesh;
    return mesh && mesh.parent ? mesh.parent : null;
  }

  function restInRoot(record, layoutScale) {
    const rest = record.rest || { x: 0, y: 0, z: 0 };
    const scale = layoutScale == null ? 1 : layoutScale;
    return { x: rest.x * scale, y: rest.y * scale, z: rest.z * scale };
  }

  function writeVoxel(THREE, dummy, record, rootPose, layoutScale) {
    const mesh = record.mesh;
    if (!mesh || !mesh.setMatrixAt) return;
    const holder = holderOf(record);
    const scale = layoutScale || 1;
    const localX = rootPose.x / scale - (holder ? holder.position.x : 0);
    const localY = rootPose.y / scale - (holder ? holder.position.y : 0);
    const localZ = rootPose.z / scale - (holder ? holder.position.z : 0);
    dummy.position.set(localX, localY, localZ);
    dummy.rotation.set(rootPose.rx || 0, rootPose.ry || 0, rootPose.rz || 0);
    const s = rootPose.s == null ? 1 : rootPose.s;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(record.instanceId, dummy.matrix);
    if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
    record.current = {
      x: rootPose.x,
      y: rootPose.y,
      z: rootPose.z,
      s: s,
      rx: rootPose.rx || 0,
      ry: rootPose.ry || 0,
      rz: rootPose.rz || 0
    };
  }

  function setLineVisible(entry, visible, plateOpacity) {
    if (!entry || !entry.group) return;
    entry.group.visible = !!visible;
    const plate = entry.group.userData && entry.group.userData.plate;
    if (plate && plate.material) {
      plate.material.transparent = true;
      plate.material.opacity = visible ? plateOpacity : 0;
    }
  }

  function pulseMaterials(entry, intensity) {
    if (!entry || !entry.voxels) return;
    const seen = [];
    entry.voxels.forEach(function (voxel) {
      const material = voxel.mesh && voxel.mesh.material;
      if (!material || seen.indexOf(material) >= 0) return;
      seen.push(material);
      if (material.emissiveIntensity != null) material.emissiveIntensity = intensity;
    });
  }

  function createChoreography(options) {
    const opts = options || {};
    const THREE = resolveThree(opts.THREE);
    const gsap = resolveGsap(opts.gsap);
    const glyphs = resolveGlyphs(opts.glyphs || opts.LyricGlyphs);
    const worldsApi = resolveWorlds(opts.worldsApi || opts.LyricWorlds);
    const cameraApi = resolveCamera(opts.cameraApi || opts.LyricCamera);
    if (!THREE) throw new Error('LyricChoreography.createChoreography needs Three.js from vendor/three/.');
    if (!gsap || typeof gsap.timeline !== 'function') throw new Error('LyricChoreography.createChoreography needs GSAP from vendor/gsap.min.js.');
    if (!glyphs || typeof glyphs.buildLine !== 'function') throw new Error('LyricChoreography.createChoreography needs LyricGlyphs.buildLine.');

    const windowRange = Object.assign({}, PROTOTYPE_WINDOW, opts.window || (worldsApi && worldsApi.PROTOTYPE_WINDOW) || {});
    const stage = Object.assign(
      { width: 3.15, height: 1.92 },
      (worldsApi && worldsApi.LYRIC_STAGE) || {},
      opts.lyricStage || {}
    );
    const settings = Object.assign({}, DEFAULTS, opts.defaults || {});
    const dummy = new THREE.Object3D();
    const root = new THREE.Group();
    root.name = 'lyric-choreography';

    const worlds = opts.worlds || null;
    const camera = opts.camera || null;
    const driveStage = opts.driveStage !== false;
    const parent = opts.lyricAnchor || (worlds && worlds.lyricAnchor) || opts.parent || opts.scene || null;
    if (parent && parent.add) parent.add(root);

    let lines = [];
    let entries = [];
    let timeline = null;
    let lastTime = windowRange.start;
    let lastState = { index: -1, nextIndex: -1, phase: 'idle', progress: 0, time: lastTime };

    function glyphOptions(line) {
      return Object.assign({
        THREE: THREE,
        maxWidth: Math.max(0.8, (stage.width || 3.15) * 0.96),
        backingPlate: opts.backingPlate !== false
      }, opts.glyphOptions || {}, line && line.glyphOptions);
    }

    function prepareEntry(line, index, rng) {
      const group = glyphs.buildLine(line, glyphOptions(line));
      const layout = group.userData.layout || {};
      const layoutScale = layout.scale == null ? 1 : layout.scale;
      const fittedHeight = layout.fittedHeight || ((layout.height || 1) * layoutScale);
      const heightFit = fittedHeight > stage.height * 0.96 ? (stage.height * 0.96) / fittedHeight : 1;
      group.scale.setScalar(heightFit);
      group.visible = false;
      root.add(group);

      const voxels = (group.userData.voxels || []).map(function (record, voxelIndex) {
        const rest = restInRoot(record, layoutScale * heightFit);
        const scatter = {
          x: rest.x + (rng() - 0.5) * settings.scatterRadius * 2,
          y: rest.y + (rng() - 0.35) * settings.scatterRadius * 1.35,
          z: rest.z + (rng() - 0.5) * settings.scatterDepth * 2
        };
        const particle = {
          x: scatter.x * 0.35 + (rng() - 0.5) * 0.8,
          y: scatter.y * 0.25 + (rng() - 0.2) * 0.7,
          z: scatter.z * 0.4 + (rng() - 0.5) * 0.9
        };
        return {
          record: record,
          rest: rest,
          scatter: scatter,
          particle: particle,
          stagger: voxelsDelay(voxelIndex, rng),
          current: { x: scatter.x, y: scatter.y, z: scatter.z, s: 0.001 }
        };
      });

      return {
        index: index,
        line: line,
        group: group,
        layoutScale: layoutScale * heightFit,
        voxels: voxels,
        motion: { assemble: 0, float: 0, dissolve: 0, plate: 0, glow: 0.18 }
      };
    }

    function voxelsDelay(index, rng) {
      return ((index * 17) % 97) / 97 * 0.65 + rng() * 0.35;
    }

    function clearEntries() {
      entries.forEach(function (entry) {
        if (glyphs.disposeLine) glyphs.disposeLine(entry.group);
        else if (entry.group && entry.group.parent) entry.group.parent.remove(entry.group);
      });
      entries = [];
    }

    function rebuildTimeline() {
      if (timeline && timeline.kill) timeline.kill();
      timeline = gsap.timeline({ paused: true, autoRemoveChildren: false });
      entries.forEach(function (entry, index) {
        const next = lines[index + 1] || null;
        const timing = phaseDurations(entry.line, next, {
          window: windowRange,
          assemble: settings.assemble,
          dissolve: settings.dissolve
        });
        entry.timing = timing;
        timeline.set(entry.motion, { assemble: 0, float: 0, dissolve: 0, plate: 0, glow: 0.18 }, 0);
        timeline.fromTo(entry.motion, { assemble: 0 }, {
          assemble: 1,
          duration: timing.assemble,
          ease: 'power3.out',
          immediateRender: false
        }, timing.start);
        timeline.to(entry.motion, {
          float: 1,
          plate: 1,
          glow: 0.18 + settings.floatPulse,
          duration: Math.min(0.22, timing.assemble * 0.5),
          ease: 'sine.out'
        }, timing.assembleEnd);
        timeline.to(entry.motion, {
          dissolve: 1,
          float: 0,
          plate: 0,
          glow: 0.08,
          duration: timing.dissolve,
          ease: 'power2.inOut'
        }, timing.dissolveStart);
        if (next && entries[index + 1]) {
          timeline.to(entries[index + 1].motion, {
            assemble: 1,
            duration: Math.max(0.16, timing.dissolve * 0.72),
            ease: 'power2.out'
          }, timing.nextStart);
        }
      });
      if (timeline.duration) timeline.time(0);
    }

    function setLines(nextLines) {
      clearEntries();
      const source = Array.isArray(nextLines) ? nextLines : [];
      lines = source.filter(function (line) {
        if (!line) return false;
        const start = Number(line.start);
        const end = Number(line.end);
        if (!Number.isFinite(start)) return true;
        const lineEnd = Number.isFinite(end) ? end : start;
        return lineEnd >= windowRange.start - 0.001 && start <= windowRange.end + 0.001;
      }).map(function (line) {
        return {
          zh: line.zh,
          py: line.py,
          mn: Array.isArray(line.mn) ? line.mn.map(function (pair) { return Array.isArray(pair) ? pair.slice() : pair; }) : line.mn,
          start: Number(line.start) || 0,
          end: Number(line.end) || 0
        };
      });
      const rng = createRng(settings.seed);
      entries = lines.map(function (line, index) { return prepareEntry(line, index, rng); });
      for (let i = 0; i < entries.length - 1; i++) {
        entries[i].map = mapParticles(entries[i].voxels, entries[i + 1].voxels);
        entries[i + 1].incomingMap = entries[i].map;
      }
      rebuildTimeline();
      update(lastTime);
      return lines;
    }

    function poseScatter(voxel, assemble, time) {
      const delay = voxel.stagger * settings.stagger;
      const local = clamp((assemble * (1 + settings.stagger) - delay) / Math.max(0.001, 1 - delay * 0.15), 0, 1);
      const t = smooth(local);
      return {
        x: lerp(voxel.scatter.x, voxel.rest.x, t),
        y: lerp(voxel.scatter.y, voxel.rest.y, t),
        z: lerp(voxel.scatter.z, voxel.rest.z, t),
        s: lerp(0.08, 1, t),
        rx: lerp((voxel.stagger - 0.5) * 1.4, 0, t),
        ry: lerp((0.5 - voxel.stagger) * 1.1, 0, t),
        rz: lerp((voxel.stagger - 0.5) * 0.8, 0, t)
      };
    }

    function poseFloat(voxel, time, amount) {
      const bob = Math.sin(time * 1.18 + voxel.stagger * 6.2) * settings.floatAmp * amount;
      const sway = Math.cos(time * 0.86 + voxel.stagger * 4.1) * settings.floatAmp * 0.45 * amount;
      return {
        x: voxel.rest.x + sway,
        y: voxel.rest.y + bob,
        z: voxel.rest.z + Math.sin(time * 0.7 + voxel.stagger) * settings.floatAmp * 0.25 * amount,
        s: 1,
        rx: Math.sin(time * 0.9 + voxel.stagger) * 0.04 * amount,
        ry: Math.cos(time * 0.75 + voxel.stagger) * 0.05 * amount,
        rz: 0
      };
    }

    function poseTransform(entry, voxel, voxelIndex, dissolve, time) {
      const next = entries[entry.index + 1];
      const from = poseFloat(voxel, time, 1 - dissolve);
      if (!next || !entry.map) {
        const out = voxel.particle;
        return {
          x: lerp(from.x, out.x, dissolve),
          y: lerp(from.y, out.y + dissolve * 0.35, dissolve),
          z: lerp(from.z, out.z, dissolve),
          s: lerp(1, 0.02, dissolve),
          rx: dissolve * 1.2,
          ry: dissolve * 0.8,
          rz: dissolve * 0.6
        };
      }
      const targetIndex = entry.map.forward[voxelIndex];
      const target = targetIndex >= 0 ? next.voxels[targetIndex] : null;
      const swirl = Math.sin(dissolve * Math.PI) * settings.swirl;
      const dest = target ? target.rest : voxel.particle;
      return {
        x: lerp(from.x, dest.x, dissolve) + Math.cos(voxel.stagger * 8 + time) * swirl * 0.18,
        y: lerp(from.y, dest.y, dissolve) + Math.sin(dissolve * Math.PI) * 0.12,
        z: lerp(from.z, dest.z, dissolve) + Math.sin(voxel.stagger * 7 + time * 0.5) * swirl * 0.16,
        s: target ? lerp(1, 0.92, dissolve) : lerp(1, 0.04, dissolve),
        rx: lerp(from.rx, 0, dissolve) + swirl * 0.4,
        ry: lerp(from.ry, 0, dissolve) + swirl * 0.25,
        rz: swirl * 0.2
      };
    }

    function poseIncoming(entry, voxel, voxelIndex, dissolve, time) {
      const prev = entries[entry.index - 1];
      const sourceIndex = prev && prev.map ? prev.map.reverse[voxelIndex] : -1;
      const source = sourceIndex >= 0 ? prev.voxels[sourceIndex] : null;
      const origin = source ? source.rest : voxel.scatter;
      const t = smooth(dissolve);
      return {
        x: lerp(origin.x, voxel.rest.x, t),
        y: lerp(origin.y, voxel.rest.y, t),
        z: lerp(origin.z, voxel.rest.z, t),
        s: lerp(source ? 0.9 : 0.12, 1, t),
        rx: lerp(0.4, 0, t),
        ry: lerp(-0.3, 0, t),
        rz: 0
      };
    }

    function applyEntry(entry, time, active) {
      const motion = entry.motion;
      const assemble = clamp(motion.assemble, 0, 1);
      const dissolve = clamp(motion.dissolve, 0, 1);
      const floating = clamp(motion.float, 0, 1);
      const prev = entries[entry.index - 1];
      const incoming = prev && prev.motion.dissolve > 0.001 && prev.motion.dissolve < 0.999 && dissolve < 0.001;
      const started = entry.timing && time + 1e-6 >= entry.timing.start;
      const visible = incoming || (started && dissolve < 0.999);
      setLineVisible(entry, visible, 0.18 + motion.plate * 0.28);
      pulseMaterials(entry, 0.16 + motion.glow + Math.sin(time * 2.15) * 0.05 * floating);

      entry.voxels.forEach(function (voxel, voxelIndex) {
        let pose;
        if (incoming) pose = poseIncoming(entry, voxel, voxelIndex, prev.motion.dissolve, time);
        else if (dissolve > 0) pose = poseTransform(entry, voxel, voxelIndex, dissolve, time);
        else if (assemble < 0.999) pose = poseScatter(voxel, assemble, time);
        else pose = poseFloat(voxel, time, Math.max(floating, 0.35));
        if (!visible) pose.s = 0.001;
        writeVoxel(THREE, dummy, voxel.record, pose, entry.layoutScale);
        voxel.current = pose;
      });
      entry.group.position.y = Math.sin(time * 0.92) * settings.floatAmp * 0.55 * Math.max(floating, incoming ? 0.4 : 0);
    }

    function driveWorldAndCamera(time) {
      if (!driveStage) return { worlds: null, camera: null };
      let cameraState = null;
      if (camera && typeof camera.update === 'function') cameraState = camera.update(time);
      if (worlds && typeof worlds.update === 'function') {
        const morph = worldsApi && typeof worldsApi.morphAmount === 'function' ? worldsApi.morphAmount(time) : undefined;
        worlds.update(time, morph, camera && camera.camera);
      } else if (worlds && typeof worlds.faceCamera === 'function' && camera && camera.camera) {
        worlds.faceCamera(camera.camera);
      }
      return { worlds: worlds, camera: cameraState };
    }

    function update(time) {
      const t = Number(time);
      lastTime = Number.isFinite(t) ? t : lastTime;
      if (timeline) timeline.time(Math.max(0, lastTime), false);
      const stageState = driveWorldAndCamera(lastTime);
      lastState = phaseAt(lastTime, lines, {
        window: windowRange,
        assemble: settings.assemble,
        dissolve: settings.dissolve
      });
      entries.forEach(function (entry) {
        applyEntry(entry, lastTime, lastState);
      });
      lastState.stage = stageState;
      lastState.window = windowRange;
      return lastState;
    }

    function seek(time) {
      return update(time);
    }

    function getState() {
      return lastState;
    }

    function getActiveLine() {
      if (lastState.index < 0) return null;
      return lines[lastState.index] || null;
    }

    function dispose() {
      if (timeline && timeline.kill) timeline.kill();
      timeline = null;
      clearEntries();
      if (root.parent) root.parent.remove(root);
    }

    if (opts.lines) setLines(opts.lines);
    else update(windowRange.start);

    return {
      root: root,
      get lines() { return lines; },
      get timeline() { return timeline; },
      window: windowRange,
      worlds: worlds,
      camera: camera,
      cameraApi: cameraApi,
      setLines: setLines,
      update: update,
      seek: seek,
      getState: getState,
      getActiveLine: getActiveLine,
      dispose: dispose
    };
  }

  return {
    PROTOTYPE_WINDOW: PROTOTYPE_WINDOW,
    DEFAULTS: DEFAULTS,
    resolveThree: resolveThree,
    resolveGsap: resolveGsap,
    resolveGlyphs: resolveGlyphs,
    resolveWorlds: resolveWorlds,
    resolveCamera: resolveCamera,
    phaseAt: phaseAt,
    mapParticles: mapParticles,
    createChoreography: createChoreography
  };
});
