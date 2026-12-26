// ゲームのファイルを www/ にまとめる。アプリに入れる時は --app を付ける。
// Web 版（GitHub Pages）は main のファイルをそのまま公開しているので、このビルドは要らない
const fs = require('fs'), path = require('path');

const root = path.join(__dirname, '..'), out = path.join(root, 'www'), app = process.argv.includes('--app');
fs.rmSync(out, { recursive: true, force: true });
for (const item of ['index.html', 'style.css', 'src', 'vendor', ...(app ? [] : ['ogp.jpg'])]) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });

// Google Play 用のビルドでは本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
fs.writeFileSync(path.join(out, 'src/ads-config.js'), `export const AD_MODE = '${mode}';\n`);
// 遊び方の画面に出すバージョン（CI では VERSION_NAME / VERSION_CODE を使う）
const version = `v${process.env.VERSION_NAME || require('../package.json').version}` + (process.env.VERSION_CODE ? ` (build ${process.env.VERSION_CODE})` : ' (dev)');
fs.writeFileSync(path.join(out, 'src/build-info.js'), `export const APP_VERSION = '${version}';\n`);

// アプリには、Web 版だけの行（動作確認用の window.__dodge など）を入れない
if (app) {
  const f = path.join(out, 'src/main.js'), lines = fs.readFileSync(f, 'utf8').split('\n'), kept = lines.filter(l => !l.includes('@web-only'));
  if (kept.length === lines.length) throw new Error('@web-only not found in src/main.js');
  if (/__dodge|__manual/.test(kept.join('\n'))) throw new Error('web-only code left in src/main.js');
  fs.writeFileSync(f, kept.join('\n'));
}
console.log(`built web assets into www/ (${app ? 'app' : 'web'}, ads: ${mode}, version: ${version})`);
