// 音は起動時にすべて作り終える（通信もデコードも遊んでいる間は起きない）
import { CFG } from './config.js';
import { renderBgm } from './bgm.js';
let ctx, master, bgmGain, bgmCut, bgmBuf, bgm, level = 1;
const buf = {};
export let muted = false;
try { muted = localStorage.getItem('dodge.mute') === '1'; } catch {}

const TAU = Math.PI * 2;
function noise(fc) { // 簡易ローパスノイズ
  let y = 0;
  return (c = fc) => (y += c * (Math.random() * 2 - 1 - y));
}
const recipes = {
  // 「ガ・シッ」：低い衝撃 → 革がきしむ短い締まり
  catch: [0.42, () => {
    const a = noise(.55), b = noise(.9); let p = 0, q = 0;
    return t => {
      p += (55 + 130 * Math.exp(-t * 38)); const s = t - .062;
      let v = Math.sin(p * TAU / SR) * Math.exp(-t * 15) * .95 + a() * Math.exp(-t * 75) * 1.5;
      if (s > 0) { q += 240 - 500 * s; v += (b() * .8 + Math.sin(q * TAU / SR) * .3) * Math.exp(-s * 34) * .9; }
      return v;
    };
  }],
  grab: [0.25, () => { const a = noise(.5); let p = 0; return t => { p += 80 + 110 * Math.exp(-t * 40); return Math.sin(p * TAU / SR) * Math.exp(-t * 22) * .8 + a() * Math.exp(-t * 60); }; }],
  fumble: [0.28, () => { let p = 0; return t => { p += 210 + 260 * Math.exp(-t * 30); return Math.sin(p * TAU / SR) * Math.exp(-t * 17) * .7; }; }],
  poyon: [0.5, () => { let p = 0; return t => { p += 230 + 190 * t + 90 * Math.sin(t * 46) * Math.exp(-t * 3); return Math.sin(p * TAU / SR) * Math.min(1, t * 90) * Math.exp(-t * 7) * .6; }; }],
  bounce: [0.2, () => { let p = 0; return t => { p += 110 + 90 * Math.exp(-t * 40); return Math.sin(p * TAU / SR) * Math.exp(-t * 24) * .45; }; }],
  whoosh: [0.34, () => { const a = noise(.3); return t => { const e = Math.sin(Math.PI * t / .34); return a(.08 + .3 * e) * e * e * .9; }; }],
  throw: [0.26, () => { const a = noise(.3); return t => { const e = Math.sin(Math.PI * Math.min(1, t / .26)); return a(.2 + .5 * e) * e * 1.1; }; }],
  step: [0.2, () => { const a = noise(.7), b = noise(.2); return t => (a() - b()) * Math.exp(-t * 20) * Math.min(1, t * 150) * .55; }],
  hit: [0.75, () => { const a = noise(.5); let p = 0; return t => {
    p += 90 + 220 * Math.exp(-t * 30);
    let v = Math.sin(p * TAU / SR) * Math.exp(-t * 14) * .8 + a() * Math.exp(-t * 70);
    [659, 784, 1047].forEach((f, i) => { const s = t - .09 - i * .075; if (s > 0) v += (Math.sin(s * f * TAU) + .3 * Math.sin(s * f * 2 * TAU)) * Math.exp(-s * 9) * .2; });
    return v; }; }],
  whistle: [0.5, () => { const a = noise(.6); return t => { const e = Math.min(1, t * 60) * Math.min(1, (.5 - t) * 14); return (Math.sin(TAU * 2350 * t + 5 * Math.sin(TAU * 32 * t)) * .22 + a() * .05) * e; }; }],
  chime: [0.6, () => t => [1047, 2094, 3141].reduce((v, f, i) => v + Math.sin(TAU * f * t) * Math.exp(-t * (7 + i * 5)) * [.3, .12, .06][i], 0) * Math.min(1, t * 400)],
  // 味方が戻る時の、はずむ上り調子
  back: [0.8, () => { const a = noise(.7), b = noise(.25); return t => { let v = 0; [523, 659, 784, 1047, 1319].forEach((f, i) => { const s = t - i * .07; if (s > 0) v += (Math.sin(s * f * TAU) + .35 * Math.sin(s * f * 2 * TAU)) * Math.exp(-s * 8) * .2; }); for (const c of [.36, .52]) { const s = t - c; if (s > 0) v += (a() - b()) * Math.exp(-s * 38) * .7; } return v; }; }],
  // 心音「ドッ・クン」。小さなスピーカーでも聞こえるよう、倍音を足す
  heart: [0.42, () => { let p = 0; return t => { let v = 0; for (const [c, f, a] of [[0, 62, 1], [.17, 78, .7]]) { const s = t - c; if (s > 0) { const w = TAU * (f * s + 1.6 * (1 - Math.exp(-s * 40))); v += (Math.sin(w) + .5 * Math.sin(2 * w) + .28 * Math.sin(3 * w)) * Math.min(1, s * 220) * Math.exp(-s * 24) * a; } } return v; }; }],
  // 味方の呼び声。のどの音に、口の開きの山を重ねる
  call: [0.52, () => { let p = 0; return t => { const f = t < .16 ? 330 : t < .3 ? 440 : 440 - 160 * (t - .3), e = Math.min(1, t * 50) * Math.min(1, (.52 - t) * 9) * (t > .13 && t < .17 ? .35 : 1), F = t < .16 ? 420 : 620; p += TAU * f / SR; let v = 0; for (let h = 1; h < 9; h++) { const q = h * f; v += Math.sin(h * p) * (Math.exp(-(((q - F) / 260) ** 2)) + .45 * Math.exp(-(((q - F * 2.3) / 420) ** 2)) + .05); } return v * e * .5; }; }],
  tap: [0.09, () => t => Math.sin(TAU * 620 * t) * Math.exp(-t * 60) * .35],
};
let SR = 44100;

export function loadAudio() {
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    SR = ctx.sampleRate;
    master = ctx.createGain(); master.gain.value = muted ? 0 : .85; master.connect(ctx.destination);
    for (const k in recipes) {
      const [len, make] = recipes[k], n = Math.floor(len * SR), f = make();
      const b = ctx.createBuffer(1, n, SR), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.tanh(f(i / SR) * 1.2) * Math.min(1, (n - i) / 200);
      buf[k] = b;
    }
    bgmGain = ctx.createGain(); bgmGain.gain.value = CFG.BGM_VOL; bgmCut = ctx.createBiquadFilter(); bgmCut.type = 'lowpass'; bgmCut.frequency.value = 20000; bgmGain.connect(bgmCut); bgmCut.connect(master);
    const d = renderBgm(22050); bgmBuf = ctx.createBuffer(1, d.length, 22050); bgmBuf.getChannelData(0).set(d);
  } catch { ctx = null; } // 音が使えない環境でも遊べるようにする
}
export const loadedSounds = () => Object.keys(buf).length;
let woke = -1e4, held = false;
export function hold(on) { if (on === held) return; held = on; if (on) sleep(); else unlock(); } // 一時停止と広告の間は、画面に触れても音を出さない
export function unlock() { if (held) return; woke = performance.now(); if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }
export function sleep() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }
export function play(name, vol = 1, rate = 1) {
  if (!ctx || muted || (ctx.state !== 'running' && performance.now() - woke > 200)) return; // 最初のひと押しで鳴る笛は、音の準備が整いしだい鳴らす
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf[name]; s.playbackRate.value = rate; g.gain.value = vol;
  s.connect(g); g.connect(master); s.start();
}
export function music(restart) {
  if (!ctx || !bgmBuf || (bgm && !restart)) return;
  if (bgm) bgm.stop();
  bgm = ctx.createBufferSource(); bgm.buffer = bgmBuf; bgm.loop = true; bgm.connect(bgmGain); bgm.start();
}
export function musicRate(r) { if (bgm) bgm.playbackRate.setTargetAtTime(r, ctx.currentTime, .15); }
// 受けた瞬間は曲を引っ込めて、「ガシッ」だけを聞かせる
export function duck(sec) {
  if (!bgmGain) return; const g = bgmGain.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t); g.setTargetAtTime(CFG.BGM_VOL * .08, t, .008); g.setTargetAtTime(CFG.BGM_VOL * level, t + sec, .14);
}
// 最後の1人の間は曲を遠くし、心音を前に出す。味方が戻ると一気に開く
export function tense(on) {
  level = on ? CFG.BGM_SOLO : 1; if (!bgmGain) return; const t = ctx.currentTime;
  bgmGain.gain.cancelScheduledValues(t); bgmGain.gain.setTargetAtTime(CFG.BGM_VOL * level, t, on ? .3 : .06); bgmCut.frequency.cancelScheduledValues(t); bgmCut.frequency.setTargetAtTime(on ? CFG.BGM_SOLO_CUT : 20000, t, on ? .3 : .08);
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : .85;
  try { localStorage.setItem('dodge.mute', muted ? '1' : '0'); } catch {}
  return muted;
}
