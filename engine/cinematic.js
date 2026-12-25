'use strict';
/**
 * Cinematic 3D lyric engine for Lyric Studio.
 * Public API is attached to globalThis.LyricCinematic:
 *   PROTOTYPE_WINDOW, EXPORT_SIZE,
 *   mount, render, resize, dispose, getCanvas, isMounted, ready
 *
 * mount(canvas, options) builds worlds, camera, post FX, and choreography
 * on a WebGL canvas. render(time, lines) seeks the scene from the studio
 * clock so play, scrub, and lyric edits stay in sync.
 */
(function (root) {
  const PROTOTYPE_WINDOW = Object.freeze({ start: 18.63, end: 33.63 });
  const EXPORT_SIZE = Object.freeze({ width: 1080, height: 1920 });
  const PREVIEW_SIZE = Object.freeze({ width: 540, height: 960 });

  let canvas = null;
  let renderer = null;
  let scene = null;
  let worlds = null;
  let journey = null;
  let fx = null;
  let choreography = null;
  let mounted = false;
  let mounting = null;
  let lastTime = PROTOTYPE_WINDOW.start;
  let lastLinesKey = '';
  let width = EXPORT_SIZE.width;
  let height = EXPORT_SIZE.height;

  function linesKey(lines) {
    if (!Array.isArray(lines)) return '';
    return lines.map(function (line) {
      const mn = Array.isArray(line && line.mn) ? line.mn.map(function (pair) {
        return Array.isArray(pair) ? pair.join(':') : String(pair);
      }).join('|') : '';
      return [line && line.zh, line && line.py, mn, line && line.start, line && line.end].join('\u0001');
    }).join('\u0002');
  }

  function whenLibsReady() {
    if (root.THREE && root.gsap && (root.THREE_POSTPROCESSING || root.LyricStudioLibs)) {
      return Promise.resolve();
    }
    return new Promise(function (resolve, reject) {
      const started = Date.now();
      function check() {
        if (root.THREE && root.gsap) {
          resolve();
          return;
        }
        if (Date.now() - started > 15000) {
          reject(new Error('Cinematic 3D libraries did not load from vendor/.'));
          return;
        }
        setTimeout(check, 30);
      }
      if (root.addEventListener) root.addEventListener('lyricstudio:libs-ready', check, { once: true });
      check();
    });
  }

  function addons() {
    return root.THREE_POSTPROCESSING || (root.LyricStudioLibs && root.LyricStudioLibs.postprocessing) || root.LyricThreeAddons || {};
  }

  async function mount(target, options) {
    const opts = options || {};
    if (mounted && canvas === target) return api;
    if (mounting) return mounting;
    mounting = (async function () {
      await whenLibsReady();
      if (root.LyricGlyphs && typeof root.LyricGlyphs.ensureFonts === 'function') {
        try { await root.LyricGlyphs.ensureFonts(); } catch (err) {}
      }
      if (mounted) dispose();

      const THREE = root.THREE;
      if (!THREE) throw new Error('LyricCinematic.mount needs Three.js from vendor/three/.');
      if (!target) throw new Error('LyricCinematic.mount needs a canvas.');
      if (!root.LyricWorlds || !root.LyricCamera || !root.LyricPostFx || !root.LyricChoreography) {
        throw new Error('LyricCinematic.mount needs the cinematic engine modules.');
      }

      canvas = target;
      width = opts.width || canvas.width || EXPORT_SIZE.width;
      height = opts.height || canvas.height || EXPORT_SIZE.height;
      canvas.width = width;
      canvas.height = height;

      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      renderer.setClearColor(0x0c0d13, 1);

      scene = new THREE.Scene();
      worlds = root.LyricWorlds.createWorlds(THREE, { scene: scene });
      journey = root.LyricCamera.createCameraJourney(THREE, {
        width: width,
        height: height,
        lyricAnchor: worlds.lyricAnchor,
        window: opts.window || PROTOTYPE_WINDOW
      });
      fx = root.LyricPostFx.createPostFx(THREE, addons(), {
        renderer: renderer,
        scene: scene,
        camera: journey.camera,
        width: width,
        height: height
      });
      choreography = root.LyricChoreography.createChoreography({
        THREE: THREE,
        gsap: root.gsap,
        glyphs: root.LyricGlyphs,
        worlds: worlds,
        camera: journey,
        lyricAnchor: worlds.lyricAnchor,
        window: opts.window || PROTOTYPE_WINDOW,
        lines: opts.lines || []
      });
      lastLinesKey = linesKey(opts.lines || []);
      lastTime = (opts.window || PROTOTYPE_WINDOW).start;
      mounted = true;
      render(lastTime, opts.lines || []);
      return api;
    })();
    try {
      return await mounting;
    } finally {
      mounting = null;
    }
  }

  function render(time, lines) {
    if (!mounted || !choreography || !fx || !worlds || !journey) return null;
    const t = Number(time);
    const clock = Number.isFinite(t) ? t : lastTime;
    if (Array.isArray(lines)) {
      const key = linesKey(lines);
      if (key !== lastLinesKey) {
        choreography.setLines(lines);
        lastLinesKey = key;
      }
    }
    const state = choreography.update(clock);
    const cameraState = state && state.stage && state.stage.camera;
    const delta = Math.max(1 / 120, Math.abs(clock - lastTime) || 1 / 30);
    fx.update(clock, {
      atmosphere: worlds.getAtmosphere(),
      focusDistance: (cameraState && cameraState.focusDistance) || journey.getFocusDistance(),
      cameraVelocity: (cameraState && cameraState.velocity) || journey.getVelocity(),
      lyricAnchor: worlds.lyricAnchor,
      delta: delta
    });
    fx.render(delta);
    lastTime = clock;
    return state;
  }

  function resize(nextWidth, nextHeight) {
    width = Math.max(1, Math.round(Number(nextWidth) || width));
    height = Math.max(1, Math.round(Number(nextHeight) || height));
    if (canvas) {
      canvas.width = width;
      canvas.height = height;
    }
    if (!mounted) return;
    if (renderer) renderer.setSize(width, height, false);
    if (journey && journey.resize) journey.resize(width, height);
    if (fx && fx.resize) fx.resize(width, height);
  }

  function copyFrame(target) {
    if (!mounted || !canvas || !target) return false;
    const dest = target.getContext && target.getContext('2d');
    if (!dest) return false;
    if (target.width !== canvas.width) target.width = canvas.width;
    if (target.height !== canvas.height) target.height = canvas.height;
    dest.drawImage(canvas, 0, 0, target.width, target.height);
    return true;
  }

  function warmup(time, lines) {
    if (!mounted) return null;
    const clock = Number.isFinite(Number(time)) ? Number(time) : lastTime;
    render(clock, lines);
    render(clock, lines);
    return render(clock, lines);
  }

  function dispose() {
    if (choreography && choreography.dispose) choreography.dispose();
    if (fx && fx.dispose) fx.dispose();
    if (journey && journey.dispose) journey.dispose();
    if (worlds && worlds.dispose) worlds.dispose();
    if (renderer) {
      renderer.dispose();
      if (renderer.forceContextLoss) renderer.forceContextLoss();
    }
    choreography = null;
    fx = null;
    journey = null;
    worlds = null;
    scene = null;
    renderer = null;
    canvas = null;
    mounted = false;
    lastLinesKey = '';
  }

  function getCanvas() { return canvas; }
  function isMounted() { return mounted; }
  function ready() { return whenLibsReady(); }

  const api = {
    PROTOTYPE_WINDOW: PROTOTYPE_WINDOW,
    EXPORT_SIZE: EXPORT_SIZE,
    PREVIEW_SIZE: PREVIEW_SIZE,
    mount: mount,
    render: render,
    resize: resize,
    copyFrame: copyFrame,
    warmup: warmup,
    dispose: dispose,
    getCanvas: getCanvas,
    isMounted: isMounted,
    ready: ready
  };
  root.LyricCinematic = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
