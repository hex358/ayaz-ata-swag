// Keyboard + touch + gamepad, folded into one small state.
// Touch: hold left/right third to steer (spin in the air), hold the centre to load a jump
// and let go to pop, swipe up = instant jump, swipe up/down in the air = flips,
// two-finger tap = grab, both sides = brake.

export class Input {
  constructor(el) {
    this.keys = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.touch = { left: false, right: false, grab: false, flip: 0, flipT: 0, jump: false, jumpNow: false, jumpRelease: false, tap: false };
    this.touches = new Map();
    this.any = false;
    this.bot = null; // automated driver for smoke tests
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code); this.pressed.add(e.code); this.any = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      if (!this.keys.delete(e.code)) return;
      // a Space held through a screen change (start, resume, leaving a house) never pops
      if (e.code === 'Space' && this.spaceBlocked) { this.spaceBlocked = false; return; }
      this.released.add(e.code);
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.spaceBlocked = false; }); // losing focus drops a loaded jump, no pop

    const opts = { passive: false };
    el.addEventListener('touchstart', (e) => this._ts(e), opts);
    el.addEventListener('touchmove', (e) => this._tm(e), opts);
    el.addEventListener('touchend', (e) => this._te(e), opts);
    el.addEventListener('touchcancel', (e) => this._te(e), opts);
    this.isTouch = matchMedia('(pointer: coarse)').matches;
  }

  _zone(x) { const w = window.innerWidth; return x < w * 0.36 ? 'L' : x > w * 0.64 ? 'R' : 'C'; }
  _ts(e) {
    if (e.target.closest && e.target.closest('button, a, input, select, .ui-hit')) return;
    e.preventDefault();
    this.any = true;
    for (const t of e.changedTouches) this.touches.set(t.identifier, { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, t0: performance.now(), zone: this._zone(t.clientX), swiped: false });
    if (this.touches.size >= 2) {
      const zones = [...this.touches.values()].map((t) => t.zone);
      if (!(zones.includes('L') && zones.includes('R'))) this.touch.grab = true;
    }
    this.touch.tap = true;
    for (const t of e.changedTouches) { const tt = this.touches.get(t.identifier); if (tt.zone === 'C') this.touch.jump = true; }
  }
  _tm(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const tt = this.touches.get(t.identifier); if (!tt) continue;
      tt.x = t.clientX; tt.y = t.clientY;
      const dy = tt.y - tt.y0;
      if (!tt.swiped && Math.abs(dy) > 40) {
        tt.swiped = true;
        if (dy < 0) { this.touch.jump = true; this.touch.jumpNow = true; this.touch.flip = 1; } else this.touch.flip = -1;
        this.touch.flipT = 0.45;
      }
    }
  }
  _te(e) {
    for (const t of e.changedTouches) {
      const tt = this.touches.get(t.identifier);
      if (tt && tt.zone === 'C' && !tt.swiped && !tt.blocked) this.touch.jumpRelease = true;
      this.touches.delete(t.identifier);
    }
    if (this.touches.size < 2) this.touch.grab = false;
  }

  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  hit(...codes) { return codes.some((c) => this.pressed.has(c)); }
  up(...codes) { return codes.some((c) => this.released.has(c)); }

  /** sample once per frame */
  read(dt) {
    if (this.bot) { const o = this.bot(dt); o.pause = this.hit('Escape', 'KeyP'); this.pressed.clear(); this.released.clear(); return o; }
    let steer = 0;
    if (this.down('ArrowLeft', 'KeyA')) steer -= 1;
    if (this.down('ArrowRight', 'KeyD')) steer += 1;
    let tL = false, tR = false, tC = false;
    for (const t of this.touches.values()) {
      if (t.swiped || t.blocked) continue;
      if (t.zone === 'L') tL = true; else if (t.zone === 'R') tR = true; else tC = true;
    }
    const both = tL && tR;
    if (!both) { if (tL) steer -= 1; if (tR) steer += 1; }
    // gamepad
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g) : null;
    let gJump = false, gHeld = false, gRel = false, gGrab = false, gFlip = 0, gTuck = false, gBrake = false;
    if (gp) {
      const ax = gp.axes[0] || 0; if (Math.abs(ax) > 0.2) steer = ax;
      const ay = gp.axes[1] || 0; if (ay < -0.5) { gFlip = 1; gTuck = true; } if (ay > 0.5) { gFlip = -1; gBrake = true; }
      gHeld = !!gp.buttons[0]?.pressed;
      gJump = gHeld && !this._gpJump; gRel = !gHeld && !!this._gpJump; this._gpJump = gHeld;
      gGrab = gp.buttons[2]?.pressed || gp.buttons[5]?.pressed;
    }
    const up = this.down('ArrowUp', 'KeyW');
    const dn = this.down('ArrowDown', 'KeyS');
    this.touch.flipT = Math.max(0, this.touch.flipT - dt);
    const tFlip = this.touch.flipT > 0 ? this.touch.flip : 0;
    const out = {
      steer: Math.max(-1, Math.min(1, steer)),
      tuck: up || gTuck,
      brake: dn || both || gBrake,
      flip: (up ? 1 : 0) - (dn ? 1 : 0) + tFlip + gFlip,
      jump: this.hit('Space') || this.touch.jump || gJump,       // press edge (menus, old drivers)
      jumpHeld: (this.down('Space') && !this.spaceBlocked) || tC || gHeld,              // loading a jump
      jumpRelease: this.up('Space') || this.touch.jumpRelease || gRel, // let go: pop
      jumpNow: this.touch.jumpNow,                              // swipe up: pop at once
      grab: this.down('ShiftLeft', 'ShiftRight', 'KeyJ', 'KeyK') || this.touch.grab || gGrab,
      pause: this.hit('Escape', 'KeyP'),
      confirm: this.hit('Space', 'Enter') || this.touch.tap,
      photo: this.hit('KeyF'),                                   // side quest «Photographer»
    };
    this.touch.jump = false;
    this.touch.jumpNow = false;
    this.touch.jumpRelease = false;
    this.touch.tap = false;
    this.pressed.clear();
    this.released.clear();
    return out;
  }

  clearPressed() {
    this.pressed.clear(); this.released.clear();
    this.touch.jump = false; this.touch.jumpNow = false; this.touch.jumpRelease = false; this.touch.tap = false;
    // whatever is still held from the last screen must be let go before it loads a jump
    this.spaceBlocked = this.keys.has('Space');
    for (const t of this.touches.values()) if (t.zone === 'C') t.blocked = true;
  }
}
