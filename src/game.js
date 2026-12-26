import { CFG } from './config.js';
import { play, duck, music, musicRate } from './audio.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const HOME_X = -.28, BALL_X = .02, HAND_Z = -.5;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };

// 構え。両肩を結ぶ線で球の高さが分かる：水平=まっすぐ、球の側が下=山なり、球の側が上=足元
const WIND = {
  straight: { uz: 0, rz: -1.55, lz: 1.5, uy: -.3, hy: -.4, er: .1, el: .1, c: .3, sp: .2 },
  arch: { uz: .5, rz: -1.45, lz: 1.5, ux: -.12, uy: -.25, hy: -.35, er: .1, el: .1, c: .45, sp: .2 },
  low: { uz: -.5, rz: -1.75, lz: 1.35, ux: -.05, uy: -.3, hy: -.4, er: .1, el: .1, c: .3, sp: .2 },
};

// 投げる瞬間。足 → 腰 → 肩 → ひじ → 手首の順に力が伝わる
const WHIP = {
  straight: { rx: -1.75, rz: -.75, er: .75, wr: -.5 }, arch: { rx: -1.15, rz: -.25, er: .35, wr: .4 }, low: { rx: -2.1, rz: -.5, er: .7, wr: -.6 },
};

export class Game {
  constructor(world, ui) {
    this.w = world; this.ui = ui; this.t = 0; this.state = 'idle'; this.stop = 0; this.shake = 0; this.zoom = 0; this.focus = 0;
    this.v = new world.T.Vector3(); this.a = new world.T.Vector3(); this.p0 = new world.T.Vector3(); this.vel = new world.T.Vector3(); this.camP = new world.T.Vector3(0, 3.3, 5); this.look = new world.T.Vector3();
    this.home();
  }
  home() { this.state = 'idle'; this.w.spot.visible = this.w.ring.visible = false; this.resetMe(); this.cut = null; this.w.opp.root.position.x = 0; this.w.opp.target = {}; this.w.opp.ik = {}; this.w.me.ik = {}; this.oppHit = false; this.free = false; this.w.ball.visible = true; }
  resetMe() { this.mode = 'stand'; this.modeAt = -9; this.pressAt = null; this.lock = 0; this.slide = 0; this.mx = HOME_X; }
  start() {
    this.queue = [...CFG.FIRST, ...shuffle([...CFG.REST])].slice(0, CFG.BALLS); this.n = 0; this.caught = 0; this.hits = 0; this.log = []; this.streak = 0; this.best = 0; this.resetMe(); this.plan(); music(true); musicRate(1);
    this.ui.hud(this); play('whistle'); this.go('ready', .5);
  }
  // 見せかけの構えと緩急を、試合ごとに決めておく
  plan() {
    const pick = a => a[Math.floor(Math.random() * a.length)], F = CFG.FAKE_FROM, fakes = shuffle(Array.from({ length: CFG.BALLS - F }, (_, i) => i + F)).slice(0, CFG.FAKES);
    this.acts = this.queue.map((type, i) => {
      const fake = fakes.includes(i) ? pick(['straight', 'arch', 'low'].filter(k => k !== type)) : null, v = i >= CFG.VARY_FROM;
      return { type, fake, wind: CFG.WINDUP * (fake ? CFG.FAKE_WIND : v ? pick(CFG.WIND_VARY) : 1), pace: i === CFG.BALLS - 1 ? CFG.LAST_PACE : v ? pick(CFG.PACE_VARY) : 1 };
    });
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
    const W = this.w; this.perfect = perfect; this.streak = perfect ? Math.min(99, this.streak + 1) : 0; this.best = Math.max(this.best, this.streak); const sk = perfect ? Math.min(CFG.STREAK_MAX, this.streak) - 1 : 0; this.caught++; this.mode = 'hug'; this.modeAt = this.t; this.pressAt = null; this.lock = 0; this.mx = HOME_X;
    this.stop = perfect ? CFG.STOP_PERFECT + CFG.STREAK_STOP * sk : CFG.STOP_CATCH; duck(this.stop + (perfect ? .22 : .05)); this.shake = perfect ? 1 : .45; this.focus = perfect ? 1 : .5; this.slide = perfect ? CFG.SLIDE : CFG.SLIDE * .4;
    this.hugPose(1); W.ball.getWorldPosition(this.v); W.burst(this.v, perfect ? 2.1 + sk * .4 : 1.2);
    W.dust(HOME_X, .1, perfect ? CFG.DUST + sk * 7 : 9, perfect ? 1.35 + sk * .15 : .8);
    play(perfect ? 'catch' : 'grab'); if (sk) play('chime', .8, 2 ** ([0, 0, 4, 7, 12][sk] / 12)); buzz(perfect ? 45 : 20);
    this.ui.word(perfect ? 'perfect' : 'catchW', perfect ? 'big' : '', sk ? '×' + this.streak : null); this.ui.hud(this);
    this.go('hold'); this.ui.rearm(); this.ui.hint(this.hits < 2 ? 'aim' : null);
    W.spot.visible = W.ring.visible = false;
  }
  hugPose(k) {
    const m = this.w.me, t = { rx: -.75, rz: .16, lx: -.75, lz: -.16, e: 1.05, ux: .16, sp: .2, c: .6, kr: -.3, kl: .3 }; m.target = t;
    this.hugBall(0); m.root.rotation.y = Math.PI - .6; this.grip(m, true); m.pose(.05, 34); m.kick('ux', 5); m.kick('hf', -1.2);
  }

  // 受けた球は胸から利き手の肩口へ。手は球に合わせて動く
  hugBall(q) { const z = this.w.me.root.position.z, e = q * q * (3 - 2 * q); this.w.ball.position.set(this.mx + lerp(.25, .33, e), lerp(.95, 1.32, e) + Math.sin(q * Math.PI) * .03, z + lerp(-.3, .13, e)); }
  // 両手（または利き手）で球を持つ
  grip(kid, both) {
    const b = this.w.ball.position, a = kid.root.rotation.y, R = .15, rx = -Math.cos(a), rz = Math.sin(a), fx = Math.sin(a), fz = Math.cos(a);
    this.hr ??= {}; const h = this.hr[kid.root.id] ??= [this.v.clone(), this.v.clone()];
    if (both) { h[0].set(b.x + rx * R - fx * .03, b.y - .03, b.z + rz * R - fz * .03); h[1].set(b.x - rx * R - fx * .03, b.y - .03, b.z - rz * R - fz * .03); kid.ik = { R: h[0], L: h[1] }; }
    else { h[0].set(b.x - fx * R * .75 + rx * .04, b.y - .06, b.z - fz * R * .75 + rz * .04); kid.ik = { R: h[0] }; }
  }

  // ---- 投げ返す ----
  throwBack(dx, dy) {
    const W = this.w, o = W.opp.root.position; let x = o.x;
    if (dy < 0) { // はじいた向きを、画面の上で相手の位置まで延ばす
      const P = p => { this.v.copy(p).project(W.cam); return [(this.v.x + 1) * innerWidth / 2, (1 - this.v.y) * innerHeight / 2]; };
      const s = P(W.ball.position), q = P(this.a.set(o.x, .95, o.z)), q1 = P(this.a.set(o.x + 1, .95, o.z));
      const px = s[0] + dx / dy * (q[1] - s[1]), d = (px - q[0]) / (q1[0] - q[0]);
      x = o.x + clamp(Math.abs(d) < CFG.AIM_RANGE ? d * (1 - CFG.AIM_ASSIST) : d, -4, 4);
    }
    const k = clamp((this.el - CFG.THROW_FAST_UNTIL) / (CFG.THROW_SLOW_AT - CFG.THROW_FAST_UNTIL), 0, 1);
    this.speed = lerp(CFG.THROW_FAST, CFG.THROW_SLOW, k) * (this.perfect ? CFG.PERFECT_BOOST + CFG.STREAK_BOOST * (Math.min(CFG.STREAK_MAX, this.streak) - 1) : 1);
    this.aimX = x; this.released = false; this.mode = 'throw'; this.modeAt = this.t; this.ui.hint(null); this.go('throw');
    this.run = o.x >= x ? 1 : -1; if (Math.abs(o.x + this.run) > 2) this.run *= -1;
  }

  finish(kind) { if (kind === 'hit' || kind === 'drop') this.streak = 0; this.log.push(kind); this.n++; this.ui.hud(this); this.w.spot.visible = this.w.ring.visible = false; this.go('after'); }

  // ---- 毎フレーム ----
  update(real, now = performance.now()) {
    this.now = now; let dt = real;
    if (this.stop > 0) { this.stop -= real; dt = 0; if (this.stop < 0) { dt = -this.stop; this.stop = 0; } }
    this.t += dt; const W = this.w, me = W.me, opp = W.opp, b = W.ball, el = this.el;
    this.w.fx(dt || real * .18); // 止まっている間も砂だけは少し動く

    switch (this.state) {
      case 'idle': b.position.set(HOME_X + .03, .9, .27); b.rotation.set(.3, .4, 0); opp.target = { lz: 2.3, el: .5 + Math.sin(this.t * 8) * .4, lx: -.2, hr: .1 }; opp.face = 'smile'; opp.look = W.cam.position; break;
      case 'ready':
        opp.face = 'calm'; opp.look = el < .3 ? b.position : me.head.getWorldPosition(this.lookO ??= this.v.clone()); this.cut = null;
        opp.target = { rx: -.7, rz: .12, lx: -.7, lz: -.12, e: 1.1, c: .15 + Math.sin(this.t * 6) * .06, sp: .1 }; this.oppHold(); opp.root.position.x += -opp.root.position.x * Math.min(1, dt * 7);
        if (el > CFG.READY + this.extra) { this.act = this.acts[this.n]; this.type = this.act.type; this.turned = false; if (this.n === CFG.BALLS - 3) musicRate(CFG.BGM_LAST_RATE); this.go('wind'); }
        break;
      case 'wind': {
        const real = !this.act.fake || el > this.act.wind - CFG.FAKE_LEFT; if (this.act.fake && real && !this.turned) { this.turned = true; play('step'); W.dust(opp.root.position.x, CFG.OPP_Z, 4, .5); }
        opp.target = { ...WIND[real ? this.type : this.act.fake], kl: -.2, kr: .35, hx: -.05, hf: -.06 };
        const left = this.act.wind - el; opp.ik = {}; opp.face = this.act.fake && !real && el > .45 ? 'sly' : 'focus'; opp.look = me.head.getWorldPosition(this.lookO ??= this.v.clone());
        if (el < .22) Object.assign(opp.target, { rx: -.7, rz: .1, lx: -.7, lz: -.1, er: 1.2, el: 1.2, uz: 0, hy: -.25, uy: -.2, c: .2, kl: -.35 }); // 球を引き寄せて体重を後ろへ
        if (left < .3) Object.assign(opp.target, { kl: -.85, kr: .5, hf: .05, hx: 0 }); // 踏み出す
        if (left < .17) { opp.target.hy = .35; opp.face = 'effort'; }
        if (left < .1) Object.assign(opp.target, WHIP[this.type], { uy: .15, ux: .15, uz: (opp.target.uz || 0) * .5, lx: .2, lz: .7, el: .9 });
        this.oppHold(); opp.root.position.x *= Math.exp(-dt * 7);
        if (el > this.act.wind) {
          const c = this.c = CFG.BALL[this.type]; this.p0.copy(b.position); this.dur = c.time * this.act.pace * (1 - CFG.SPEED_UP * this.n); this.T = this.t + this.dur;
          this.a.set(BALL_X, c.y, HAND_Z); this.end = this.a.clone(); play('whoosh', 1, this.type === 'arch' ? .7 : 1.05); W.dust(opp.root.position.x, CFG.OPP_Z, 6, .7);
          W.spot.visible = W.ring.visible = true; W.spot.position.x = W.ring.position.x = BALL_X; W.spot.position.z = W.ring.position.z = HAND_Z; W.spot.scale.setScalar(.3);
          if (this.n === 0) this.ui.hint('press'); this.go('fly');
        }
        break;
      }
      case 'fly': this.fly(dt); break;
      case 'pop': {
        this.vel.y -= CFG.POP_GRAVITY * dt; b.position.addScaledVector(this.vel, dt); b.rotation.x += dt * 9;
        me.target = { rx: -2.2, rz: .12, lx: -2.2, lz: -.12, e: .45, ux: -.12 };
        if (b.position.y < W.R) { b.position.y = W.R; this.vel.set(.9, 1.6, -.4); play('bounce'); W.dust(b.position.x, b.position.z, 6, .6); this.ui.word('drop'); this.mode = 'stand'; this.free = true; this.finish('drop'); }
        break;
      }
      case 'hold':
        opp.face = el < .5 ? (this.perfect ? 'surprise' : 'oops') : 'focus'; opp.look = b.position;
        opp.root.position.x = Math.sin(el * 2.6) * .7; opp.target = { rx: -.5, rz: -.4, lx: -.5, lz: .4, e: 1, c: .4, sp: .2 };
        if (el > CFG.THROW_LIMIT) this.throwBack(0, 0);
        break;
      case 'throw': this.throwing(dt); break;
      case 'after':
        this.loose(dt); if (this.oppHit) opp.target = { rz: -.7, lz: .7, e: .6, ux: -.22 * Math.max(0, 1 - el * 1.6), c: .25, kr: .2 };
        else opp.target = { c: .1 }; this.react(el);
        if (el > (this.cutTo ? CFG.CLOSEUP : 1.05)) { this.cut = this.cutTo = null; this.oppHit = false; if (this.n >= CFG.BALLS) { this.state = 'over'; play('whistle', 1, .92); musicRate(1); this.mode = 'stand'; this.ui.over(this); } else { b.visible = true; this.go('ready'); } }
        break;
      case 'over': { const g = .5 + .5 * Math.sin(this.t * 17); opp.target = { rx: -.95, rz: .28 - g * .22, lx: -.95, lz: -.28 + g * .22, e: .95, c: .06 }; opp.face = 'smile'; opp.look = me.head.getWorldPosition(this.lookO ??= this.v.clone()); if (el > .3) b.visible = false; this.loose(dt); break; }
    }
    this.moveMe(dt); if (this.state !== 'ready' && this.state !== 'wind') opp.ik = this.headScratch(opp, this.state === 'after' && this.oppHit && el > .75); if (this.state === 'ready') this.oppHold();
    opp.pose(dt, this.state === 'wind' && this.act.wind - this.el < .17 ? 30 : this.state === 'fly' ? 20 : this.state === 'throw' || this.state === 'after' ? 17 : 11); if (this.state === 'ready' || this.state === 'wind') this.oppHold();
    this.camera(real, dt);
  }
  oppHold() {
    const o = this.w.opp, b = this.w.ball; o.root.updateMatrixWorld(true);
    if (this.state === 'ready') { b.position.set(o.root.position.x, 1.0 * 1.12, CFG.OPP_Z + .36); this.grip(o, true); return; }
    o.armR.hand.getWorldPosition(this.v); b.position.lerp(this.v, Math.min(1, this.el * 6));
  }
  // 照れて頭に手をやる
  headScratch(kid, on) { if (!on) return {}; const p = this.hs ??= this.v.clone(); kid.head.getWorldPosition(p); const a = kid.root.rotation.y, s = kid.root.scale.x; p.x += (-Math.cos(a) * .075 - Math.sin(a) * .05) * s; p.z += (Math.sin(a) * .075 - Math.cos(a) * .05) * s; p.y += (.19 + Math.sin(this.t * 16) * .012) * s; return { R: p }; }
  // 当たった・当てたあとの顔。驚いてから笑う（痛がらせない）
  react(el) {
    const o = this.w.opp; o.look = this.oppHit ? (el < .45 ? this.w.ball.position : this.w.cam.position) : this.w.ball.position;
    o.face = this.oppHit ? (el < .42 ? 'surprise' : el < 1 ? 'joy' : 'wry') : this.log.at(-1) === 'hit' ? 'smile' : this.log.at(-1) === 'catch' ? 'smile' : 'calm';
    if (this.cutTo && el > .16) this.cut = this.cutTo;
  }
  fly(dt) {
    const W = this.w, b = W.ball, t = this.t, T = this.T, c = this.c, u = 1 - (T - t) / this.dur;
    b.rotation.z += dt * 3; W.opp.target = { rx: -1.5 * (1 - Math.min(1, u * 1.6)), rz: .25, lz: .5, lx: .4 * (1 - u), er: .2, ux: .5 * (1 - u), uy: .5 * (1 - u), c: .4, hy: .55 * (1 - u), wr: .7 * (1 - u), hf: .1 * (1 - u), kl: -.85 * (1 - u * .8), kr: .5 * (1 - u * 1.2) }; W.opp.face = u < .25 ? 'effort' : 'focus'; W.opp.look = b.position;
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
        this.stop = CFG.STOP_FUMBLE; this.vel.set(.25, CFG.POP_UP, -.35); b.position.y = Math.max(.95, c.y); play('fumble'); buzz(12); W.burst(b.position, .9); W.dust(HOME_X, 0, 5, .6);
        this.ui.word('fumble', '', e < 0 ? 'early' : 'late'); W.spot.visible = W.ring.visible = false; this.pressAt = null; this.lock = 0; this.mode = 'pop'; this.go('pop'); return;
      }
    }
    if (t - T > c.late || (this.pressAt !== null && this.pressAt < T - c.early)) {
      
      this.ui.hint(null); this.vel.set(-1.4 - Math.random() * .6, 3, -.7); this.free = true; W.me.poyon(.05); W.me.kick('ux', -7); W.me.kick('uy', 5); W.me.kick('hf', -1.5); this.meHit = this.t; this.cutTo = 'me'; play('poyon'); buzz(20); W.dust(this.mx, .1, 7, .7);
      this.ui.word('hitme', '', this.pressAt !== null ? 'early' : null); this.mode = 'stand'; this.lock = 0; this.finish('hit');
    }
  }
  throwing(dt) {
    const W = this.w, b = W.ball, o = W.opp, el = this.el;
    if (!this.released) {
      if (el < CFG.RELEASE) return; // 球は手についている
      this.released = true; this.p0.copy(b.position); this.end = this.a.set(this.aimX, 1.0, CFG.OPP_Z + .1).clone(); this.dur = this.p0.distanceTo(this.end) / this.speed; this.t0 = this.t; play('throw', 1, clamp(this.speed / 22, .7, 1.4)); W.dust(this.mx, 0, 7, .9);
    }
    const s = this.t - this.t0, u = s / this.dur; b.position.lerpVectors(this.p0, this.end, u); b.position.y += 1.6 / this.speed * 4 * u * (1 - u) * 2; b.rotation.x -= dt * 25; if (this.perfect && dt) W.dust(b.position.x, b.position.z, this.streak > 1 ? 2 : 1, .45); // 速い球が砂を巻き上げる
    if (s > CFG.OPP_REACT) { o.root.position.x += this.run * CFG.OPP_RUN * dt; o.target = { bz: -this.run * .3, rz: -1, lz: 1, e: .8, c: .55, sp: .35, hx: this.run * .08 }; o.face = 'oops'; }
    if (u >= 1) {
      this.free = true;
      if (Math.abs(b.position.x - o.root.position.x) < CFG.HIT_RADIUS) {
        this.hits++; this.oppHit = true; this.stop = CFG.STOP_HIT; this.shake = .5; o.poyon(.06); o.kick('ux', -8); o.kick('uy', this.run * 5); o.kick('hf', -1.8); this.cutTo = 'opp'; this.v.copy(b.position); W.burst(this.v, 2.4); W.dust(o.root.position.x, CFG.OPP_Z, 14, 1.1);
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
    const W = this.w, m = W.me, b = W.ball, t = this.t, k = t - this.modeAt, st = this.state; let x = HOME_X, yaw = Math.PI, rate = 17, face = 'focus', ik = null, look = b.position;
    let tg = { rx: -.5, rz: -.2, lx: -.5, lz: .2, e: 1, ux: .08, sp: .17, c: .42 + Math.sin(t * 5) * .05, hx: Math.sin(t * 2.5) * .03 };
    if (st === 'idle') { yaw = .22; tg = { rx: -.5, lx: -.5, e: 1.2, sp: .06, c: .04, hx: .03, hr: -.06 }; face = 'smile'; look = W.cam.position; }
    else if (st === 'over') { // 結果に合わせた喜び方
      yaw = .1; look = W.cam.position; const good = this.caught + this.hits >= 10, g = .5 + .5 * Math.sin(t * 9); face = good ? 'joy' : 'smile';
      tg = good ? { rx: -2.7, rz: -.35 - g * .1, er: .9 - g * .6, lx: -2.7, lz: .35 + g * .1, el: .9 - g * .6, y: g * .05, c: .3 - g * .3, sp: .12 } : { lx: -.4, lz: .25, el: .5, c: .05, hr: .12, sp: .08 };
    }
    if (this.mode === 'catch') {
      const low = this.type === 'low'; rate = 30; tg = { rx: -1.05, rz: .12, lx: -1.05, lz: -.12, e: low ? .2 : .5, uy: -.45, hy: -.25, ux: low ? .72 : .1, sp: .22, c: low ? 1.1 : .6, kl: -.3, kr: .2 };
      if (st === 'fly') { // 両手を、球の届く場所へ先に出して待つ
        const p = this.end, h = this.hands ??= [this.v.clone(), this.v.clone()], o = .13; h[0].set(p.x + o, p.y - .02, p.z + .1); h[1].set(p.x - o, p.y - .02, p.z + .1); ik = { R: h[0], L: h[1] };
      }
      if (t > this.lock) { this.mode = 'stand'; this.pressAt = null; }
    } else if (this.mode === 'dodge') {
      rate = 28; const d = this.dir; if (k < CFG.DODGE_TO) x = HOME_X + d * CFG.DODGE_DIST + (d > 0 ? .25 : 0); else if (t > this.lock) this.mode = 'stand';
      face = k < .35 ? 'effort' : 'calm'; tg = { bz: -d * .3 * Math.max(0, 1 - k * 2.5), uz: d * .35 * Math.max(0, 1 - k * 1.6), hx: -d * .06, rx: -.3, rz: -1, lx: -.3, lz: 1, e: .8, sp: .38, c: k < .08 ? .7 : k < .2 ? .2 : .75, y: k > .04 && k < .2 ? .1 : 0 };
    } else if (this.mode === 'hug') {
      yaw = Math.PI - .7; const q = clamp((k - .2) / .24, 0, 1); face = this.perfect && k > .18 ? 'joy' : 'effort'; if (k > .7) face = 'focus'; look = k < .3 ? b.position : W.opp.root.position;
      tg = q < .4 ? { ...m.target, ux: .16 - k * .3 } : { uy: -.5, hy: -.35, ux: -.08, rx: -1.9, rz: -.75, er: 1.2, lx: -1.25, lz: .1, el: .35, sp: .2, c: .4, kr: .4, kl: -.35, hf: -.06 };
      this.hugBall(q); this.grip(m, q < .55); ik = m.ik;
    } else if (this.mode === 'throw') {
      rate = 32; face = k < .3 ? 'effort' : 'focus';
      if (!this.released) { const q = clamp(k / CFG.RELEASE, 0, 1); b.position.lerp(this.v.set(this.mx + .2, 1.42, m.root.position.z - .24), q * q * .7); this.grip(m, false); ik = m.ik; tg = { hy: .35, uy: .1, ux: .1, rx: -2.4, rz: -.4, er: .8, lx: -.6, lz: .4, el: 1, c: .4, kl: -.8, kr: .5, hf: .06, sp: .12 }; }
      else tg = { hy: .55, uy: .8, ux: .5, rx: -.6, rz: .45, er: .15, wr: .7, lx: .5, lz: .3, el: 1.2, c: .5, kr: .3, kl: -.8, hf: .12, sp: .12 };
      if (k > .55) this.mode = 'stand';
    }
    if (st === 'pop') { tg = { ...m.target, sp: .16, c: .15 }; look = b.position; face = 'surprise'; }
    if (st === 'throw' && this.mode === 'stand') face = 'focus';
    if (st === 'after') {
      const last = this.log.at(-1), el = this.el; if (last === 'score') { face = 'joy'; if (el > .25) tg = { rx: -1.3, rz: -.3, er: 1.9 + Math.sin(el * 14) * .2, lx: -.2, sp: .14, c: .2 }; } // 小さくこぶしを握る
      else if (last === 'hit') { face = el < .4 ? 'surprise' : 'wry'; look = el < .5 ? b.position : this.cut === 'me' ? W.cam.position : W.opp.root.position; tg = { rx: -.5, rz: -.5, lx: -.5, lz: .5, e: .7, ux: el < .3 ? -.2 : 0, c: .3, sp: .14, hr: el > .5 ? .14 : 0 }; ik = this.headScratch(m, el > .6); }
      else if (last === 'drop') face = 'oops'; else if (last === 'safe') face = el < .3 ? 'effort' : 'smile'; else face = 'oops';
    }
    this.mx += (x - this.mx) * (1 - Math.exp(-dt * (this.mode === 'dodge' ? 17 : 6)));
    if (this.mode !== 'hug') this.slide *= Math.exp(-dt * 4);
    const z = this.mode === 'hug' ? this.slide * (1 - Math.exp(-k * 11)) : this.slide;
    if (this.mode === 'hug' && this.perfect && k < .22 && dt && Math.random() < .7) W.dust(this.mx, z, 1, .5);
    if (st === 'idle' && !this.settled) { m.root.rotation.y = yaw; m.root.position.set(this.mx, 0, z); m.target = tg; m.pose(1); this.settled = true; }
    if (st !== 'idle') this.settled = false;
    m.root.position.set(this.mx, 0, z); m.root.rotation.y += (yaw - m.root.rotation.y) * (1 - Math.exp(-dt * (st === 'ready' ? 9 : 12)));
    if (st === 'idle') { this.grip(m, true); ik = m.ik; }
    m.target = tg; m.ik = ik || {}; m.look = look; m.face = face; if (dt) m.pose(dt, rate);
  }
  camera(real, dt) {
    const W = this.w, c = W.cam, wind = this.state === 'wind'; this.zoom += ((wind ? 1 : 0) - this.zoom) * Math.min(1, real * 4);
    this.focus *= this.stop > 0 ? 1 : Math.exp(-dt * 5); this.shake *= Math.exp(-real * 11);
    const f = this.focus, sh = this.shake * CFG.SHAKE, r = () => (Math.random() - .5) * 2 * sh;
    const front = this.state === 'idle' || this.state === 'over', O = W.opp.root.position, P = W.me.root.position;
    if (this.cut) { // 当たった人の顔を映す
      const q = this.el * .12; if (this.cut === 'opp') { this.camP.set(O.x + .5, 1.52, O.z + 2 - q); this.look.set(O.x + .02, 1.33, O.z); } else { this.camP.set(P.x + .7, 1.38, P.z - 1.65 + q); this.look.set(P.x, 1.14, P.z); } this.wasCut = true;
    } else if (front) { const o = this.state === 'over', w = c.aspect > 1 ? (o ? .85 : 1.05) : 0; /* 横長の画面では人物を左へ寄せ、文字と重ねない */ this.camP.lerp(this.v.set((o ? .05 : .22) + w, o ? 1.4 : 1.45, o ? 2.35 : 3.25), this.state === 'idle' ? 1 : Math.min(1, real * 7)); this.look.lerp(this.v.set((o ? HOME_X * .85 : -.02) + w, o ? 1.1 : .72, 0), this.state === 'idle' ? 1 : Math.min(1, real * 7)); }
    else { const sn = this.wasCut ? 1 : 0; this.wasCut = false; this.camP.lerp(this.v.set(lerp(.2, .75, f) + this.mx * .45 + .13, lerp(3.25, 2.5, f), lerp(5.1, 3.7, f)), Math.max(sn, Math.min(1, real * (f > .3 ? 30 : 8)))); this.look.set(lerp(.02, .05, f) + this.mx * .25, lerp(.95, .85, f), lerp(-3.2, -1.2, f)); }
    c.position.copy(this.camP); c.position.x += r(); c.position.y += r(); c.lookAt(this.look);
    const fov = (c.aspect < .75 ? 51 : 45) - this.zoom * 7 - f * 4 - (this.cut ? 11 : 0); if (Math.abs(fov - c.fov) > .02) { c.fov = fov; c.updateProjectionMatrix(); }
  }
}
