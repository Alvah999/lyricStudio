import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { BokehShader } from 'three/addons/shaders/BokehShader.js';
import { LuminosityHighPassShader } from 'three/addons/shaders/LuminosityHighPassShader.js';

const postprocessing = {
  EffectComposer,
  RenderPass,
  UnrealBloomPass,
  BokehPass,
  OutputPass,
  ShaderPass,
  AfterimagePass,
  CopyShader,
  BokehShader,
  LuminosityHighPassShader
};

window.THREE = THREE;
window.THREE_POSTPROCESSING = postprocessing;
window.LyricStudioLibs = {
  THREE,
  gsap: window.gsap,
  postprocessing
};
window.dispatchEvent(new CustomEvent('lyricstudio:libs-ready'));
