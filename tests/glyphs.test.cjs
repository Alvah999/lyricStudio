const test = require('node:test');
const assert = require('node:assert/strict');
const glyphs = require('../engine/glyphs.js');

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
  const width = Math.max(4, value.length * 8);
  return filledBitmap(width, 16, value);
}

test('semantic palette matches the studio colors', () => {
  assert.deepEqual([...glyphs.PALETTE], ['#C4A5FF', '#83D5FF', '#F7BE78', '#F5A6C9', '#A8E6B0', '#F5E58C']);
  assert.equal(glyphs.colorForGroup(0), '#C4A5FF');
  assert.equal(glyphs.colorForGroup(6), '#C4A5FF');
  assert.equal(glyphs.colorForGroup(-1), '#F5E58C');
});

test('pipe groups keep Chinese and Pinyin order', () => {
  assert.deepEqual(glyphs.splitPipeGroups('你说|我|自以为是'), ['你说', '我', '自以为是']);
  assert.deepEqual(glyphs.splitPipeGroups(' Nǐ shuō | wǒ '), ['Nǐ shuō', 'wǒ']);
});

test('parseLine preserves Mongolian group order and semantic colors', () => {
  const parsed = glyphs.parseLine({
    zh: '你说|我|自以为是',
    py: 'Nǐ shuō|wǒ|zì yǐ wéi shì',
    mn: [[0, 'Чи'], [1, 'намайг'], [2, 'өөрийгөө л зөв гэж боддог'], [0, 'гэдэг.']],
    start: 18.63,
    end: 20.84
  });
  assert.deepEqual(parsed.zh.map(g => g.text), ['你说', '我', '自以为是']);
  assert.deepEqual(parsed.py.map(g => g.color), ['#C4A5FF', '#83D5FF', '#F7BE78']);
  assert.deepEqual(parsed.mn.map(g => g.text), ['Чи', 'намайг', 'өөрийгөө л зөв гэж боддог', 'гэдэг.']);
  assert.deepEqual(parsed.mn.map(g => g.groupIndex), [0, 1, 2, 0]);
  assert.deepEqual(parsed.mn.map(g => g.color), ['#C4A5FF', '#83D5FF', '#F7BE78', '#C4A5FF']);
  assert.equal(parsed.start, 18.63);
});

test('voxelizeBitmap extrudes filled cells and culls enclosed voxels', () => {
  const grid = glyphs.voxelizeBitmap(filledBitmap(8, 8, 'block'), {
    cellPx: 4, depth: 4, voxel: 0.1, threshold: 0.3, voxelGap: 0.1, skipCache: true
  });
  assert.equal(grid.cols, 2);
  assert.equal(grid.rows, 2);
  assert.equal(grid.depth, 4);
  assert.equal(grid.voxels.length, 2 * 2 * 4);
  const hollow = glyphs.voxelizeBitmap(filledBitmap(12, 12, 'hollow'), {
    cellPx: 4, depth: 3, voxel: 0.1, threshold: 0.3, skipCache: true
  });
  assert.equal(hollow.cols, 3);
  assert.equal(hollow.rows, 3);
  assert.ok(hollow.voxels.length < 3 * 3 * 3);
  assert.ok(hollow.voxels.every(v => v.z === 0 || v.z === 2 || v.col === 0 || v.col === 2 || v.row === 0 || v.row === 2));
});

test('layoutLine stacks Chinese, Pinyin, then Mongolian and keeps group order', () => {
  const layout = glyphs.layoutLine({
    zh: '你说|我|自以为是',
    py: 'Nǐ shuō|wǒ|zì yǐ wéi shì',
    mn: [[0, 'Чи'], [1, 'намайг'], [2, 'өөрийгөө л зөв гэж боддог'], [0, 'гэдэг.']]
  }, {
    rasterizeText: mockRasterize,
    maxWidth: 100
  });
  assert.deepEqual(layout.rows.zh.items.map(i => i.text), ['你说', '我', '自以为是']);
  assert.deepEqual(layout.rows.py.items.map(i => i.text), ['Nǐ shuō', 'wǒ', 'zì yǐ wéi shì']);
  assert.deepEqual(layout.rows.mn.items.map(i => i.text), ['Чи', 'намайг', 'өөрийгөө л зөв гэж боддог', 'гэдэг.']);
  assert.ok(layout.rows.zh.items[0].y > layout.rows.py.items[0].y);
  assert.ok(layout.rows.py.items[0].y > layout.rows.mn.items[0].y);
  assert.ok(layout.rows.zh.items[0].x < layout.rows.zh.items[1].x);
  assert.ok(layout.rows.zh.items[1].x < layout.rows.zh.items[2].x);
  assert.ok(layout.rows.mn.items[0].x < layout.rows.mn.items[3].x);
  assert.equal(layout.rows.zh.items[0].color, '#C4A5FF');
  assert.equal(layout.rows.mn.items[3].color, '#C4A5FF');
  assert.ok(layout.rows.zh.height > layout.rows.py.height);
});

test('layoutLine scales a wide line into maxWidth', () => {
  const layout = glyphs.layoutLine({
    zh: '任凭|无用的|勇敢|将我淹没',
    py: 'Rènpíng|wúyòng de|yǒnggǎn|jiāng wǒ yānmò',
    mn: [[1, 'Үр дүнгүй'], [2, 'эр зоригтоо'], [3, 'живэхийг'], [0, 'өөртөө зөвшөөрнө.']]
  }, { rasterizeText: mockRasterize, maxWidth: 1.2 });
  assert.ok(layout.width > 1.2);
  assert.ok(layout.scale < 1);
  assert.ok(Math.abs(layout.fittedWidth - 1.2) < 1e-9);
});

test('buildLine requires Three.js and records rest poses for later choreography', () => {
  assert.throws(() => glyphs.buildLine({ zh: '雪', py: 'xuě', mn: [[0, 'цас']] }, {
    rasterizeText: mockRasterize,
    THREE: null
  }), /Three\.js/);

  class Obj {
    constructor() { this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; this.rotation = { set() {} }; this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; }, setScalar(v) { this.x = this.y = this.z = v; } }; this.children = []; this.userData = {}; this.name = ''; }
    add(child) { this.children.push(child); child.parent = this; }
    updateMatrix() { this.matrix = { copy() {} }; }
    traverse(fn) { fn(this); this.children.forEach(c => c.traverse(fn)); }
  }
  const THREE = {
    Group: Obj,
    Object3D: Obj,
    Mesh: class extends Obj {},
    BoxGeometry: class { dispose() {} },
    PlaneGeometry: class { dispose() {} },
    MeshStandardMaterial: class { constructor(p) { Object.assign(this, p); } dispose() {} },
    MeshBasicMaterial: class { constructor(p) { Object.assign(this, p); } dispose() {} },
    InstancedMesh: class extends Obj {
      constructor(geo, mat, count) { super(); this.geometry = geo; this.material = mat; this.count = count; this.instanceMatrix = { needsUpdate: false }; this.matrices = []; }
      setMatrixAt(i, m) { this.matrices[i] = m; }
    },
    DoubleSide: 2
  };
  const group = glyphs.buildLine({
    zh: '你说|我',
    py: 'Nǐ shuō|wǒ',
    mn: [[1, 'намайг'], [0, 'Чи']]
  }, { THREE, rasterizeText: mockRasterize, maxWidth: 100 });
  assert.equal(group.name, 'lyric-glyphs');
  assert.ok(group.userData.voxels.length > 0);
  assert.deepEqual(group.userData.line.mn.map(g => g.text), ['намайг', 'Чи']);
  assert.equal(group.userData.voxels[0].rest.x !== undefined, true);
  glyphs.disposeLine(group);
});
