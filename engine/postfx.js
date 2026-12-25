'use strict';
(function (root) {
  const MOTION_BLUR_SHADER = {
    name: 'LyricMotionBlur',
    uniforms: {
      tDiffuse: {value: null},
      uVelocity: {value: null},
      uStrength: {value: 0}
    },
    vertexShader: [
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = uv;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D tDiffuse;',
      'uniform vec2 uVelocity;',
      'uniform float uStrength;',
      'varying vec2 vUv;',
      'void main() {',
      '  vec2 dir = uVelocity * uStrength;',
      '  vec4 color = vec4(0.0);',
      '  color += texture2D(tDiffuse, vUv - dir * 0.50);',
      '  color += texture2D(tDiffuse, vUv - dir * 0.32);',
      '  color += texture2D(tDiffuse, vUv - dir * 0.16);',
      '  color += texture2D(tDiffuse, vUv);',
      '  color += texture2D(tDiffuse, vUv + dir * 0.16);',
      '  color += texture2D(tDiffuse, vUv + dir * 0.32);',
      '  color += texture2D(tDiffuse, vUv + dir * 0.50);',
      '  gl_FragColor = color / 7.0;',
      '}'
    ].join('\n')
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function resolveAddons(addons) {
    const src = addons || root.LyricThreeAddons || {};
    return {
      EffectComposer: src.EffectComposer,
      RenderPass: src.RenderPass,
      UnrealBloomPass: src.UnrealBloomPass,
      BokehPass: src.BokehPass,
      ShaderPass: src.ShaderPass,
      OutputPass: src.OutputPass,
      AfterimagePass: src.AfterimagePass
    };
  }

  function createPostFx(THREE, addons, options) {
    if (!THREE) throw new Error('LyricPostFx.createPostFx needs THREE');
    const opts = options || {};
    const renderer = opts.renderer;
    const scene = opts.scene;
    const camera = opts.camera;
    if (!renderer || !scene || !camera) throw new Error('LyricPostFx.createPostFx needs renderer, scene, and camera');

    const passes = resolveAddons(addons);
    const width = opts.width || renderer.domElement.width || 1080;
    const height = opts.height || renderer.domElement.height || 1920;

    if (renderer.toneMapping === undefined || renderer.toneMapping === THREE.NoToneMapping) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = opts.exposure || 1.05;
    }
    if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

    const fog = new THREE.FogExp2(opts.fogColor || 0x1a100c, opts.fogDensity || 0.038);
    scene.fog = fog;
    scene.background = new THREE.Color(fog.color);

    const hemi = new THREE.HemisphereLight(0xffc48a, 0x1a100c, 0.58);
    hemi.name = 'lyric-hemi';
    scene.add(hemi);

    const rim = new THREE.DirectionalLight(0xff8a3a, 1.15);
    rim.name = 'lyric-rim';
    rim.position.set(-4.5, 3.2, -5.5);
    scene.add(rim);

    const fill = new THREE.DirectionalLight(0x6a7cff, 0.18);
    fill.position.set(3.5, 1.4, 4.2);
    scene.add(fill);

    const pointLights = [];
    const pointCount = opts.pointCount || 6;
    for (let i = 0; i < pointCount; i++) {
      const light = new THREE.PointLight(0xffb15a, 2.4, 11, 1.6);
      light.name = 'lyric-point-' + i;
      scene.add(light);
      pointLights.push(light);
    }

    let composer = null;
    let bloomPass = null;
    let bokehPass = null;
    let motionPass = null;
    let afterimagePass = null;
    const prevCam = camera.position.clone();
    const screenVel = new THREE.Vector2();
    let focusDistance = opts.focus || 8.4;

    if (passes.EffectComposer && passes.RenderPass) {
      composer = new passes.EffectComposer(renderer);
      composer.addPass(new passes.RenderPass(scene, camera));

      if (passes.UnrealBloomPass) {
        bloomPass = new passes.UnrealBloomPass(new THREE.Vector2(width, height), 0.62, 0.42, 0.38);
        composer.addPass(bloomPass);
      }
      if (passes.BokehPass) {
        bokehPass = new passes.BokehPass(scene, camera, {
          focus: focusDistance,
          aperture: 0.00018,
          maxblur: 0.012
        });
        composer.addPass(bokehPass);
      }
      if (passes.ShaderPass) {
        motionPass = new passes.ShaderPass(MOTION_BLUR_SHADER);
        motionPass.uniforms.uVelocity.value = new THREE.Vector2(0, 0);
        motionPass.uniforms.uStrength.value = 0;
        composer.addPass(motionPass);
      } else if (passes.AfterimagePass) {
        afterimagePass = new passes.AfterimagePass(0.72);
        composer.addPass(afterimagePass);
      }
      if (passes.OutputPass) composer.addPass(new passes.OutputPass());
      composer.setSize(width, height);
    }

    function applyAtmosphere(atmosphere) {
      if (!atmosphere) return;
      const morph = atmosphere.morph || 0;
      fog.color.setHex(atmosphere.fogColor);
      fog.density = atmosphere.fogDensity;
      scene.background.copy(fog.color);
      hemi.color.setHex(atmosphere.sky);
      hemi.groundColor.setHex(atmosphere.ground);
      hemi.intensity = atmosphere.hemi;
      rim.color.setHex(atmosphere.rim);
      rim.intensity = lerp(1.15, 0.85, morph);
      fill.color.setHex(morph > 0.5 ? 0x3ee0ff : 0x6a7cff);
      fill.intensity = lerp(0.18, 0.32, morph);

      const lanterns = atmosphere.lanterns || [];
      pointLights.forEach((light, i) => {
        const src = lanterns[i] || lanterns[i % Math.max(1, lanterns.length)] || {x: 0, y: 2.4, z: 0};
        light.position.set(src.x, src.y, src.z);
        light.color.setHex(atmosphere.lantern);
        const wellBoost = i >= lanterns.length ? morph * 1.6 : 0;
        light.intensity = lerp(2.35, 1.55, morph) + wellBoost + Math.sin((opts._time || 0) * 6.5 + i) * 0.12;
        light.distance = lerp(10.5, 13.5, morph);
      });
      if (bloomPass) {
        bloomPass.strength = lerp(0.62, 0.78, morph);
        bloomPass.threshold = lerp(0.38, 0.28, morph);
      }
    }

    function setFocus(distance) {
      focusDistance = Math.max(0.2, Number(distance) || focusDistance);
      if (bokehPass) {
        bokehPass.uniforms.focus.value = focusDistance;
        bokehPass.uniforms.aperture.value = 0.00018;
        bokehPass.uniforms.maxblur.value = 0.012;
      }
    }

    function updateMotion(delta, cameraVelocity) {
      const dt = Math.max(1 / 120, delta || 1 / 30);
      const dx = camera.position.x - prevCam.x;
      const dy = camera.position.y - prevCam.y;
      prevCam.copy(camera.position);
      const speed = cameraVelocity ? cameraVelocity.length() : Math.hypot(dx, dy) / dt;
      screenVel.set(dx * 0.55, dy * 0.55);
      if (screenVel.length() > 0.035) screenVel.setLength(0.035);
      const strength = clamp((speed - 0.35) * 0.045, 0, 0.28);
      if (motionPass) {
        motionPass.uniforms.uVelocity.value.copy(screenVel);
        motionPass.uniforms.uStrength.value = strength;
      }
      if (afterimagePass) afterimagePass.uniforms.damp.value = clamp(0.55 + strength * 0.4, 0.55, 0.86);
    }

    function update(time, state) {
      const s = state || {};
      opts._time = Number(time) || 0;
      if (s.atmosphere) applyAtmosphere(s.atmosphere);
      if (s.focusDistance != null) setFocus(s.focusDistance);
      else if (s.lyricAnchor) setFocus(camera.position.distanceTo(s.lyricAnchor.position || s.lyricAnchor));
      updateMotion(s.delta, s.cameraVelocity);
      return {focusDistance, fogDensity: fog.density};
    }

    function render(delta) {
      if (composer) composer.render(delta);
      else renderer.render(scene, camera);
    }

    function resize(nextWidth, nextHeight) {
      renderer.setSize(nextWidth, nextHeight, false);
      if (composer) composer.setSize(nextWidth, nextHeight);
      if (bloomPass && bloomPass.setSize) bloomPass.setSize(nextWidth, nextHeight);
      if (bokehPass && bokehPass.setSize) bokehPass.setSize(nextWidth, nextHeight);
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
    }

    function dispose() {
      scene.remove(hemi);
      scene.remove(rim);
      scene.remove(fill);
      pointLights.forEach(light => scene.remove(light));
      if (scene.fog === fog) scene.fog = null;
      if (composer && composer.dispose) composer.dispose();
      if (bloomPass && bloomPass.dispose) bloomPass.dispose();
      if (bokehPass && bokehPass.dispose) bokehPass.dispose();
      if (motionPass && motionPass.dispose) motionPass.dispose();
      if (afterimagePass && afterimagePass.dispose) afterimagePass.dispose();
    }

    applyAtmosphere({
      morph: 0,
      fogColor: 0x1a100c,
      fogDensity: 0.038,
      sky: 0xffc48a,
      ground: 0x1a100c,
      hemi: 0.58,
      lantern: 0xffb15a,
      rim: 0xff8a3a,
      lanterns: [
        {x: -1.3, y: 2.7, z: -1},
        {x: 1.3, y: 2.7, z: -1},
        {x: -1.3, y: 2.7, z: 1},
        {x: 1.3, y: 2.7, z: 1},
        {x: 0, y: 3.05, z: 0},
        {x: 0, y: 1.2, z: 0}
      ]
    });

    return {
      composer,
      fog,
      hemi,
      rim,
      fill,
      pointLights,
      bloomPass,
      bokehPass,
      motionPass,
      update,
      render,
      resize,
      setFocus,
      applyAtmosphere,
      dispose
    };
  }

  const api = {
    MOTION_BLUR_SHADER,
    createPostFx
  };
  root.LyricPostFx = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
