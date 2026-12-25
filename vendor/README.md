# Vendored libraries

Local copies for the bundler-free GitHub Pages app. Do not load these from a CDN.

| Library | Version | Path |
| --- | --- | --- |
| Three.js | 0.188.0 | `vendor/three/` |
| Three.js postprocessing addons | 0.188.0 | `vendor/three/examples/jsm/postprocessing/` |
| Three.js postprocessing shaders | 0.188.0 | `vendor/three/examples/jsm/shaders/` |
| GSAP | 3.15.1 | `vendor/gsap.min.js` |

`index.html` maps:

- `three` → `./vendor/three/build/three.module.js`
- `three/addons/` → `./vendor/three/examples/jsm/`

`three.module.js` imports `./three.core.js` from the same folder, so both build files must stay together.

Engine modules can import with the official specifiers:

```js
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
```

Classic scripts can use `window.gsap` after `vendor/gsap.min.js`, and `window.THREE` / `window.THREE_POSTPROCESSING` after `vendor/load.js` fires `lyricstudio:libs-ready`.
