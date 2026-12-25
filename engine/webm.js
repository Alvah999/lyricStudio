'use strict';
/**
 * Minimal WebM muxer for offline cinematic export.
 * Packs encoded VP9 frames into a 1080×1920 WebM with fixed 30 fps timestamps.
 */
(function (root) {
  function concat(parts) {
    let size = 0;
    for (const part of parts) size += part.length;
    const out = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  }

  function encodeId(id) {
    const bytes = [];
    let value = id;
    while (value > 0) {
      bytes.unshift(value & 0xff);
      value = Math.floor(value / 256);
    }
    return Uint8Array.from(bytes.length ? bytes : [0]);
  }

  function encodeSize(size) {
    if (size < 0x7f) return Uint8Array.of(0x80 | size);
    if (size < 0x3fff) return Uint8Array.of(0x40 | (size >> 8), size & 0xff);
    if (size < 0x1fffff) return Uint8Array.of(0x20 | (size >> 16), (size >> 8) & 0xff, size & 0xff);
    return Uint8Array.of(0x10 | (size >> 24), (size >> 16) & 0xff, (size >> 8) & 0xff, size & 0xff);
  }

  function vintUnknown() {
    return Uint8Array.of(0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff);
  }

  function uintBytes(value) {
    if (value < 0x100) return Uint8Array.of(value);
    if (value < 0x10000) return Uint8Array.of(value >> 8, value & 0xff);
    if (value < 0x1000000) return Uint8Array.of(value >> 16, (value >> 8) & 0xff, value & 0xff);
    return Uint8Array.of((value >>> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
  }

  function float64(value) {
    const buf = new ArrayBuffer(8);
    new DataView(buf).setFloat64(0, value);
    return new Uint8Array(buf);
  }

  function element(id, data) {
    const body = data instanceof Uint8Array ? data : concat(data);
    return concat([encodeId(id), encodeSize(body.length), body]);
  }

  function stringBytes(text) {
    return new TextEncoder().encode(text);
  }

  function muxWebm(options) {
    const opts = options || {};
    const width = opts.width || 1080;
    const height = opts.height || 1920;
    const fps = opts.fps || 30;
    const frames = Array.isArray(opts.frames) ? opts.frames : [];
    const durationMs = opts.durationMs != null ? opts.durationMs : (frames.length / fps) * 1000;
    const header = element(0x1a45dfa3, [
      element(0x4286, uintBytes(1)),
      element(0x42f7, uintBytes(1)),
      element(0x42f2, uintBytes(4)),
      element(0x42f3, uintBytes(8)),
      element(0x4282, stringBytes('webm')),
      element(0x4287, uintBytes(2)),
      element(0x4285, uintBytes(2))
    ]);
    const info = element(0x1549a966, [
      element(0x2ad7b1, uintBytes(1000000)),
      element(0x4489, float64(durationMs)),
      element(0x4d80, stringBytes('lyricStudio')),
      element(0x5741, stringBytes('lyricStudio cinematic'))
    ]);
    const tracks = element(0x1654ae6b, [
      element(0xae, [
        element(0xd7, uintBytes(1)),
        element(0x73c5, uintBytes(1)),
        element(0x83, uintBytes(1)),
        element(0x86, stringBytes(opts.codecId || 'V_VP9')),
        element(0xe0, [
          element(0xb0, uintBytes(width)),
          element(0xba, uintBytes(height))
        ])
      ])
    ]);

    const clusters = [];
    let clusterTimecode = 0;
    let clusterParts = [];
    function flushCluster() {
      if (!clusterParts.length) return;
      clusters.push(element(0x1f43b675, [element(0xe7, uintBytes(clusterTimecode)), ...clusterParts]));
      clusterParts = [];
    }

    frames.forEach(function (frame, index) {
      const timecode = Math.round((frame.timestamp != null ? frame.timestamp : index / fps) * 1000);
      if (!clusterParts.length) clusterTimecode = timecode;
      if (timecode - clusterTimecode > 30000) {
        flushCluster();
        clusterTimecode = timecode;
      }
      const payload = frame.data instanceof Uint8Array ? frame.data : new Uint8Array(frame.data);
      const rel = timecode - clusterTimecode;
      const block = new Uint8Array(4 + payload.length);
      block[0] = 0x81;
      block[1] = (rel >> 8) & 0xff;
      block[2] = rel & 0xff;
      block[3] = frame.keyFrame ? 0x80 : 0x00;
      block.set(payload, 4);
      clusterParts.push(element(0xa3, block));
    });
    flushCluster();

    const segmentBody = concat([info, tracks, ...clusters]);
    const segment = concat([encodeId(0x18538067), vintUnknown(), segmentBody]);
    return concat([header, segment]);
  }

  const api = { muxWebm: muxWebm };
  root.LyricWebm = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
