import * as T from '../vendor/three.module.min.js';
// 小学校高学年くらいの体つき（約6頭身）。+z を向く。形はすべて断面をつないで作る。
const C = new T.Color();
export function merge(parts) {
  let n = 0, m = 0; for (const [g, , mt] of parts) { if (mt) g.applyMatrix4(mt); n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; }
  const p = new Float32Array(n * 3), nn = new Float32Array(n * 3), c = new Float32Array(n * 3), ix = new Uint32Array(m); let o = 0, q = 0;
  for (const [g, color] of parts) {
    const k = g.attributes.position.count; p.set(g.attributes.position.array, o * 3); nn.set(g.attributes.normal.array, o * 3);
    if (g.attributes.color) c.set(g.attributes.color.array, o * 3); else { C.set(color); for (let i = 0; i < k; i++) C.toArray(c, (o + i) * 3); }
    if (g.index) for (const v of g.index.array) ix[q++] = v + o; else for (let i = 0; i < k; i++) ix[q++] = i + o;
    o += k;
  }
  const g = new T.BufferGeometry(), A = (n, a) => g.setAttribute(n, new T.BufferAttribute(a, 3)); A('position', p); A('normal', nn); A('color', c); g.setIndex(new T.BufferAttribute(ix, 1));
  return g;
}
// 体の部品を1つの網にまとめる。人が10人いても描画は1人1回で済む
function bake(root, mat) {
  const ms = []; root.traverse(o => { if (o.isMesh && o.material === mat && !o.userData.live) ms.push(o); });
  const bones = ms.map(m => m.parent), g = merge(ms.map(m => [m.geometry, '#fff'])), n = g.attributes.position.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); let o = 0;
  ms.forEach((m, b) => { for (let i = 0; i < m.geometry.attributes.position.count; i++, o++) { si[o * 4] = b; sw[o * 4] = 1; } m.removeFromParent(); m.geometry.dispose(); });
  g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
  const k = new T.SkinnedMesh(g, mat); k.bind(new T.Skeleton(bones, bones.map(() => new T.Matrix4())), new T.Matrix4()); k.castShadow = true; k.frustumCulled = false; return k;
}
let LOD = 1; // 遠くにしか映らない人は形を少し粗くする
export const at = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));

// rings: [y, 横半径, 奥行半径, 中心z]。上から下でも下から上でもよい。fold=布のしわ
function loft(rings, { seg = 20, sub = 5, fold = 0, shade } = {}) {
  seg = Math.max(8, Math.round(seg * LOD)); sub = Math.max(1, Math.round(sub * LOD)); const pos = [], idx = [], col = [], R = [];
  const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < sub + (i === rings.length - 2 ? 1 : 0); j++) {
    const q = k => rings[Math.max(0, Math.min(rings.length - 1, k))], t = j / sub; R.push([0, 1, 2, 3].map(k => cr(q(i - 1)[k] || 0, q(i)[k] || 0, q(i + 1)[k] || 0, q(i + 2)[k] || 0, t)));
  }
  const up = R[0][0] < R[R.length - 1][0];
  R.forEach(([y, a, b, z], i) => { for (let j = 0; j < seg; j++) {
    const h = j / seg * Math.PI * 2, f = 1 + fold * (Math.sin(h * 5 + y * 23) * .5 + Math.sin(h * 3 - y * 41 + 1) * .35 + Math.sin(h * 9 + y * 17) * .2);
    pos.push(Math.sin(h) * Math.max(0, a) * f, y, Math.cos(h) * Math.max(0, b) * f + z);
    if (shade) { C.set(shade(h, y)); col.push(C.r, C.g, C.b); }
    if (i) { const p = (i - 1) * seg + j, q = (i - 1) * seg + (j + 1) % seg, r = p + seg, s = q + seg; up ? idx.push(p, q, r, q, s, r) : idx.push(p, r, q, q, r, s); }
  } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); if (shade) g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const sph = (r, x, y, z, c, sx = 1, sy = 1, sz = 1, d = 12) => [new T.SphereGeometry(r, d = Math.max(6, Math.round(d * LOD)), Math.max(4, Math.round(d * .7))), c, at(x, y, z, sx, sy, sz)];
const strands = (base, dark) => { const a = new T.Color(base), b = new T.Color(dark); return (h, y) => a.clone().lerp(b, Math.min(1, Math.max(0, .5 + .32 * Math.sin(h * 23 + Math.sin(y * 30) * .6) + .25 * Math.sin(h * 41 + 2)))); };

// 顔の表面の奥行き。口と眉をぴったり沿わせるのに使う。起動を速くするため、測った値を書いておく
// 頭の形を変えたら、正面（+z）から見た表面の奥行きを測り直すこと（単位は1/100000m、横9×縦25）
const GX = 9, GY = 25, faceGrid = [8703,8651,8526,8349,8135,7888,7606,7273,6869,8723,8685,8594,8458,8284,8072,7818,7507,7134,8841,8807,8727,8607,8448,8246,7995,7697,7341,9046,9009,8927,8803,8633,8419,8168,7875,7530,9265,9222,9134,8993,8809,8587,8333,8041,7706,9437,9387,9284,9137,8948,8724,8479,8202,7875,9545,9485,9372,9220,9037,8836,8614,8359,8041,9652,9554,9418,9245,9089,8921,8738,8516,8222,9989,9811,9602,9300,9150,8995,8866,8666,8399,10482,10206,9830,9395,9225,9076,8964,8782,8536,10984,10542,10030,9496,9279,9125,9018,8848,8608,11303,10747,10170,9551,9298,9128,9008,8831,8596,11138,10611,10063,9511,9251,9070,8919,8728,8483,10865,10374,9921,9419,9165,8949,8772,8553,8307,10551,10160,9758,9310,9027,8778,8560,8320,8082,10340,9989,9611,9183,8863,8566,8292,8039,7809,10174,9848,9514,9109,8779,8461,8173,7913,7691,10025,9745,9455,9070,8765,8467,8168,7921,7694,9883,9674,9427,9165,8895,8650,8387,8144,7903,9807,9635,9479,9264,9049,8855,8607,8375,8113,9755,9655,9543,9383,9218,9041,8815,8569,8296,9702,9630,9539,9419,9264,9099,8875,8630,8343,9567,9512,9449,9340,9199,9043,8820,8577,8297,9377,9342,9286,9192,9062,8911,8701,8464,8189,9199,9167,9115,9030,8903,8758,8554,8319,8055].map(v => v / 1e5);

export function makeKid({ skin, hair, hairDark, shirt, bib, trim, pants, cap, style, shoes, number, lod = 1 }, mat) {
  LOD = lod;
  const G = () => new T.Group(), root = G(), body = G(), hips = G(), upper = G(), head = G();
  const mesh = (parts, parent) => { const m = new T.Mesh(merge(parts), mat); m.castShadow = true; parent.add(m); return m; };
  root.add(body); body.add(hips); hips.position.y = .73; hips.add(upper); upper.position.y = .03;

  // 腰と体操着
  mesh([[loft([[.075, .118, .09], [.02, .132, .1], [-.05, .138, .104], [-.1, .12, .09], [-.115, .02, .02]], { fold: .015 }), pants]], hips);
  mesh([
    [loft([[-.035, .137, .106], [.02, .13, .1], [.12, .124, .09, .004], [.22, .138, .094, .004], [.285, .134, .088, 0], [.325, .1, .066, -.003], [.35, .066, .056, -.004], [.366, .046, .047, -.004], [.372, .04, .042, -.004]], { seg: 28, fold: .022 }), shirt],
    [loft([[-.062, .15, .119], [-.05, .152, .12], [.02, .146, .114], [.12, .137, .104, .004], [.22, .1475, .105, .004], [.285, .145, .099, .001], [.325, .117, .083, -.003], [.342, .09, .072, -.004], [.348, .083, .067, -.004]], { seg: 40, fold: .02, shade: (h, y) => y < -.04 || y > .337 ? trim : new T.Color(bib).multiplyScalar(1 + .07 * Math.sin(h * 6 + y * 34) * Math.sin(y * 21 - h * 3 + 1)) }), bib],
    [loft([[.34, .043, .043, -.006], [.41, .038, .04, .002]], { sub: 2, seg: 14 }), skin],
  ], upper);
  if (number) { // 背番号
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = '900 60px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(number, 32, 35);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const ps = [0, 1].map(b => { const g = new T.CylinderGeometry(.149, .147, .13, 10, 1, true, (b ? 0 : Math.PI) - .5, 1); g.applyMatrix4(at(0, .16, .003, 1, 1, .78)); return g; }), d = ps[0], n0 = d.attributes.position.count;
    const g = new T.BufferGeometry(); for (const [k, z] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new T.Float32BufferAttribute([...ps[0].attributes[k].array, ...ps[1].attributes[k].array], z)); g.setIndex([...d.index.array, ...Array.from(ps[1].index.array, v => v + n0)]);
    upper.add(new T.Mesh(g, new T.MeshLambertMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -4 })));
  }

  // 頭：眼のくぼみ、鼻、ほお、あごを盛り上げて作る
  head.position.set(0, .388, .006); head.scale.setScalar(1.06); upper.add(head);
  const tint = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k), g2 = (x, y, X, Y, sx, sy) => Math.exp(-((x - X) ** 2) / sx ** 2 - ((y - Y) ** 2) / sy ** 2);
  const sculpt = (x, y) => .0165 * g2(x, y, 0, .083, .0095, .013) + .0085 * g2(x, y, 0, .104, .009, .02) - .0075 * (g2(x, y, .031, .11, .017, .012) + g2(x, y, -.031, .11, .017, .012)) + .0045 * (g2(x, y, .038, .078, .018, .016) + g2(x, y, -.038, .078, .018, .016)) + .004 * g2(x, y, 0, .055, .022, .012) + .006 * g2(x, y, 0, .02, .016, .012) + .003 * g2(x, y, 0, .134, .045, .01);
  const skull = loft([[.0, .012, .015, .035], [.008, .034, .038, .032], [.03, .055, .062, .022], [.065, .069, .08, .012], [.105, .076, .092, .002], [.15, .077, .095, -.004], [.19, .068, .083, -.008], [.215, .04, .05, -.01], [.223, .004, .004, -.01]], { seg: 64, sub: 6,
    shade: (h, y) => { const x = Math.sin(h) * .072, f = Math.cos(h) > 0 ? 1 : 0; return tint(skin, '#e0705c', f * (.34 * (g2(x, y, .04, .075, .018, .014) + g2(x, y, -.04, .075, .018, .014)) + .22 * g2(x, y, 0, .08, .012, .01))).lerp(new T.Color('#7a4534'), f * .28 * (g2(x, y, .031, .102, .017, .007) + g2(x, y, -.031, .102, .017, .007))); } });
  { const q = skull.attributes.position; for (let i = 0; i < q.count; i++) if (q.getZ(i) > .02) q.setZ(i, q.getZ(i) + sculpt(q.getX(i), q.getY(i))); skull.computeVertexNormals(); }

  const faceZ = (x, y) => { const u = Math.min(GX - 1.001, Math.abs(x) / .036 * (GX - 1)), v = Math.min(GY - 1.001, Math.max(0, (y - .03) / .118 * (GY - 1))), i = u | 0, j = v | 0, a = u - i, b = v - j, g = (m, n) => faceGrid[n * GX + m]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  const st = strands(hair, hairDark), nose = tint(skin, '#d06a54', .18).getStyle(), face = [[skull, skin], sph(.0065, -.0085, .078, .098, nose, 1, .85, 1), sph(.0065, .0085, .078, .098, nose, 1, .85, 1), sph(.0028, -.0055, .0735, .1005, '#5a2a20', 1.2, .6, 1, 6), sph(.0028, .0055, .0735, .1005, '#5a2a20', 1.2, .6, 1, 6),
    sph(.021, -.078, .097, -.006, skin, .38, 1.05, .7), sph(.021, .078, .097, -.006, skin, .38, 1.05, .7), sph(.012, -.0835, .097, -.002, nose, .3, 1.05, .7, 8), sph(.012, .0835, .097, -.002, nose, .3, 1.05, .7, 8)];
  const EY = .1095, EZ = .0692, ER = .0174, EX = .031; for (const s of [-1, 1]) face.push(sph(ER, EX * s, EY, EZ, '#f7f3ee', 1.12, 1, 1, 16));
  const eyes = G(), lidU = G(), lidL = G(); for (const g of [eyes, lidU, lidL]) { g.position.set(0, EY, EZ); head.add(g); }
  const soft = (parts, parent) => { const m = mesh(parts, parent); m.castShadow = false; return m; }, lidC = tint(skin, '#b06a52', .22).getStyle(), half = (x, up, r) => [new T.SphereGeometry(r, 16, 7, 0, Math.PI * 2, up ? 0 : Math.PI / 2, Math.PI / 2), lidC, at(x, 0, 0, 1.13, 1, 1)];
  const irisParts = []; for (const s of [-1, 1]) irisParts.push(sph(.0102, 0, 0, .0102, '#4a2a1a', 1, 1, .8, 14), sph(.0062, 0, 0, .0136, '#0d0705', 1, 1, .8, 10), sph(.0023, .0036, .004, .0176, '#ffffff', 1, 1, .6, 6));
  const iris = [-1, 1].map((s, i) => { const g = G(); g.position.x = EX * s; eyes.add(g); soft(irisParts.slice(i * 3, i * 3 + 3), g); return g; });
  soft([-1, 1].flatMap(s => [half(EX * s, true, ER * 1.075), [new T.TorusGeometry(ER * 1.1, .0013, 5, 16, Math.PI), '#1c0f0a', at(EX * s, 0, 0, 1.13, 1, 1, Math.PI / 2)]]), lidU);
  soft([-1, 1].map(s => half(EX * s, false, ER * 1.06)), lidL);
  const brows = [-1, 1].map(s => { const g = G(); g.position.set(.031 * s, .1335, 0); head.add(g); const c = new T.CatmullRomCurve3([[-.0175, -.0025], [-.006, .0015], [.007, .002], [.0185, -.003]].map(([x, y]) => new T.Vector3(x * s, y, faceZ(.031 * s + x * s, .1335 + y) + .0005))); soft([[new T.TubeGeometry(c, 8, .0026, 5), hairDark]], g); return g; });
  // 口：くちびる、歯、口の中。開き方と口角で形が変わる
  const MN = 14, mpos = new Float32Array(MN * 8 * 3), mcol = new Float32Array(MN * 8 * 3), mg = new T.BufferGeometry(), mid = []; ['#b8574c', '#f6f1e8', '#5a1c1c', '#c4655a'].forEach((c, k) => { C.set(c); for (let i = 0; i < MN; i++) for (const r of [0, 1]) { C.toArray(mcol, ((k * 2 + r) * MN + i) * 3); if (i < MN - 1 && !r) { const a = k * 2 * MN + i, b = a + MN; mid.push(a, b, a + 1, a + 1, b, b + 1); } } });
  mg.setAttribute('position', new T.BufferAttribute(mpos, 3)); mg.setAttribute('color', new T.BufferAttribute(mcol, 3)); mg.setAttribute('normal', new T.BufferAttribute(new Float32Array(MN * 24).map((_, i) => i % 3 === 2 ? .95 : i % 3 === 1 ? .3 : 0), 3)); mg.setIndex(mid);
  const mouth = new T.Mesh(mg, mat); mouth.frustumCulled = false; mouth.userData.live = true; head.add(mouth);
  const setMouth = (open, smile, wide, skew) => {
    for (let i = 0; i < MN; i++) {
      const u = i / (MN - 1) * 2 - 1, x = u * (.0185 + .0085 * wide), o = open * .021 * Math.pow(Math.max(0, 1 - u * u), .55), y = .0545 + (smile * .0095 + skew * u * .004) * u * u - smile * .002, th = .0036 * (1 - .75 * u * u), up = y + o * .3, dn = y - o * .7;
      [up + th, up, up, up - Math.min(o * .5, .0045), up - Math.min(o * .5, .0045), dn, dn, dn - th * 1.25].forEach((Y, r) => { const q = (r * MN + i) * 3; mpos[q] = x; mpos[q + 1] = Y; mpos[q + 2] = faceZ(x, Math.max(.034, Math.min(.07, Y))) + (r > 1 && r < 6 ? .0012 : .0032 - .0012 * u * u) ; });
    }
    mg.attributes.position.needsUpdate = true;
  };
  if (cap) face.push(
    [loft([[.05, .066, .05, -.032], [.09, .081, .07, -.03], [.14, .083, .074, -.028]], { seg: 44, shade: st }), hair],
    [loft([[.146, .0865, .106, -.006], [.175, .086, .104, -.007], [.205, .074, .09, -.01], [.232, .044, .054, -.012], [.242, .004, .004, -.012]], { seg: 28 }), cap],
    [new T.CylinderGeometry(.078, .078, .006, 24, 1, false, -Math.PI / 2, Math.PI), cap, at(0, .152, .074, 1, 1, .95, .16)], sph(.008, 0, .243, -.012, cap));
  else if (style === 'short') { // 短い髪
    face.push([loft([[.055, .066, .05, -.036], [.09, .083, .074, -.03], [.13, .0885, .094, -.02], [.17, .0885, .102, -.01], [.205, .076, .09, -.01], [.234, .046, .056, -.012], [.245, .004, .004, -.012]], { seg: 52, fold: .02, shade: st }), hair]);
    for (let i = -3; i <= 3; i++) face.push(sph(.02, i * .021, .183 - Math.abs(i) * .004, .083 - Math.abs(i) * .008, i % 2 ? hair : hairDark, .95, 1, .55, 8));
  } else {
    face.push([loft([[.02, .058, .035, -.058], [.05, .078, .06, -.045], [.1, .088, .086, -.026], [.15, .0905, .104, -.012], [.195, .08, .094, -.012], [.228, .048, .058, -.012], [.24, .004, .004, -.012]], { seg: 60, fold: .012, shade: st }), hair]);
    for (let i = -3; i <= 3; i++) face.push(sph(.022, i * .02, .1745 - Math.abs(i) * .005, .08 - Math.abs(i) * .007, i % 2 ? hair : hairDark, .8, 1.25, .5, 8)); // 前髪
    if (style !== 'bob') face.push([new T.TorusGeometry(.021, .008, 6, 14), trim, at(0, .165, -.113, 1, 1, 1, -.5)]);
  }
  mesh(face, head);
  let tail; if (!cap && !style) { tail = G(); tail.position.set(0, .165, -.115); head.add(tail); mesh([[loft([[0, .018, .018, 0], [-.03, .036, .032, -.03], [-.09, .038, .033, -.045], [-.15, .026, .022, -.04], [-.195, .004, .004, -.03]], { seg: 36, fold: .03, shade: st }), hair]], tail); }

  // 腕：肩とひじ
  const arm = s => {
    const g = G(), e = G(); g.position.set(.142 * s, .312, 0); upper.add(g); e.position.y = -.215; g.add(e);
    mesh([[loft([[.034, .01, .012, 0], [.028, .034, .038, 0], [0, .05, .053, 0], [-.05, .05, .052, 0], [-.115, .054, .055, 0]], { seg: 16, fold: .035 }), shirt], [loft([[-.112, .0545, .0555], [-.12, .054, .055], [-.121, .03, .03]], { seg: 16, sub: 1 }), trim],
      [loft([[-.06, .034, .036], [-.13, .033, .036], [-.215, .028, .029]], { seg: 14 }), skin], sph(.0285, 0, -.215, 0, skin)], g);
    const f = [[loft([[.0, .028, .029], [-.05, .031, .031], [-.12, .025, .024], [-.185, .018, .021]], { seg: 14 }), skin], [loft([[-.18, .018, .021], [-.205, .017, .032], [-.24, .0155, .036], [-.262, .013, .032], [-.27, .004, .01]], { seg: 14 }), skin]];
    for (let i = 0; i < 4; i++) f.push([new T.CapsuleGeometry(.0075, .042 - Math.abs(i - 1.4) * .005, 3, 6), skin, at(-.004 * s, -.285, .026 - i * .0165, 1, 1, 1, (1.5 - i) * -.07, 0, -.18 * s)]);
    f.push([new T.CapsuleGeometry(.0085, .032, 3, 6), skin, at(-.006 * s, -.226, .045, 1, 1, 1, -.75)]);
    const w = G(); w.position.y = -.19; e.add(w); mesh(f.splice(0, 1), e); for (const q of f) q[2] = (q[2] || new T.Matrix4()).premultiply(at(0, .19, 0)); mesh(f, w); const hand = new T.Object3D(); hand.position.set(-.1 * s, -.1, .03); w.add(hand); g.wrist = w; g.hand = hand; g.elbow = e; return g;
  };
  // 脚：股とひざと足首
  const leg = s => {
    const g = G(), k = G(), a = G(); g.position.set(.066 * s, -.03, 0); hips.add(g); k.position.y = -.33; g.add(k); a.position.y = -.31; k.add(a);
    mesh([[loft([[.03, .05, .06], [0, .071, .082], [-.08, .074, .083], [-.165, .073, .08]], { seg: 18, fold: .03 }), pants], [loft([[-.163, .0735, .0805], [-.172, .073, .08], [-.173, .04, .04]], { seg: 18, sub: 1 }), trim],
      [loft([[-.1, .057, .062], [-.2, .05, .055, .004], [-.29, .042, .045, .004], [-.33, .04, .043, .002]], { seg: 16 }), skin], sph(.041, 0, -.33, .004, skin)], g);
    mesh([[loft([[0, .04, .043, .002], [-.05, .039, .045, -.008], [-.11, .042, .05, -.014], [-.2, .031, .034, -.006], [-.29, .025, .028]], { seg: 16 }), skin], [loft([[-.17, .037, .041, -.008], [-.23, .032, .035, -.003], [-.31, .031, .036]], { seg: 16, fold: .02 }), '#f4f4f2']], k);
    const shoe = loft([[-.092, .034, .088, .03], [-.075, .041, .098, .032], [-.05, .04, .09, .026], [-.028, .036, .06, .006], [-.002, .036, .044, -.008]], { seg: 20 });
    mesh([[shoe, shoes], [loft([[-.093, .036, .094, .032], [-.092, .043, .102, .032], [-.074, .043, .101, .032]], { seg: 20, sub: 2 }), '#f1efe9'], ...[0, 1, 2].map(i => [new T.BoxGeometry(.036, .005, .008), '#ffffff', at(0, -.036 - i * .009, .042 + i * .02, 1, 1, 1, .5)])], a);
    g.knee = k; g.ankle = a; return g;
  };
  const kid = { root, body, hips, upper, head, armR: arm(-1), armL: arm(1), legR: leg(-1), legL: leg(1), target: {}, ik: {}, look: null, face: 'calm', hop: 0, clock: Math.random() * 9 };
  kid.skin = bake(root, mat); kid.mouth = mouth; kid.show = v => { root.visible = kid.skin.visible = v; };
  // 体操着の色を塗り替える。元の色との比（しわの濃淡）は残す
  kid.tint = c => {
    const a = kid.skin.geometry.attributes.color, d = a.array;
    if (!kid.paint) { const B = [['bib', bib], ['trim', trim], ['pants', pants], ['shoes', shoes]].map(([k, v]) => [k, new T.Color(v)]); kid.paint = []; for (let i = 0; i < d.length; i += 3) for (const [k, b] of B) { const q = d[i + 1] / b.g; if (q > .4 && q < 1.5 && Math.abs(d[i] / b.r - q) < .03 * q && Math.abs(d[i + 2] / b.b - q) < .03 * q) { kid.paint.push([i, k, q]); break; } } }
    const N = {}; for (const k of ['bib', 'trim', 'pants', 'shoes']) N[k] = new T.Color(c[k]); for (const [i, k, q] of kid.paint) { d[i] = N[k].r * q; d[i + 1] = N[k].g * q; d[i + 2] = N[k].b * q; } a.needsUpdate = true;
  };
  rig(kid, { eyes: iris, lidU, lidL, brows, setMouth }, tail);
  return kid;
}

// 表情：b=眉を上げる f=眉を寄せる l=まぶたの開き q=下まぶた s=口角 o=口の開き w=口の幅 k=ゆがみ
const FACE = {
  calm: { l: 1, s: .25, w: .3 }, focus: { b: -.35, f: .8, l: .78, q: .35, s: -.1, w: .1 }, effort: { b: -.3, f: 1, l: .6, q: .7, s: .1, o: .45, w: 1 },
  surprise: { b: 1, l: 1.25, o: .85, s: -.1, w: -.5 }, joy: { b: .45, l: .8, q: .8, s: 1, o: .85, w: .9 }, smile: { b: .2, l: .92, q: .4, s: .95, o: .12, w: .8 },
  wry: { b: .55, f: -.5, l: .85, q: .5, s: .7, o: .25, w: .6, k: .9 }, oops: { b: .8, f: -.6, l: 1.05, s: -.35, o: .3, w: .7 }, sly: { b: .15, f: .4, l: .72, q: .45, s: .8, w: .5, k: 1 },
};
const V = () => new T.Vector3(), Q = () => new T.Quaternion(), v1 = V(), v2 = V(), v3 = V(), vx = V(), vy = V(), vz = V(), m4 = new T.Matrix4(), q1 = Q(), q2 = Q(), q3 = Q(), eu = new T.Euler(), AX = new T.Vector3(1, 0, 0), AY = new T.Vector3(0, 1, 0);
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
// 2本の骨を目標点へ届かせる。dirは関節が曲がる向き。out=根元の回転、戻り値=関節の曲げ角
function reach(out, d, pole, L1, L2, fwd) {
  const l = cl(d.length(), .12, L1 + L2 - .002); vy.copy(d).normalize().negate(); vx.crossVectors(vy, pole).normalize(); vz.crossVectors(vx, vy);
  out.setFromRotationMatrix(m4.makeBasis(vx, vy, vz)); const a = Math.acos(cl((L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), -1, 1));
  out.multiply(q3.setFromAxisAngle(AX, fwd ? -a : a)); return Math.PI - Math.acos(cl((L1 * L1 + L2 * L2 - l * l) / (2 * L1 * L2), -1, 1));
}

function rig(kid, F, tail) {
  const { root, body, hips, upper, head } = kid, sp = {}, sc = () => root.scale.x, now = { b: 0, f: 0, l: 1, q: 0, s: .2, o: 0, w: .3, k: 0 };
  const legs = [[kid.legR, -1], [kid.legL, 1]].map(([g, s]) => ({ g, s, x: 0, z: 0, t: 1, y: 0, fx: 0, fz: 0, yaw: 0, pitch: 0 })), arms = [[kid.armR, 'R', -1], [kid.armL, 'L', 1]].map(([g, n, s]) => ({ g, n, s, w: 0, p: V() }));
  // ばね：体の中心ほど速く、手先ほど遅れてついてくる
  const spring = (n, to, w, dt, snap) => { const o = sp[n] || (sp[n] = { x: to, v: 0 }); if (snap) { o.x = to; o.v = 0; return to; } const c = Math.ceil(dt * 120) || 1, h = dt / c; for (let i = 0; i < c; i++) { o.v += (w * w * (to - o.x) - 1.55 * w * o.v) * h; o.x += o.v * h; } return o.x; };
  kid.kick = (n, v) => { if (sp[n]) sp[n].v += v; };
  kid.poyon = v => { kid.hop = v; kid.hopT = 0; };
  const spot = (L, t) => { const k = (L.s < 0 ? t.kr : t.kl) || 0, a = root.rotation.y, x = L.s * (.07 + (t.sp ?? .05) * .6) * sc(), z = -k * .55 * sc(); L.dx = root.position.x + x * Math.cos(a) + z * Math.sin(a); L.dz = root.position.z - x * Math.sin(a) + z * Math.cos(a); };
  kid.plant = () => { for (const L of legs) { spot(L, kid.target); L.x = L.dx; L.z = L.dz; L.t = 1; L.y = 0; L.yaw = root.rotation.y + L.s * .16; } };
  kid.blinkAt = 1; kid.pose = (dt, k = 18) => {
    const t = kid.target, snap = dt > .5, c = t.c || 0, K = k * 2; if (snap) dt = 0; kid.clock += dt; const T0 = kid.clock;
    const br = Math.sin(T0 * 2.4), sway = Math.sin(T0 * .9) * .6 + Math.sin(T0 * 1.7 + 1) * .4, S = (n, to, m) => spring(n, to || 0, K * m, dt, snap);
    // 腰と背骨。腰の回転が先、肩があと
    const uy = t.uy || 0, hy = S('hy', t.hy ?? uy * .45, 1.15); hips.rotation.y = hy; hips.rotation.z = S('hz', (t.uz || 0) * .22 + sway * .018, 1); hips.rotation.x = c * .12;
    hips.position.x = S('hx', (t.hx || 0) + sway * .012, .8); hips.position.z = S('hf', (t.hf || 0) - c * .05, .8);
    upper.rotation.set(S('ux', (t.ux || 0) + c * .22, .95) + br * .012, S('uy', uy - (t.hy ?? uy * .45), .9), S('uz', (t.uz || 0) * .78, .95) - sway * .012);
    body.rotation.z = S('bz', t.bz, 1); kid.hop *= Math.exp(-dt * 4); kid.hopT = (kid.hopT || 0) + dt; body.position.y = Math.max(0, S('y', t.y, 1.3)) + Math.abs(Math.sin(kid.hopT * 9)) * kid.hop;
    // 足：踏んだ場所に留まり、体が離れたら踏み替える
    const air = body.position.y > .035; let drop = 9; if (t.run) kid.phase = (kid.phase || 0) + dt * t.run * 2.8 / sc();
    for (const L of legs) {
      spot(L, t); if (snap) { L.x = L.dx; L.z = L.dz; L.t = 1; L.yaw = root.rotation.y + L.s * .16; }
      if (t.run) { // 走る：左右の足を交互に前へ出し、地面では後ろへ送る
        const h = kid.phase + (L.s > 0 ? Math.PI : 0), a = root.rotation.y, z = Math.sin(h) * .36 * sc(), x = L.s * .055 * sc(), up = Math.max(0, Math.cos(h));
        L.x = root.position.x + x * Math.cos(a) + z * Math.sin(a); L.z = root.position.z - x * Math.sin(a) + z * Math.cos(a); L.y = up * .2; L.yaw = a; L.t = 1; L.pitch = up * 1.1; continue;
      }
      const o = legs[L.s < 0 ? 1 : 0], far = Math.hypot(L.dx - L.x, L.dz - L.z), turn = Math.abs(root.rotation.y + L.s * .16 - L.yaw);
      if (L.t >= 1 && (far > .3 || ((far > .085 || turn > .5) && o.t >= .75))) { L.t = 0; L.fx = L.x; L.fz = L.z; L.fy = L.yaw; L.dur = cl(.24 - far * .1, .13, .24) * (K > 45 ? .8 : 1); L.h = cl(.05 + far * .14, .05, .14); }
      if (L.t < 1) { L.t = Math.min(1, L.t + dt / L.dur); const e = L.t * L.t * (3 - 2 * L.t); L.x = L.fx + (L.dx - L.fx) * e; L.z = L.fz + (L.dz - L.fz) * e; L.yaw = L.fy + (root.rotation.y + L.s * .16 - L.fy) * e; L.y = Math.sin(Math.PI * L.t) * L.h; } else L.y = 0;
      if (L.t >= .4) { const q = Math.hypot(L.x - root.position.x, L.z - root.position.z) / sc() - .03; drop = Math.min(drop, Math.sqrt(Math.max(.1, .4045 - q * q))); }
    }
    const tall = Math.min(.33 * Math.cos(c * .75) + .31 * Math.cos(c * .65), drop) + .122; hips.position.y = Math.max(.46, S('tall', tall, 1)) + br * .002 + (t.run ? Math.abs(Math.sin(kid.phase)) * .045 - .02 : 0);
    root.updateWorldMatrix(true, false); body.updateWorldMatrix(false, false); hips.updateWorldMatrix(false, false); hips.getWorldQuaternion(q1);
    for (const L of legs) {
      v1.set(L.x, (.092 + L.y) * sc() + (air ? body.position.y * .85 : 0), L.z); hips.worldToLocal(v1).sub(L.g.position); const over = Math.max(0, v1.length() - .636);
      v2.set(L.s * .16, 0, 1); const fl = reach(L.g.quaternion, v1, v2, .33, .31, true); L.g.knee.rotation.set(fl, 0, 0);
      const pt = (L.t < 1 ? Math.sin(Math.PI * Math.min(1, L.t * 1.3)) * .5 : 0) + Math.min(.8, over * 7) + (air ? .45 : 0); if (!t.run) L.pitch += (pt - L.pitch) * Math.min(1, dt * 25);
      q2.copy(q1).multiply(L.g.quaternion).multiply(L.g.knee.quaternion).invert(); L.g.ankle.quaternion.copy(q2).multiply(q3.setFromAxisAngle(AY, L.yaw)).multiply(q3.setFromAxisAngle(AX, L.pitch));
    }
    upper.updateWorldMatrix(false, false);
    // 腕：ふだんは振り、球に触れる時は手のひらを球へ届かせる
    for (const A of arms) {
      const r = A.n === 'R', sx = S(A.n + 'x', (r ? t.rx : t.lx), .85), sz = S(A.n + 'z', (r ? t.rz : t.lz) ?? .12 * A.s, .85), se = S(A.n + 'e', (r ? t.er : t.el) ?? t.e ?? .25, .72), sw = S(A.n + 'w', (r ? t.wr : t.wl) || 0, .62), to = kid.ik[A.n];
      A.g.quaternion.setFromEuler(eu.set(sx + br * .01, 0, sz)); let e = Math.max(.02, se);
      if (to) A.p.copy(to); A.w += ((to ? 1 : 0) - A.w) * (snap ? 1 : 1 - Math.exp(-dt * (to ? 26 : 12)));
      if (A.w > .01) { v1.copy(A.p); upper.worldToLocal(v1).sub(A.g.position); v2.set(-A.s * .75, .75, .35); const f = reach(q2, v1, v2, .215, .245, false); A.g.quaternion.slerp(q2, A.w); e += (f - e) * A.w; }
      A.g.elbow.rotation.x = -e; A.g.wrist.rotation.set(sw * (1 - A.w) - .25 * A.w, 0, 0);
    }
    // 頭と目：目が先に動き、頭があとから追う
    let ly = 0, lx = 0; if (kid.look) { v1.copy(kid.look); upper.worldToLocal(v1).sub(v2.set(0, .5, 0)); ly = Math.atan2(v1.x, Math.max(.05, v1.z)); lx = -Math.atan2(v1.y, Math.hypot(v1.x, v1.z)); }
    const hyaw = spring('hd', cl(ly, -1.15, 1.15) * .85, 20, dt, snap), hpit = spring('hp', cl(lx, -.6, .7) * .8 + (t.hp || 0), 18, dt, snap); head.rotation.set(hpit, hyaw, S('hr', -(t.uz || 0) * .55 + (t.hr || 0), .7));
    const ey = cl(ly - hyaw, -.45, .45) + Math.sin(Math.floor(T0 * 1.3) * 7.7) * .035, ex = cl(lx - hpit + (t.hp || 0), -.3, .3); for (const g of F.eyes) g.rotation.set(ex, ey, 0);
    // 表情とまばたき
    const f = FACE[kid.face] || FACE.calm, a = snap ? 1 : 1 - Math.exp(-dt * 15); for (const n in now) now[n] += ((f[n] || 0) - now[n]) * a;
    if (T0 > kid.blinkAt) kid.blinkAt = T0 + 1.6 + Math.random() * 3; const bl = Math.max(0, 1 - Math.abs(kid.blinkAt - T0 - .09) / .08), open = cl(now.l * (1 - bl), 0, 1.3);
    F.lidU.rotation.x = .42 - open * 1.06 + ex * .4; F.lidL.rotation.x = .5 - now.q * .42;
    F.brows.forEach((g, i) => { const s = i ? 1 : -1; g.position.y = .1335 + now.b * .0065 - Math.max(0, now.f) * .0028 + (now.k * s > 0 ? .0035 * now.k : 0); g.position.x = .031 * s - now.f * .002 * s; g.rotation.z = now.f * .3 * s; });
    if (kid.mouth.visible = kid.near !== false) F.setMouth(Math.max(0, now.o + (kid.face === 'joy' ? Math.sin(T0 * 19) * .13 : 0)), now.s, now.w, now.k);
    if (tail) { tail.rotation.x = spring('tail', cl(-upper.rotation.x * .7 - hpit * .6 + body.position.y * 3, -.4, .9), 11, dt, snap); tail.rotation.z = spring('tz', cl(-hyaw * .35 - body.rotation.z - (sp.hx ? sp.hx.v * .3 : 0), -.6, .6), 9, dt, snap); }
  };
  kid.pose(1); kid.plant();
}
