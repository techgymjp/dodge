# ドッジボール（仮）

よけるか、受けるか。受けたら投げ返す、縦画面・指1本の3Dドッジボール。
https://techgymjp.github.io/dodge/

いまは**段階5**（アプリ化）です。Web 版と Android アプリ版があります。5チームと順に戦う「逆転戦」と、全員が同じ場面に1日1回挑む「今日のピンチ」があります。1対5から始まり、当てると味方が1人戻ります。相手を全員外へ出せば勝ち、40秒で決まらなければ人数が多いほうの勝ちです。
球は、まっすぐ、山なり、足元、回転、外野からの5種類です。最後の1人の間は心音が鳴ります。
5チームの強さは `src/config.js` の `TEAMS` で変えられます。

- 試合の決まりと手ざわりの調整（制限時間、球の速さ、受ける判定の幅、止める長さ）は `src/config.js` だけで行う
- 文言（20言語）は `src/i18n.js`
- BGMは `src/bgm.js`（オリジナル曲。音符の並びから合成）
- 効果音は `src/audio.js` が起動時に合成する。音声ファイルはない
- Web 版はビルド不要。手元で見る時は `python3 -m http.server` を実行する
- `vendor/` は three.js 0.180.0（MIT）


## Android アプリ

[Capacitor](https://capacitorjs.com/) でゲームのファイルをアプリに同梱しています（オフラインで遊べます）。構成は techgymjp/jet-fighter の `docs/ANDROID_PORTING.md` と同じです。

- パッケージ名は `jp.techgym.dodge`。縦画面固定、全画面、遊んでいる間は画面を消さない
- 動作確認用の APK（テスト広告）
  - リリース画面: https://github.com/techgymjp/dodge/releases/tag/android-latest （QR コード: `docs/apk-qr.png`）
  - APK 直接: https://github.com/techgymjp/dodge/releases/latest/download/dodge.apk
- 戻るボタン: 遊んでいる間は一時停止、一時停止中は再開、遊び方と相手えらびではもどる、タイトルと結果ではアプリを閉じる
- 別のアプリへ切り替えると、自動で一時停止して音を止める
- プライバシーポリシー、広告の設定（EUなど）、バージョンは、遊び方の画面のいちばん下
- 広告（`src/ads.js`。Web 版では何もしない）
  - バナー: タイトル、遊び方、一時停止、結果の画面の下。遊んでいる間は出さない
  - 全画面: 試合を始める時、タイトルへもどる時、一時停止から再開する時、もう一度遊ぶ時に毎回
  - リワード: 最後の1人が当てられた時だけ、広告を見るとその1球をやり直せる（1試合3回まで。回数は `src/config.js` の `REDO_MAX`）。使った回数は結果とシェア文に出る。全員が同じ条件で挑む「今日のピンチ」では使えない

ビルドは GitHub Actions（`.github/workflows/android.yml`）で行います。

1. `npm ci` → `npm run build:app`（`www/` を作る。`@web-only` の行は取り除く）→ `npx cap sync android` → `./gradlew assembleDebug`
2. `main` なら Release `android-latest` の `dodge.apk` を差し替える
3. Secrets に署名鍵（`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`）があれば、本番広告で署名付き AAB を作り Artifact に上げる

AdMob に登録したら、アプリ ID を `android/app/src/main/res/values/strings.xml` の `admob_app_id` に、広告ユニット ID を `src/ads.js` の `production` に入れます。いまはアプリ ID が Google 公式のテスト用で、本番の広告ユニットは空です（空の種類は出ません）。

アイコンの元画像は `assets/`、ストア用の画像と紹介文は `docs/store/` にあります。

## ライセンス

著作権はテックジム株式会社にあります。許可なく複製、改変、再配布、アプリストアなどでの公開や販売はできません。テックジムの受講生が学習のために複製、改変することは認めます（公開や商用利用は不可）。詳しくは `LICENSE` を見てください。three.js などのライブラリは、それぞれのライセンスに従います。
