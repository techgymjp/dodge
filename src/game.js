import { CFG } from './config.js';
import { play, duck, music, musicRate, tense } from './audio.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = a => a[Math.floor(Math.random() * a.length)];
const HOME_X = -.28, BALL_X = .02, HAND_Z = -.5;
// 決まった並びの乱数。「今日のピンチ」は、同じ日なら全員に同じ球が来る
const seeded = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export function dailyScene(day) { const r = seeded(day * 7919); r(); const theirs = 3 + Math.floor(r() * 3), team = Math.floor(r() * CFG.TEAMS.length); return { seed: day, team, theirs, time: theirs * 5 + 5 + Math.floor(r() * 2) * 5 }; }
const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };

// 構え。両肩を結ぶ線で球の高さが分かる：水平=まっすぐ、球の側が下=山なり、球の側が上=足元
const WIND = {
  straight: { uz: 0, rz: -1.55, lz: 1.5, uy: -.3, hy: -.4, er: .1, el: .1, c: .3, sp: .2 },
  arch: { uz: .5, rz: -1.45, lz: 1.5, ux: -.12, uy: -.25, hy: -.35, er: .1, el: .1, c: .45, sp: .2 },
  low: { uz: -.5, rz: -1.75, lz: 1.35, ux: -.05, uy: -.3, hy: -.4, er: .1, el: .1, c: .3, sp: .2 },
  spin: { uz: 0, rx: -1.15, rz: -.95, er: 1.9, lx: -1.35, lz: -.35, el: .9, uy: -.75, hy: -.55, c: .4, sp: .22 }, // ひじを曲げ、体を大きくひねる
};
WIND.rear = WIND.straight;

// 投げる瞬間。足 → 腰 → 肩 → ひじ → 手首の順に力が伝わる
const WHIP = {
  straight: { rx: -1.75, rz: -.75, er: .75, wr: -.5 }, arch: { rx: -1.15, rz: -.25, er: .35, wr: .4 }, low: { rx: -2.1, rz: -.5, er: .7, wr: -.6 }, spin: { rx: -1.35, rz: -1.2, er: .35, wr: .9 },
};
WHIP.rear = WHIP.straight;

// 立つ場所 [x, z]
const OPP_SLOT = [[0, -8.7], [-1.5, -7.2], [1.55, -7.4], [-2.1, -9.9], [2, -10.1]], IN_SLOT = [[1.2, -2.4], [-1.5, -2.5], [1.05, -3.5], [-1.3, -3.6]], OUT_SLOT = [[-.8, -12.9], [.9, -12.9], [-2.4, -12.8], [2.5, -12.8], [0, -13.2]], REAR_SLOT = [[-1.7, 5.2], [2.3, 5.3], [-2.9, 4.8], [3.3, 4.7], [-.6, 5.9]], PARTY = [[-1.05, -1], [.5, -1.15], [-1.5, -2], [1, -2.2]];

export class Game {
  constructor(world, ui) {
    this.w = world; this.ui = ui; this.t = 0; this.state = 'idle'; this.stop = 0; this.shake = 0; this.zoom = 0; this.focus = 0; this.lookX = 0;
    const V = () => new world.T.Vector3(); this.v = V(); this.a = V(); this.p0 = V(); this.end = V(); this.from = V(); this.vel = V(); this.eye = V(); this.camP = V().set(0, 3.3, 5); this.look = V();
    const actor = (kid, team, i) => ({ kid, team, i, slot: [0, 0], path: [], run: 0, ph: i * 1.7, out: false, yaw: 0 });
    this.mates = world.mates.map((k, i) => actor(k, 'me', i)); this.opps = world.opps.map((k, i) => actor(k, 'opp', i));
    this.rear = actor(world.rear, 'opp', 5); this.rnd = Math.random; this.teamNo = 0; this.team = CFG.TEAMS[0];
    this.home();
  }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  reseed(k) { this.rnd = seeded((this.daily ? this.daily.seed * 1009 : this.seed) + this.n * 31 + k); }
  setTeam(i) { this.team = CFG.TEAMS[i]; if (i !== this.teamNo) { this.teamNo = i; this.w.team(this.team); } }
  // ---- 人数 ----
  get infield() { return this.mates.filter(a => a !== this.self && !a.out); }
  get alive() { return this.opps.filter(a => !a.out); }
  get mine() { return this.infield.length + (this.lost ? 0 : 1); }
  get theirs() { return this.alive.length; }
  lineup(theirs = 5) {
    this.self = this.mates[0]; this.lost = false; this.thrower = this.hitOpp = this.comer = this.shooter = this.target = null;
    const put = (a, [x, z], yaw) => { a.slot = [x, z]; a.path = []; a.run = 0; a.yaw = yaw; a.kid.show(true); a.kid.ik = {}; a.kid.target = {}; a.kid.root.position.set(x, 0, z); a.kid.root.rotation.y = yaw; a.kid.pose(1); };
    this.mates.forEach((a, i) => { a.out = i > 0; if (i) put(a, OUT_SLOT[i - 1], 0); }); this.opps.forEach((a, i) => { const o = i >= theirs; a.out = a.back = o; put(a, o ? REAR_SLOT[i - theirs] : OPP_SLOT[i], o ? Math.PI : 0); });
    this.rear.out = this.rear.back = true; put(this.rear, [.55, CFG.REAR_Z], Math.PI); this.back = false; this.w.man.visible = false;
  }
  home() { this.state = 'idle'; this.w.spot.visible = this.w.ring.visible = false; this.resetMe(); this.cut = null; this.free = false; this.settled = false; this.w.ball.visible = true; this.lineup(); this.solitude(false); musicRate(1); }
  resetMe() { this.mode = 'stand'; this.modeAt = -9; this.pressAt = null; this.lock = 0; this.slide = 0; this.mx = HOME_X; }
  start({ team = 0, daily = null, from = null } = {}) {
    this.seed = Math.random() * 2 ** 30 | 0; this.redos = 0; this.daily = daily; this.setTeam(daily ? daily.team : team); this.resetMe(); this.lineup(daily ? daily.theirs : 5); this.cut = null; this.n = 0; this.caught = 0; this.hits = 0; this.log = []; this.streak = 0; this.best = 0; this.solo = 0; this.clock = this.time = daily ? daily.time : CFG.TIME; this.shown = -1; this.result = null; this.lastRear = -9; this.rears = this.spins = 0; this.beat = .9;
    this.ui.hud(this); this.ui.time(this.clock); this.ui.hint(null); this.ui.intro(this); music(true); musicRate(1); play('whistle'); this.w.ball.position.set(HOME_X, .9, .2); if (from) this.resume(from); else this.toReady(.9);
  }
  // 「今日のピンチ」の途中経過。1球が決まるたびに残し、読み込み直しても、その続きから始める
  progress() {
    const { n, clock, solo, lastRear, rears, spins, streak, best, caught, hits } = this, last = this.log.at(-1), out = (last === 'hit' || last === 'drop') && this.clock > 0 && this.state !== 'over'; // このあと交代で1人減る
    return { n, clock, solo, lastRear, rears, spins, streak, best, caught, hits, log: this.log, mine: this.mine - (out && !this.lost ? 1 : 0), theirs: this.theirs, mate: last === 'safe' && !this.back && this.infield.length > 0 };
  }
  resume({ mine, theirs, mate, log, n, clock, solo, lastRear, rears, spins, streak, best, caught, hits }) {
    Object.assign(this, { n, clock, solo, lastRear, rears, spins, streak, best, caught, hits, log: [...log] }); this.lineup(theirs); this.lost = !mine;
    this.mates.forEach((a, i) => { if (i && i < mine) { a.out = false; a.home = i - 1; a.slot = IN_SLOT[i - 1]; a.kid.root.position.set(a.slot[0], 0, a.slot[1]); a.kid.root.rotation.y = a.yaw = Math.PI; } });
    this.ui.hud(this); this.ui.time(this.shown = Math.ceil(clock));
    if (!mine || !theirs || clock <= 0) this.gameOver(); else if (mate) this.mateBall(); else this.toReady(.9);
  }
  // 前に遊んだ「今日のピンチ」の結果をもう一度見せる
  recall(r) {
    this.redos = 0; this.daily = r.daily; this.setTeam(r.daily.team); this.resetMe(); this.lineup(r.theirs); this.lost = !r.mine; this.mates.forEach((a, i) => { if (i) a.out = i >= r.mine; });
    this.log = r.log; this.solo = r.solo; this.best = r.best; this.gameOver(true);
  }
  // 次の1球を決める
  next() {
    this.reseed(1); const n = this.n, K = this.team, r = this.rnd, easy = this.daily ? !n && CFG.DAILY_FIRST : !this.teamNo && CFG.EASY_PACE[n]; let type = 'straight', fake = null, wind = 1, pace = easy || this.pick(CFG.PACE_VARY);
    const speed = Math.max(.72, 1 - CFG.SPEED_UP * n) * K.pace, kind = () => { let q = r(); return ['straight', 'arch', 'low', 'spin'].find((k, i) => (q -= K.rate[i]) < 0) || 'straight'; };
    if (!easy) type = kind(); if (type === 'spin' && n < 1) type = 'straight';
    if (K.rear && n >= (K.rear > .3 ? 2 : CFG.REAR_FROM) && this.lastRear < n - (K.rear > .3 ? 0 : 1) && (r() < K.rear || (n >= CFG.REAR_BY && !this.rears))) { // 外野から
      this.lastRear = n; const relay = r() < K.relay ? { type: kind(), fake: null, curve: this.pick([-1, 1]), wind: .8, pace: speed } : null; return { type: 'arch', rear: true, relay, wind: CFG.REAR_LOB * K.quick, pace: this.rears++ ? speed : Math.max(1, speed * CFG.REAR_FIRST) };
    }
    if (n >= CFG.VARY_FROM) wind = this.pick(CFG.WIND_VARY);
    if (K.fake && n >= (K.fake > .5 ? 1 : CFG.FAKE_FROM) && r() < K.fake) { fake = this.pick(['straight', 'arch', 'low'].filter(k => k !== type)); wind = CFG.FAKE_WIND; }
    if (type === 'spin' && !this.spins++) pace *= CFG.SPIN_FIRST;
    return { type, fake, curve: this.pick([-1, 1]), wind: CFG.WINDUP * wind * K.wind, pace: pace * speed };
  }
  // 当てられた1球を、同じ相手、同じ球でもう一度
  replay() {
    const { log, thrower, ...s } = this.saved; Object.assign(this, s); this.log.length = log; this.lost = false; this.redos++; this.resetMe(); this.ui.hud(this); this.ui.time(this.shown = Math.ceil(this.clock)); this.toReady(.7, thrower);
  }
  toReady(extra = 0, who) {
    this.reseed(0); const b = this.w.ball, c = this.alive.filter(a => !a.path.length && a !== this.thrower); this.thrower = who || (c.length ? this.pick(c) : this.alive[0]);
    { const { n, clock, solo, lastRear, rears, spins, streak, best, caught, thrower } = this; this.saved = { n, clock, solo, lastRear, rears, spins, streak, best, caught, thrower, log: this.log.length }; }
    this.back = false; this.free = false; this.cut = this.hitOpp = this.comer = this.target = null; if (!b.visible) b.position.set(this.pick([-.8, .8]), .6, 5.4); b.position.z = Math.max(-13, b.position.z); b.visible = true; this.from.copy(b.position); this.go('ready', extra);
  }
  go(s, extra = 0) { this.state = s; this.at = this.t; this.extra = extra; }
  get el() { return this.t - this.at; }
  active() { return this.state !== 'idle' && this.state !== 'over' && this.state !== 'redo'; }
  aiming() { return this.state === 'hold'; }

  // ---- 入力 ----
  stamp(ts) { return this.stop > 0 ? this.t : this.t + clamp((ts - this.now) / 1000, -.03, .05); }
  press(ts) {
    if (!this.active()) return;
    const t = this.stamp(ts);
    if (this.state === 'pop') { if (this.el > CFG.POP_WAIT) this.take(false); return; }
    if (this.state === 'hold' || this.state === 'throw' || this.state === 'after' || this.state === 'mate' || this.t < this.lock) return;
    this.mode = 'catch'; this.modeAt = this.t; this.pressAt = t; this.lock = this.t + CFG.CATCH_LOCK;
  }
  swipe(dx, dy) {
    if (!this.active()) return true;
    if (this.state === 'hold') { if (dy > -Math.abs(dx) * .35) return false; this.throwBack(dx, dy); return true; }
    if (Math.abs(dx) < Math.abs(dy) * .8) return false;
    this.dodge(Math.sign(dx)); return true;
  }
  dodge(d) {
    if (this.state === 'hold') return this.throwBack(d * 34, -60); // キーボード：持っている時の左右は、そちら側の相手へ投げる
    if (!this.active() || this.state === 'throw' || this.state === 'pop' || this.state === 'after' || this.state === 'mate') return;
    const convert = this.mode === 'catch' && this.pressAt !== null && this.t - this.pressAt < CFG.SWIPE_CONVERT;
    if (this.t < this.lock && !convert) return; // 受ける構えとよけるは、どちらか1つだけ
    this.mode = 'dodge'; this.dir = d; this.dodgeX = this.mx; this.dodgeS = this.back ? -1 : 1; this.modeAt = this.t; this.pressAt = null; this.lock = this.t + CFG.DODGE_LOCK;
    play('step'); this.w.dust(this.mx, .1, 5, .6);
  }
  // 最後の1人の間だけ、心音を鳴らす
  solitude(on) { this.alone = on; this.beat = .5; tense(on); }
  throwKey() { if (this.state === 'hold') this.throwBack(0, 0); }

  // ---- 受けた ----
  take(perfect) {
    const W = this.w; this.perfect = perfect; this.streak = perfect ? Math.min(99, this.streak + 1) : 0; this.best = Math.max(this.best, this.streak); const sk = perfect ? Math.min(CFG.STREAK_MAX, this.streak) - 1 : 0; this.caught++; this.mode = 'hug'; this.modeAt = this.t; this.pressAt = null; this.lock = 0; this.mx = HOME_X;
    this.stop = perfect ? CFG.STOP_PERFECT + CFG.STREAK_STOP * sk : CFG.STOP_CATCH; duck(this.stop + (perfect ? .22 : .05)); this.shake = perfect ? 1 : .45; this.focus = perfect ? 1 : .5; this.slide = (perfect ? CFG.SLIDE : CFG.SLIDE * .4) * (this.back ? -1 : 1); this.turn = this.back ? Math.PI : 0; this.wasBack = this.back; this.back = false;
    this.hugPose(1); W.ball.getWorldPosition(this.v); W.burst(this.v, perfect ? 2.1 + sk * .4 : 1.2);
    W.dust(HOME_X, .1, perfect ? CFG.DUST + sk * 7 : 9, perfect ? 1.35 + sk * .15 : .8);
    play(perfect ? 'catch' : 'grab'); if (sk) play('chime', .8, 2 ** ([0, 0, 4, 7, 12][sk] / 12)); buzz(perfect ? 45 : 20);
    this.ui.word(perfect ? 'perfect' : 'catchW', perfect ? 'big' : '', sk ? '×' + this.streak : null); this.ui.hud(this);
    this.go('hold'); this.ui.rearm(); this.ui.hint(this.hits < 2 ? 'aim' : null);
    W.spot.visible = W.ring.visible = false;
  }
  hugPose(k) {
    const m = this.self.kid, t = { rx: -.75, rz: .16, lx: -.75, lz: -.16, e: 1.05, ux: .16, sp: .2, c: .6, kr: -.3, kl: .3 }; m.target = t;
    this.hugBall(0); m.root.rotation.y = Math.PI - .6 + this.turn; this.grip(m, true); m.pose(.05, 34); m.kick('ux', 5); m.kick('hf', -1.2);
  }

  // 受けた球は胸から利き手の肩口へ。手は球に合わせて動く
  hugBall(q) { const z = this.self.kid.root.position.z, e = q * q * (3 - 2 * q); const c = Math.cos(this.turn), s = Math.sin(this.turn), ox = lerp(.25, .33, e), oz = lerp(-.3, .13, e); this.w.ball.position.set(this.mx + ox * c + oz * s, lerp(.95, 1.32, e) + Math.sin(q * Math.PI) * .03, z + oz * c - ox * s); }
  // 両手（または利き手）で球を持つ
  grip(kid, both) {
    const b = this.w.ball.position, a = kid.root.rotation.y, R = .15, rx = -Math.cos(a), rz = Math.sin(a), fx = Math.sin(a), fz = Math.cos(a);
    this.hr ??= {}; const h = this.hr[kid.root.id] ??= [this.v.clone(), this.v.clone()];
    if (both) { h[0].set(b.x + rx * R - fx * .03, b.y - .03, b.z + rz * R - fz * .03); h[1].set(b.x - rx * R - fx * .03, b.y - .03, b.z - rz * R - fz * .03); kid.ik = { R: h[0], L: h[1] }; }
    else { h[0].set(b.x - fx * R * .75 + rx * .04, b.y - .06, b.z - fz * R * .75 + rz * .04); kid.ik = { R: h[0] }; }
  }


  // ---- 投げ返す ----
  screen(p) { this.v.copy(p).project(this.w.cam); return [(this.v.x + 1) * innerWidth / 2, (1 - this.v.y) * innerHeight / 2]; }
  throwBack(dx, dy) {
    const b = this.w.ball.position, L = this.alive; let best = null, err = 0;
    if (dy < 0) { // はじいた向きにいちばん近い相手を選ぶ
      const s = this.screen(b), A = Math.atan2(dx, -dy); let m = 9;
      for (const a of L) { const o = a.kid.root.position, q = this.screen(this.a.set(o.x, .95, o.z)), d = A - Math.atan2(q[0] - s[0], s[1] - q[1]); if (Math.abs(d) < m) { m = Math.abs(d); best = a; err = d; } }
      const D = b.distanceTo(best.kid.root.position); err = Math.tan(clamp(err, -.9, .9)) * D * (m < .5 ? 1 - CFG.AIM_ASSIST : 1) * .8;
    } else best = L.reduce((p, a) => Math.abs(a.kid.root.position.x) + Math.abs(a.kid.root.position.z) * .3 < Math.abs(p.kid.root.position.x) + Math.abs(p.kid.root.position.z) * .3 ? a : p);
    const k = clamp((this.el - CFG.THROW_FAST_UNTIL) / (CFG.THROW_SLOW_AT - CFG.THROW_FAST_UNTIL), 0, 1);
    this.speed = lerp(CFG.THROW_FAST, CFG.THROW_SLOW, k) * (this.perfect ? CFG.PERFECT_BOOST + CFG.STREAK_BOOST * (Math.min(CFG.STREAK_MAX, this.streak) - 1) : 1);
    this.shooter = null; this.mode = 'throw'; this.modeAt = this.t; this.ui.hint(null); this.launch(best, best.kid.root.position.x + err);
  }
  launch(target, x) {
    this.target = target; this.aimX = x; this.released = false; this.sure = false; const o = target.kid.root.position; this.run = o.x >= x ? 1 : -1; if (Math.abs(o.x + this.run) > 2.7) this.run *= -1; this.go('throw');
  }
  finish(kind) {
    if (kind === 'hit' || kind === 'drop') { this.streak = 0; if (!this.infield.length) this.lost = true; }
    this.log.push(kind); this.n++; this.w.spot.visible = this.w.ring.visible = false; this.cutAt = null;
    if (kind === 'score') { // 当てた。相手が1人減り、味方が1人戻る
      this.hitOpp.out = true; const back = this.mates.filter(a => a.out && a !== this.self)[0]; this.comer = back || null; const win = !this.alive.length, A = win ? 1.1 : this.hits <= 2 || !back ? CFG.CUT_HIT : 0;
      this.cutAt = [.16, .16 + A, .16 + A + (back && !win ? CFG.CUT_BACK : 0)]; if (back) { back.out = false; const used = this.infield.filter(a => a !== back).map(a => a.home); back.home = [0, 1, 2, 3].find(i => !used.includes(i)) ?? 0; }
    }
    this.go('after'); if (this.daily) this.ui.keep(this);
  }
  // 1球が終わったあと、次に何が起きるか
  after() {
    const el = this.el, last = this.log.at(-1), W = this.w, side = x => (x < 0 ? -1 : 1) * 4.9;
    if (last === 'score') {
      const [a, b, c] = this.cutAt, k = this.comer; this.cut = el < a ? null : el < b ? 'opp' : el < c ? 'mate' : null;
      if (k && !this.called && el >= b) { this.called = true; this.ui.word('yell', 'big low'); play('back'); this.ui.hud(this); }
      if (k && !k.path.length && !k.going && el >= b + .38) { k.going = true; const s = side(k.kid.root.position.x); k.slot = IN_SLOT[k.home]; k.path = [[s, -12.2], [s, -3.6], k.slot]; }
      if (el < c) return; if (k) k.going = false; this.called = false; this.ui.hud(this);
      const h = this.hitOpp, s = side(h.kid.root.position.x); h.back = true; h.slot = REAR_SLOT[this.opps.filter(o => o.back).length - 1]; h.path = [[s, h.kid.root.position.z + 1], [s, 4.4], h.slot]; h.leave = true; // 当たった相手は、こちらの後ろの外野へ回る
    } else if (last === 'hit' || last === 'drop') {
      const d = last === 'hit' ? .16 + CFG.CUT_ME : .75; this.cut = last === 'hit' && el > .16 && el < d ? 'me' : null; if (el < d) return;
    } else if (el < (last === 'safe' ? .34 : .5)) return;
    this.cut = null;
    if (this.lost && this.ui.canRedo(this)) return this.go('redo'); // やり直すか、結果へ進むかを待つ
    if (!this.alive.length || this.lost || this.clock <= 0) return this.gameOver();
    if (last === 'hit' || last === 'drop') return this.swap();
    if (last === 'safe' && !this.back && this.infield.some(a => !a.path.length)) return this.mateBall();
    this.toReady();
  }
  // 自分が当てられたら、内野の味方に交代する
  swap() {
    const old = this.self, L = this.infield.sort((p, q) => q.kid.root.position.z - p.kid.root.position.z), a = L[0], s = old.kid.root.position.x < 0 ? -4.9 : 4.9; this.self = a; a.path = []; a.run = 0;
    old.out = true; old.slot = OUT_SLOT.find(o => !this.mates.some(m => m !== old && m.out && m.slot === o)) || OUT_SLOT[4]; old.path = [[s, .4], [s, -12.2], old.slot]; old.kid.ik = {};
    this.resetMe(); this.mx = a.kid.root.position.x; this.slide = a.kid.root.position.z; this.ui.word('swap'); this.ui.hud(this); play('step'); this.toReady(.45);
  }
  // よけた球を味方が拾って投げる
  mateBall() { const c = this.infield.filter(a => !a.path.length); this.reseed(2); this.shooter = this.pick(c); const b = this.w.ball; b.visible = true; b.position.set(this.shooter.kid.root.position.x * .6, .7, 4.6); this.from.copy(b.position); this.free = false; this.go('mate'); }
  mateThrow() {
    this.reseed(3); const g = this.pick(this.alive), p = (CFG.MATE_HIT + CFG.MATE_HIT_ADD * (this.infield.length - 1)) * this.team.mate, hit = this.rnd() < p, x = g.kid.root.position.x; this.perfect = false; this.speed = 21;
    this.launch(g, x + (hit ? 0 : this.pick([-1, 1]) * 1.1)); this.sure = hit; this.aimMiss = !hit;
  }
  gameOver(quiet) {
    this.result = this.mine > this.theirs ? 'win' : this.mine < this.theirs ? 'lose' : 'draw'; this.mode = 'stand'; this.go('over'); musicRate(1); if (!quiet) { play('whistle', 1, .92); if (this.result === 'win') play('back'); } this.cut = null; this.shooter = null; this.w.ball.visible = false; this.resetMe();
    this.infield.forEach((a, i) => { a.path = []; const [x, z] = PARTY[i], X = x > 0 && this.w.cam.aspect > 1 ? x + 1.6 : x; a.slot = [X, z]; a.kid.root.position.set(X, 0, z); // 横長では、中央の文字とボタンをよけて立つ
      a.kid.root.rotation.y = a.yaw = 0; a.kid.ik = {}; a.kid.plant(); });
    this.opps.forEach(a => { a.path = []; a.run = 0; a.leave = false; if (a.back) { a.kid.root.position.set(a.slot[0], 0, a.slot[1]); a.kid.plant(); } }); this.back = false; this.solitude(false); this.self.kid.root.rotation.y = .1; this.self.kid.root.position.set(HOME_X, 0, 0); this.self.kid.plant(); this.wasCut = true; this.snapOver = true;
    this.ui.hud(this); this.ui.over(this, quiet);
  }

  // ---- 毎フレーム ----
  update(real, now = performance.now()) {
    this.now = now; this.tick = (this.tick || 0) + 1; let dt = real;
    if (this.stop > 0) { this.stop -= real; dt = 0; if (this.stop < 0) { dt = -this.stop; this.stop = 0; } }
    this.t += dt; const W = this.w, b = W.ball, el = this.el, me = this.self.kid;
    W.fx(dt || real * .18); // 止まっている間も砂だけは少し動く
    if (this.active() && !this.cut && dt) { // 時計
      const was = this.clock; this.clock = Math.max(0, this.clock - dt); if (!this.infield.length) this.solo += was - this.clock; const s = Math.ceil(this.clock);
      if (s !== this.shown) { this.shown = s; this.ui.time(s); if (s === CFG.HURRY) musicRate(CFG.BGM_LAST_RATE); if (s < 6 && s > 0) play('tap', .7); if (!s) play('whistle'); }
    }
    const solo = this.active() && !this.infield.length && !this.lost; if (solo !== this.alone) this.solitude(solo);
    if (solo && !this.cut && (this.beat -= dt) <= 0) { this.beat = lerp(CFG.HEART_FAST, CFG.HEART_SLOW, clamp(this.clock / this.time, 0, 1)); play('heart', CFG.HEART_VOL); this.ui.beat(); }
    { const m = W.man, on = this.back && (this.state === 'pass' || this.state === 'wind' || this.state === 'fly'), o = m.material; o.opacity += ((on ? .42 : 0) - o.opacity) * Math.min(1, real * 7); m.visible = o.opacity > .01; const q = this.rear.kid.root.position; m.position.x = (q.x + HOME_X) / 2; m.position.z = q.z - 1.95; m.rotation.y = Math.atan2(q.x - HOME_X, 3.9) * .8; }
    switch (this.state) {
      case 'pass': { // 頭の上を越えて、外野へ。または外野から前へ
        const q = clamp(el / (CFG.REAR_PASS * this.team.quick), 0, 1), o = this.catcher.kid, z = o.root.scale.x; this.a.set(o.root.position.x, 1.25 * z, o.root.position.z + (this.back ? -.3 : .3) * z); b.position.lerpVectors(this.p0, this.a, q); b.position.y += 4 * 2.3 * q * (1 - q); b.rotation.x += dt * 9;
        if (q >= 1) { this.thrower = this.catcher; if (this.back) { this.type = 'rear'; this.act.wind = CFG.REAR_WIND * this.team.quick; } else this.type = this.act.type; play('grab', .5, 1.2); this.go('wind'); }
        break;
      }
      case 'idle': b.position.set(HOME_X + .03, .9, .27); b.rotation.set(.3, .4, 0); break;
      case 'ready': { // 球が、次に投げる人の手へ渡る
        if (this.clock <= 0) { this.gameOver(); break; }
        const q = clamp(el / .42, 0, 1), o = this.thrower.kid, z = o.root.scale.x; this.a.set(o.root.position.x, z, o.root.position.z + .32 * z); if (q < 1) { b.position.lerpVectors(this.from, this.a, q); b.position.y += 4 * 1.5 * q * (1 - q); b.rotation.x -= dt * 9; } else b.position.copy(this.a);
        if (el > CFG.READY + this.extra) { this.act = this.next(); this.type = this.act.type; this.turned = false; this.go('wind'); }
        break;
      }
      case 'wind':
        if (el > this.act.wind) {
          if (this.act.rear && !this.back) { this.back = true; this.catcher = this.rear; this.p0.copy(b.position); this.pressAt = null; play('whoosh', .8, .7); play('call'); this.ui.word('behind', 'big'); this.ui.hint(null); this.go('pass'); break; }
          if (this.back && this.act.relay) { this.reseed(4); this.act = this.act.relay; this.back = false; this.catcher = this.pick(this.alive); this.p0.copy(b.position); this.pressAt = null; play('whoosh', .8, .8); play('call', .8, 1.25); this.ui.word('front', 'big'); this.go('pass'); break; } // 外野が投げずに前へ返す
          const o = CFG.BALL[this.type], g = this.team.tight, c = this.c = { ...o, perfect: o.perfect * g, early: o.early * g, late: o.late * g }; this.p0.copy(b.position); this.dur = c.time * this.act.pace; this.T = this.t + this.dur;
          this.end.set(this.back ? 2 * HOME_X - BALL_X : BALL_X, c.y, this.back ? -HAND_Z : HAND_Z); this.curve = this.type === 'spin' ? this.act.curve : 0; play('whoosh', 1, this.type === 'arch' ? .7 : this.curve ? 1.35 : 1.05); W.dust(this.thrower.kid.root.position.x, this.thrower.kid.root.position.z, 6, .7);
          W.spot.visible = W.ring.visible = true; W.spot.position.x = W.ring.position.x = this.end.x - this.curve * CFG.SPIN_WIDE; W.spot.position.z = W.ring.position.z = this.end.z; W.spot.scale.setScalar(.3);
          if (this.n < 2 && !this.caught) this.ui.hint('press'); this.go('fly');
        }
        break;
      case 'fly': this.fly(dt); break;
      case 'pop':
        this.vel.y -= CFG.POP_GRAVITY * dt; b.position.addScaledVector(this.vel, dt); b.rotation.x += dt * 9;
        me.target = { rx: -2.2, rz: .12, lx: -2.2, lz: -.12, e: .45, ux: -.12 };
        if (b.position.y < W.R) { b.position.y = W.R; this.vel.set(.9, 1.6, -.4); play('bounce'); W.dust(b.position.x, b.position.z, 6, .6); this.ui.word('drop', '', 'out'); this.mode = 'stand'; this.free = true; this.finish('drop'); }
        break;
      case 'hold': if (el > CFG.THROW_LIMIT) this.throwBack(0, 0); break;
      case 'mate': { // 味方が受け取って構える
        const k = this.shooter.kid; k.root.updateMatrixWorld(true); k.armR.hand.getWorldPosition(this.a); const q = clamp(el / CFG.MATE_PASS, 0, 1); b.position.lerpVectors(this.from, this.a, q); b.position.y += 4 * 1.1 * q * (1 - q); b.rotation.x -= dt * 9;
        if (el > CFG.MATE_PASS + CFG.MATE_WIND) this.mateThrow(); break;
      }
      case 'throw': this.throwing(dt); break;
      case 'after': this.loose(dt); this.after(); break;
    }
    this.moveMe(dt); if (dt) for (const a of [...this.opps, this.rear, ...this.mates]) {
      if (a === this.self || !a.kid.root.visible) continue; a.acc = (a.acc || 0) + dt; // 重い端末では、いま動きの主役でない人を2コマに1回だけ動かす
      if (W.half && (this.tick + a.i) % 2 && !a.path.length && a !== this.thrower && a !== this.catcher && a !== this.target && a !== this.hitOpp && a !== this.comer && a !== this.shooter) continue; this.crowd(a, Math.min(.05, a.acc)); a.acc = 0;
    }
    if (this.state === 'wind') { const o = this.thrower.kid; o.root.updateMatrixWorld(true); o.armR.hand.getWorldPosition(this.v); b.position.lerp(this.v, Math.min(1, this.el * 6)); }
    this.camera(real, dt);
  }
  // 自分以外の9人。走る、構える、応援する、当たって笑う
  crowd(a, dt) {
    const k = a.kid, p = k.root.position, st = this.state, el = this.el, t = this.t, b = this.w.ball, opp = a.team === 'opp', inf = !opp && !a.out && !(a === this.comer && st === 'after'), thr = a === this.thrower && (st === 'ready' || st === 'wind' || st === 'fly'), behind = a.back, recv = a === this.catcher && st === 'pass'; let rate = 11, yaw = inf || behind ? Math.PI : 0, tg, face = 'calm', look = b.position, ik = {};
    let [x, z] = a.slot, cap = 2.4;
    if (thr && behind) cap = 3;
    else if (thr) { x = clamp(x * .5, -1.2, 1.2); z = CFG.OPP_Z; cap = 5; }
    else if (opp && !behind && this.thrower && !this.thrower.back && (st === 'ready' || st === 'wind' || st === 'fly')) { const tx = clamp(this.thrower.slot[0] * .5, -1.2, 1.2), d = x - tx; if (Math.abs(d) < 1.15 && Math.abs(z - CFG.OPP_Z) < 1.6) { x = tx + (d < 0 ? -1.15 : 1.15); z -= .5; } } // 投げる人の周りをあける
    if (opp && !behind) tg = { rx: -.45, rz: -.25, lx: -.45, lz: .25, e: .85, c: .26 + Math.sin(t * 5 + a.ph) * .05, sp: .16, hx: Math.sin(t * 2.2 + a.ph) * .03 };
    else if (inf) tg = { rx: -.5, rz: -.2, lx: -.5, lz: .2, e: .95, c: .32 + Math.sin(t * 5 + a.ph) * .05, sp: .16 };
    else { // 外野の応援
      const g = Math.sin(t * 7 + a.ph), up = Math.sin(t * 1.1 + a.ph * 2) > -.1; tg = up ? { rx: -2.5, rz: -.3, er: .6 + g * .4, lx: a.i % 2 ? -2.5 : -.8, lz: .3, el: a.i % 2 ? .6 - g * .4 : 1.6, y: Math.max(0, g) * .07, sp: .1 } : { rx: -.9, rz: .2 - g * .12, lx: -.9, lz: -.2 + g * .12, e: 1.1, sp: .1, c: .05 }; face = up ? 'joy' : 'smile'; look = this.self.kid.root.position;
    }
    if (recv) { face = 'focus'; tg = { rx: -2.1, rz: .1, lx: -2.1, lz: -.1, e: .5, c: .2, sp: .16 }; }
    if (st === 'hold' || st === 'throw') { if (opp && !behind) { if (st === 'hold') { x += Math.sin(el * 2.6 + a.ph) * .4; a.hx = p.x; } else { x = a.hx ?? p.x; z = p.z; } tg.c = .42; face = st === 'hold' && el < .5 ? (this.perfect ? 'surprise' : 'oops') : 'focus'; } else if (inf) face = 'focus'; }
    if (thr) [tg, face, look, rate] = this.throwerPose(k, tg);
    if (thr && st === 'ready' && el > .3) { this.grip(k, true); ik = k.ik; }
    if (st === 'throw' && a === this.target && this.released && !this.sure && this.t - this.t0 > this.team.react - CFG.OPP_REACT_DOWN * this.hits) { p.x += this.run * this.team.run * dt; x = p.x; z = p.z; rate = 17; tg = { bz: -this.run * .3, rz: -1, lz: 1, e: .8, c: .55, sp: .35, hx: this.run * .08 }; face = 'oops'; }
    if (a === this.shooter && (st === 'mate' || st === 'throw')) {
      rate = 24; face = 'effort'; look = this.alive[0]?.kid.root.position || look; const q = st === 'mate' ? el - CFG.MATE_PASS : 9;
      tg = q < 0 ? { rx: -1.5, rz: -.4, e: .5, lx: -1.2, c: .3, sp: .18, uy: -.3 } : st === 'mate' ? { uy: -.5, hy: -.35, rx: -1.9, rz: -.75, er: 1.2, lx: -1.25, el: .35, sp: .2, c: .4, kr: .4, kl: -.35 } : el < .12 ? { hy: .35, uy: .1, ux: .1, rx: -2.4, rz: -.4, er: .8, lx: -.6, lz: .4, el: 1, c: .4, kl: -.8, kr: .5 } : { hy: .55, uy: .8, ux: .5, rx: -.6, rz: .45, er: .15, lx: .5, lz: .3, el: 1.2, c: .5, kr: .3, kl: -.8 };
      if (st === 'mate') look = q < 0 ? b.position : look;
    }
    if (st === 'after') {
      const last = this.log.at(-1); if (a === this.hitOpp && !a.leave) { rate = 17; x = p.x; z = p.z; face = el < .42 ? 'surprise' : el < .95 ? 'joy' : 'wry'; look = el < .42 ? b.position : this.w.cam.position; tg = { rz: -.7, lz: .7, e: .6, ux: -.22 * Math.max(0, 1 - el * 1.6), c: .25, kr: .2 }; ik = this.headScratch(k, el > .7); }
      else if (a === this.comer) { const g = Math.sin(t * 13); face = 'joy'; look = this.w.cam.position; tg = { rx: -2.7, rz: -.3, er: 1 - Math.max(0, g) * .9, lx: -2.7, lz: .3, el: 1 - Math.max(0, g) * .9, y: Math.max(0, g) * .13, c: .2, sp: .12 }; }
      else if (inf && last === 'score') { face = 'joy'; tg = { rx: -1.4, rz: -.3, er: 1.9 + Math.sin(el * 14 + a.ph) * .2, lx: -.3, c: .15, sp: .14 }; } else if (opp && (last === 'hit' || last === 'drop')) face = 'smile';
    }
    if (st === 'idle') { if (opp && a.i % 2 === 0) { tg = { lz: 2.3, el: .5 + Math.sin(t * 8 + a.ph) * .4, lx: -.2, hr: .1 }; } face = 'smile'; look = this.w.cam.position; }
    if (st === 'over') {
      const g = Math.sin(t * 9 + a.ph), w = this.result, good = opp ? w === 'lose' : w === 'win'; yaw = 0; look = this.w.cam.position; face = good ? 'joy' : 'smile';
      if (good && !(a.out && opp)) tg = { rx: -2.7, rz: -.35, er: .9 - Math.max(0, g) * .7, lx: -2.7, lz: .35, el: .9 - Math.max(0, g) * .7, y: Math.max(0, g) * .09, c: .15, sp: .12 }; else { const h = .5 + .5 * Math.sin(t * 17 + a.ph); tg = { rx: -.95, rz: .28 - h * .22, lx: -.95, lz: -.28 + h * .22, e: .95, c: .06 }; }
    }
    // 移動
    if (a.path.length) {
      const [gx, gz] = a.path[0], dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz), s = CFG.RUN * (a.leave ? .75 : 1); a.run += (s - a.run) * Math.min(1, dt * 7);
      if (d < a.run * dt + .06) { a.path.shift(); if (!a.path.length) { a.run = 0; a.leave = false; } } else { p.x += dx / d * a.run * dt; p.z += dz / d * a.run * dt; }
      yaw = Math.atan2(dx, dz); const w = Math.sin(k.phase || 0); tg = { run: Math.max(1, a.run), rx: w * .95, lx: -w * .95, rz: -.12, lz: .12, e: 1.45, ux: .2, uy: w * .2 }; look = null; rate = 22; if (face !== 'joy') face = a.leave || a.out ? 'smile' : 'joy'; ik = {};
    } else { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > .004) { const s = Math.min(d * Math.min(1, dt * 7), cap * dt) / d; p.x += dx * s; p.z += dz * s; } }
    const dy = Math.atan2(Math.sin(yaw - k.root.rotation.y), Math.cos(yaw - k.root.rotation.y)); k.root.rotation.y += dy * (1 - Math.exp(-dt * 11));
    k.target = tg; k.face = face; k.look = look; k.ik = ik; k.pose(dt, rate);
  }
  throwerPose(k, base) {
    const st = this.state, el = this.el, b = this.w.ball; this.self.kid.head.getWorldPosition(this.eye); let look = this.eye;
    if (st === 'ready') return [{ rx: -.7, rz: .12, lx: -.7, lz: -.12, e: 1.1, c: .15 + Math.sin(this.t * 6) * .06, sp: .1 }, 'calm', el < .42 ? b.position : look, 14];
    if (st === 'wind') {
      const A = this.act, real = !A.fake || el > A.wind - CFG.FAKE_LEFT, left = A.wind - el; if (A.fake && real && !this.turned) { this.turned = true; play('step'); this.w.dust(k.root.position.x, k.root.position.z, 4, .5); }
      const tg = { ...WIND[real ? this.type : A.fake], kl: -.2, kr: .35, hx: -.05, hf: -.06 }; let face = A.fake && !real && el > .45 ? 'sly' : 'focus';
      if (el < .22) Object.assign(tg, { rx: -.7, rz: .1, lx: -.7, lz: -.1, er: 1.2, el: 1.2, uz: 0, hy: -.25, uy: -.2, c: .2, kl: -.35 }); // 球を引き寄せて体重を後ろへ
      if (this.team.big && el >= .22) Object.assign(tg, { kl: -1.25, c: .12, hx: -.08, uy: (tg.uy || 0) - .2, hf: -.1 }); // 足を高く上げる大きな構え
      if (left < .3) Object.assign(tg, { kl: -.85, kr: .5, hf: .05, hx: 0 }); // 踏み出す
      if (left < .17) { tg.hy = .35; face = 'effort'; }
      if (left < .1) Object.assign(tg, WHIP[this.type], { uy: .15, ux: .15, uz: (tg.uz || 0) * .5, lx: .2, lz: .7, el: .9 });
      return [tg, face, look, left < .17 ? 30 : 11];
    }
    const u = clamp(1 - (this.T - this.t) / this.dur, 0, 1); return [{ rx: -1.5 * (1 - Math.min(1, u * 1.6)), rz: .25, lz: .5, lx: .4 * (1 - u), er: .2, ux: .5 * (1 - u), uy: .5 * (1 - u), c: .4, hy: .55 * (1 - u), wr: .7 * (1 - u), hf: .1 * (1 - u), kl: -.85 * (1 - u * .8), kr: .5 * (1 - u * 1.2) }, u < .25 ? 'effort' : 'focus', b.position, 20];
  }
  // 照れて頭に手をやる
  headScratch(kid, on) { if (!on) return {}; const p = this.hs ??= this.v.clone(); kid.head.getWorldPosition(p); const a = kid.root.rotation.y, s = kid.root.scale.x; p.x += (-Math.cos(a) * .075 - Math.sin(a) * .05) * s; p.z += (Math.sin(a) * .075 - Math.cos(a) * .05) * s; p.y += (.19 + Math.sin(this.t * 16) * .012) * s; return { R: p }; }
  fly(dt) {
    const W = this.w, b = W.ball, t = this.t, T = this.T, c = this.c, u = 1 - (T - t) / this.dur;
    b.rotation.z += dt * 3; if (this.curve) {
      b.rotation.y += dt * 30; if (this.mode === 'dodge' && this.dir === this.curve) { const g = Math.min(1, dt * 14); this.end.x += (this.mx - this.end.x) * g; this.end.y += (.62 - this.end.y) * g; } // 曲がる向きへよけると、ついてくる。低く構えた顔には当てない
      W.spot.position.x = W.ring.position.x = this.end.x - this.curve * CFG.SPIN_WIDE * Math.max(0, 1 - u); if (dt && u > .3) W.dust(b.position.x, b.position.z, 1, .25);
    }
    W.ring.scale.setScalar(.3 + Math.max(0, 1 - u) * 1.5); W.ring.material.opacity = clamp(u * 3, 0, .95);
    b.rotation.x += dt * 14;
    const put = q => { b.position.lerpVectors(this.p0, this.end, q); b.position.y += 4 * c.hump * q * (1 - q); if (this.curve) b.position.x -= this.curve * CFG.SPIN_WIDE * Math.sin(Math.PI * Math.pow(q, 1.5)); };
    if (u <= 1) { put(u); return; }
    // 届いた。よける・受ける・当たるのどれか1つに決まる
    const dodged = this.mode === 'dodge' && T - this.modeAt >= CFG.DODGE_FROM && T - this.modeAt <= CFG.DODGE_TO && !(this.curve && this.dir === this.curve);
    if (dodged) {
      this.vel.subVectors(this.end, this.p0).divideScalar(this.dur); this.vel.y -= 4 * c.hump / this.dur; if (this.back) this.vel.x *= .15; this.free = true; put(1);
      play('whoosh', .8, 1.5); this.ui.hint(null); this.ui.word('safe'); this.finish('safe'); return;
    }
    const s = this.back ? -1 : 1; b.position.copy(this.end); b.position.z += s * Math.min(.2, (t - T) * 3);
    if (this.pressAt !== null) {
      const e = this.pressAt - T;
      if (e >= -c.early && e <= c.late) {
        if (t < this.pressAt + CFG.SWIPE_GRACE) return; // はじきかどうかを見分けている
        this.ui.hint(null);
        if (Math.abs(e) <= c.perfect) return this.take(true);
        this.stop = CFG.STOP_FUMBLE; this.vel.set(.25 * s, CFG.POP_UP, -.35 * s); b.position.y = Math.max(.95, c.y); play('fumble'); buzz(12); W.burst(b.position, .9); W.dust(HOME_X, 0, 5, .6);
        this.ui.word('fumble', '', e < 0 ? 'early' : 'late'); W.spot.visible = W.ring.visible = false; this.pressAt = null; this.lock = 0; this.mode = 'pop'; this.go('pop'); return;
      }
    }
    if (t - T > c.late || (this.pressAt !== null && this.pressAt < T - c.early)) {
      
      this.ui.hint(null); this.vel.set(-1.4 - Math.random() * .6, 3, -.7 * s); this.free = true; const m = this.self.kid; m.poyon(.05); m.kick('ux', -7); m.kick('uy', 5); m.kick('hf', -1.5); play('poyon'); buzz(20); W.dust(this.mx, .1, 7, .7);
      this.ui.word('hitme', 'low', this.pressAt !== null ? 'early' : this.curve && this.mode === 'dodge' ? 'spin' : 'out'); this.mode = 'stand'; this.lock = 0; this.finish('hit');
    }
  }
  throwing(dt) {
    const W = this.w, b = W.ball, el = this.el, S = this.shooter;
    if (!this.released) {
      if (S) { S.kid.root.updateMatrixWorld(true); S.kid.armR.hand.getWorldPosition(b.position); }
      if (el < CFG.RELEASE) return; // 球は手についている
      const o = this.target.kid.root.position; this.released = true; this.p0.copy(b.position); this.end.set(this.aimX, 1.0, o.z + .1); this.dur = this.p0.distanceTo(this.end) / this.speed; this.t0 = this.t; play('throw', 1, clamp(this.speed / 22, .7, 1.4)); W.dust(this.p0.x - .3, this.p0.z + .2, 7, .9);
    }
    const z0 = b.position.z, s = this.t - this.t0, u = s / this.dur; b.position.lerpVectors(this.p0, this.end, u); b.position.y += 12.8 / this.speed * u * (1 - u); b.rotation.x -= dt * 25; if (this.perfect && !S && dt) W.dust(b.position.x, b.position.z, this.streak > 1 ? 2 : 1, .45); // 速い球が砂を巻き上げる
    // 相手の体の位置を球が通ったか
    for (const a of this.alive) { const o = a.kid.root.position; if (z0 > o.z + .1 && b.position.z <= o.z + .1 && b.position.y > .15 && Math.abs(b.position.x - o.x) < (a === this.target ? CFG.HIT_RADIUS : CFG.SIDE_RADIUS) && (!S || (a === this.target && this.sure))) return this.hitBy(a); }
    if (b.position.y < W.R || b.position.z < -12.6) { b.position.y = Math.max(W.R, b.position.y); this.free = true; this.vel.subVectors(this.end, this.p0).normalize().multiplyScalar(this.speed * .35); this.vel.y = 2; this.ui.word('miss'); this.finish('catch'); }
  }
  hitBy(a) {
    const W = this.w, b = W.ball, k = a.kid, o = k.root.position; this.hits++; this.hitOpp = a; this.free = true; this.stop = CFG.STOP_HIT; this.shake = .5; k.poyon(.06); k.kick('ux', -8); k.kick('uy', this.run * 5); k.kick('hf', -1.8); W.burst(b.position, 2.4); W.dust(o.x, o.z, 14, 1.1);
    this.vel.set((b.position.x - o.x) * 3 - .8, 4.2, 1.5); play('hit'); buzz(30); this.ui.word('hit', 'big low'); this.finish('score');
  }
  loose(dt) { // 転がる球
    if (!this.free) return; const b = this.w.ball, R = this.w.R;
    this.vel.y -= 11 * dt; b.position.addScaledVector(this.vel, dt); b.rotation.x += this.vel.z * dt * 4;
    if (b.position.y < R) { b.position.y = R; if (this.vel.y < -1.2) play('bounce', .5); this.vel.y *= -.55; this.vel.x *= .8; this.vel.z *= .8; }
    if (b.position.z > 4) b.visible = false;
  }
  moveMe(dt) {
    const W = this.w, m = this.self.kid, b = W.ball, t = this.t, k = t - this.modeAt, st = this.state; const B = this.back ? -1 : 1; let x = HOME_X, yaw = this.back ? Math.PI * 2 : Math.PI, rate = 17, face = 'focus', ik = null, look = b.position;
    let tg = { rx: -.5, rz: -.2, lx: -.5, lz: .2, e: 1, ux: .08, sp: .17, c: .42 + Math.sin(t * 5) * .05, hx: Math.sin(t * 2.5) * .03 };
    if (st === 'idle') { yaw = .22; tg = { rx: -.5, lx: -.5, e: 1.2, sp: .06, c: .04, hx: .03, hr: -.06 }; face = 'smile'; look = W.cam.position; }
    else if (st === 'over') { // 結果に合わせた喜び方
      yaw = .1; if (this.result === 'lose') ik = this.headScratch(m, true); look = W.cam.position; const good = this.result === 'win', g = .5 + .5 * Math.sin(t * 9); face = good ? 'joy' : this.result === 'lose' ? 'wry' : 'smile';
      tg = this.result === 'lose' ? { lx: -.3, lz: .2, el: .4, c: .05, hr: .12, sp: .08 } : good ? { rx: -2.7, rz: -.35 - g * .1, er: .9 - g * .6, lx: -2.7, lz: .35 + g * .1, el: .9 - g * .6, y: g * .05, c: .3 - g * .3, sp: .12 } : { lx: -.4, lz: .25, el: .5, c: .05, hr: .12, sp: .08 };
    }
    if (this.mode === 'catch') {
      const low = this.type === 'low'; rate = 30; tg = { rx: -1.05, rz: .12, lx: -1.05, lz: -.12, e: low ? .2 : .5, uy: -.45, hy: -.25, ux: low ? .72 : .1, sp: .22, c: low ? 1.1 : .6, kl: -.3, kr: .2 };
      if (st === 'fly') { // 両手を、球の届く場所へ先に出して待つ
        const p = this.end, h = this.hands ??= [this.v.clone(), this.v.clone()], o = .13; h[0].set(p.x + o * B, p.y - .02, p.z + .1 * B); h[1].set(p.x - o * B, p.y - .02, p.z + .1 * B); ik = { R: h[0], L: h[1] };
      }
      if (t > this.lock) { this.mode = 'stand'; this.pressAt = null; }
    } else if (this.mode === 'dodge') {
      // 足で蹴って短く踏み替え、体をひねってかわす。終わったら歩いて戻る
      rate = 20; const d = this.dir, l = d * this.dodgeS, u = clamp(k / CFG.DODGE_MOVE, 0, 1), go = 1 - Math.pow(1 - u, 2), away = Math.sin(Math.PI * Math.min(1, k / .5));
      if (k < CFG.DODGE_TO || (st === 'after' && this.log.at(-1) === 'safe' && this.el < CFG.DODGE_STAY)) { x = null; this.mx = lerp(this.dodgeX, HOME_X + d * (CFG.DODGE_DIST + (l > 0 ? CFG.DODGE_CROSS : 0)), go); } else if (t > this.lock) this.mode = 'stand';
      face = k < .35 ? 'effort' : 'calm'; tg = { bz: -l * .13 * (1 - u), uz: l * .2 * away, uy: l * .38 * away, hy: l * .16 * away, hx: -l * .035 * away, ux: .12, rx: -.6, rz: -.42, lx: -.6, lz: .42, e: 1.15, sp: .19, c: k < .07 ? .62 : .46 };
    } else if (this.mode === 'hug') {
      const w = clamp((k - .1) / .3, 0, 1); this.turn = this.wasBack ? Math.PI * (1 - w * w * (3 - 2 * w)) : 0; yaw = Math.PI - .7 + this.turn; const q = clamp((k - .2) / .24, 0, 1); // 後ろの球を受けたら、相手のほうへ向き直る
      face = this.perfect && k > .18 ? 'joy' : 'effort'; if (k > .7) face = 'focus'; look = k < .3 ? b.position : (this.alive[0] || this.opps[0]).kid.root.position;
      tg = q < .4 ? { ...m.target, ux: .16 - k * .3 } : { uy: -.5, hy: -.35, ux: -.08, rx: -1.9, rz: -.75, er: 1.2, lx: -1.25, lz: .1, el: .35, sp: .2, c: .4, kr: .4, kl: -.35, hf: -.06 };
      this.hugBall(q); this.grip(m, q < .55); ik = m.ik;
    } else if (this.mode === 'throw') {
      rate = 32; face = k < .3 ? 'effort' : 'focus';
      if (!this.released) { const q = clamp(k / CFG.RELEASE, 0, 1); b.position.lerp(this.v.set(this.mx + .2, 1.42, m.root.position.z - .24), q * q * .7); this.grip(m, false); ik = m.ik; tg = { hy: .35, uy: .1, ux: .1, rx: -2.4, rz: -.4, er: .8, lx: -.6, lz: .4, el: 1, c: .4, kl: -.8, kr: .5, hf: .06, sp: .12 }; }
      else tg = { hy: .55, uy: .8, ux: .5, rx: -.6, rz: .45, er: .15, wr: .7, lx: .5, lz: .3, el: 1.2, c: .5, kr: .3, kl: -.8, hf: .12, sp: .12 };
      if (k > .55) this.mode = 'stand';
    }
    if (st === 'pop') { tg = { ...m.target, sp: .16, c: .15 }; look = b.position; face = 'surprise'; }
    if (st === 'redo') { face = 'wry'; look = W.cam.position; ik = this.headScratch(m, true); }
    if (st === 'throw' && this.mode === 'stand') face = 'focus';
    if (st === 'throw' && this.shooter) face = 'focus';
    if (st === 'after') {
      const last = this.log.at(-1), el = this.el; if (last === 'score') { face = 'joy'; if (el > .25) tg = { rx: -1.3, rz: -.3, er: 1.9 + Math.sin(el * 14) * .2, lx: -.2, sp: .14, c: .2 }; } // 小さくこぶしを握る
      else if (last === 'hit') { face = el < .4 ? 'surprise' : 'wry'; look = el < .5 ? b.position : this.cut === 'me' ? W.cam.position : (this.alive[0] || this.opps[0]).kid.root.position; tg = { rx: -.5, rz: -.5, lx: -.5, lz: .5, e: .7, ux: el < .3 ? -.2 : 0, c: .3, sp: .14, hr: el > .5 ? .14 : 0 }; ik = this.headScratch(m, el > .6); }
      else if (last === 'drop') face = 'oops'; else if (last === 'safe') face = el < .3 ? 'effort' : 'smile'; else face = 'oops';
    }
    if (x !== null) this.mx += clamp((x - this.mx) * (1 - Math.exp(-dt * 8)), -dt * 2.1, dt * 2.1);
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
    const W = this.w, c = W.cam, st = this.state, wind = st === 'wind'; this.zoom += ((wind ? 1 : 0) - this.zoom) * Math.min(1, real * 4);
    this.focus *= this.stop > 0 ? 1 : Math.exp(-dt * 5); this.shake *= Math.exp(-real * 11);
    const f = this.focus, sh = this.shake * CFG.SHAKE, r = () => (Math.random() - .5) * 2 * sh, front = st === 'idle' || st === 'over', P = this.self.kid.root.position, tx = wind || st === 'ready' ? this.thrower.kid.root.position.x : 0; this.lookX += (tx * .22 - this.lookX) * Math.min(1, real * 4);
    if (this.cut) { // 当たった人、戻ってくる味方の顔を映す
      const q = this.el * .12, O = this.cut === 'opp' ? this.hitOpp.kid.root.position : this.cut === 'mate' ? this.comer.kid.root.position : P;
      if (this.cut === 'opp') { this.camP.set(O.x + .5, 1.52, O.z + 2 - q); this.look.set(O.x + .02, 1.33, O.z); } else if (this.cut === 'mate') { this.camP.set(O.x * .8 + .4, 1.6, O.z + 3 - q); this.look.set(O.x, 1.2, O.z); } else { const s = this.back ? -1 : 1; this.camP.set(P.x + .7, 1.38, P.z - (1.65 - q) * s); this.look.set(P.x, 1.14, P.z); } this.wasCut = true;
    } else if (front) {
      const o = st === 'over', w = c.aspect > 1 ? (o ? .85 : 1.05) : 0, k = st === 'idle' || this.snapOver ? 1 : Math.min(1, real * 7); this.snapOver = false; // 横長の画面では人物を左へ寄せ、文字と重ねない
      this.camP.lerp(this.v.set((o ? .0 : .22) + w, o ? 1.5 : 1.45, o ? 2.9 : 3.25), k); this.look.lerp(this.v.set((o ? HOME_X * .85 : -.02) + w, o ? 1.02 : .72, 0), k);
    } else { const sn = this.wasCut ? 1 : 0; this.wasCut = false; const mx = clamp(this.mx, -1.6, 1.3), G = this.gaze ??= [0]; G[0] += ((this.back ? 1 : 0) - G[0]) * (sn ? 1 : Math.min(1, real * 5));
      if (this.back) { this.camP.lerp(this.v.set(-.1 + mx * .2, 4.7, 9.1), sn || Math.min(1, real * 5.5)); } else this.camP.lerp(this.v.set(lerp(.2, .75, f) + mx * .45 + .13, lerp(3.25, 2.5, f), lerp(5.1, 3.7, f)), Math.max(sn, Math.min(1, real * (f > .3 ? 30 : 8)))); this.look.set(lerp(.02, .05, f) + mx * .25 + this.lookX, lerp(.95, .85, f), lerp(-3.2, -1.2, f)); this.look.lerp(this.v.set(mx * .3, .75, .4), G[0]); } // 後ろから来る時は引いて、外野の人と自分を同時に見せる
    c.position.copy(this.camP); c.position.x += r(); c.position.y += r(); c.lookAt(this.look);
    const fov = (c.aspect < .75 ? 51 : 45) - this.zoom * 5 - f * 4 - (this.cut ? 11 : 0); if (Math.abs(fov - c.fov) > .02) { c.fov = fov; c.updateProjectionMatrix(); }
  }
}
