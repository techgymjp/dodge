import { CFG } from './config.js';
import { play } from './audio.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const HOME_X = -.3, BALL_X = .16, HAND_Z = -.5;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };

// 構え。両肩を結ぶ線で球の高さが分かる：水平=まっすぐ、球の側が下=山なり、球の側が上=足元
const WIND = {
  straight: { uz: 0, rz: -1.55, lz: 1.55, uy: -.12 },
  arch: { uz: .5, rz: -1.5, lz: 1.5, ux: -.12, uy: -.12 },
  low: { uz: -.5, rz: -1.75, lz: 1.35, ux: .1, uy: -.12 },
};

export class Game {
  constructor(world, ui) {
    this.w = world; this.ui = ui; this.t = 0; this.state = 'idle'; this.stop = 0; this.shake = 0; this.zoom = 0; this.focus = 0;
    this.v = new world.T.Vector3(); this.a = new world.T.Vector3(); this.p0 = new world.T.Vector3(); this.vel = new world.T.Vector3(); this.camP = new world.T.Vector3(0, 3.3, 5); this.look = new world.T.Vector3();
    this.home();
  }
  home() { this.state = 'idle'; this.w.spot.visible = this.w.ring.visible = false; this.resetMe(); this.w.opp.root.position.x = 0; this.w.opp.target = {}; this.w.ball.visible = true; }
  resetMe() { this.mode = 'stand'; this.modeAt = -9; this.pressAt = null; this.lock = 0; this.slide = 0; this.mx = HOME_X; }
  start() {
    this.queue = [...CFG.FIRST, ...shuffle([...CFG.REST])].slice(0, CFG.BALLS); this.n = 0; this.caught = 0; this.hits = 0; this.log = []; this.resetMe();
    this.ui.hud(this); play('whistle'); this.go('ready', .5);
  }
  go(s, extra = 0) { this.state = s; this.at = this.t; this.extra = extra; }
  get el() { return this.t - this.at; }
  active() { return this.state !== 'idle' && this.state !== 'over'; }
  aiming() { return this.state === 'hold'; }

  // ---- 入力 ----
  stamp(ts) { return this.stop > 0 ? this.t : this.t + clamp((ts - this.now) / 1000, -.03, .05); }
  press(ts) {
    if (!this.active()) return;
    const t = this.stamp(ts);
    if (this.state === 'pop') { if (this.el > CFG.POP_WAIT) this.take(false); return; }
    if (this.state === 'hold' || this.state === 'throw' || this.t < this.lock) return;
    this.mode = 'catch'; this.modeAt = this.t; this.pressAt = t; this.lock = this.t + CFG.CATCH_LOCK;
  }
  swipe(dx, dy) {
    if (!this.active()) return true;
    if (this.state === 'hold') { if (dy > -Math.abs(dx) * .35) return false; this.throwBack(dx, dy); return true; }
    if (Math.abs(dx) < Math.abs(dy) * .8) return false;
    this.dodge(Math.sign(dx)); return true;
  }
  dodge(d) {
    if (!this.active() || this.state === 'hold' || this.state === 'throw' || this.state === 'pop') return;
    const convert = this.mode === 'catch' && this.pressAt !== null && this.t - this.pressAt < CFG.SWIPE_CONVERT;
    if (this.t < this.lock && !convert) return; // 受ける構えとよけるは、どちらか1つだけ
    this.mode = 'dodge'; this.dir = d; this.modeAt = this.t; this.pressAt = null; this.lock = this.t + CFG.DODGE_LOCK;
    play('step'); this.w.dust(this.mx, .1, 5, .6);
  }
  throwKey() { if (this.state === 'hold') this.throwBack(0, 0); }

  // ---- 受けた ----
  take(perfect) {
    const W = this.w; this.perfect = perfect; this.caught++; this.mode = 'hug'; this.modeAt = this.t; this.pressAt = null; this.lock = 0; this.mx = HOME_X;
    this.stop = perfect ? CFG.STOP_PERFECT : CFG.STOP_CATCH; this.shake = perfect ? 1 : .45; this.focus = perfect ? 1 : .5; this.slide = perfect ? CFG.SLIDE : CFG.SLIDE * .4;
    this.hugPose(1); W.ball.getWorldPosition(this.v); W.burst(this.v, perfect ? 2.1 : 1.2);
    W.dust(HOME_X, .1, perfect ? CFG.DUST : 9, perfect ? 1.35 : .8);
    play(perfect ? 'catch' : 'grab'); buzz(perfect ? 45 : 20);
    this.ui.word(perfect ? 'perfect' : 'catchW', perfect ? 'big' : ''); this.ui.hud(this);
    this.go('hold'); this.ui.rearm(); this.ui.hint(this.hits < 2 ? 'aim' : null);
    W.spot.visible = W.ring.visible = false;
  }
  hugPose(k) {
    const m = this.w.me, t = { rx: -1.35, rz: .5, lx: -1.35, lz: -.5, ux: .22, sp: .22, y: -.05, kr: -.25, kl: .3 }; m.target = t;
    if (k === 1) { m.pose(1, 40); m.root.rotation.y = Math.PI - .75; }
    this.w.ball.position.set(this.mx + .44, .8, m.root.position.z - .36);
  }

  // ---- 投げ返す ----
  throwBack(dx, dy) {
    const W = this.w, o = W.opp.root.position; let x = o.x;
    if (dy < 0) { // はじいた向きを、画面の上で相手の位置まで延ばす
      const P = p => { this.v.copy(p).project(W.cam); return [(this.v.x + 1) * innerWidth / 2, (1 - this.v.y) * innerHeight / 2]; };
      const s = P(W.ball.position), q = P(this.a.set(o.x, .8, o.z)), q1 = P(this.a.set(o.x + 1, .8, o.z));
      const px = s[0] + dx / dy * (q[1] - s[1]), d = (px - q[0]) / (q1[0] - q[0]);
      x = o.x + clamp(Math.abs(d) < CFG.AIM_RANGE ? d * (1 - CFG.AIM_ASSIST) : d, -4, 4);
    }
    const k = clamp((this.el - CFG.THROW_FAST_UNTIL) / (CFG.THROW_SLOW_AT - CFG.THROW_FAST_UNTIL), 0, 1);
    this.speed = lerp(CFG.THROW_FAST, CFG.THROW_SLOW, k) * (this.perfect ? CFG.PERFECT_BOOST : 1);
    this.aimX = x; this.released = false; this.mode = 'throw'; this.modeAt = this.t; this.ui.hint(null); this.go('throw');
    this.run = o.x >= x ? 1 : -1; if (Math.abs(o.x + this.run) > 2) this.run *= -1;
  }

  finish(kind) { this.log.push(kind); this.n++; this.ui.hud(this); this.w.spot.visible = this.w.ring.visible = false; this.go('after'); }

  // ---- 毎フレーム ----
  update(real, now = performance.now()) {
    this.now = now; let dt = real;
    if (this.stop > 0) { this.stop -= real; dt = 0; if (this.stop < 0) { dt = -this.stop; this.stop = 0; } }
    this.t += dt; const W = this.w, me = W.me, opp = W.opp, b = W.ball, el = this.el;
    this.w.fx(dt || real * .18); // 止まっている間も砂だけは少し動く

    switch (this.state) {
      case 'idle': b.position.set(.42, .19, -.9); opp.target = { rz: -.3, lz: 2.4 + Math.sin(this.t * 7) * .35, y: Math.abs(Math.sin(this.t * 3)) * .05 }; break;
      case 'ready':
        opp.target = { rx: -1.1, rz: .25, lx: -1.1, lz: -.25, y: Math.abs(Math.sin(this.t * 6)) * .05 }; this.oppHold(); opp.root.position.x += -opp.root.position.x * Math.min(1, dt * 7);
        if (el > CFG.READY + this.extra) { this.type = this.queue[this.n]; this.go('wind'); }
        break;
      case 'wind': {
        opp.target = { ...WIND[this.type], kl: -.5, kr: .25, y: 0 }; this.oppHold(); opp.root.position.x *= Math.exp(-dt * 7);
        if (el > CFG.WINDUP) {
          const c = this.c = CFG.BALL[this.type]; this.p0.copy(b.position); this.dur = c.time * (1 - CFG.SPEED_UP * this.n); this.T = this.t + this.dur;
          this.a.set(BALL_X, c.y, HAND_Z); this.end = this.a.clone(); play('whoosh', 1, this.type === 'arch' ? .7 : 1.05); W.dust(opp.root.position.x, CFG.OPP_Z, 6, .7);
          W.spot.visible = W.ring.visible = true; W.spot.position.x = W.ring.position.x = BALL_X; W.spot.position.z = W.ring.position.z = HAND_Z; W.spot.scale.setScalar(.3);
          if (this.n === 0) this.ui.hint('press'); this.go('fly');
        }
        break;
      }
      case 'fly': this.fly(dt); break;
      case 'pop': {
        this.vel.y -= CFG.POP_GRAVITY * dt; b.position.addScaledVector(this.vel, dt); b.rotation.x += dt * 9;
        me.target = { rx: -2.3, rz: .15, lx: -2.3, lz: -.15, ux: -.15, sp: .15 };
        if (b.position.y < W.R) { b.position.y = W.R; this.vel.set(.9, 1.6, -.4); play('bounce'); W.dust(b.position.x, b.position.z, 6, .6); this.ui.word('drop'); this.mode = 'stand'; this.free = true; this.finish('drop'); }
        break;
      }
      case 'hold':
        opp.root.position.x = Math.sin(el * 2.6) * .7; opp.target = { rx: -.9, rz: -.5, lx: -.9, lz: .5, y: Math.abs(Math.sin(el * 11)) * .07, kr: Math.sin(el * 11) * .4, kl: -Math.sin(el * 11) * .4 };
        if (el > CFG.THROW_LIMIT) this.throwBack(0, 0);
        break;
      case 'throw': this.throwing(dt); break;
      case 'after':
        this.loose(dt); if (this.oppHit) opp.target = { rz: -2.5, lz: 2.5, y: Math.abs(Math.sin(el * 8)) * .16 * Math.max(0, 1 - el) };
        else opp.target = { y: Math.abs(Math.sin(this.t * 6)) * .03 };
        if (el > 1.05) { this.oppHit = false; if (this.n >= CFG.BALLS) { this.state = 'over'; play('whistle', 1, .92); this.mode = 'stand'; this.ui.over(this); } else { b.visible = true; this.go('ready'); } }
        break;
      case 'over': opp.target = { rz: -.3, lz: 2.4 + Math.sin(this.t * 7) * .35 }; this.loose(dt); break;
    }
    this.moveMe(dt); opp.pose(dt, this.state === 'throw' || this.state === 'after' ? 16 : 9); if (this.state === 'ready' || this.state === 'wind') this.oppHold();
    this.camera(real, dt);
  }
  oppHold() {
    const o = this.w.opp, b = this.w.ball; o.root.updateMatrixWorld(true);
    if (this.state === 'ready') { b.position.set(o.root.position.x, .82 * 1.18, CFG.OPP_Z + .5); return; }
    o.armR.hand.getWorldPosition(this.v); b.position.lerp(this.v, Math.min(1, this.el * 6));
  }
  fly(dt) {
    const W = this.w, b = W.ball, t = this.t, T = this.T, c = this.c, u = 1 - (T - t) / this.dur;
    W.opp.target = { rx: -1.7 * (1 - Math.min(1, u * 1.4)), rz: .2, lz: .5, ux: .4 * (1 - u), kr: -.4 * (1 - u) };
    W.ring.scale.setScalar(.3 + Math.max(0, 1 - u) * 1.5); W.ring.material.opacity = clamp(u * 3, 0, .95);
    b.rotation.x += dt * 14;
    const put = q => { b.position.lerpVectors(this.p0, this.end, q); b.position.y += 4 * c.hump * q * (1 - q); };
    if (u <= 1) { put(u); return; }
    // 届いた。よける・受ける・当たるのどれか1つに決まる
    const dodged = this.mode === 'dodge' && T - this.modeAt >= CFG.DODGE_FROM && T - this.modeAt <= CFG.DODGE_TO;
    if (dodged) {
      this.vel.subVectors(this.end, this.p0).divideScalar(this.dur); this.vel.y -= 4 * c.hump / this.dur; this.free = true; put(1);
      play('whoosh', .8, 1.5); this.ui.hint(null); this.ui.word('safe'); this.finish('safe'); return;
    }
    b.position.copy(this.end); b.position.z += Math.min(.2, (t - T) * 3);
    if (this.pressAt !== null) {
      const e = this.pressAt - T;
      if (e >= -c.early && e <= c.late) {
        if (t < this.pressAt + CFG.SWIPE_GRACE) return; // はじきかどうかを見分けている
        this.ui.hint(null);
        if (Math.abs(e) <= c.perfect) return this.take(true);
        this.stop = CFG.STOP_FUMBLE; this.vel.set(.25, CFG.POP_UP, -.35); b.position.y = Math.max(.85, c.y); play('fumble'); buzz(12); W.burst(b.position, .9); W.dust(HOME_X, 0, 5, .6);
        this.ui.word('fumble', '', e < 0 ? 'early' : 'late'); W.spot.visible = W.ring.visible = false; this.pressAt = null; this.lock = 0; this.mode = 'pop'; this.go('pop'); return;
      }
    }
    if (t - T > c.late || (this.pressAt !== null && this.pressAt < T - c.early)) {
      
      this.ui.hint(null); this.vel.set((Math.random() - .3) * 1.2, 3.4, -2.2); this.free = true; W.me.poyon(.32); play('poyon'); buzz(20); W.dust(this.mx, .1, 7, .7);
      this.ui.word('hitme', '', this.pressAt !== null ? 'early' : null); this.mode = 'stand'; this.lock = 0; this.finish('hit');
    }
  }
  throwing(dt) {
    const W = this.w, b = W.ball, o = W.opp, el = this.el;
    if (!this.released) {
      if (el < .1) { this.w.ball.position.set(this.mx + .45, 1.0 + el * 3, .15); return; }
      this.released = true; this.p0.copy(b.position); this.end = this.a.set(this.aimX, .82, CFG.OPP_Z).clone(); this.dur = this.p0.distanceTo(this.end) / this.speed; this.t0 = this.t; play('throw', 1, clamp(this.speed / 22, .7, 1.4)); W.dust(this.mx, 0, 7, .9);
    }
    const s = this.t - this.t0, u = s / this.dur; b.position.lerpVectors(this.p0, this.end, u); b.position.y += 1.6 / this.speed * 4 * u * (1 - u) * 2; b.rotation.x -= dt * 25;
    if (s > CFG.OPP_REACT) { o.root.position.x += this.run * CFG.OPP_RUN * dt; o.target = { bz: -this.run * .3, rz: -1, lz: 1, kr: Math.sin(s * 25) * .7, kl: -Math.sin(s * 25) * .7 }; }
    if (u >= 1) {
      this.free = true;
      if (Math.abs(b.position.x - o.root.position.x) < CFG.HIT_RADIUS) {
        this.hits++; this.oppHit = true; this.stop = CFG.STOP_HIT; this.shake = .5; o.poyon(.36); this.v.copy(b.position); W.burst(this.v, 2.4); W.dust(o.root.position.x, CFG.OPP_Z, 14, 1.1);
        this.vel.set((b.position.x - o.root.position.x) * 3, 4.2, 3); play('hit'); buzz(30); this.ui.word('hit', 'big'); this.finish('score');
      } else { this.vel.subVectors(this.end, this.p0).normalize().multiplyScalar(this.speed); this.ui.word('miss'); this.finish('catch'); }
    }
  }
  loose(dt) { // 転がる球
    if (!this.free) return; const b = this.w.ball, R = this.w.R;
    this.vel.y -= 11 * dt; b.position.addScaledVector(this.vel, dt); b.rotation.x += this.vel.z * dt * 4;
    if (b.position.y < R) { b.position.y = R; if (this.vel.y < -1.2) play('bounce', .5); this.vel.y *= -.55; this.vel.x *= .8; this.vel.z *= .8; }
    if (b.position.z > 4) b.visible = false;
  }
  moveMe(dt) {
    const W = this.w, m = W.me, t = this.t, k = t - this.modeAt; let x = HOME_X, yaw = Math.PI, tg = { rx: -.75, rz: -.3, lx: -.75, lz: .3, ux: .12, sp: .14, y: -.03 + Math.abs(Math.sin(t * 5)) * .025 };
    if (this.state === 'idle') tg = { rz: -.25, lz: .25, y: Math.abs(Math.sin(t * 2.4)) * .03 };
    if (this.mode === 'catch') { tg = { rx: -1.45, rz: .28, lx: -1.45, lz: -.28, ux: .2, sp: .22, y: -.06 }; if (t > this.lock) { this.mode = 'stand'; this.pressAt = null; } }
    else if (this.mode === 'dodge') { if (k < CFG.DODGE_TO) x = HOME_X + this.dir * CFG.DODGE_DIST + (this.dir > 0 ? .25 : 0); else if (t > this.lock) this.mode = 'stand'; tg = { bz: this.dir * .42 * Math.max(0, 1 - k * 2.2), rz: -1.5, lz: 1.5, sp: .35, y: k < .22 ? Math.sin(k / .22 * Math.PI) * .22 : 0 }; }
    else if (this.mode === 'hug') { yaw = Math.PI - .75; const q = clamp(k / .3, 0, 1); if (k < .28) tg = m.target; else tg = { rx: -2.7, rz: -.35, lx: -1.5, lz: .1, ux: -.12, uy: -.3, sp: .2, kr: .3, kl: -.3 }; W.ball.position.set(this.mx + .44, lerp(.8, 1.32, q * q), m.root.position.z + lerp(-.36, .05, q)); }
    else if (this.mode === 'throw') { tg = k < .1 ? { rx: -2.9, rz: -.2, lx: -1.5, ux: -.25, kl: -.6 } : { rx: -.5, rz: .4, lx: .4, ux: .55, kr: .5, kl: -.4 }; if (k > .55) this.mode = 'stand'; }
    this.mx += (x - this.mx) * (1 - Math.exp(-dt * (this.mode === 'dodge' ? 17 : 9)));
    if (this.mode !== 'hug') this.slide *= Math.exp(-dt * 4);
    const z = this.mode === 'hug' ? this.slide * (1 - Math.exp(-k * 11)) : this.slide;
    if (this.mode === 'hug' && this.perfect && k < .22 && dt && Math.random() < .7) W.dust(this.mx, z, 1, .5);
    m.root.position.set(this.mx, 0, z); m.root.rotation.y += (yaw - m.root.rotation.y) * (1 - Math.exp(-dt * 12)); m.target = tg; m.pose(dt, this.mode === 'dodge' || this.mode === 'catch' ? 30 : 17);
  }
  camera(real, dt) {
    const W = this.w, c = W.cam, wind = this.state === 'wind'; this.zoom += ((wind ? 1 : 0) - this.zoom) * Math.min(1, real * 4);
    this.focus *= this.stop > 0 ? 1 : Math.exp(-dt * 5); this.shake *= Math.exp(-real * 11);
    const f = this.focus, sh = this.shake * CFG.SHAKE, r = () => (Math.random() - .5) * 2 * sh;
    if (this.state === 'idle') { this.camP.set(.95, 1.9, 5.3); this.look.set(.02, .72, -3); }
    else { this.camP.lerp(this.v.set(lerp(.2, .75, f) + this.mx * .45 + .13, lerp(3.25, 2.5, f), lerp(5.1, 3.7, f)), Math.min(1, real * (f > .3 ? 30 : 8))); this.look.set(lerp(.02, .05, f) + this.mx * .25, lerp(.95, .85, f), lerp(-3.2, -1.2, f)); }
    c.position.copy(this.camP); c.position.x += r(); c.position.y += r(); c.lookAt(this.look);
    const fov = (c.aspect < .75 ? 51 : 45) - this.zoom * 5 - f * 4; if (Math.abs(fov - c.fov) > .02) { c.fov = fov; c.updateProjectionMatrix(); }
  }
}
