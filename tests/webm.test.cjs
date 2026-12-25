const test = require('node:test');
const assert = require('node:assert/strict');
const { muxWebm } = require('../engine/webm.js');

test('muxWebm writes a WebM header and keeps one block per frame', () => {
  const frames = Array.from({ length: 3 }, (_, i) => ({
    data: Uint8Array.of(i + 1, 2, 3, 4),
    timestamp: i / 30,
    keyFrame: i === 0
  }));
  const bytes = muxWebm({ width: 1080, height: 1920, fps: 30, durationMs: 100, frames });
  assert.ok(bytes.length > 40);
  assert.equal(bytes[0], 0x1a);
  assert.equal(bytes[1], 0x45);
  assert.equal(bytes[2], 0xdf);
  assert.equal(bytes[3], 0xa3);
  const text = Buffer.from(bytes).toString('latin1');
  assert(text.includes('webm'));
  assert(text.includes('V_VP9'));
  let blocks = 0;
  for (let i = 0; i < bytes.length; i++) if (bytes[i] === 0xa3) blocks++;
  assert.ok(blocks >= 3);
});
