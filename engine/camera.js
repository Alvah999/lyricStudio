'use strict';
(function (root) {
  const SAFE_AREA = {
    top: 0.13,
    bottom: 0.22,
    left: 0.07,
    right: 0.07
  };
  const DEFAULT_WINDOW = {start: 18.63, end: 33.63};
  const DEFAULT_STAGE = {width: 3.15, height: 1.92};

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function ndcSafe(safe) {
    return {
      minX: -1 + safe.left * 2,
      maxX: 1 - safe.right * 2,
      minY: -1 + safe.bottom * 2,
      maxY: 1 - safe.top * 2
    };
  }

  function createCameraJourney(THREE, options) {
    if (!THREE) throw new Error('LyricCamera.createCameraJourney needs THREE');
    const opts = options || {};
    const windowRange = opts.window || DEFAULT_WINDOW;
    const safe = Object.assign({}, SAFE_AREA, opts.safeArea || {});
    const stageSize = Object.assign({}, DEFAULT_STAGE, opts.lyricSize || {});
    const width = opts.width || 1080;
    const height = opts.height || 1920;

    const camera = opts.camera || new THREE.PerspectiveCamera(46, width / height, 0.08, 80);
    camera.fov = opts.fov || camera.fov || 46;
    camera.aspect = width / height;
    camera.near = 0.08;
    camera.far = 80;
    camera.updateProjectionMatrix();

    const lyricAnchor = opts.lyricAnchor || null;
    const lookTarget = new THREE.Vector3(
      (opts.lookAt && opts.lookAt.x) || 0,
      (opts.lookAt && opts.lookAt.y) || 1.58,
      (opts.lookAt && opts.lookAt.z) || 0
    );
    const position = new THREE.Vector3();
    const prevPosition = new THREE.Vector3();
    const velocity = new THREE.Vector3();
    const offset = new THREE.Vector3();
    const projected = new THREE.Vector3();
    let lastTime = windowRange.start;
    let focusDistance = 8.4;
    let framed = true;

    const pathPoints = [
      new THREE.Vector3(1.85, 0.92, 9.35),
      new THREE.Vector3(4.55, 1.55, 7.85),
      new THREE.Vector3(3.15, 2.45, 8.55),
      new THREE.Vector3(-3.85, 2.85, 8.15),
      new THREE.Vector3(-4.65, 1.95, 7.45),
      new THREE.Vector3(-1.25, 3.35, 7.95),
      new THREE.Vector3(1.55, 3.85, 7.55),
      new THREE.Vector3(0.55, 4.15, 8.05),
      new THREE.Vector3(-2.15, 3.75, 8.45),
      new THREE.Vector3(-1.05, 3.35, 8.85)
    ];
    const curve = new THREE.CatmullRomCurve3(pathPoints, false, 'centripetal', 0.45);

    const lookPoints = [
      new THREE.Vector3(0.08, 1.52, 0.02),
      new THREE.Vector3(-0.06, 1.58, 0),
      new THREE.Vector3(0.04, 1.64, -0.02),
      new THREE.Vector3(0.1, 1.56, 0.03),
      new THREE.Vector3(-0.08, 1.5, 0),
      new THREE.Vector3(0.02, 1.7, -0.04),
      new THREE.Vector3(-0.04, 1.62, 0.02),
      new THREE.Vector3(0.06, 1.48, 0),
      new THREE.Vector3(-0.02, 1.54, 0.03),
      new THREE.Vector3(0.04, 1.6, 0)
    ];
    const lookCurve = new THREE.CatmullRomCurve3(lookPoints, false, 'centripetal', 0.45);

    function progressAt(time) {
      const span = Math.max(0.001, windowRange.end - windowRange.start);
      return clamp(((Number(time) || 0) - windowRange.start) / span, 0, 1);
    }

    function lyricCenter() {
      if (lyricAnchor) {
        lyricAnchor.getWorldPosition(lookTarget);
      }
      return lookTarget;
    }

    function stageCorners(out) {
      const c = lyricCenter();
      const hw = stageSize.width * 0.5;
      const hh = stageSize.height * 0.5;
      const right = new THREE.Vector3(1, 0, 0);
      const up = new THREE.Vector3(0, 1, 0);
      if (lyricAnchor) {
        right.set(1, 0, 0).applyQuaternion(lyricAnchor.getWorldQuaternion(new THREE.Quaternion()));
        up.set(0, 1, 0).applyQuaternion(lyricAnchor.getWorldQuaternion(new THREE.Quaternion()));
      }
      const pts = [
        [-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]
      ];
      for (let i = 0; i < 4; i++) {
        out[i].copy(c).addScaledVector(right, pts[i][0]).addScaledVector(up, pts[i][1]);
      }
      return out;
    }

    const cornerBuf = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

    function projectSafe() {
      const bounds = ndcSafe(safe);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      stageCorners(cornerBuf);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < 4; i++) {
        projected.copy(cornerBuf[i]).project(camera);
        minX = Math.min(minX, projected.x);
        maxX = Math.max(maxX, projected.x);
        minY = Math.min(minY, projected.y);
        maxY = Math.max(maxY, projected.y);
      }
      return {
        minX, maxX, minY, maxY,
        inside: minX >= bounds.minX && maxX <= bounds.maxX && minY >= bounds.minY && maxY <= bounds.maxY,
        bounds
      };
    }

    function keepInSafeArea() {
      const center = lyricCenter();
      offset.copy(camera.position).sub(center);
      let dist = offset.length();
      if (dist < 0.001) {
        offset.set(0, 0, 1);
        dist = 1;
      }
      offset.multiplyScalar(1 / dist);

      for (let i = 0; i < 10; i++) {
        camera.lookAt(center);
        const fit = projectSafe();
        framed = fit.inside;
        if (fit.inside) break;
        const overflowX = Math.max(0, fit.bounds.minX - fit.minX, fit.maxX - fit.bounds.maxX);
        const overflowY = Math.max(0, fit.bounds.minY - fit.minY, fit.maxY - fit.bounds.maxY);
        const pull = 1 + Math.max(overflowX, overflowY) * 1.35;
        dist = Math.min(16, dist * pull + 0.12);
        camera.position.copy(center).addScaledVector(offset, dist);
      }
      camera.lookAt(center);
      framed = projectSafe().inside;
      focusDistance = camera.position.distanceTo(center);
    }

    function update(time) {
      const t = Number(time);
      const u = progressAt(t);
      curve.getPointAt(u, position);
      lookCurve.getPointAt(u, lookTarget);
      if (lyricAnchor) {
        const live = lyricCenter();
        lookTarget.lerp(live, 0.82);
      }
      const bob = Math.sin(t * 0.7) * 0.06;
      const sway = Math.cos(t * 0.43) * 0.05;
      position.y += bob;
      position.x += sway;

      prevPosition.copy(camera.position);
      camera.position.copy(position);
      keepInSafeArea();
      const dt = Math.max(1 / 120, Math.abs(t - lastTime) || 1 / 30);
      velocity.copy(camera.position).sub(prevPosition).multiplyScalar(1 / dt);
      lastTime = t;
      return {
        position: camera.position,
        target: lookTarget,
        focusDistance,
        velocity,
        progress: u,
        framed
      };
    }

    function resize(nextWidth, nextHeight) {
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
    }

    function lyricCornersInSafeArea() {
      camera.updateMatrixWorld();
      return projectSafe();
    }

    function getFocusDistance() { return focusDistance; }
    function getVelocity() { return velocity; }
    function getLookTarget() { return lookTarget; }

    function dispose() {
      pathPoints.length = 0;
      lookPoints.length = 0;
    }

    update(windowRange.start);

    return {
      camera,
      curve,
      lookCurve,
      safeArea: safe,
      update,
      resize,
      lyricCornersInSafeArea,
      getFocusDistance,
      getVelocity,
      getLookTarget,
      get framed() { return framed; },
      dispose
    };
  }

  const api = {
    SAFE_AREA,
    DEFAULT_WINDOW,
    createCameraJourney
  };
  root.LyricCamera = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
