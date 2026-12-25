import * as T from '../vendor/three.module.min.js';
import { CFG } from './config.js';

const C = new T.Color();
// 色つきの形を1つにまとめ、描画回数を減らす
function merge(parts) {
  let n = 0; const gs = parts.map(([g, color, m]) => { const q = g.index ? g.toNonIndexed() : g; if (m) q.applyMatrix4(m); n += q.attributes.position.count; return [q, color]; });
  const p = new Float32Array(n * 3), nn = new Float32Array(n * 3), c = new Float32Array(n * 3); let o = 0;
  for (const [g, color] of gs) {
    p.set(g.attributes.position.array, o * 3); nn.set(g.attributes.normal.array, o * 3); C.set(color);
    for (let i = 0; i < g.attributes.position.count; i++) C.toArray(c, (o + i) * 3);
    o += g.attributes.position.count;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(nn, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3));
  return g;
}
const at = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
const box = (w, h, d, x, y, z, c) => [new T.BoxGeometry(w, h, d), c, at(x, y, z)];
const ball = (r, x, y, z, c, sx = 1, sy = 1, sz = 1, d = 14) => [new T.SphereGeometry(r, d, Math.round(d * .7)), c, at(x, y, z, sx, sy, sz)];
const mat = new T.MeshLambertMaterial({ vertexColors: true });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

// 丸い3頭身の子。+z を向く
function makeKid({ skin, hair, shirt, bib, pants, cap }) {
  const root = new T.Group(), body = new T.Group(), upper = new T.Group(), head = new T.Group();
  const mesh = (parts, parent) => { const m = new T.Mesh(merge(parts), mat); parent.add(m); return m; };
  root.add(body); body.add(upper); upper.position.y = .42;
  mesh([
    ball(.255, 0, .24, 0, shirt, 1, 1.12, .86, 18),
    [new T.CylinderGeometry(.25, .272, .3, 18, 1, true), bib, at(0, .2, 0, 1, 1, .88)],
    box(.09, .2, .03, -.13, .4, .17, bib), box(.09, .2, .03, .13, .4, .17, bib),
    box(.09, .2, .03, -.13, .4, -.17, bib), box(.09, .2, .03, .13, .4, -.17, bib),
    ball(.25, 0, .03, 0, pants, 1, .62, .88, 16),
  ], upper);
  head.position.y = .74; upper.add(head);
  const face = [ball(.27, 0, .04, 0, skin, 1.04, .98, .98, 22),
    ball(.05, -.28, .02, 0, skin), ball(.05, .28, .02, 0, skin),
    ball(.034, -.1, .05, .247, '#2a1c1a', 1, 1.4, .5), ball(.034, .1, .05, .247, '#2a1c1a', 1, 1.4, .5),
    ball(.04, -.17, -.03, .215, '#ff9d8a', 1.2, .7, .4), ball(.04, .17, -.03, .215, '#ff9d8a', 1.2, .7, .4),
    [new T.TorusGeometry(.055, .013, 6, 12, Math.PI), '#8c2f28', at(0, -.035, .262, 1, 1, 1, .1, 0, Math.PI)]];
  if (cap) face.push(
    [new T.SphereGeometry(.292, 22, 10, 0, Math.PI * 2, 0, Math.PI * .47), cap, at(0, .07, -.01)],
    [new T.CylinderGeometry(.2, .2, .025, 20), cap, at(0, .11, .2, 1, 1, .9, .12)], ball(.03, 0, .365, 0, '#ffffff'),
    ball(.262, 0, .02, -.045, hair, 1.05, .9, .95, 18));
  else face.push(
    [new T.SphereGeometry(.295, 22, 12, 0, Math.PI * 2, 0, Math.PI * .5), hair, at(0, .07, -.03, 1.02, 1, 1, -.32)],
    ball(.27, 0, .02, -.06, hair, 1.06, 1, .92, 18),
    ball(.095, -.2, .28, -.1, hair), ball(.095, .2, .28, -.1, hair), ball(.045, -.17, .23, -.09, bib), ball(.045, .17, .23, -.09, bib));
  mesh(face, head);
  const arm = s => {
    const g = new T.Group(); g.position.set(.235 * s, .4, 0); upper.add(g);
    mesh([ball(.105, 0, -.04, 0, shirt, 1, 1.2, 1), [new T.CapsuleGeometry(.062, .2, 4, 10), skin, at(0, -.2, 0)], ball(.082, 0, -.35, 0, skin)], g);
    const hand = new T.Object3D(); hand.position.y = -.44; g.add(hand); g.hand = hand; return g;
  };
  const leg = s => {
    const g = new T.Group(); g.position.set(.12 * s, .42, 0); body.add(g);
    mesh([[new T.CapsuleGeometry(.085, .12, 4, 10), pants, at(0, -.07, 0)], [new T.CapsuleGeometry(.062, .14, 4, 10), skin, at(0, -.2, 0)],
      [new T.CylinderGeometry(.068, .068, .07, 10), '#ffffff', at(0, -.29, 0)], ball(.095, 0, -.36, .035, bib, .95, .62, 1.4)], g);
    return g;
  };
  const kid = { root, body, upper, head, armR: arm(-1), armL: arm(1), legR: leg(-1), legL: leg(1), target: {}, squash: 0 };
  // 目標の姿勢へなめらかに近づける
  kid.pose = (dt, k = 18) => {
    const a = 1 - Math.exp(-dt * k), t = kid.target;
    const go = (o, ax, v = 0) => { o.rotation[ax] += (v - o.rotation[ax]) * a; };
    go(kid.armR, 'x', t.rx); go(kid.armR, 'z', t.rz ?? -.2); go(kid.armL, 'x', t.lx); go(kid.armL, 'z', t.lz ?? .2);
    go(upper, 'x', t.ux); go(upper, 'z', t.uz); go(upper, 'y', t.uy); go(head, 'z', -(t.uz || 0) * .75); go(head, 'x', -(t.ux || 0) * .7);
    go(kid.legR, 'x', t.kr); go(kid.legL, 'x', t.kl); go(kid.legR, 'z', t.sp ? -t.sp : 0); go(kid.legL, 'z', t.sp); go(body, 'z', t.bz);
    body.position.y += ((t.y || 0) - body.position.y) * a;
    kid.squash *= Math.exp(-dt * 4.5);
    const q = kid.squash * Math.cos(kid.sqT = (kid.sqT || 0) + dt * 24); body.scale.set(1 + q * .5, 1 - q, 1 + q * .5);
  };
  kid.poyon = v => { kid.squash = v; kid.sqT = 0; };
  return kid;
}

export function createWorld(canvas, mobile) {
  const r = new T.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance', stencil: false });
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .1, 90);
  scene.background = canvasTex(4, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#2f9be8'); l.addColorStop(.28, '#a9e0fb'); l.addColorStop(.45, '#fff3d6'); g.fillStyle = l; g.fillRect(0, 0, w, h); });
  scene.fog = new T.Fog('#f6e6c6', 20, 70);
  scene.add(new T.HemisphereLight('#dff1ff', '#d99d62', 2.1));
  const sun = new T.DirectionalLight('#fff0cf', 2.3); sun.position.set(-5, 8, 5); scene.add(sun);

  // 地面
  const sand = canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#dfb378'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 1500; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,236,196,.35)' : 'rgba(150,98,50,.2)'; g.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  });
  sand.wrapS = sand.wrapT = T.RepeatWrapping; sand.repeat.set(26, 26);
  const ground = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshLambertMaterial({ map: sand })); ground.rotation.x = -Math.PI / 2; scene.add(ground);

  // 校庭（架空の学校。名前は出さない）
  const s = [], line = (w, d, x, z) => s.push(box(w, .012, d, x, .006, z, '#fffaf0'));
  line(9, .1, 0, -4.2); line(9, .1, 0, 3); line(9, .1, 0, -11.4); line(.1, 14.5, -4.5, -4.2); line(.1, 14.5, 4.5, -4.2);
  const B = -27;
  s.push(box(46, 8.2, 5, 6, 4.1, B - 2.5, '#fff6e2'), box(47, .5, 5.6, 6, 8.4, B - 2.5, '#e9674a'), box(46.1, .35, .1, 6, 2.95, B + .02, '#f3c9a0'), box(46.1, .35, .1, 6, 5.55, B + .02, '#f3c9a0'));
  for (let f = 0; f < 3; f++) for (let i = 0; i < 17; i++) { const x = -15.5 + i * 2.7; if (Math.abs(x - .7) < 1.5) continue; s.push(box(2, 1.45, .1, x, 1.65 + f * 2.6, B + .05, '#5fa9cf'), box(.08, 1.45, .14, x, 1.65 + f * 2.6, B + .06, '#ffffff')); }
  s.push(box(4, 10.2, 1, .7, 5.1, B + .2, '#ffe9c4'), box(4.4, .45, 1.4, .7, 10.3, B + .2, '#e9674a'), box(2.2, 2.4, .2, .7, 1.2, B + .75, '#7c4a35'),
    [new T.CylinderGeometry(1, 1, .16, 28), '#ffffff', at(.7, 7.3, B + .75, 1, 1, 1, Math.PI / 2)], box(.12, .7, .06, .7, 7.6, B + .88, '#33405e'), box(.5, .12, .06, .92, 7.3, B + .88, '#33405e'));
  const tree = (x, z, k, c) => s.push([new T.CylinderGeometry(.16 * k, .24 * k, 1.8 * k, 7), '#8b5a3a', at(x, .9 * k, z)], ball(1.25 * k, x, 2.6 * k, z, c, 1, .9, 1, 10), ball(.85 * k, x + .8 * k, 2.2 * k, z + .3, c, 1, .9, 1, 9), ball(.8 * k, x - .8 * k, 2.3 * k, z + .2, c, 1, .9, 1, 9));
  [-19, -13.5, -8.5, -4.6, 6.2, 10.5, 16, 22].forEach((x, i) => tree(x, -21 - (i % 3), .95 + (i % 2) * .25, ['#4fa35a', '#6dbb55', '#3f9360'][i % 3]));
  for (let i = -14; i <= 14; i++) if (Math.abs(i) > 1) s.push(box(1.7, .55, .7, i * 1.8, .27, -19, i % 2 ? '#79bd58' : '#66ad55'));
  // 鉄棒とのぼり棒、フェンス
  [[-7.6, 1.3], [-6.1, 1.6], [-4.6, 1.9]].forEach(([x, h]) => s.push(box(.1, h, .1, x, h / 2, -16, '#3f7fc4'), box(1.5, .08, .08, x + .75, h - .1, -16, '#e9edf2')));
  s.push(box(.1, 1.9, .1, -3.1, .95, -16, '#3f7fc4'));
  for (let i = 0; i < 4; i++) { s.push(box(.09, 2.6, .09, 4.2 + i, 1.3, -16.2, '#f2b632'), box(.09, 2.6, .09, 4.2 + i, 1.3, -14.7, '#f2b632')); for (let j = 1; j < 4; j++) s.push(box(.07, .07, 1.5, 4.2 + i, j * .85, -15.45, '#e9674a')); }
  for (let j = 1; j < 4; j++) s.push(box(3, .07, .07, 5.7, j * .85, -16.2, '#e9674a'), box(3, .07, .07, 5.7, j * .85, -14.7, '#e9674a'));
  const yard = new T.Mesh(merge(s), mat); yard.matrixAutoUpdate = false; scene.add(yard);

  // 雲
  const cl = []; [[-9, 13, -50, 1.6], [5, 15.5, -55, 2], [22, 12, -50, 1.7], [-27, 15, -52, 2]].forEach(([x, y, z, k]) => cl.push(ball(1.5 * k, x, y, z, '#fff', 1.5, .7, .6, 9), ball(k, x + 2 * k, y - .2, z, '#fff', 1.5, .7, .6, 9), ball(k, x - 2 * k, y - .3, z, '#fff', 1.4, .6, .6, 9)));
  const clouds = new T.Mesh(merge(cl), new T.MeshBasicMaterial({ vertexColors: true, fog: false })); scene.add(clouds);

  const me = makeKid({ skin: '#f6c49a', hair: '#7b4530', shirt: '#ffffff', bib: '#ffc21a', pants: '#2b4a8c' });
  me.root.rotation.y = Math.PI; scene.add(me.root);
  const opp = makeKid({ skin: '#e9b083', hair: '#3a2a2a', shirt: '#ffffff', bib: '#7a3fc0', pants: '#33405e', cap: '#7a3fc0' });
  opp.root.position.z = CFG.OPP_Z; opp.root.scale.setScalar(1.18); scene.add(opp.root);

  // 球。白い帯で回転が見える
  const R = .19, bg = merge([ball(R, 0, 0, 0, '#ee3b2b', 1, 1, 1, 22), [new T.TorusGeometry(R * .985, .017, 6, 26), '#ffffff', at(0, 0, 0)], [new T.TorusGeometry(R * .985, .017, 6, 26), '#ffffff', at(0, 0, 0, 1, 1, 1, 0, Math.PI / 2)]]);
  const b = new T.Mesh(bg, new T.MeshLambertMaterial({ vertexColors: true, emissive: '#4a0a05' })); scene.add(b);
  // 自分の体に隠れた球も透けて見せる
  const ghost = new T.Mesh(bg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .6, depthFunc: T.GreaterDepth, depthWrite: false })); ghost.renderOrder = 5; b.add(ghost);

  const blob = canvasTex(64, 64, (g, w) => { const l = g.createRadialGradient(32, 32, 2, 32, 32, 31); l.addColorStop(0, 'rgba(70,30,25,.75)'); l.addColorStop(.55, 'rgba(70,30,25,.5)'); l.addColorStop(1, 'rgba(70,30,25,0)'); g.fillStyle = l; g.fillRect(0, 0, w, w); });
  const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadow = (sz, y) => { const m = new T.Mesh(flat, new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })); m.scale.setScalar(sz); m.position.y = y; scene.add(m); return m; };
  const shMe = shadow(1.05, .015), shOpp = shadow(1.2, .015), shBall = shadow(.6, .02);

  // 届く場所の印と、届くまでの時間を示す輪
  const ringG = new T.RingGeometry(.94, 1, 40).rotateX(-Math.PI / 2), ringT = new T.RingGeometry(.8, 1, 40).rotateX(-Math.PI / 2);
  const mk = (g, c, o) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, fog: false })); m.position.y = .025; m.visible = false; scene.add(m); return m; };
  const spot = mk(ringT, '#ee3b2b', .9), ring = mk(ringG, '#ffffff', .95);

  // 当たった瞬間の光
  const burstTex = canvasTex(256, 256, (g) => { g.translate(128, 128); for (const [n, a, c] of [[14, 126, '#fff'], [14, 92, '#ffe14d']]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const q = i * Math.PI / n, l = i % 2 ? a * .5 : a * (i % 4 ? .8 : 1); g.lineTo(Math.cos(q) * l, Math.sin(q) * l); } g.fill(); } g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill(); });
  const burst = new T.Sprite(new T.SpriteMaterial({ map: burstTex, transparent: true, depthTest: false, depthWrite: false, fog: false })); burst.visible = false; burst.renderOrder = 8; scene.add(burst);
  let burstT = 1, burstS = 1;

  // 砂ぼこり（1回の描画でまとめて出す）
  const N = 48, dust = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshLambertMaterial({ color: '#f3d3a0', emissive: '#6b4a25' }), N), ds = Array.from({ length: N }, () => ({ l: 0, m: 1, x: 0, y: 0, z: 0, u: 0, v: 0, w: 0, s: 0 })), M = new T.Matrix4(); dust.frustumCulled = false; scene.add(dust); let di = 0;

  const W = {
    T, r, scene, cam, me, opp, ball: b, ghost, spot, ring, R,
    burst(p, size) { burst.position.copy(p); burst.visible = true; burstT = 0; burstS = size; burst.material.rotation = Math.random(); },
    dust(x, z, n, pow = 1) { for (let i = 0; i < n; i++) { const d = ds[di = (di + 1) % N], a = Math.random() * 6.28, v = (.8 + Math.random() * 1.8) * pow; Object.assign(d, { m: .4 + Math.random() * .4, x: x + Math.cos(a) * .2, y: .06, z: z + Math.sin(a) * .2, u: Math.cos(a) * v, v: .5 + Math.random() * 1.5 * pow, w: Math.sin(a) * v, s: .06 + Math.random() * .09 }); d.l = d.m; } },
    fx(dt) {
      for (let i = 0; i < N; i++) { const d = ds[i]; if (d.l > 0) { d.l -= dt; const k = Math.exp(-dt * 4); d.u *= k; d.w *= k; d.v = d.v * k; d.x += d.u * dt; d.y += d.v * dt; d.z += d.w * dt; } const q = d.l > 0 ? d.s * Math.sin(Math.PI * Math.min(1, .25 + .75 * (1 - d.l / d.m))) * 1.5 : 0; M.makeScale(q, q, q).setPosition(d.x, d.y, d.z); dust.setMatrixAt(i, M); }
      dust.instanceMatrix.needsUpdate = true;
      if (burst.visible) { burstT += dt / .2; if (burstT >= 1) burst.visible = false; burst.scale.setScalar(burstS * (.65 + .5 * Math.sqrt(burstT))); burst.material.opacity = 1 - burstT * burstT; }
      shMe.position.x = me.root.position.x + .1; shMe.position.z = me.root.position.z; shOpp.position.x = opp.root.position.x + .12; shOpp.position.z = opp.root.position.z;
      shBall.visible = b.visible; shBall.position.x = b.position.x; shBall.position.z = b.position.z; const h = Math.max(0, b.position.y - R); shBall.scale.setScalar(.52 + h * .16); shBall.material.opacity = 1 / (1 + h * .32);
      clouds.position.x = Math.sin(performance.now() / 60000) * 5;
    },
    dpr: Math.min(devicePixelRatio || 1, mobile ? CFG.DPR_MOBILE : CFG.DPR_DESKTOP),
    resize() { const w = innerWidth, h = innerHeight; r.setPixelRatio(W.dpr); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); },
    render() { r.render(scene, cam); },
  };
  W.resize(); W.fx(0);
  return W;
}
