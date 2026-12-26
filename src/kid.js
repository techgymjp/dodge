import * as T from '../vendor/three.module.min.js';
// 小学校高学年くらいの体つき（約6頭身）。+z を向く。形はすべて断面をつないで作る。
const C = new T.Color();
export function merge(parts) {
  let n = 0; const gs = parts.map(([g, color, m]) => { const q = g.index ? g.toNonIndexed() : g; if (m) q.applyMatrix4(m); n += q.attributes.position.count; return [q, color]; });
  const p = new Float32Array(n * 3), nn = new Float32Array(n * 3), c = new Float32Array(n * 3); let o = 0;
  for (const [g, color] of gs) {
    const k = g.attributes.position.count; p.set(g.attributes.position.array, o * 3); nn.set(g.attributes.normal.array, o * 3);
    if (g.attributes.color) c.set(g.attributes.color.array, o * 3); else { C.set(color); for (let i = 0; i < k; i++) C.toArray(c, (o + i) * 3); }
    o += k;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(nn, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3));
  return g;
}
export const at = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));

// rings: [y, 横半径, 奥行半径, 中心z]。上から下でも下から上でもよい。fold=布のしわ
function loft(rings, { seg = 20, sub = 5, fold = 0, shade } = {}) {
  const pos = [], idx = [], col = [], R = [];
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
const sph = (r, x, y, z, c, sx = 1, sy = 1, sz = 1, d = 12) => [new T.SphereGeometry(r, d, Math.round(d * .7)), c, at(x, y, z, sx, sy, sz)];
const strands = (base, dark) => { const a = new T.Color(base), b = new T.Color(dark); return (h, y) => a.clone().lerp(b, Math.min(1, Math.max(0, .5 + .32 * Math.sin(h * 23 + Math.sin(y * 30) * .6) + .25 * Math.sin(h * 41 + 2)))); };

export function makeKid({ skin, hair, hairDark, shirt, bib, trim, pants, cap, shoes, number }, mat) {
  const G = () => new T.Group(), root = G(), body = G(), hips = G(), upper = G(), head = G();
  const mesh = (parts, parent) => { const m = new T.Mesh(merge(parts), mat); m.castShadow = true; parent.add(m); return m; };
  root.add(body); body.add(hips); hips.position.y = .73; hips.add(upper); upper.position.y = .03;

  // 腰と体操着
  mesh([[loft([[.075, .118, .09], [.02, .132, .1], [-.05, .138, .104], [-.1, .12, .09], [-.115, .02, .02]], { fold: .015 }), pants]], hips);
  mesh([
    [loft([[-.035, .137, .106], [.02, .13, .1], [.12, .124, .09, .004], [.22, .138, .094, .004], [.29, .142, .09, 0], [.335, .105, .072, -.004], [.36, .058, .054, -.004], [.366, .04, .04, -.004]], { seg: 28, fold: .022 }), shirt],
    [loft([[.0, .143, .113], [.06, .137, .104], [.14, .132, .099, .004], [.23, .143, .102, .004], [.27, .138, .1, .002]], { seg: 28, fold: .02 }), bib],
    [loft([[-.006, .1435, .1135], [.012, .143, .113]], { seg: 28, sub: 1 }), trim],
    [new T.BoxGeometry(.045, .012, .15), bib, at(-.082, .333, -.002, 1, 1, 1, 0, 0, .36)], [new T.BoxGeometry(.045, .012, .15), bib, at(.082, .333, -.002, 1, 1, 1, 0, 0, -.36)],
    ...[-1, 1].flatMap(s => [-1, 1].map(z => [new T.BoxGeometry(.045, .1, .012), bib, at(.082 * s, .295, .083 * z, 1, 1, 1, -.33 * z, 0, 0)])),
    [loft([[.34, .043, .043, -.006], [.41, .038, .04, .002]], { sub: 2, seg: 14 }), skin],
  ], upper);
  if (number) { // 背番号
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = '900 60px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(number, 32, 35);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const d = new T.Mesh(new T.CylinderGeometry(.139, .141, .13, 10, 1, true, Math.PI - .5, 1), new T.MeshLambertMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -3 })); d.scale.set(1, 1, .77); d.position.set(0, .15, 0); upper.add(d);
  }

  // 頭
  head.position.set(0, .4, .004); upper.add(head);
  const lid = '#4a2c22', face = [
    [loft([[.0, .012, .015, .035], [.008, .034, .038, .032], [.03, .055, .062, .022], [.065, .069, .08, .012], [.105, .076, .092, .002], [.15, .077, .095, -.004], [.19, .068, .083, -.008], [.215, .04, .05, -.01], [.223, .004, .004, -.01]], { seg: 26 }), skin],
    sph(.013, 0, .082, .096, skin, .85, .95, 1), sph(.008, -.008, .078, .093, skin), sph(.008, .008, .078, .093, skin),
    sph(.02, -.077, .095, -.004, skin, .4, 1, .7), sph(.02, .077, .095, -.004, skin, .4, 1, .7)];
  for (const s of [-1, 1]) face.push(
    sph(.0135, .03 * s, .108, .078, '#fbf8f4', 1.15, .8, .6), sph(.0078, .03 * s, .108, .0855, '#23150f', 1, 1.1, .5), sph(.0022, .03 * s + .003, .111, .0895, '#ffffff'),
    [new T.BoxGeometry(.029, .004, .008), lid, at(.03 * s, .1185, .083, 1, 1, 1, 0, .28 * s, -.1 * s)],
    [new T.BoxGeometry(.03, .0055, .008), hairDark, at(.031 * s, .134, .083, 1, 1, 1, 0, .3 * s, -.12 * s)]);
  face.push([new T.TorusGeometry(.019, .0032, 5, 12, Math.PI * .8), '#a8493f', at(0, .062, .0865, 1, .75, 1, .25, 0, Math.PI * 1.1)]);
  const st = strands(hair, hairDark);
  if (cap) face.push(
    [loft([[.05, .066, .05, -.032], [.09, .081, .07, -.03], [.14, .083, .074, -.028]], { seg: 44, shade: st }), hair],
    [loft([[.128, .0865, .106, -.006], [.16, .087, .106, -.007], [.195, .076, .092, -.01], [.225, .045, .055, -.012], [.236, .004, .004, -.012]], { seg: 28 }), cap],
    [new T.CylinderGeometry(.078, .078, .006, 24, 1, false, -Math.PI / 2, Math.PI), cap, at(0, .134, .075, 1, 1, .95, .2)], sph(.008, 0, .237, -.012, cap));
  else {
    face.push([loft([[.02, .058, .035, -.058], [.05, .078, .06, -.045], [.1, .088, .086, -.026], [.15, .0905, .104, -.012], [.195, .08, .094, -.012], [.228, .048, .058, -.012], [.24, .004, .004, -.012]], { seg: 60, fold: .012, shade: st }), hair]);
    for (let i = -3; i <= 3; i++) face.push(sph(.022, i * .02, .167 - Math.abs(i) * .004, .08 - Math.abs(i) * .007, i % 2 ? hair : hairDark, .75, 1.35, .5, 8)); // 前髪
    face.push([new T.TorusGeometry(.021, .008, 6, 14), trim, at(0, .165, -.113, 1, 1, 1, -.5)]);
  }
  mesh(face, head);
  let tail; if (!cap) { tail = G(); tail.position.set(0, .165, -.115); head.add(tail); mesh([[loft([[0, .018, .018, 0], [-.03, .036, .032, -.03], [-.09, .038, .033, -.045], [-.15, .026, .022, -.04], [-.195, .004, .004, -.03]], { seg: 36, fold: .03, shade: st }), hair]], tail); }

  // 腕：肩とひじ
  const arm = s => {
    const g = G(), e = G(); g.position.set(.142 * s, .312, 0); upper.add(g); e.position.y = -.215; g.add(e);
    mesh([[loft([[.034, .01, .012, 0], [.028, .034, .038, 0], [0, .05, .053, 0], [-.05, .05, .052, 0], [-.115, .054, .055, 0]], { seg: 16, fold: .035 }), shirt], [loft([[-.112, .0545, .0555], [-.12, .054, .055], [-.121, .03, .03]], { seg: 16, sub: 1 }), trim],
      [loft([[-.06, .034, .036], [-.13, .033, .036], [-.215, .028, .029]], { seg: 14 }), skin], sph(.0285, 0, -.215, 0, skin)], g);
    const f = [[loft([[.0, .028, .029], [-.05, .031, .031], [-.12, .025, .024], [-.185, .018, .021]], { seg: 14 }), skin], [loft([[-.18, .018, .021], [-.205, .017, .032], [-.24, .0155, .036], [-.262, .013, .032], [-.27, .004, .01]], { seg: 14 }), skin]];
    for (let i = 0; i < 4; i++) f.push([new T.CapsuleGeometry(.0075, .042 - Math.abs(i - 1.4) * .005, 3, 6), skin, at(-.004 * s, -.285, .026 - i * .0165, 1, 1, 1, (1.5 - i) * -.07, 0, -.18 * s)]);
    f.push([new T.CapsuleGeometry(.0085, .032, 3, 6), skin, at(-.006 * s, -.226, .045, 1, 1, 1, -.75)]);
    mesh(f, e); const hand = new T.Object3D(); hand.position.set(-.08 * s, -.31, .03); e.add(hand); g.hand = hand; g.elbow = e; return g;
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
  const kid = { root, body, upper, head, armR: arm(-1), armL: arm(1), legR: leg(-1), legL: leg(1), target: {}, hop: 0, clock: Math.random() * 9 };
  /* 姿勢の目標：rx,rz/lx,lz=肩、er,el(またはe)=ひじ、ux,uy,uz=上体、kr,kl=もも、sp=足の開き、c=腰の落とし、y=跳ぶ高さ、bz=体の傾き */
  kid.pose = (dt, k = 18) => {
    const a = 1 - Math.exp(-dt * k), t = kid.target, c = t.c || 0; kid.clock += dt;
    const go = (o, ax, v = 0) => { o.rotation[ax] += (v - o.rotation[ax]) * a; }, br = Math.sin(kid.clock * 2.6) * .012;
    go(kid.armR, 'x', t.rx); go(kid.armR, 'z', t.rz ?? -.12); go(kid.armL, 'x', t.lx); go(kid.armL, 'z', t.lz ?? .12);
    go(kid.armR.elbow, 'x', -(t.er ?? t.e ?? .25)); go(kid.armL.elbow, 'x', -(t.el ?? t.e ?? .25));
    go(upper, 'x', (t.ux || 0) + c * .25 + br); go(upper, 'z', t.uz); go(upper, 'y', t.uy); go(head, 'z', -(t.uz || 0) * .8); go(head, 'x', -((t.ux || 0) + c * .25) * .75); go(head, 'y', -(t.uy || 0) * .8);
    for (const [L, kk, s] of [[kid.legR, t.kr || 0, -1], [kid.legL, t.kl || 0, 1]]) {
      const th = kk - c * .75, kn = c * 1.4 + Math.max(0, kk) * .9; go(L, 'x', th); go(L, 'z', (t.sp || .05) * s); go(L.knee, 'x', kn); go(L.ankle, 'x', -(th + kn) * .85); go(L.ankle, 'z', -(t.sp || .05) * s);
    }
    go(body, 'z', t.bz);
    // 低いほうの足が地面に着くように腰の高さを決める
    const low = L => (.03 + .33 * Math.cos(L.rotation.x) + .31 * Math.cos(L.rotation.x + L.knee.rotation.x)) * Math.cos(L.rotation.z) + .09;
    kid.hop *= Math.exp(-dt * 4); kid.hopT = (kid.hopT || 0) + dt;
    body.position.y += ((t.y || 0) - body.position.y) * a; hips.position.y = Math.max(low(kid.legR), low(kid.legL)) + Math.abs(Math.sin(kid.hopT * 9)) * kid.hop;
    if (tail) tail.rotation.x += (Math.min(.9, Math.max(-.3, -(t.ux || 0) * .7 + (t.y || 0) * 3 + br * 4)) - tail.rotation.x) * Math.min(1, dt * 6);
  };
  kid.poyon = v => { kid.hop = v; kid.hopT = 0; };
  kid.pose(1, 60);
  return kid;
}
