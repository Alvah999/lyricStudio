const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function load(file) {
  const context = {console, module: {exports: {}}, globalThis: {}};
  context.globalThis = context;
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context);
  return context.module.exports;
}

test('worlds, camera, and postfx modules expose the cinematic public APIs', () => {
  const worlds = load('engine/worlds.js');
  const camera = load('engine/camera.js');
  const fx = load('engine/postfx.js');
  assert.equal(typeof worlds.createWorlds, 'function');
  assert.equal(typeof worlds.morphAmount, 'function');
  assert.equal(worlds.VORTEX_CUE, 27.96);
  assert.equal(worlds.PROTOTYPE_WINDOW.start, 18.63);
  assert.equal(worlds.PROTOTYPE_WINDOW.end, 33.63);
  assert.equal(typeof camera.createCameraJourney, 'function');
  assert.equal(typeof camera.SAFE_AREA.top, 'number');
  assert.equal(typeof fx.createPostFx, 'function');
  assert.equal(fx.MOTION_BLUR_SHADER.name, 'LyricMotionBlur');
});

test('world morph stays on the shrine until the vortex cue and completes after it', () => {
  const worlds = load('engine/worlds.js');
  assert.equal(worlds.morphAmount(18.63), 0);
  assert.equal(worlds.morphAmount(23.18), 0);
  assert.ok(worlds.morphAmount(27.96) > 0.3 && worlds.morphAmount(27.96) < 0.7);
  assert.equal(worlds.morphAmount(29.85), 1);
  assert.equal(worlds.morphAmount(33.63), 1);
});
