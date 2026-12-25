const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const cinematic = require('../engine/cinematic.js');

test('cinematic engine exposes mount, render, resize, and dispose', () => {
  assert.equal(cinematic.PROTOTYPE_WINDOW.start, 18.63);
  assert.equal(cinematic.PROTOTYPE_WINDOW.end, 33.63);
  assert.equal(cinematic.EXPORT_SIZE.width, 1080);
  assert.equal(cinematic.EXPORT_SIZE.height, 1920);
  for (const name of ['mount', 'render', 'resize', 'copyFrame', 'warmup', 'dispose', 'getCanvas', 'isMounted', 'ready']) {
    assert.equal(typeof cinematic[name], 'function');
  }
  assert.equal(cinematic.PREVIEW_SIZE.width, 540);
  assert.equal(cinematic.PREVIEW_SIZE.height, 960);
  assert.equal(cinematic.isMounted(), false);
  assert.equal(cinematic.getCanvas(), null);
});

test('studio markup keeps the 2D canvas and adds a cinematic WebGL canvas', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const css = fs.readFileSync('style.css', 'utf8');
  const app = fs.readFileSync('app.js', 'utf8');
  assert(html.includes('id="preview"'));
  assert(html.includes('id="preview3d"'));
  assert(html.includes('data-theme="cinematic"'));
  assert(html.includes('Cinematic 3D'));
  assert(css.includes('.theme-cinematic'));
  assert(app.includes("bg==='cinematic'") || app.includes('bg===\'cinematic\'') || app.includes("cinematicActive"));
  assert(app.includes('LyricCinematic'));
  assert(app.includes('captureStream(30)'));
  assert(app.includes('copyFrame'));
  assert(app.includes('encodeCinematicClip'));
  assert(app.includes('recordedExt'));
  assert(!app.includes("['video/mp4','mp4']"));
  assert(app.includes('18.63'));
  assert(app.includes('33.63'));
});
