# ドッジボール（仮）

よけるか、受けるか。受けたら投げ返す、縦画面・指1本の3Dドッジボール。
https://techgymjp.github.io/dodge/

いまは**段階1（相手1人・10球）**の試作です。

- 手ざわりの調整（球の速さ、受ける判定の幅、止める長さ）は `src/config.js` だけで行う
- 文言（20言語）は `src/i18n.js`
- 音は `src/audio.js` が起動時に合成する。音声ファイルはない
- ビルド不要。手元で見る時は `python3 -m http.server` を実行する
- `vendor/` は three.js 0.180.0（MIT）
