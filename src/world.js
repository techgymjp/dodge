import * as T from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { makeKid, merge, at } from './kid.js';

const box = (w, h, d, x, y, z, c) => [new T.BoxGeometry(w, h, d), c, at(x, y, z)];
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; return t;
}
// 決まった並びの乱数（毎回同じ校庭になる）
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const lat = Array.from({ length: 4096 }, rnd);
const vn = (x, y, wrap = 64) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), g = (a, b) => lat[((((b % wrap) + wrap) % wrap) * 64 + (((a % wrap) + wrap) % wrap)) & 4095]; return (g(X, Y) * (1 - s) + g(X + 1, Y) * s) * (1 - t) + (g(X, Y + 1) * (1 - s) + g(X + 1, Y + 1) * s) * t; };
const fbm = (x, y, o = 4, wrap = 64) => { let v = 0, a = .5, s = 0; for (let i = 0; i < o; i++) { v += a * vn(x, y, wrap); s += a; a *= .5; x *= 2; y *= 2; wrap = Math.min(64, wrap * 2); } return v / s; };

export function createWorld(canvas, mobile, tier = 0) {
  const low = tier > 2;
  const r = new T.WebGLRenderer({ canvas, antialias: !mobile || devicePixelRatio < 2, powerPreference: 'high-performance', stencil: false });
  r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
  r.shadowMap.enabled = true; r.shadowMap.type = mobile ? T.PCFShadowMap : T.PCFSoftShadowMap;
  const aniso = Math.min(mobile ? 4 : 8, r.capabilities.getMaxAnisotropy());
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .1, 160);
  scene.background = new T.Color('#dfe9ee'); scene.fog = new T.Fog('#d9e2e4', 22, 120);
  scene.add(new T.HemisphereLight('#c9e2ff', '#c79a68', 1.55));
  const sun = new T.DirectionalLight('#ffedcf', 3.6); sun.position.set(-7.5, 10, -1); sun.target.position.set(0, 0, -4); scene.add(sun, sun.target);
  sun.castShadow = true; const sc = sun.shadow.camera; sc.left = -7.5; sc.right = 7.5; sc.top = 6; sc.bottom = -6; sc.near = 1; sc.far = 26; sun.shadow.mapSize.setScalar(low ? 512 : mobile ? 1024 : 2048); sun.shadow.bias = -.0008; sun.shadow.normalBias = .012; sun.shadow.radius = 2;

  // 空と雲
  const sky = canvasTex(512, 256, (g, w, h) => {
    const im = g.createImageData(w, h), d = im.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = 1 - y / h, k = Math.pow(1 - e, 2.2), i = (y * w + x) * 4; let c = [58 + 165 * k, 122 + 108 * k, 194 + 46 * k];
      let q = fbm(x / 34, y / (9 + 12 * e) + 3, 5); q = Math.max(0, Math.min(1, (q - .53) * 5)) * Math.min(1, e * 7); const lit = 232 + 23 * fbm(x / 20 + 9, y / 8, 3);
      for (let j = 0; j < 3; j++) d[i + j] = c[j] + ((lit - (2 - j) * 2) - c[j]) * q * .92; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  });
  sky.wrapS = T.MirroredRepeatWrapping; sky.repeat.x = 2; const dome = new T.Mesh(new T.SphereGeometry(140, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false, toneMapped: false, depthWrite: false })); dome.rotation.y = Math.PI; dome.position.y = -4; dome.renderOrder = -5; scene.add(dome);
  // 遠くの山
  const hill = new T.Shape(); hill.moveTo(-90, -3); for (let x = -90; x <= 90; x += 2) hill.lineTo(x, 4 + 11 * fbm(x / 26 + 20, 2, 4)); hill.lineTo(90, -3);
  const hills = new T.Mesh(new T.ShapeGeometry(hill), new T.MeshBasicMaterial({ color: '#8ba6ae', fog: false })); hills.position.z = -95; scene.add(hills); const hb = hills.clone(); hb.position.z = 95; hb.rotation.y = Math.PI; scene.add(hb);

  // 土のグラウンド
  const N0 = 512, sand = canvasTex(N0, N0, (g, w) => {
    const im = g.createImageData(w, w), d = im.data;
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, a = fbm(x / 32, y / 32, 4, 16), b = vn(x / 4, y / 4, 64) , n = rnd(), v = .8 + a * .24 + (b - .5) * .07 + (n - .5) * .15 - (n > .988 ? .2 : 0) + (n < .012 ? .16 : 0);
      d[i] = 203 * v; d[i + 1] = 170 * v; d[i + 2] = 128 * v; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    // 小石と、靴でこすれた跡
    for (let i = 0; i < 170; i++) { const x = rnd() * w, y = rnd() * w, q = .8 + rnd() * 1.7; g.fillStyle = 'rgba(70,48,28,.45)'; g.beginPath(); g.ellipse(x + q * .6, y + q * .5, q, q * .75, 0, 0, 7); g.fill(); g.fillStyle = ['#cbb69a', '#a08e78', '#e0d0b6'][i % 3]; g.beginPath(); g.ellipse(x, y, q, q * .75, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * w, q = rnd() * 6; g.lineWidth = 3 + rnd() * 5; g.lineCap = 'round'; for (const [o, c] of [[0, 'rgba(120,86,54,.13)'], [2.5, 'rgba(255,232,196,.13)']]) { g.strokeStyle = c; g.beginPath(); g.moveTo(x + o, y + o); g.quadraticCurveTo(x + 14 * Math.cos(q), y + 14 * Math.sin(q), x + 32 * Math.cos(q + .3), y + 32 * Math.sin(q + .3)); g.stroke(); } }
  });
  sand.wrapS = sand.wrapT = T.RepeatWrapping; sand.repeat.set(34, 34); sand.anisotropy = aniso;
  const gg = new T.PlaneGeometry(150, 150, 90, 90); gg.rotateX(-Math.PI / 2); { const p = gg.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), v = .8 + .36 * fbm(x / 7 + 30, z / 7 + 30, 3), worn = Math.exp(-((x * x) / 14 + (z + 4) * (z + 4) / 60)) * .06; c.push(v + worn, v + worn * .9, v * .97 + worn * .7); } gg.setAttribute('color', new T.Float32BufferAttribute(c, 3)); }
  const ground = new T.Mesh(gg, new T.MeshLambertMaterial({ map: sand, vertexColors: true })); ground.receiveShadow = true; scene.add(ground);

  // かすれた石灰の線
  const chalk = canvasTex(256, 32, (g, w, h) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, e = Math.min(y, h - 1 - y) / 9, a = Math.min(1, e) * 1.25 - fbm(x / 8, y / 8, 3, 32) * .75 - rnd() * .3; d[i] = d[i + 1] = 250; d[i + 2] = 243; d[i + 3] = Math.max(0, Math.min(1, a + .25)) * 235; } g.putImageData(im, 0, 0); });
  chalk.wrapS = T.RepeatWrapping; chalk.anisotropy = aniso;
  { const pos = [], uv = [], id = []; const line = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / L * .065, nz = (x1 - x0) / L * .065, k = pos.length / 3; pos.push(x0 + nx, 0, z0 + nz, x1 + nx, 0, z1 + nz, x1 - nx, 0, z1 - nz, x0 - nx, 0, z0 - nz); uv.push(0, 0, L / 1.6, 0, L / 1.6, 1, 0, 1); id.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    line(-4.5, -4.2, 4.5, -4.2); line(-4.5, 3, 4.5, 3); line(-4.5, -11.4, 4.5, -11.4); line(-4.5, -11.4, -4.5, 3); line(4.5, -11.4, 4.5, 3);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    const m = new T.Mesh(g, new T.MeshLambertMaterial({ map: chalk, transparent: true, depthWrite: false, side: T.DoubleSide })); m.position.y = .008; m.receiveShadow = true; scene.add(m); }

  // 校舎（架空。名前は出さない）
  const B = -30, wall = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#e6dcc6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '90,82,70' : '255,252,240'},${rnd() * .06})`; g.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 50, 2 + rnd() * 16); }
    const fh = h / 3, bw = w / 8;
    for (let f = 0; f < 3; f++) {
      g.fillStyle = 'rgba(80,72,60,.28)'; g.fillRect(0, f * fh + 6, w, 5); g.fillStyle = '#c9c1b0'; g.fillRect(0, f * fh, w, 7);
      for (let b = 0; b < 8; b++) {
        const x = b * bw + 9, y = f * fh + 38, W = bw - 18, H = fh - 80; g.fillStyle = 'rgba(50,45,40,.6)'; g.fillRect(x - 3, y - 5, W + 6, H + 9);
        for (let k = 0; k < 4; k++) { const X = x + k * W / 4, q = g.createLinearGradient(X, y, X + 14, y + H), s = rnd(); q.addColorStop(0, s < .5 ? '#87a3b2' : '#6d8899'); q.addColorStop(.45, '#40525e'); q.addColorStop(1, '#2b373f'); g.fillStyle = q; g.fillRect(X, y, W / 4, H);
          if (rnd() < .42) { g.fillStyle = 'rgba(226,218,196,.75)'; const cw = W / 4 * (.35 + rnd() * .6); g.fillRect(X + 1, y, cw, H * .97); g.fillStyle = 'rgba(120,110,90,.25)'; for (let j = 3; j < cw; j += 5) g.fillRect(X + j, y, 1.5, H * .97); }
          g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.moveTo(X + 3, y + H); g.lineTo(X + 14, y); g.lineTo(X + 20, y); g.lineTo(X + 9, y + H); g.fill(); g.strokeStyle = '#c8ccce'; g.lineWidth = 2.4; g.strokeRect(X, y, W / 4, H); }
        g.fillStyle = '#c8ccce'; g.fillRect(x, y + H * .3, W, 2.5); g.fillStyle = '#efe9da'; g.fillRect(x - 5, y + H + 3, W + 10, 5);
        for (let j = 0; j < 4; j++) { const X = x + rnd() * W, L = 10 + rnd() * 26, q = g.createLinearGradient(0, y + H + 8, 0, y + H + 8 + L); q.addColorStop(0, 'rgba(70,64,54,.28)'); q.addColorStop(1, 'rgba(70,64,54,0)'); g.fillStyle = q; g.fillRect(X, y + H + 8, 2 + rnd() * 4, L); }
      }
    }
  }); wall.wrapS = T.RepeatWrapping; wall.anisotropy = aniso;
  for (const [w, x] of [[30, -17], [30, 19]]) { const g = new T.PlaneGeometry(w, 10.5), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, u.getX(i) * w / 26); const m = new T.Mesh(g, new T.MeshLambertMaterial({ map: wall })); m.position.set(x, 5.25, B); scene.add(m); }
  const s = [box(68, 10.5, 5, 1, 5.25, B - 2.6, '#cfc7b6'), box(68.8, .5, 6, 1, 10.7, B - 2.4, '#b9b1a1'), box(5.9, 13.2, 6, 1, 6.6, B - 1.8, '#e2d7c0'), box(6.4, .4, 6.6, 1, 13.3, B - 1.8, '#b3ab9b'),
    box(4.4, .22, 2.2, 1, 3.1, B + 2.1, '#c2baaa'), box(.22, 3, .22, -.9, 1.5, B + 3, '#a9a294'), box(.22, 3, .22, 2.9, 1.5, B + 3, '#a9a294'), box(3.2, 2.7, .1, 1, 1.35, B + 1.24, '#26323a'), box(.07, 2.7, .14, 1, 1.35, B + 1.28, '#9aa2a6'), box(.07, 2.7, .14, .2, 1.35, B + 1.28, '#9aa2a6'), box(.07, 2.7, .14, 1.8, 1.35, B + 1.28, '#9aa2a6'), box(5, .25, 3, 1, .1, B + 2.4, '#a8a193'),
    box(1.7, 1.5, .1, 1, 5.6, B + 1.22, '#55707f'), box(1.7, 1.5, .1, 1, 8.4, B + 1.22, '#55707f'),
    [new T.CylinderGeometry(.85, .85, .14, 32), '#6e6a62', at(1, 11.2, B + 1.25, 1, 1, 1, Math.PI / 2)], [new T.CylinderGeometry(.77, .77, .16, 32), '#f5f3ec', at(1, 11.2, B + 1.26, 1, 1, 1, Math.PI / 2)], box(.07, .55, .04, 1, 11.42, B + 1.38, '#24282c'), box(.42, .08, .04, 1.17, 11.2, B + 1.38, '#24282c')];
  for (const x of [-30, -16.5, -6.5, 8.4, 17, 29]) s.push([new T.CylinderGeometry(.08, .08, 10.4, 6), '#aaa495', at(x, 5.2, B + .1)]);
  // 花だんのふち、鉄棒、うんてい、フェンスの柱
  s.push(box(27, .22, .25, -16.5, .11, -25.2, '#a59d90'), box(25, .22, .25, 18, .11, -25.2, '#a59d90'));
  const rod = (x, y0, y1, z, q = .035, c = '#5d7f9e') => s.push([new T.CylinderGeometry(q, q, y1 - y0, 7), c, at(x, (y0 + y1) / 2, z)]), bar = (x, y, z, L, dz, q = .02, c = '#b9bec2') => s.push([new T.CylinderGeometry(q, q, L, 7), c, dz ? at(x, y, z, 1, 1, 1, Math.PI / 2) : at(x, y, z, 1, 1, 1, 0, 0, Math.PI / 2)]);
  [[-7.6, 1.1], [-6.1, 1.35], [-4.6, 1.65]].forEach(([x, h]) => { rod(x, 0, h, -17); bar(x + .75, h - .06, -17, 1.5); }); rod(-3.1, 0, 1.65, -17);
  for (const z of [-17.4, -16.3]) { for (const x of [4.4, 7.6]) rod(x, 0, 2.1, z, .04, '#b8763a'); bar(6, 2.1, z, 3.2, 0, .03, '#b8763a'); } for (let i = 0; i <= 10; i++) bar(4.4 + i * .32, 2.1, -16.85, 1.1, 1, .018, '#b9a184');
  const std = new T.MeshLambertMaterial({ vertexColors: true }), yard = new T.Mesh(merge(s), std); yard.matrixAutoUpdate = false; scene.add(yard);

  let back; // 木：葉のかたまりの絵を重ねる
  const leaf = canvasTex(256, 256, (g) => { g.translate(128, 128); for (let i = 0; i < 620; i++) { const a = rnd() * 6.28, q = Math.pow(rnd(), .6) * 112, x = Math.cos(a) * q, y = Math.sin(a) * q, l = 26 + rnd() * 22 - y * .06; g.save(); g.translate(x, y); g.rotate(rnd() * 6.28); g.fillStyle = `hsl(${88 + rnd() * 24} ${24 + rnd() * 14}% ${l}%)`; g.beginPath(); g.ellipse(0, 0, 9 + rnd() * 5, 4 + rnd() * 2.5, 0, 0, 7); g.fill(); g.restore(); } });
  { const pos = [], uv = [], nor = [], col = [], id = [], tr = [];
    const card = (x, y, z, q, nx, ny, nz, v) => { const a = rnd() * 6.28, t = (rnd() - .5) * .9, k = pos.length / 3; for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = (u * Math.cos(a) - w * Math.sin(a)) * q, Y = (u * Math.sin(a) + w * Math.cos(a)) * q; pos.push(x + X * Math.cos(t), y + Y, z + X * Math.sin(t)); uv.push((u + 1) / 2, (w + 1) / 2); nor.push(nx, ny, nz); col.push(v, v, v * .92); } id.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const tree = (x, z, k) => { tr.push([new T.CylinderGeometry(.13 * k, .2 * k, 2.6 * k, 9), '#6d5a48', at(x, 1.3 * k, z)]); for (let i = 0; i < 3; i++) tr.push([new T.CylinderGeometry(.05 * k, .09 * k, 1.5 * k, 6), '#6d5a48', at(x + (i - 1) * .4 * k, 2.8 * k, z, 1, 1, 1, 0, 0, -(i - 1) * .6)]);
      for (let i = 0; i < 46; i++) { const a = rnd() * 6.28, b = Math.acos(1 - 2 * rnd()), q = Math.pow(rnd(), .35), nx = Math.sin(b) * Math.cos(a), ny = Math.cos(b), nz = Math.sin(b) * Math.sin(a) * .8 + .2; card(x + nx * 1.75 * k * q, (4.1 + ny * 1.45 * q) * k, z + nz * 1.5 * k * q, (.6 + rnd() * .35) * k, nx, ny + .3, nz, .5 + .28 * (ny + 1) * q + rnd() * .15); } };
    [[-22, 1.35], [-15.5, 1.15], [-10, 1.3], [-5.4, 1.1], [7.4, 1.2], [12, 1.35], [17.5, 1.15], [23, 1.3]].forEach(([x, k], i) => tree(x, -23.4 - i % 2, k));
    for (const [a, b] of [[-29, -3.6], [6.2, 30]]) for (let x = a; x < b; x += .42) card(x, .5 + rnd() * .25, -25.6 + rnd() * .9, .46, 0, .8, .6, .62 + rnd() * .3); // 植え込み
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(id);
    // 裏面でも法線を反転させない（葉は両側とも光を受ける）
    const lm = new T.MeshLambertMaterial({ map: leaf, vertexColors: true, alphaTest: .45, side: T.DoubleSide }); lm.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); };
    const wood = new T.Group(); wood.add(new T.Mesh(g, lm), new T.Mesh(merge(tr), std)); scene.add(wood);
    back = wood.clone(); back.rotation.y = Math.PI; back.position.set(2, 0, -6); scene.add(back); } // 後ろ側の並木（顔を映す時の背景）

  // 人物
  const km = new T.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: 0 });
  // 味方5人（黄）と相手5人（紫）。架空のチーム
  const Y = { shirt: '#f2f1ec', bib: '#e8a912', trim: '#27437c', pants: '#27437c', shoes: '#3b6ea8' }, P = { shirt: '#f2f1ec', bib: '#6a3aa8', trim: '#3a2a52', pants: '#2c3444', shoes: '#c6473a' };
  const add = (o, k = 1) => { const q = makeKid(o, km); q.size = k; q.root.scale.setScalar(k); scene.add(q.root, q.skin); return q; }, far = low ? .34 : mobile ? .45 : .7;
  const mates = [add({ ...Y, skin: '#e8b48f', hair: '#33221b', hairDark: '#170e0b', number: '1' }),
    add({ ...Y, skin: '#dba27c', hair: '#241a17', hairDark: '#0e0908', style: 'short', number: '2', lod: far }, 1.05), add({ ...Y, skin: '#efc3a2', hair: '#4a3020', hairDark: '#2a1a10', style: 'bob', number: '3', lod: far }, .96),
    add({ ...Y, skin: '#c98e68', hair: '#1d1512', hairDark: '#0b0706', style: 'short', number: '4', lod: far }, 1.02), add({ ...Y, skin: '#e6b590', hair: '#2b1d17', hairDark: '#140c09', cap: '#e8a912', number: '5', lod: far }, .99)];
  const opps = [add({ ...P, skin: '#dba079', hair: '#2a1d18', hairDark: '#120b09', cap: '#6a3aa8', number: '5', lod: far }, 1.12), add({ ...P, skin: '#e9b993', hair: '#3a271d', hairDark: '#1c110c', number: '7', lod: far }, 1.07),
    add({ ...P, skin: '#c48a64', hair: '#1a1311', hairDark: '#0a0605', style: 'short', number: '8', lod: far }, 1.15), add({ ...P, skin: '#e2ad86', hair: '#2d1f19', hairDark: '#130c0a', style: 'bob', number: '2', lod: far }, 1.05), add({ ...P, skin: '#d59c74', hair: '#241915', hairDark: '#0f0908', style: 'short', number: '9', lod: far }, 1.1)];
  const rear = add({ ...P, skin: '#e0a981', hair: '#33231b', hairDark: '#170e0a', style: 'short', number: '4', lod: far }, 1.1); // 最初から外野にいる相手
  const kids = [...mates, ...opps, rear];

  // 球：ゴムの細かい凹凸と、はぎ目
  const R = .14, skinT = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#d23a2c'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) for (let x = (y / 4 % 2) * 2; x < w; x += 4) { g.fillStyle = 'rgba(70,0,0,.2)'; g.fillRect(x, y, 2, 2); g.fillStyle = 'rgba(255,190,170,.14)'; g.fillRect(x - 1, y - 1, 1.5, 1.5); }
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(222,190,150,${rnd() * .22})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 4 + rnd() * 18, 3 + rnd() * 9, rnd() * 3, 0, 7); g.fill(); }
    g.lineWidth = 9; g.strokeStyle = '#f3ede2'; for (const x of [0, w / 4, w / 2, w * .75, w]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  }); skinT.anisotropy = aniso;
  const bg = new T.SphereGeometry(R, 28, 18), b = new T.Mesh(bg, new T.MeshStandardMaterial({ map: skinT, roughness: .5, emissive: '#3a0805', emissiveIntensity: .6 })); scene.add(b);
  const ghost = new T.Mesh(bg, new T.MeshBasicMaterial({ map: skinT, transparent: true, opacity: .5, depthFunc: T.GreaterDepth, depthWrite: false })); ghost.renderOrder = 5; b.add(ghost);

  const soft = (a) => canvasTex(64, 64, (g, w) => { const l = g.createRadialGradient(32, 32, 1, 32, 32, 31); l.addColorStop(0, `rgba(48,30,18,${a})`); l.addColorStop(.5, `rgba(48,30,18,${a * .6})`); l.addColorStop(1, 'rgba(48,30,18,0)'); g.fillStyle = l; g.fillRect(0, 0, w, w); });
  const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadow = (sz, y, a) => { const m = new T.Mesh(flat, new T.MeshBasicMaterial({ map: soft(a), transparent: true, depthWrite: false })); m.scale.setScalar(sz); m.position.y = y; scene.add(m); return m; };
  // 足元の陰り。球の真下の影は、位置が分かるように濃くする
  const feet = new T.InstancedMesh(flat, new T.MeshBasicMaterial({ map: soft(.5), transparent: true, depthWrite: false }), kids.length); feet.frustumCulled = false; scene.add(feet); let footS = .75; const shBall = shadow(.5, .016, .95);

  const ringG = new T.RingGeometry(.955, 1, 48).rotateX(-Math.PI / 2), ringT = new T.RingGeometry(.86, 1, 40).rotateX(-Math.PI / 2);
  const mk = (g, c, o) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, fog: false, toneMapped: false })); m.position.y = .022; m.visible = false; scene.add(m); return m; };
  const spot = mk(ringT, '#e2402f', .85), ring = mk(ringG, '#ffffff', .85);

  // ぶつかった瞬間の白い光と、飛び散る砂粒
  const flashT = canvasTex(256, 256, g => { g.translate(128, 128); const l = g.createRadialGradient(0, 0, 0, 0, 0, 126); l.addColorStop(0, 'rgba(255,250,235,.95)'); l.addColorStop(.3, 'rgba(255,240,205,.5)'); l.addColorStop(1, 'rgba(255,235,190,0)'); g.fillStyle = l; g.fillRect(-128, -128, 256, 256); for (let i = 0; i < 46; i++) { const a = rnd() * 6.28, q = 45 + rnd() * 40, e = q + 10 + rnd() * 32; g.strokeStyle = `rgba(255,250,232,${.35 + rnd() * .5})`; g.lineWidth = 1 + rnd() * 2.5; g.beginPath(); g.moveTo(Math.cos(a) * q, Math.sin(a) * q); g.lineTo(Math.cos(a) * e, Math.sin(a) * e); g.stroke(); } });
  const burst = new T.Sprite(new T.SpriteMaterial({ map: flashT, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); burst.visible = false; burst.renderOrder = 8; scene.add(burst); let burstT = 1, burstS = 1;

  // 砂ぼこり：やわらかい煙。1回の描画でまとめて出す
  const N = 110, ds = Array.from({ length: N }, () => ({ l: 0, m: 1 })), dp = new Float32Array(N * 3), dq = new Float32Array(N * 3), dg = new T.BufferGeometry(); let di = 0;
  dg.setAttribute('position', new T.BufferAttribute(dp, 3)); dg.setAttribute('q', new T.BufferAttribute(dq, 3));
  const dm = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } },
    vertexShader: 'attribute vec3 q;uniform float h;varying vec2 v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);v=q.yz;gl_PointSize=q.x*h/-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec2 v;void main(){vec2 p=gl_PointCoord*2.-1.;float a=atan(p.y,p.x),r=length(p)*(1.+.13*sin(a*3.+v.y)+.08*sin(a*7.-v.y*2.));float k=smoothstep(1.,.1,r)*v.x;if(k<.004)discard;gl_FragColor=vec4(mix(vec3(.80,.68,.52),vec3(.95,.86,.71),.5-p.y*.5),k);}' });
  const dust = new T.Points(dg, dm); dust.frustumCulled = false; dust.renderOrder = 4; scene.add(dust);

  // 外野の人の影。後ろから伸びて、自分の足元に届く
  const manT = canvasTex(128, 256, (g, w, h) => { g.filter = 'blur(3px)'; g.fillStyle = '#30201a'; g.strokeStyle = '#30201a'; g.lineCap = 'round'; g.beginPath(); g.arc(64, 34, 21, 0, 7); g.fill(); g.fillRect(43, 60, 42, 92); g.lineWidth = 17; for (const l of [[50, 150, 40, 246], [78, 150, 90, 246], [46, 70, 18, 118], [82, 70, 112, 28]]) { g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(l[2], l[3]); g.stroke(); } });
  const man = new T.Mesh(flat, new T.MeshBasicMaterial({ map: manT, transparent: true, opacity: 0, depthWrite: false })); man.position.y = .014; man.scale.set(1.5, 1, 3.9); man.visible = false; scene.add(man);

  const dir = new T.Vector3(), M = new T.Matrix4(), W = {
    T, r, scene, cam, mates, opps, rear, man, kids, ball: b, ghost, spot, ring, R,
    burst(p, size) { burst.position.copy(p); burst.visible = true; burstT = 0; burstS = size; burst.material.rotation = Math.random() * 6; },
    dust(x, z, n, pow = 1) { for (let i = 0; i < n; i++) { const d = ds[di = (di + 1) % N], a = Math.random() * 6.28, v = (.9 + Math.random() * 2) * pow; Object.assign(d, { m: .6 + Math.random() * .8, x: x + Math.cos(a) * .12, y: .05, z: z + Math.sin(a) * .12, u: Math.cos(a) * v, v: .3 + Math.random() * 1.1 * pow, w: Math.sin(a) * v, s: .16 + Math.random() * .22, r: Math.random() * 6 }); d.l = d.m; } },
    fx(dt) {
      for (let i = 0; i < N; i++) { const d = ds[i]; if (d.l > 0) { d.l -= dt; const k = Math.exp(-dt * 3.6); d.u = d.u * k + .12 * dt; d.w *= k; d.v *= k; d.x += d.u * dt; d.y += d.v * dt; d.z += d.w * dt; dp[i * 3] = d.x; dp[i * 3 + 1] = d.y; dp[i * 3 + 2] = d.z; } const u = d.l > 0 ? 1 - d.l / d.m : 1; dq[i * 3] = d.l > 0 ? d.s * (1 + u * 2.6) : 0; dq[i * 3 + 1] = Math.pow(1 - u, 1.4) * .72; dq[i * 3 + 2] = d.r || 0; }
      dg.attributes.position.needsUpdate = dg.attributes.q.needsUpdate = true;
      if (burst.visible) { burstT += dt / .16; if (burstT >= 1) burst.visible = false; burst.scale.setScalar(burstS * (.5 + .5 * Math.sqrt(burstT))); burst.material.opacity = 1 - burstT; }
      kids.forEach((k, i) => { const q = k.root.visible ? footS * k.root.scale.x : 0; feet.setMatrixAt(i, M.makeScale(q, 1, q).setPosition(k.root.position.x, .012, k.root.position.z)); }); feet.instanceMatrix.needsUpdate = true;
      shBall.visible = b.visible; shBall.position.x = b.position.x; shBall.position.z = b.position.z; const h = Math.max(0, b.position.y - R); shBall.scale.setScalar(.44 + h * .16); shBall.material.opacity = 1 / (1 + h * .3);
      dome.rotation.y = Math.PI + Math.sin(performance.now() / 90000) * .05;
    },
    // 重い端末では影を先に止め、足元の陰りだけにする
    tier: 0,
    lighten() {
      const n = ++W.tier; if (n === 1) W.dpr = Math.min(W.dpr, 1.25); else if (n === 2) W.dpr = Math.min(W.dpr, 1); else if (n === 3) { sun.castShadow = false; footS = 1.05; } else if (n === 4) { back.visible = false; W.half = true; } else if (n === 5) W.dpr = Math.min(W.dpr, CFG.DPR_MIN); else if (n === 6) W.slow = true; else W.tier = 6;
      W.resize();
    },
    team(c) { for (const k of [...opps, rear]) { k.tint(c); k.root.scale.setScalar(k.size * c.size); } },
    dpr: Math.min(devicePixelRatio || 1, mobile ? CFG.DPR_MOBILE : CFG.DPR_DESKTOP),
    resize() { const w = innerWidth, h = innerHeight; r.setPixelRatio(W.dpr); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dm.uniforms.h.value = h * W.dpr * 1.05; },
    render() { cam.getWorldDirection(dir); const c = cam.position; for (const k of kids) { const p = k.root.position; k.near = p.distanceTo(c) < 6; k.skin.visible = k.root.visible && (p.x - c.x) * dir.x + (p.z - c.z) * dir.z > -1.2; } r.render(scene, cam); },
  };
  W.resize(); while (W.tier < tier) W.lighten(); W.fx(0);
  return W;
}
