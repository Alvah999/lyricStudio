'use strict';
/**
 * Voxel lyric glyphs for the cinematic 3D engine.
 * Public API is attached to globalThis.LyricGlyphs:
 *   PALETTE, FONTS, DEFAULTS,
 *   colorForGroup, splitPipeGroups, parseLine, resolveThree,
 *   rasterizeText, voxelizeBitmap, layoutLine, buildLine, disposeLine,
 *   ensureFonts, clearCache
 * Three.js is resolved from options.THREE or global THREE (vendor/three/).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.LyricGlyphs = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PALETTE = Object.freeze(['#C4A5FF', '#83D5FF', '#F7BE78', '#F5A6C9', '#A8E6B0', '#F5E58C']);
  const FONTS = Object.freeze({
    zh: '"Noto Sans SC","Noto Sans CJK SC","WenQuanYi Micro Hei","PingFang SC","Microsoft YaHei",sans-serif',
    py: '"Noto Sans","Noto Sans SC",Arial,sans-serif',
    mn: '"Noto Sans","Noto Sans SC",Arial,sans-serif'
  });
  const DEFAULTS = Object.freeze({
    maxWidth: 8.4,
    voxelGap: 0.12,
    zh: Object.freeze({ size: 96, weight: '600', cellPx: 4, voxel: 0.078, depth: 4, groupGap: 0.16, threshold: 0.34 }),
    py: Object.freeze({ size: 52, weight: '500', cellPx: 3, voxel: 0.046, depth: 3, groupGap: 0.2, threshold: 0.32 }),
    mn: Object.freeze({ size: 46, weight: '500', cellPx: 3, voxel: 0.044, depth: 3, groupGap: 0.18, threshold: 0.32 }),
    rowGap: 0.28,
    platePad: 0.38,
    plateColor: '#121018',
    plateOpacity: 0.42
  });

  const rasterCache = new Map();
  const voxelCache = new Map();

  function wrapIndex(index) {
    const n = PALETTE.length;
    return ((Number(index) % n) + n) % n;
  }

  function colorForGroup(index) {
    return PALETTE[wrapIndex(index)];
  }

  function splitPipeGroups(text) {
    return String(text == null ? '' : text).split('|').map(function (part) { return part.trim(); });
  }

  function parseLine(line) {
    const src = line || {};
    const zhParts = splitPipeGroups(src.zh);
    const pyParts = splitPipeGroups(src.py);
    const zh = zhParts.map(function (text, index) {
      return { row: 'zh', order: index, groupIndex: index, text: text, color: colorForGroup(index) };
    });
    const py = pyParts.map(function (text, index) {
      return { row: 'py', order: index, groupIndex: index, text: text, color: colorForGroup(index) };
    });
    const mnSrc = Array.isArray(src.mn) ? src.mn : [];
    const mn = mnSrc.map(function (entry, order) {
      const pair = Array.isArray(entry) ? entry : [order, entry];
      const groupIndex = wrapIndex(pair[0]);
      return { row: 'mn', order: order, groupIndex: groupIndex, text: String(pair[1] == null ? '' : pair[1]), color: colorForGroup(groupIndex) };
    });
    return {
      zh: zh,
      py: py,
      mn: mn,
      start: Number(src.start) || 0,
      end: Number(src.end) || 0
    };
  }

  function resolveThree(explicit) {
    if (explicit) return explicit;
    if (typeof THREE !== 'undefined') return THREE;
    if (typeof globalThis !== 'undefined' && globalThis.THREE) return globalThis.THREE;
    return null;
  }

  function defaultCanvasFactory(width, height) {
    if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(width, height);
    if (typeof document !== 'undefined' && document.createElement) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      return canvas;
    }
    throw new Error('Glyph rasterize needs a browser canvas.');
  }

  function cacheKey(parts) {
    return parts.join('\u0001');
  }

  function readAlpha(data, width, x, y) {
    return data[(y * width + x) * 4 + 3];
  }

  function trimBitmap(bitmap, pad) {
    const width = bitmap.width;
    const height = bitmap.height;
    const data = bitmap.data;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (readAlpha(data, width, x, y) > 12) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) {
      return { width: 1, height: 1, data: new Uint8ClampedArray(4), empty: true };
    }
    const inset = Math.max(0, pad | 0);
    minX = Math.max(0, minX - inset);
    minY = Math.max(0, minY - inset);
    maxX = Math.min(width - 1, maxX + inset);
    maxY = Math.min(height - 1, maxY + inset);
    const tw = maxX - minX + 1;
    const th = maxY - minY + 1;
    const out = new Uint8ClampedArray(tw * th * 4);
    for (let y = 0; y < th; y++) {
      const src = ((minY + y) * width + minX) * 4;
      out.set(data.subarray(src, src + tw * 4), y * tw * 4);
    }
    return { width: tw, height: th, data: out, empty: false };
  }

  function rasterizeText(text, options) {
    const opts = options || {};
    const value = String(text == null ? '' : text);
    const font = opts.font || FONTS.zh;
    const size = Math.max(8, Number(opts.size) || 64);
    const weight = opts.weight || '600';
    const pad = opts.padding == null ? 10 : Number(opts.padding);
    const key = cacheKey([value, font, size, weight, pad]);
    if (!opts.canvasFactory && rasterCache.has(key)) return rasterCache.get(key);

    const factory = opts.canvasFactory || defaultCanvasFactory;
    const probe = factory(8, 8);
    const probeCtx = probe.getContext('2d', { willReadFrequently: true });
    probeCtx.font = weight + ' ' + size + 'px ' + font;
    const metrics = probeCtx.measureText(value || ' ');
    const ascent = Math.ceil(metrics.actualBoundingBoxAscent || size * 0.8);
    const descent = Math.ceil(metrics.actualBoundingBoxDescent || size * 0.24);
    const textWidth = Math.ceil(metrics.width || size * 0.5);
    const width = Math.max(2, textWidth + pad * 2);
    const height = Math.max(2, ascent + descent + pad * 2);
    const canvas = factory(width, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, width, height);
    ctx.font = weight + ' ' + size + 'px ' + font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, pad, pad + ascent);
    const image = ctx.getImageData(0, 0, width, height);
    const trimmed = trimBitmap({ width: width, height: height, data: image.data }, 1);
    const bitmap = {
      text: value,
      font: font,
      size: size,
      weight: weight,
      width: trimmed.width,
      height: trimmed.height,
      data: trimmed.data,
      empty: trimmed.empty || !value.trim()
    };
    if (!opts.canvasFactory) rasterCache.set(key, bitmap);
    return bitmap;
  }

  function cellCoverage(bitmap, x0, y0, x1, y1) {
    let filled = 0;
    let total = 0;
    const width = bitmap.width;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        total++;
        if (readAlpha(bitmap.data, width, x, y) >= 96) filled++;
      }
    }
    return total ? filled / total : 0;
  }

  function voxelizeBitmap(bitmap, options) {
    const opts = options || {};
    const cellPx = Math.max(1, Number(opts.cellPx) || 4);
    const depth = Math.max(1, Number(opts.depth) || 3);
    const threshold = opts.threshold == null ? 0.34 : Number(opts.threshold);
    const voxel = Number(opts.voxel) || 0.07;
    const gap = opts.voxelGap == null ? DEFAULTS.voxelGap : Number(opts.voxelGap);
    const textKey = bitmap.text != null ? cacheKey(['vox', bitmap.text, bitmap.font || '', bitmap.size || '', bitmap.weight || '', cellPx, depth, threshold, voxel, gap]) : '';
    if (!opts.skipCache && textKey && voxelCache.has(textKey)) return voxelCache.get(textKey);

    const cols = Math.max(1, Math.ceil(bitmap.width / cellPx));
    const rows = Math.max(1, Math.ceil(bitmap.height / cellPx));
    const solid = [];
    for (let row = 0; row < rows; row++) {
      solid[row] = [];
      for (let col = 0; col < cols; col++) {
        const x0 = col * cellPx;
        const y0 = row * cellPx;
        const x1 = Math.min(bitmap.width, x0 + cellPx);
        const y1 = Math.min(bitmap.height, y0 + cellPx);
        solid[row][col] = !bitmap.empty && cellCoverage(bitmap, x0, y0, x1, y1) >= threshold;
      }
    }

    const occupied = function (col, row, z) {
      return z >= 0 && z < depth && row >= 0 && row < rows && col >= 0 && col < cols && solid[row][col];
    };
    const voxels = [];
    const step = voxel;
    const cube = voxel * (1 - gap);
    const originX = -((cols - 1) * step) / 2;
    const originY = ((rows - 1) * step) / 2;
    const originZ = -((depth - 1) * step) / 2;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (!solid[row][col]) continue;
        for (let z = 0; z < depth; z++) {
          const surface = !occupied(col - 1, row, z) || !occupied(col + 1, row, z) || !occupied(col, row - 1, z) || !occupied(col, row + 1, z) || !occupied(col, row, z - 1) || !occupied(col, row, z + 1);
          if (!surface) continue;
          voxels.push({
            col: col,
            row: row,
            z: z,
            x: originX + col * step,
            y: originY - row * step,
            zWorld: originZ + z * step
          });
        }
      }
    }
    const grid = {
      cols: cols,
      rows: rows,
      depth: depth,
      cellPx: cellPx,
      voxel: voxel,
      cube: cube,
      width: Math.max(step, cols * step),
      height: Math.max(step, rows * step),
      depthWorld: Math.max(step, depth * step),
      voxels: voxels,
      solid: solid
    };
    if (!opts.skipCache && textKey) voxelCache.set(textKey, grid);
    return grid;
  }

  function rowSpec(name, options) {
    const base = DEFAULTS[name];
    const over = (options && options[name]) || {};
    return {
      size: over.size == null ? base.size : over.size,
      weight: over.weight || base.weight,
      cellPx: over.cellPx == null ? base.cellPx : over.cellPx,
      voxel: over.voxel == null ? base.voxel : over.voxel,
      depth: over.depth == null ? base.depth : over.depth,
      groupGap: over.groupGap == null ? base.groupGap : over.groupGap,
      threshold: over.threshold == null ? base.threshold : over.threshold,
      font: over.font || (options && options.fonts && options.fonts[name]) || FONTS[name],
      voxelGap: options && options.voxelGap != null ? options.voxelGap : DEFAULTS.voxelGap
    };
  }

  function layoutRow(groups, spec, rasterize, voxelize) {
    const items = [];
    let cursor = 0;
    let height = spec.voxel;
    let depth = spec.depth * spec.voxel;
    groups.forEach(function (group, i) {
      const bitmap = rasterize(group.text, { font: spec.font, size: spec.size, weight: spec.weight });
      const grid = voxelize(bitmap, spec);
      const item = {
        row: group.row,
        order: group.order,
        groupIndex: group.groupIndex,
        text: group.text,
        color: group.color,
        bitmap: bitmap,
        grid: grid,
        width: grid.width,
        height: grid.height,
        depth: grid.depthWorld,
        x: cursor + grid.width / 2,
        y: 0
      };
      items.push(item);
      cursor += grid.width + (i === groups.length - 1 ? 0 : spec.groupGap);
      if (grid.height > height) height = grid.height;
      if (grid.depthWorld > depth) depth = grid.depthWorld;
    });
    const width = items.length ? cursor : 0;
    const shift = width / 2;
    items.forEach(function (item) { item.x -= shift; });
    return { items: items, width: width, height: height, depth: depth };
  }

  function layoutLine(line, options) {
    const opts = options || {};
    const parsed = parseLine(line);
    const rasterize = opts.rasterizeText || rasterizeText;
    const voxelize = opts.voxelizeBitmap || voxelizeBitmap;
    const zh = layoutRow(parsed.zh, rowSpec('zh', opts), rasterize, voxelize);
    const py = layoutRow(parsed.py, rowSpec('py', opts), rasterize, voxelize);
    const mn = layoutRow(parsed.mn, rowSpec('mn', opts), rasterize, voxelize);
    const rowGap = opts.rowGap == null ? DEFAULTS.rowGap : Number(opts.rowGap);
    const contentHeight = zh.height + py.height + mn.height + rowGap * 2;
    const zhY = contentHeight / 2 - zh.height / 2;
    const pyY = zhY - zh.height / 2 - rowGap - py.height / 2;
    const mnY = pyY - py.height / 2 - rowGap - mn.height / 2;
    zh.items.forEach(function (item) { item.y = zhY; });
    py.items.forEach(function (item) { item.y = pyY; });
    mn.items.forEach(function (item) { item.y = mnY; });
    const width = Math.max(zh.width, py.width, mn.width, 0.001);
    const depth = Math.max(zh.depth, py.depth, mn.depth);
    const maxWidth = opts.maxWidth == null ? DEFAULTS.maxWidth : Number(opts.maxWidth);
    const scale = width > maxWidth ? maxWidth / width : 1;
    return {
      line: parsed,
      rows: { zh: zh, py: py, mn: mn },
      width: width,
      height: contentHeight,
      depth: depth,
      scale: scale,
      fittedWidth: width * scale,
      fittedHeight: contentHeight * scale,
      maxWidth: maxWidth
    };
  }

  function makeMaterial(THREE, color, extras) {
    const params = Object.assign({
      color: color,
      roughness: 0.38,
      metalness: 0.08,
      emissive: color,
      emissiveIntensity: 0.18
    }, extras || {});
    if (THREE.MeshStandardMaterial) return new THREE.MeshStandardMaterial(params);
    return new THREE.MeshBasicMaterial({ color: color });
  }

  function addInstancedGlyph(THREE, parent, item, voxelRecords) {
    const grid = item.grid;
    const count = grid.voxels.length;
    const geometry = new THREE.BoxGeometry(grid.cube, grid.cube, grid.cube);
    const material = makeMaterial(THREE, item.color);
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.count = count;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.name = item.row + ':' + item.order + ':' + item.text;
    const dummy = new THREE.Object3D();
    const rest = [];
    for (let i = 0; i < count; i++) {
      const v = grid.voxels[i];
      dummy.position.set(v.x, v.y, v.zWorld);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const record = {
        mesh: mesh,
        instanceId: i,
        row: item.row,
        order: item.order,
        groupIndex: item.groupIndex,
        text: item.text,
        color: item.color,
        rest: { x: item.x + v.x, y: item.y + v.y, z: v.zWorld }
      };
      rest.push(record);
      voxelRecords.push(record);
    }
    if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
    const holder = new THREE.Group();
    holder.position.set(item.x, item.y, 0);
    holder.add(mesh);
    holder.userData.glyph = item;
    holder.userData.rest = rest;
    parent.add(holder);
    return holder;
  }

  function buildLine(line, options) {
    const opts = options || {};
    const THREE = resolveThree(opts.THREE);
    if (!THREE) throw new Error('LyricGlyphs.buildLine needs Three.js from vendor/three/.');
    const layout = opts.layout || layoutLine(line, opts);
    const group = new THREE.Group();
    group.name = 'lyric-glyphs';
    const voxels = [];
    const rows = new THREE.Group();
    rows.name = 'lyric-rows';
    ['zh', 'py', 'mn'].forEach(function (name) {
      const rowGroup = new THREE.Group();
      rowGroup.name = 'lyric-row-' + name;
      layout.rows[name].items.forEach(function (item) {
        if (!item.grid.voxels.length) return;
        addInstancedGlyph(THREE, rowGroup, item, voxels);
      });
      rows.add(rowGroup);
    });
    rows.scale.setScalar(layout.scale);
    group.add(rows);

    if (opts.backingPlate !== false) {
      const pad = opts.platePad == null ? DEFAULTS.platePad : Number(opts.platePad);
      const plateW = layout.fittedWidth + pad * 2;
      const plateH = layout.fittedHeight + pad * 2;
      const plateGeo = new THREE.PlaneGeometry(plateW, plateH);
      const plateMat = THREE.MeshBasicMaterial
        ? new THREE.MeshBasicMaterial({
          color: opts.plateColor || DEFAULTS.plateColor,
          transparent: true,
          opacity: opts.plateOpacity == null ? DEFAULTS.plateOpacity : Number(opts.plateOpacity),
          depthWrite: false,
          side: THREE.DoubleSide || 2
        })
        : makeMaterial(THREE, opts.plateColor || DEFAULTS.plateColor);
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.name = 'lyric-backing-plate';
      plate.position.z = -layout.depth * layout.scale * 0.5 - 0.04;
      group.add(plate);
      group.userData.plate = plate;
    }

    group.userData.layout = layout;
    group.userData.voxels = voxels;
    group.userData.rows = rows;
    group.userData.line = layout.line;
    return group;
  }

  function disposeLine(object) {
    if (!object) return;
    object.traverse(function (node) {
      if (node.geometry && node.geometry.dispose) node.geometry.dispose();
      const material = node.material;
      if (Array.isArray(material)) material.forEach(function (m) { if (m && m.dispose) m.dispose(); });
      else if (material && material.dispose) material.dispose();
    });
    if (object.parent) object.parent.remove(object);
  }

  function ensureFonts() {
    if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) return Promise.resolve([]);
    const loads = [
      document.fonts.load('600 96px "Noto Sans SC"'),
      document.fonts.load('600 96px "Noto Sans CJK SC"'),
      document.fonts.load('600 96px "WenQuanYi Micro Hei"'),
      document.fonts.load('500 52px "Noto Sans"'),
      document.fonts.load('500 46px "Noto Sans"'),
      document.fonts.load('500 46px "Noto Sans"', 'Чи намайг'),
      document.fonts.load('600 96px "Noto Sans SC"', '你说我自以为是')
    ];
    return Promise.all(loads.map(function (p) { return Promise.resolve(p).catch(function () { return []; }); })).then(function () {
      return document.fonts.ready;
    });
  }

  function clearCache() {
    rasterCache.clear();
    voxelCache.clear();
  }

  return {
    PALETTE: PALETTE,
    FONTS: FONTS,
    DEFAULTS: DEFAULTS,
    colorForGroup: colorForGroup,
    splitPipeGroups: splitPipeGroups,
    parseLine: parseLine,
    resolveThree: resolveThree,
    rasterizeText: rasterizeText,
    voxelizeBitmap: voxelizeBitmap,
    layoutLine: layoutLine,
    buildLine: buildLine,
    disposeLine: disposeLine,
    ensureFonts: ensureFonts,
    clearCache: clearCache
  };
});
