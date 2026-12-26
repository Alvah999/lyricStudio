function gsapEase(name, fallback) {
  try {
    if (window.gsap && typeof window.gsap.parseEase === 'function') return window.gsap.parseEase(name);
  } catch {}
  return fallback;
}

const easeOut = (t) => gsapEase('power3.out', (x) => 1 - Math.pow(1 - x, 3))(t);
const easeIn = (t) => gsapEase('power2.in', (x) => x * x)(t);

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function linePhase(line, time) {
  const span = Math.max(0.2, line.end - line.start);
  const assembleDur = Math.min(0.42, Math.max(0.22, span * 0.28));
  const dissolveDur = Math.min(0.36, Math.max(0.2, span * 0.24));
  const assemble = clamp01((time - line.start) / assembleDur);
  const dissolve = clamp01((time - (line.end - dissolveDur)) / (dissolveDur + 0.16));
  return { assemble, dissolve, assembleDur, dissolveDur };
}

export function poseVoxel(voxel, phase, time, index) {
  const localAssemble = clamp01((phase.assemble - voxel.delay) / Math.max(0.001, 1 - voxel.delay));
  const appear = easeOut(localAssemble);
  const leave = easeIn(phase.dissolve);
  const floatY = Math.sin(time * 1.55 + index * 0.13) * 0.035 * appear * (1 - leave);
  const floatX = Math.cos(time * 1.1 + index * 0.07) * 0.012 * appear * (1 - leave);
  const scatter = 1 - appear + leave;
  const burst = leave * leave;
  return {
    x: voxel.x + voxel.scatter[0] * scatter + floatX + voxel.scatter[0] * burst * 0.35,
    y: voxel.y + voxel.scatter[1] * scatter + floatY + leave * 0.8,
    z: voxel.z + voxel.scatter[2] * scatter + burst * 1.4,
    rx: voxel.spin * scatter,
    ry: voxel.spin * 0.6 * scatter + time * 0.15 * leave,
    rz: voxel.spin * 0.3 * scatter,
    scale: Math.max(0.001, appear * (1 - leave * 0.92)),
    glow: 0.82 + appear * 0.28 + Math.sin(time * 3 + index) * 0.04,
  };
}

export function activeLyricIndex(lines, time) {
  let index = lines.findIndex((line) => time >= line.start && time < line.end);
  if (index < 0 && lines.length && time >= lines[lines.length - 1].end) index = lines.length - 1;
  if (index < 0 && lines.length && time < lines[0].start) return -1;
  return index;
}

export function transitionMix(lines, time) {
  const current = activeLyricIndex(lines, time);
  let previous = -1;
  if (current > 0) {
    const prev = lines[current - 1];
    if (time < prev.end + 0.16) previous = current - 1;
  } else if (current < 0 && lines.length) {
    const last = lines.length - 1;
    if (time >= lines[last].end && time < lines[last].end + 0.2) previous = last;
  }
  return {
    current,
    previous,
    currentPhase: current >= 0 ? linePhase(lines[current], time) : null,
    previousPhase: previous >= 0 ? linePhase(lines[previous], time) : null,
  };
}
