// Soft warm halos around everything that glows (lanterns, windows, garland bulbs, stars on trees):
// one Points draw call of camera-facing glow discs, so the world stays cosy even when bloom is off.
// Glowing meshes are found by the mark palette.glow() leaves on their material (userData.glow).
import * as THREE from 'three';

let haloTex = null;
function texture() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  // white falloff: the colour comes from the glowing material
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.1, 'rgba(255,255,255,0.6)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.2)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}

const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion();
const _sphere = new THREE.Sphere(), _vp = new THREE.Vector2();

export class Halos {
  /** @param parent object the halos live in (their positions are in its space) */
  constructor(parent, { cap = 900, strength = 0.38, fade = 0.006, scale = 1 } = {}) {
    this.cap = cap;
    this.scale = scale;
    this.parent = parent;
    this.groups = new Map(); // key -> Float32Array of [x y z size r g b] * n
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    geo.setDrawRange(0, 0);
    this.uniforms = { map: { value: texture() }, uViewH: { value: 900 }, uStrength: { value: strength }, uFade: { value: fade } };
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: /* glsl */`
        attribute float size; attribute vec3 color; varying vec3 vCol; uniform float uViewH, uFade, uStrength;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d = -mv.z;
          // halos fade into the haze with distance and never get huge right in front of the lens
          vCol = color * uStrength * exp(-d * uFade) * smoothstep(0.6, 2.5, d);
          gl_PointSize = clamp(size * projectionMatrix[1][1] * 0.5 * uViewH / max(d, 0.1), 0.0, 360.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D map; varying vec3 vCol;
        void main(){ gl_FragColor = vec4(vCol * texture2D(map, gl_PointCoord).r, 1.0); }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.onBeforeRender = (renderer) => { renderer.getDrawingBufferSize(_vp); this.uniforms.uViewH.value = _vp.y; };
    parent.add(this.points);
    this.dirty = false;
  }

  /** collect the glowing meshes under obj (call after it is placed in the scene) */
  add(key, objs) {
    const out = [];
    this.parent.updateWorldMatrix(true, false);
    _inv.copy(this.parent.matrixWorld).invert();
    for (const obj of objs) {
      if (!obj) continue;
      obj.updateWorldMatrix(true, true);
      obj.traverse((o) => {
        if (!o.isMesh || !o.visible || !o.material || !o.material.userData || o.material.userData.glow === undefined) return;
        const g = o.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        _sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
        _p.copy(_sphere.center).applyMatrix4(_inv);
        o.matrixWorld.decompose(_s, _q, _s);
        // big merged glows (a whole garland, a window wall) are left to the bloom: a halo would sit in their middle
        if (_sphere.radius > 1.0) return;
        _c.set(o.material.userData.glow);
        // small bulbs get a generous halo
        const r = Math.max(0.55, Math.min(2.4, _sphere.radius * 2.6 + 0.35)) * this.scale;
        out.push(_p.x, _p.y, _p.z, r, _c.r, _c.g, _c.b);
      });
    }
    if (out.length) { this.groups.set(key, new Float32Array(out)); this.dirty = true; }
    else if (this.groups.delete(key)) this.dirty = true;
  }

  remove(key) { if (this.groups.delete(key)) this.dirty = true; }
  has(key) { return this.groups.has(key); }

  /** copy the groups into the draw buffers (only when something changed) */
  sync() {
    if (!this.dirty) return;
    this.dirty = false;
    let n = 0;
    for (const arr of this.groups.values()) {
      for (let i = 0; i < arr.length && n < this.cap; i += 7, n++) {
        this.pos[n * 3] = arr[i]; this.pos[n * 3 + 1] = arr[i + 1]; this.pos[n * 3 + 2] = arr[i + 2];
        this.size[n] = arr[i + 3];
        this.col[n * 3] = arr[i + 4]; this.col[n * 3 + 1] = arr[i + 5]; this.col[n * 3 + 2] = arr[i + 6];
      }
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
    g.setDrawRange(0, n);
  }

  dispose() {
    if (this.points.parent) this.points.parent.remove(this.points);
    this.points.geometry.dispose(); this.points.material.dispose();
  }
}
