import { CFG } from './config.js';
import { L, LANGS, lang, setLang, detect } from './i18n.js';
import { loadAudio, unlock, sleep, play, toggleMute, muted, music } from './audio.js';
import { bindInput } from './input.js';
import { createWorld } from './world.js';
import { Game, dailyScene } from './game.js';

const $ = id => document.getElementById(id), body = document.body;
const mobile = matchMedia('(pointer:coarse)').matches;

// 言語
$('lang').innerHTML = LANGS.map(([k, n]) => `<option value="${k}" lang="${k}">${n}</option>`).join('');
const applyLang = (l, save) => { setLang(l, save); $('lang').value = lang; tells(); };
$('lang').onchange = e => applyLang(e.target.value, true);
// 肩の向きの絵（ゲーム中の相手と同じ形）
function tells() {
  $('tells').innerHTML = [['straight', 0, ''], ['arch', -28, L.archT], ['low', 28, L.lowT], ['spin', 0, L.spinT]].map(([k, a, s]) => `<div><svg viewBox="0 0 100 92"><path d="M42 66v18M58 66v18" stroke-width="8"/><g transform="rotate(${a} 50 52)"><path d="${k === 'spin' ? 'M62 46H84M38 46L20 58L15 40' : 'M16 46H84'}" stroke="#e9b083" stroke-width="8"/><path d="M38 46h24v18q-12 8-24 0z" fill="#7a3fc0" stroke="#7a3fc0" stroke-width="6"/><circle cx="13" cy="${k === 'spin' ? 34 : 46}" r="9" class="f"/></g>${k === 'spin' ? '<path d="M26 14Q6 6 3 26M-1 19l4 8 7-6" stroke-width="4"/>' : ''}<circle cx="50" cy="24" r="15" fill="#e9b083" stroke="none"/><path d="M35 22a15 15 0 0 1 30 0z" fill="#7a3fc0" stroke="none"/></svg><b>${L[k]}</b>${s}</div>`).join('');
}
applyLang(detect());

// 記録。使えない環境では、開いている間だけ覚える
const mem = {}, load = (k, d) => { try { return JSON.parse(localStorage.getItem('dodge.' + k)) ?? d; } catch { return mem[k] ?? d; } }, save = (k, v) => { mem[k] = v; try { localStorage.setItem('dodge.' + k, JSON.stringify(v)); } catch {} };
const today = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
const dayText = n => { try { return new Intl.DateTimeFormat(lang, { month: 'numeric', day: 'numeric', timeZone: 'UTC' }).format(n * 864e5); } catch { return new Date(n * 864e5).toISOString().slice(5, 10); } };

// 画面表示
let input, wordT, next = 0;
const ui = {
  word(k, cls = '', sub, ms = 900) { const e = $('word'); e.className = ''; e.children[0].textContent = L[k]; e.children[1].textContent = sub ? L[sub] || sub : ''; void e.offsetWidth; e.className = 'go ' + cls; clearTimeout(wordT); wordT = setTimeout(() => { e.className = ''; }, ms); },
  hint(k) { const e = $('hint'); e.className = k ? 'on ' + k : ''; if (k) e.lastElementChild.textContent = L[k]; },
  hud(g) { for (const [id, v] of [['hm', g.mine], ['ho', g.theirs]]) { const e = $(id); if (e.textContent !== String(v)) { e.textContent = v; e.className = ''; void e.offsetWidth; e.className = 'up'; } } },
  time(s) { const e = $('ht'); e.textContent = s; e.className = s <= CFG.HURRY ? 'hurry' : ''; },
  beat() { for (const e of [$('pulse'), $('hm')]) e.getAnimations().forEach(a => a.cancel()); $('pulse').animate([{ opacity: 0 }, { opacity: 1, offset: .16 }, { opacity: .35, offset: .36 }, { opacity: .7, offset: .48 }, { opacity: 0 }], 520); $('hm').animate([{ transform: 'none' }, { transform: 'scale(1.16)', offset: .2 }, { transform: 'none' }], 420); },
  intro(g) { document.documentElement.style.setProperty('--opp', g.team.bib); if (g.daily) ui.word('daily', 'intro', `1 - ${g.theirs}`, 1700); else ui.word('t' + g.teamNo, 'intro', 'd' + g.teamNo, 1700); },
  rearm() { input.rearm(); },
  over(g, again) {
    ui.hint(null); const d = g.daily, win = g.result === 'win', last = CFG.TEAMS.length - 1; document.documentElement.style.setProperty('--opp', g.team.bib);
    if (d && !again) { const p = load('daily', {}); save('daily', { day: d.seed, days: p.day === d.seed - 1 ? (p.days || 0) + 1 : 1, mine: g.mine, theirs: g.theirs, solo: g.solo, best: g.best, log: g.log }); }
    if (!d && win) save('won', Math.max(load('won', 0), g.teamNo + 1));
    $('rw').textContent = win && !d && g.teamNo === last ? L.clear : L[g.result]; $('rm').textContent = g.mine; $('ro').textContent = g.theirs; $('rs').textContent = seconds(g.solo);
    $('rb').textContent = d ? `${L.days} ${load('daily', {}).days || 1}` : g.best > 1 ? streakText() : '';
    next = !d && win && g.teamNo < last ? g.teamNo + 1 : g.teamNo; $('again').textContent = d ? L.tomorrow : next !== g.teamNo ? L.nextT : L.again; $('again').disabled = !!d;
    body.className = 'result'; $('result').hidden = false;
  },
};

// 弱い端末は軽い設定から始める。前に重かった端末は、その時より1段だけ良い設定から試す
const weak = mobile && ((navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= 4) ? 3 : 0;
let world, game;
try { world = createWorld($('c'), mobile, Math.max(weak, Math.min(5, load('tier', 0) - 1))); } catch (e) { $('nogl').hidden = false; document.querySelector('#title nav').hidden = true; throw e; }
game = new Game(world, ui);
input = bindInput($('c'), {
  press: ts => game.press(ts), swipe: (x, y) => game.swipe(x, y), dodge: d => game.dodge(d), throwKey: () => game.throwKey(), aiming: () => game.aiming(), active: () => game.active(),
});

// 音と絵の準備がすべて終わってから「はじめる」を押せるようにする
loadAudio();
world.r.compile(world.scene, world.cam);
$('start').disabled = false;

const begin = o => { unlock(); $('title').hidden = $('result').hidden = $('pick').hidden = true; body.className = 'play'; document.activeElement?.blur(); game.start(o); };
const LOCK = '<svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="5" y="11" width="14" height="9" rx="2.5" fill="currentColor"/></svg>', DONE = '<svg viewBox="0 0 24 24"><path d="M5 13l5 5L20 7" stroke-width="3.6"/></svg>';
function teams() { const won = load('won', 0); $('teams').innerHTML = CFG.TEAMS.map((t, i) => `<li><button data-i="${i}" ${i > won ? 'disabled' : ''} class="${i === won ? 'now' : ''}" style="--c:${t.bib}"><i>${i + 1}</i><span><b>${L['t' + i]}</b>${L['d' + i]}</span>${i < won ? DONE : i > won ? LOCK : ''}</button></li>`).join(''); }
$('teams').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) begin({ team: +b.dataset.i }); };
$('start').onclick = () => { if (!load('won', 0)) return begin({ team: 0 }); play('tap'); teams(); $('pick').hidden = false; $('pick').scrollTop = 0; }; // 初めての人は、すぐ1チーム目と戦う
$('pback').onclick = () => { play('tap'); $('pick').hidden = true; };
$('again').onclick = () => begin({ team: next });
$('daily').onclick = () => { // 1日1回。遊んだあとは、その日の結果を見せる
  const n = today(), p = load('daily', {}), daily = dailyScene(n); if (p.day !== n) return begin({ daily });
  play('tap'); $('title').hidden = true; game.recall({ ...p, daily });
};
const mark = () => $('daily').classList.toggle('new', load('daily', {}).day !== today()); mark();
$('home').onclick = () => { play('tap'); $('result').hidden = true; $('title').hidden = false; body.className = 'title'; mark(); game.home(); };
$('how').onclick = () => { unlock(); play('tap'); $('help').hidden = false; $('help').scrollTop = 0; };
$('back').onclick = () => { play('tap'); $('help').hidden = true; };
const showMute = () => $('mute').setAttribute('aria-pressed', muted);
$('mute').onclick = () => { unlock(); toggleMute(); showMute(); play('tap'); }; showMute();

// シェア
const seconds = s => { try { return new Intl.NumberFormat(lang, { style: 'unit', unit: 'second', unitDisplay: 'short', maximumFractionDigits: 0 }).format(Math.round(s)); } catch { return Math.round(s) + 's'; } };
const streakText = () => `${L.perfect} ×${game.best}`;
let toastT; const toast = s => { const e = $('toast'); e.textContent = s; e.className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => { e.className = ''; }, 1800); };
$('share').onclick = async () => {
  const d = game.daily, head = d ? `${L.daily} ${dayText(d.seed)}\n${game.log.map(k => ({ score: '🎯', catch: '🖐️', safe: '💨' })[k] || '💥').join('')}` : L['t' + game.teamNo]; // 絵は1球ごと：当てた、受けた、よけた、当たった
  const text = `${L.title} - ${L.sub}\n${head}\n${$('rw').textContent} ${game.mine}-${game.theirs}\n${L.solo} ${seconds(game.solo)}${game.best > 1 ? '\n' + streakText() : ''}\n#techgym`;
  if (navigator.share) { try { await navigator.share({ text, url: CFG.URL }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const all = `${text}\n${CFG.URL}`;
  try { await navigator.clipboard.writeText(all); }
  catch { const a = document.createElement('textarea'); a.value = all; body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast(L.copied);
};

addEventListener('pointerdown', unlock, true);
addEventListener('click', () => { unlock(); music(false); }, true); // 最初の操作で曲を始める
document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); else { last = performance.now(); unlock(); mark(); } });
addEventListener('resize', () => world.resize());

// 描画。重い端末では解像度を自動で下げる
let last = performance.now(), sum = 0, cnt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const gap = now - last;
  if (window.__manual || !$('help').hidden || !$('pick').hidden) { last = now; return; }
  if (gap < (world.slow || (mobile && !game.active()) ? 28 : mobile ? 12 : 0)) return; // 遊んでいる時は60、それ以外は30コマまで
  last = now;
  game.update(Math.min(.05, gap / 1000), now); world.render();
  if (game.active() && gap < 200) { sum += gap; if (++cnt === 50) { if (sum / cnt > 21 && !world.slow) { world.lighten(); save('tier', world.tier); } sum = cnt = 0; } }
}
requestAnimationFrame(frame);
window.__dodge = { game, world }; // 動作確認用
