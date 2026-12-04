// Renderer: low internal resolution + nearest upscale (the "8-bit" look),
// bloom on warm lights, a soft grade (warm highlights, blue shadows, vignette).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.32 },
    uWarm: { value: 1.0 },
    uFlash: { value: 0.0 },
    uFade: { value: 0.0 },
    uSpeed: { value: 0.0 },
    uTime: { value: 0.0 },
    uRes: { value: new THREE.Vector2(640, 360) },
    uGrain: { value: 1.0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uVignette, uWarm, uFlash, uFade, uSpeed, uTime, uGrain; uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      vec3 c = texture2D(tDiffuse, uv).rgb;
      // speed streaks: radial smear toward the edges when fast
      if (uSpeed > 0.01) {
        vec2 d = uv - 0.5;
        float r = length(d);
        vec3 acc = c;
        for (int i = 1; i < 5; i++) {
          acc += texture2D(tDiffuse, uv - d * float(i) * 0.012 * uSpeed * smoothstep(0.15, 0.6, r)).rgb;
        }
        c = acc / 5.0;
        // a touch of lens fringing at the edges when really fast
        vec2 dd = (uv - 0.5) * 0.004 * uSpeed;
        c.r = mix(c.r, texture2D(tDiffuse, uv - dd).r, 0.6);
        c.b = mix(c.b, texture2D(tDiffuse, uv + dd).b, 0.6);
      }
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // split tone: cool shadows, warm highlights
      vec3 shadowTint = vec3(0.86, 0.93, 1.10);
      vec3 highTint = vec3(1.08, 1.0, 0.90);
      c *= mix(shadowTint, highTint, smoothstep(0.05, 0.7, l) * uWarm);
      // vignette
      vec2 q = uv - 0.5; q.x *= uRes.x / uRes.y;
      float v = 1.0 - uVignette * smoothstep(0.35, 1.05, length(q));
      c *= v;
      c += uFlash;
      c = mix(c, vec3(0.03, 0.04, 0.08), uFade);
      // ordered-ish dither keeps gradients from banding at low res
      c += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0 * 1.5;
      // fine film grain (realistic mode)
      c += (hash(gl_FragCoord.xy * 1.37 + fract(uTime * 7.3) * 91.0) - 0.5) * 0.022 * uGrain * (0.4 + 0.6 * (1.0 - l));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Pipeline {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    const r = this.renderer;
    r.setPixelRatio(1);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.92;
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
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  setView(scene, camera) {
    this.scene = scene; this.camera = camera;
    if (!this.composer) this._build();
    this.renderPass.scene = scene; this.renderPass.camera = camera;
    this.resize();
  }

  _build() {
    const r = this.renderer;
    // multisampled HDR target: clean edges in the realistic mode
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 1.5);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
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

  /** heavier effects step off one by one on weak GPUs: 1 bloom, 2 smaller shadows, 3 no MSAA, 4 no shadows */
  setTier(n) {
    n = Math.max(0, Math.min(4, n));
    if (n === this.tier) return;
    this.tier = n;
    if (this.bloom) this.bloom.enabled = n < 1;
    if (this.composer) {
      const samples = n >= 3 ? 0 : 4;
      for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) if (rt.samples !== samples) { rt.samples = samples; rt.dispose(); }
    }
    this.onTier?.(n);
  }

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
    this.grade.uniforms.uTime.value += dt;
    this.composer.render(dt);
  }
}
