// Google AdMob 広告（アプリの時だけ動く。Web版では何もしない）
import { AD_MODE } from './ads-config.js';
const UNITS = {
  android: {
    // Google 公式のテスト用広告ユニット
    test: { interstitial: 'ca-app-pub-3940256099942544/1033173712', rewarded: 'ca-app-pub-3940256099942544/5224354917', banner: 'ca-app-pub-3940256099942544/6300978111' },
    // 本番の広告ユニット
    production: { interstitial: 'ca-app-pub-6411535997477460/4857900267', rewarded: 'ca-app-pub-6411535997477460/5686243690', banner: 'ca-app-pub-6411535997477460/8695550416' },
  },
};
const RETRY_MS = 20000; // 読み込みに失敗したら、少し待って再挑戦する
const cap = window.Capacitor;
export const native = !!cap?.isNativePlatform?.();
export const plugin = name => (native && cap.Plugins?.[name]) || null;
const testing = AD_MODE !== 'production', ids = UNITS[native ? cap.getPlatform() : '']?.[testing ? 'test' : 'production'] || {};
const AdMob = Object.values(ids).some(Boolean) ? plugin('AdMob') : null;
export const available = !!AdMob, canReward = available && !!ids.rewarded, hasBanner = available && !!ids.banner;

let ready = false, showing = false, onShow = () => {}, waiter = null;
export let privacyRequired = false; // 「広告の設定」を開けるようにする必要がある地域か（EUなど）
const slots = {
  interstitial: { loaded: false, pending: null, load: () => AdMob.prepareInterstitial({ adId: ids.interstitial, isTesting: testing }), show: () => AdMob.showInterstitial() },
  rewarded: { loaded: false, pending: null, load: () => AdMob.prepareRewardVideoAd({ adId: ids.rewarded, isTesting: testing }), show: () => AdMob.showRewardVideoAd() },
};
function prepare(kind) {
  const s = slots[kind];
  if (!ready || !ids[kind]) return Promise.resolve(false);
  if (s.loaded) return Promise.resolve(true);
  return s.pending ??= s.load().then(() => (s.loaded = true), () => { setTimeout(prepare, RETRY_MS, kind); return false; }).finally(() => { s.pending = null; });
}
function finish(kind, result) {
  if (!showing) return;
  showing = false; onShow(false); syncBanner(); prepare(kind);
  const w = waiter; waiter = null; w?.(result);
}
const wait = ms => new Promise(r => setTimeout(r, ms, false));

async function init() {
  try { await AdMob.initialize({ initializeForTesting: testing }); } catch { return; }
  // 同意の確認（必要な地域でだけ画面が出る）。確認に失敗しても広告は続ける
  try {
    let c = await AdMob.requestConsentInfo();
    if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await AdMob.showConsentForm();
    ready = c.canRequestAds !== false; privacyRequired = c.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch { ready = true; }
  let rewarded = false;
  const on = (name, fn) => AdMob.addListener(name, fn);
  on('interstitialAdDismissed', () => finish('interstitial')); on('interstitialAdFailedToShow', () => finish('interstitial'));
  on('onRewardedVideoAdShowed', () => { rewarded = false; }); on('onRewardedVideoAdReward', () => { rewarded = true; });
  on('onRewardedVideoAdDismissed', () => finish('rewarded', rewarded ? 'rewarded' : 'skipped')); on('onRewardedVideoAdFailedToShow', () => finish('rewarded', 'unavailable'));
  prepare('interstitial'); prepare('rewarded'); syncBanner();
}
export const initDone = AdMob ? init() : Promise.resolve();

// 全画面の広告を出す。読み込めていなければ、最大 timeout ミリ秒だけ待つ。
// リワードの結果は 'rewarded'（最後まで見た）、'skipped'（途中で閉じた）、'unavailable'（出せなかった）
async function show(kind, timeout) {
  const s = slots[kind];
  if (!AdMob || showing || !ids[kind]) return 'unavailable';
  if (!s.loaded && !await Promise.race([initDone.then(() => prepare(kind)), wait(timeout)])) return 'unavailable';
  showing = true; s.loaded = false; onShow(true); syncBanner();
  return new Promise(r => { waiter = r; s.show().catch(() => finish(kind, 'unavailable')); });
}
export const interstitial = () => show('interstitial', 3000), reward = () => show('rewarded', 8000);
export const listen = fn => { onShow = fn; }; // 広告が画面をおおう間、音を止めるため

// バナー
let want = false, state = 'none', busy = false;
export function banner(on) { if (on !== want) { want = on; syncBanner(); } }
async function syncBanner() {
  if (!ready || busy || !hasBanner) return;
  const on = want && !showing; if (on === (state === 'shown') || (!on && state === 'none')) return;
  busy = true; let ok = true;
  try {
    if (!on) await AdMob.hideBanner();
    else if (state === 'none') await AdMob.showBanner({ adId: ids.banner, adSize: 'BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: testing });
    else await AdMob.resumeBanner();
    state = on ? 'shown' : 'hidden';
  } catch { ok = false; if (on) state = 'none'; }
  busy = false; if (ok) syncBanner(); // 待っている間に変わっていたら追いかける
}
export const privacyOptions = () => AdMob?.showPrivacyOptionsForm().catch(() => {});
