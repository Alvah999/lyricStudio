const test = require('node:test');
const assert = require('node:assert/strict');
const choreography = require('../engine/choreography.js');
const glyphs = require('../engine/glyphs.js');
const worlds = require('../engine/worlds.js');
const gsap = require('../vendor/gsap.min.js');

function filledBitmap(width, height, text) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 255;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }
  return { width, height, data, text: text || '', empty: false, font: 'mock', size: 16, weight: '600' };
}

function mockRasterize(text) {
  const value = String(text || '');
  return filledBitmap(Math.max(4, value.length * 8), 16, value);
}

function mockThree() {
  class Vec {
    constructor(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    setScalar(v) { this.x = this.y = this.z = v; return this; }
  }
  class Obj {
    constructor() {
      this.position = new Vec();
      this.rotation = new Vec();
      this.scale = new Vec(1, 1, 1);
      this.children = [];
      this.userData = {};
      this.name = '';
      this.visible = true;
      this.parent = null;
      this.matrix = { copy() { return this; } };
    }
    add(child) { this.children.push(child); child.parent = this; }
    remove(child) { this.children = this.children.filter(c => c !== child); if (child) child.parent = null; }
    updateMatrix() { this.matrix = { x: this.position.x, y: this.position.y, z: this.position.z, sx: this.scale.x }; }
    traverse(fn) { fn(this); this.children.forEach(c => c.traverse(fn)); }
  }
  return {
    Group: Obj,
    Object3D: Obj,
    Mesh: class extends Obj {},
    BoxGeometry: class { dispose() {} },
    PlaneGeometry: class { dispose() {} },
    MeshStandardMaterial: class { constructor(p) { Object.assign(this, p); } dispose() {} },
    MeshBasicMaterial: class { constructor(p) { Object.assign(this, p); this.opacity = p && p.opacity != null ? p.opacity : 1; } dispose() {} },
    InstancedMesh: class extends Obj {
      constructor(geo, mat, count) {
        super();
        this.geometry = geo;
        this.material = mat;
        this.count = count;
        this.instanceMatrix = { needsUpdate: false };
        this.matrices = [];
      }
      setMatrixAt(i, m) { this.matrices[i] = m; }
    },
    DoubleSide: 2
  };
}

const protoLines = [
  { zh: '你说|我|自以为是', py: 'Nǐ shuō|wǒ|zì yǐ wéi shì', mn: [[0, 'Чи'], [1, 'намайг']], start: 18.63, end: 20.84 },
  { zh: '可怜|像|扑火|飞蛾', py: 'Kělián|xiàng|pū huǒ|fēi\'é', mn: [[2, 'Гал'], [0, 'өрөвдөлтэй']], start: 20.84, end: 23.18 },
  { zh: '这漩涡|深|不见底', py: 'Zhè xuánwō|shēn|bú jiàn dǐ', mn: [[0, 'Энэ']], start: 27.96, end: 30.33 }
];

test('choreography exposes the cinematic public API and prototype window', () => {
  assert.equal(choreography.PROTOTYPE_WINDOW.start, 18.63);
  assert.equal(choreography.PROTOTYPE_WINDOW.end, 33.63);
  assert.equal(worlds.PROTOTYPE_WINDOW.start, 18.63);
  assert.equal(typeof choreography.createChoreography, 'function');
  assert.equal(typeof choreography.phaseAt, 'function');
  assert.equal(typeof choreography.mapParticles, 'function');
  assert.equal(typeof choreography.resolveGsap, 'function');
});

test('phaseAt follows LRC timestamps through assemble, float, and transform', () => {
  const idle = choreography.phaseAt(18.0, protoLines);
  assert.equal(idle.phase, 'idle');
  const assemble = choreography.phaseAt(18.63, protoLines);
  assert.equal(assemble.phase, 'assemble');
  assert.equal(assemble.index, 0);
  const assembled = choreography.phaseAt(18.86, protoLines);
  assert.equal(assembled.phase, 'float');
  assert.equal(assembled.index, 0);
  const floated = choreography.phaseAt(19.6, protoLines);
  assert.equal(floated.phase, 'float');
  assert.equal(floated.index, 0);
  const stillHeld = choreography.phaseAt(20.82, protoLines);
  assert.equal(stillHeld.index, 0);
  assert.equal(stillHeld.phase, 'float');
  const transform = choreography.phaseAt(20.84, protoLines);
  assert.equal(transform.index, 0);
  assert.equal(transform.phase, 'transform');
  const second = choreography.phaseAt(21.6, protoLines);
  assert.equal(second.index, 1);
  assert.equal(second.phase, 'float');
});

test('each lyric stays assembled for most of its LRC window', () => {
  protoLines.forEach((line, index) => {
    const next = protoLines[index + 1] || null;
    const span = line.end - line.start;
    const holdAt = line.start + span * 0.78;
    const held = choreography.phaseAt(holdAt, protoLines);
    assert.equal(held.index, index);
    assert.equal(held.phase, 'float');
    assert.ok(held.timing.assemble <= Math.min(choreography.DEFAULTS.assemble, span * 0.16) + 1e-9);
    assert.ok(held.timing.dissolveStart >= line.end - 1e-9);
    assert.ok(holdAt < held.timing.dissolveStart);
    const beforeScatter = choreography.phaseAt(line.end - 0.01, protoLines);
    assert.equal(beforeScatter.index, index);
    assert.equal(beforeScatter.phase, 'float');
    if (next) {
      const scatter = choreography.phaseAt(line.end, protoLines);
      assert.equal(scatter.index, index);
      assert.equal(scatter.phase, 'transform');
    }
  });
});

test('mapParticles links outgoing voxels onto the next sentence', () => {
  const from = [
    { rest: { x: -1, y: 1, z: 0 }, row: 'zh' },
    { rest: { x: 0, y: 1, z: 0 }, row: 'zh' },
    { rest: { x: 1, y: 0.2, z: 0 }, row: 'py' }
  ];
  const to = [
    { rest: { x: -0.4, y: 0.8, z: 0 }, row: 'zh' },
    { rest: { x: 0.5, y: 0.1, z: 0 }, row: 'mn' }
  ];
  const mapped = choreography.mapParticles(from, to);
  assert.equal(mapped.forward.length, 3);
  assert.equal(mapped.reverse.length, 2);
  mapped.forward.forEach(index => assert.ok(index === 0 || index === 1));
  mapped.reverse.forEach(index => assert.ok(index >= 0 && index < 3));
});

test('createChoreography builds glyph rests, seeks GSAP time, and reforms the next line', () => {
  const THREE = mockThree();
  const parent = new THREE.Group();
  const engine = choreography.createChoreography({
    THREE,
    gsap,
    glyphs: Object.assign({}, glyphs, {
      buildLine(line, options) {
        return glyphs.buildLine(line, Object.assign({ rasterizeText: mockRasterize, maxWidth: 100 }, options));
      }
    }),
    lyricAnchor: parent,
    worldsApi: worlds,
    driveStage: false,
    lines: protoLines
  });

  assert.equal(engine.root.parent, parent);
  assert.equal(engine.lines.length, 3);
  assert.ok(engine.timeline);

  const firstGroup = engine.root.children[0];
  assert.ok(firstGroup.userData.voxels.length > 0);
  assert.equal(typeof firstGroup.userData.voxels[0].rest.x, 'number');

  engine.update(18.63);
  const assembledStart = firstGroup.userData.voxels[0].current;
  assert.ok(assembledStart);
  const scatterDist = Math.hypot(
    assembledStart.x - firstGroup.userData.voxels[0].rest.x * (firstGroup.userData.layout.scale || 1),
    assembledStart.y - firstGroup.userData.voxels[0].rest.y * (firstGroup.userData.layout.scale || 1)
  );

  engine.update(19.55);
  assert.equal(engine.getState().phase, 'float');
  const floated = firstGroup.userData.voxels[0].current;
  const rest = firstGroup.userData.voxels[0].rest;
  const scale = firstGroup.userData.layout.scale || 1;
  const floatDist = Math.hypot(floated.x - rest.x * scale, floated.y - rest.y * scale);
  assert.ok(floatDist < 0.2);
  assert.ok(scatterDist > floatDist);

  engine.update(20.82);
  assert.equal(engine.getState().phase, 'float');
  const heldLate = firstGroup.userData.voxels[0].current;
  const heldDist = Math.hypot(heldLate.x - rest.x * scale, heldLate.y - rest.y * scale);
  assert.ok(heldDist < 0.2);

  engine.update(20.84);
  const state = engine.getState();
  assert.ok(state.phase === 'transform' || state.phase === 'dissolve' || state.index === 1);
  const outgoing = firstGroup.userData.voxels[0].current;
  assert.ok(outgoing);

  engine.seek(19.55);
  const again = firstGroup.userData.voxels[0].current;
  assert.ok(Math.abs(again.x - floated.x) < 1e-6);
  assert.ok(Math.abs(again.y - floated.y) < 1e-6);

  engine.dispose();
  if (gsap.ticker && gsap.ticker.sleep) gsap.ticker.sleep();
});
