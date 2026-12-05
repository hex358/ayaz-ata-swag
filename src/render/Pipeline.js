// Renderer: a multisampled HDR scene (with depth) -> bloom on warm lights -> one final "toy diorama"
// pass: soft ink outlines from the depth, tilt-shift blur at the top and bottom of the frame, a gentle
// filmic curve, warm split-tone grade, grain and a soft vignette. "8-bit" stays as an option.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { PAL } from '../world/palette.js';

/** a colour as a luminance-neutral tint: 1 = no change, k = how far toward the hue */
function tintOf(hex, k) {
  const c = new THREE.Color(hex);
  const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  return new THREE.Vector3(1 + (c.r / l - 1) * k, 1 + (c.g / l - 1) * k, 1 + (c.b / l - 1) * k);
}

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 2600 },
    uRes: { value: new THREE.Vector2(640, 360) },
    uTime: { value: 0 },
    uVignette: { value: 0.38 },
    uWarm: { value: 1.0 },
    uFlash: { value: 0.0 },
    uFade: { value: 0.0 },
    uSpeed: { value: 0.0 },
    uGrain: { value: 1.0 },
    uTilt: { value: 1.0 },      // tilt-shift strength (0 = off)
    uFocus: { value: 0.42 },    // screen height of the sharp band (0 bottom .. 1 top)
    uInk: { value: 1.0 },       // outline strength
    uExposure: { value: 1.0 },
    uInkCol: { value: new THREE.Color(PAL.ink) },
    uFadeCol: { value: new THREE.Color(PAL.uiNight) },
    uShadowTint: { value: tintOf(PAL.gradeShadow, 0.22) },
    uHighTint: { value: tintOf(PAL.gradeHigh, 0.12) },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */`
    #include <packing>
    uniform sampler2D tDiffuse, tDepth;
    uniform float cameraNear, cameraFar, uTime, uVignette, uWarm, uFlash, uFade, uSpeed, uGrain, uTilt, uFocus, uInk, uExposure;
    uniform vec2 uRes;
    uniform vec3 uInkCol, uFadeCol, uShadowTint, uHighTint;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float viewZ(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar); }
    // Khronos PBR Neutral: keeps the warm hues warm instead of washing them to yellow-white
    vec3 neutral(vec3 color){
      float x = min(color.r, min(color.g, color.b));
      float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
      color -= offset;
      float peak = max(color.r, max(color.g, color.b));
      if (peak < 0.76) return color;
      float d = 0.24;
      float newPeak = 1.0 - d * d / (peak + d - 0.76);
      color *= newPeak / peak;
      float g = 1.0 - 1.0 / (0.15 * (peak - newPeak) + 1.0);
      return mix(color, vec3(newPeak), g);
    }
    vec3 toSRGB(vec3 c){ c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main(){
      vec2 uv = vUv;
      vec2 px = 1.0 / uRes;
      // tilt-shift: a sharp band around the rider, the top and bottom of the frame go soft (miniature look)
      float band = abs(uv.y - uFocus);
      float blur = uTilt * smoothstep(0.14, 0.52, band) * 6.5 * clamp(uRes.y / 900.0, 0.5, 1.4);
      vec3 c;
      if (blur > 0.35) {
        // 12-tap spiral, centre-weighted and with highlights tamed: soft blobs, not hard bokeh coins
        vec3 acc = vec3(0.0); float ws = 0.0;
        for (int i = 0; i < 12; i++) {
          float fi = float(i);
          float k = sqrt((fi + 0.5) / 12.0);
          float a = fi * 2.39996 + 0.7;
          vec3 sm = texture2D(tDiffuse, uv + vec2(cos(a), sin(a)) * k * blur * px).rgb;
          float w = 1.0 - 0.75 * k * k;
          acc += sm / (1.0 + max(max(sm.r, sm.g), sm.b) * 0.25) * w; ws += w;
        }
        c = acc / ws;
        c /= max(1.0 - max(max(c.r, c.g), c.b) * 0.25, 0.25);
      } else c = texture2D(tDiffuse, uv).rgb;
      // speed streaks: radial smear toward the edges when fast
      if (uSpeed > 0.01) {
        vec2 d = uv - 0.5;
        float r = length(d);
        vec3 acc = c;
        for (int i = 1; i < 5; i++) acc += texture2D(tDiffuse, uv - d * float(i) * 0.012 * uSpeed * smoothstep(0.15, 0.6, r)).rgb;
        c = acc / 5.0;
      }
      // soft ink: a thin plum line on the near side of every silhouette (depth steps), fading with distance
      if (uInk > 0.0) {
        float z = viewZ(uv);
        vec2 o = px * 1.25;
        float zmax = max(max(viewZ(uv + vec2(o.x, 0.0)), viewZ(uv - vec2(o.x, 0.0))), max(viewZ(uv + vec2(0.0, o.y)), viewZ(uv - vec2(0.0, o.y))));
        float th = 0.05 * z + 0.12;
        float edge = smoothstep(th, th * 2.2, zmax - z) * (1.0 - smoothstep(55.0, 150.0, z));
        c *= mix(vec3(1.0), uInkCol * 1.4, edge * 0.72 * uInk);
      }
      c = neutral(c * uExposure);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // storybook grade: violet in the darks, amber in the lights, a little extra colour
      c *= mix(uShadowTint, uHighTint, smoothstep(0.03, 0.55, l) * uWarm);
      c = mix(vec3(l), c, 1.08);
      // soft vignette
      vec2 q = uv - 0.5; q.x *= uRes.x / uRes.y;
      c *= 1.0 - uVignette * smoothstep(0.3, 1.1, length(q));
      c += uFlash;
      c = mix(c, uFadeCol * 0.35, uFade);
      c = toSRGB(c);
      // dither keeps the painted gradients from banding, a fine paper grain on top
      c += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0 * 1.5;
      c += (hash(gl_FragCoord.xy * 1.37 + fract(uTime * 7.3) * 91.0) - 0.5) * 0.03 * uGrain * (0.5 + 0.5 * (1.0 - l));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** The final pass: reads colour and depth of the scene target, writes the screen. */
class FinalPass extends Pass {
  constructor() {
    super();
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(FinalShader.uniforms),
      vertexShader: FinalShader.vertexShader, fragmentShader: FinalShader.fragmentShader,
      depthTest: false, depthWrite: false,
    });
    this.uniforms = this.material.uniforms;
    this.fsQuad = new FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsQuad.render(renderer);
  }
  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
}

export class Pipeline {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    const r = this.renderer;
    r.setPixelRatio(1);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping; // the final pass does the tone curve
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.id = 'gl';
    container.appendChild(r.domElement);
    this.pixelMode = localStorage.getItem('aa_gfx') || 'real'; // 'real' | 'pixel'
    this.quality = matchMedia('(pointer: coarse)').matches ? 0.75 : 1; // dynamic resolution scale, lowered by App when FPS drops
    this.tier = 0;
    this.composer = null;
    this.scene = null; this.camera = null;
    this.grade = null;
    this.tiltScene = 1;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  setView(scene, camera) {
    this.scene = scene; this.camera = camera;
    if (!this.composer) this._build();
    this.renderPass.scene = scene; this.renderPass.camera = camera;
    // scenes may ask for a gentler look (the house interiors: close-up, little tilt-shift)
    const look = scene.userData.look || {};
    this.tiltScene = look.tilt ?? 1;
    this.grade.uniforms.uFocus.value = look.focus ?? 0.42;
    this.grade.uniforms.uVignette.value = look.vignette ?? 0.38;
    this.resize();
  }

  _build() {
    const r = this.renderer;
    // multisampled HDR target with a depth texture (the ink outlines read it)
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
    this.composer = new EffectComposer(r, rt);
    if (!this.composer.renderTarget2.depthTexture) this.composer.renderTarget2.depthTexture = new THREE.DepthTexture(4, 4);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.62, 0.55, 1.25);
    this.composer.addPass(this.bloom);
    this.grade = new FinalPass();
    this.composer.addPass(this.grade);
  }

  pixelScale() {
    const h = window.innerHeight;
    if (this.pixelMode === 'pixel') return Math.max(1, Math.min(4, Math.floor(h / 330)));
    // realistic: up to 1.25x CSS pixels, never above ~1200 lines, times the dynamic quality
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const ih = Math.min(h * dpr, 1200) * this.quality;
    return h / ih;
  }

  setPixelMode(m) { this.pixelMode = m; localStorage.setItem('aa_gfx', m); this.resize(); }

  /** heavier effects step off one by one on weak GPUs: 1 bloom + tilt-shift, 2 smaller shadows, 3 no MSAA, 4 no shadows */
  setTier(n) {
    n = Math.max(0, Math.min(4, n));
    if (n === this.tier) return;
    this.tier = n;
    if (this.bloom) this.bloom.enabled = n < 1;
    if (this.composer) {
      const samples = n >= 3 ? 0 : 4;
      for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) if (rt.samples !== samples) { rt.samples = samples; rt.dispose(); }
    }
    this._tilt();
    this.onTier?.(n);
  }

  _tilt() { if (this.grade) this.grade.uniforms.uTilt.value = this.pixelMode === 'pixel' || this.tier >= 1 ? 0 : this.tiltScene; }

  setQuality(q) { q = Math.max(0.55, Math.min(1, q)); if (Math.abs(q - this.quality) > 0.01) { this.quality = q; this.resize(); } }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const ps = this.pixelScale();
    const iw = Math.max(2, Math.round(w / ps)), ih = Math.max(2, Math.round(h / ps));
    this.renderer.setSize(iw, ih, false);
    this.renderer.domElement.style.width = w + 'px';
    this.renderer.domElement.style.height = h + 'px';
    this.renderer.domElement.style.imageRendering = this.pixelMode === 'pixel' ? 'pixelated' : 'auto';
    if (this.grade) this.grade.uniforms.uGrain.value = this.pixelMode === 'pixel' ? 0 : 1;
    this._tilt();
    if (this.composer) {
      this.composer.setPixelRatio(1);
      this.composer.setSize(iw, ih);
      this.bloom.resolution.set(iw, ih);
      this.grade.uniforms.uRes.value.set(iw, ih);
    }
    if (this.camera) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    this.size = { w, h, iw, ih, ps };
  }

  render(dt) {
    if (!this.composer) return;
    const u = this.grade.uniforms;
    u.uTime.value += dt;
    if (this.camera) { u.cameraNear.value = this.camera.near; u.cameraFar.value = this.camera.far; }
    this.composer.render(dt);
  }
}
