// BGM：運動会のように明るく弾むオリジナル曲（16小節のくり返し）。音源ファイルは使わず、起動時に1本の波形へまとめる。
const BPM = 138, BEAT = 60 / BPM, N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = s => 12 * (+s[1] + 1) + N[s[0]], hz = m => 440 * 2 ** ((m - 69) / 12);
// 1小節を8分音符8つで書く。「-」は前の音をのばす、「.」は休み
const TUNE = `G4 C5 E5 - D5 C5 E5 -|D5 B4 G4 - B4 D5 G5 -|E5 - C5 E5 A5 - G5 E5|G5 - E5 - B4 - . .
A4 C5 F5 - E5 D5 C5 -|G4 C5 E5 - G5 - E5 -|F5 E5 D5 - A4 D5 F5 -|E5 D5 B4 D5 G5 - . .
A5 - A5 G5 F5 - C5 -|B5 - A5 G5 D5 - G5 -|G5 - E5 D5 B4 - E5 -|C6 - B5 A5 E5 - . .
F5 F5 A5 - G5 F5 E5 -|D5 G5 B5 - A5 G5 F5 -|E5 - G5 - C6 - G5 -|C6 - . . G4 . G4 .`.split(/[|\n]/).map(b => b.trim().split(/\s+/));
const CH = { C: ['C3', 'G2', ['E4', 'G4', 'C5']], G: ['G2', 'D3', ['D4', 'G4', 'B4']], Am: ['A2', 'E3', ['E4', 'A4', 'C5']], Em: ['E3', 'B2', ['E4', 'G4', 'B4']], F: ['F2', 'C3', ['F4', 'A4', 'C5']], Dm: ['D3', 'A2', ['D4', 'F4', 'A4']] };
const CHORDS = 'C G Am Em F C Dm G F G Em Am F G C C'.split(' ');

export function renderBgm(SR) {
  const L = Math.round(16 * 4 * BEAT * SR), out = new Float32Array(L), TAU = Math.PI * 2;
  let sd = 9; const rnd = () => (sd = (sd * 16807) % 2147483647) / 1073741823.5 - 1;
  // 終わりの余韻を頭へ回し、つなぎ目をなくす
  const put = (t, len, f) => { const s = Math.round(t * SR), n = Math.round(len * SR); for (let i = 0; i < n; i++) out[(s + i) % L] += f(i / SR, i) * Math.min(1, (n - i) / 150); };
  // 同じ音は1回だけ作って使い回す（起動を速くするため）
  const made = {}, note = (key, t, v, len, f) => { const n = Math.round(len * SR), w = made[key] ??= Float32Array.from({ length: n }, (_, i) => f(i / SR) * Math.min(1, (n - i) / 150)), s = Math.round(t * SR); for (let i = 0; i < n; i++) out[(s + i) % L] += w[i] * v; };
  const time = (bar, e) => (bar * 4 + Math.floor(e / 2) + (e % 2 ? .56 : 0)) * BEAT; // 少し跳ねる
  const marimba = (t, m, v) => { const w = TAU * hz(m); note('m' + m, t, v, .5, x => (Math.sin(w * x) * Math.exp(-x * 7) + .28 * Math.sin(w * 4 * x) * Math.exp(-x * 24)) * Math.min(1, x * 500)); };
  const reed = (t, m, d, v) => { const w = TAU * hz(m); note('r' + m + '/' + d, t, v, d + .05, x => { const q = w * x + .035 * w / 100 * Math.sin(TAU * 5.5 * x); return (Math.sin(q) + .35 * Math.sin(2 * q) + .2 * Math.sin(3 * q)) * Math.min(1, x * 60) * Math.min(1, (d + .05 - x) * 25); }); };
  const pluck = (t, m, v) => { const w = TAU * hz(m); note('p' + m, t, v, .2, x => (Math.sin(w * x) + .5 * Math.sin(2 * w * x) + .3 * Math.sin(3 * w * x)) * Math.exp(-x * 19) * Math.min(1, x * 400)); };
  const bass = (t, m, v) => { const w = TAU * hz(m); note('b' + m, t, v, .36, x => (Math.sin(w * x) + .4 * Math.sin(2 * w * x) + .12 * Math.sin(3 * w * x)) * Math.exp(-x * 6) * Math.min(1, x * 250)); };
  const kick = t => note('k', t, 1, .16, x => Math.sin(TAU * (52 * x + 2.2 * (1 - Math.exp(-x * 45)))) * Math.exp(-x * 20) * .5);
  const hiss = (t, d, k, v) => { let p = 0; put(t, d, x => { const n = rnd(), h = n - p; p = n; return h * Math.exp(-x * k) * v; }); };
  const clap = t => { for (const o of [0, .011, .023]) hiss(t + o, .09, 45, .12); };
  TUNE.forEach((bar, b) => {
    const [lo, hi, tri] = CH[CHORDS[b]], B = b >= 8;
    bar.forEach((s, e) => {
      if (s === '-' || s === '.') return; let d = 1; while (bar[e + d] === '-') d++;
      const t = time(b, e), m = midi(s); marimba(t, m, .3); if (B) { reed(t, m, d * BEAT / 2 * .85, .07); marimba(t, m + 12, .07); }
    });
    for (let q = 0; q < 4; q++) {
      const t = time(b, q * 2), o = time(b, q * 2 + 1);
      if (q % 2 === 0) { bass(t, midi(q ? hi : lo), .34); kick(t); } else { hiss(t, .13, 32, .2); if (B) clap(t); }
      tri.forEach(n => pluck(o, midi(n), .065)); hiss(t, .03, 110, .06); hiss(o, .04, 90, .085);
    }
    if (b % 8 === 7) for (let i = 0; i < 6; i++) hiss(time(b, 4) + i * BEAT / 3, .07, 45, .08 + i * .022); // 小太鼓
  });
  let pk = 0; for (const v of out) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < L; i++) out[i] *= .9 / pk;
  return out;
}
