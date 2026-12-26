// 手ざわりの調整はすべてこのファイルで行う。時間は秒、距離はメートル。
export const CFG = {
  URL: 'https://techgymjp.github.io/dodge/',
  // 試合
  TIME: 40,               // 制限時間（顔を映す間と、止まる間は進まない）
  HURRY: 10,              // 残りこの秒数から曲が速くなる
  EASY_PACE: [1.16, 1.06],// 最初の2球はまっすぐで、少し遅い
  TYPE_RATE: { straight: 0.32, arch: 0.24, low: 0.2, spin: 0.24 },
  MATE_HIT: 0.28,         // 味方が投げて当てる確率（1人の時）
  MATE_HIT_ADD: 0.07,     // 味方が1人増えるごとに上がる分
  MATE_PASS: 0.42, MATE_WIND: 0.3,
  CUT_HIT: 0.6,           // 当たった相手の顔を映す長さ（最初の2人だけ）
  CUT_BACK: 0.95,         // 戻る味方の「よっしゃ！」を映す長さ
  CUT_ME: 1.0,            // 当てられた自分の顔を映す長さ
  RUN: 7.5,               // 走って戻る速さ

  // 球の種類。time=届くまでの時間、perfect/early/late=受ける判定の幅、hump=山の高さ、y=届く高さ（顔には届かせない）
  BALL: {
    straight: { time: 0.92, perfect: 0.055, early: 0.14, late: 0.10, hump: 0.22, y: 0.93 },
    arch:     { time: 1.45, perfect: 0.075, early: 0.18, late: 0.12, hump: 2.3,  y: 0.95 },
    low:      { time: 0.86, perfect: 0.030, early: 0.07, late: 0.05, hump: 0.05, y: 0.28 },
    spin:     { time: 1.10, perfect: 0.050, early: 0.13, late: 0.09, hump: 0.35, y: 0.93 }, // 途中で曲がる
    rear:     { time: 0.88, perfect: 0.055, early: 0.15, late: 0.11, hump: 0.45, y: 0.93 }, // 外野から
  },
  SPEED_UP: 0.02,        // 1球ごとに届く時間が縮む割合

  // 回転。曲がる向きへよけると、球がついてくる
  SPIN_FROM: 3,           // 4球目から混ざる
  SPIN_WIDE: 1.5,         // ふくらむ幅
  SPIN_FIRST: 1.18,       // 初めての回転は遅くする

  // 外野からの球。味方の声と影で知らせてから投げる
  REAR_FROM: 4,           // 5球目から混ざる
  REAR_RATE: 0.28,        // 混ざる割合（続けては来ない）
  REAR_BY: 6,             // 7球目までに必ず1回は来る
  REAR_LOB: 0.6,          // 前の相手が構える長さ
  REAR_PASS: 0.9,         // 頭の上を越えて外野へ渡る時間
  REAR_WIND: 0.85,        // 外野が構える長さ
  REAR_FIRST: 1.2,        // 初めての1球は遅くする
  REAR_Z: 4.7,            // 外野が立つ位置

  // 最後の1人の間の心音
  HEART_SLOW: 1.0,        // 打つ間隔。残り時間が減るほど速くなる
  HEART_FAST: 0.52,
  HEART_VOL: 0.95,
  BGM_SOLO: 0.5,          // 心音の間の曲の大きさ（1で普段と同じ）
  BGM_SOLO_CUT: 750,      // 心音の間、曲をこもらせる高さ（Hz）

  // かけひき（球の番号は0から）
  FAKE_FROM: 4,           // 5球目から見せかけの構えが混ざる
  FAKE_RATE: 0.3,         // 混ざる割合
  FAKE_LEFT: 0.52,        // 本当の構えに変わってから投げるまで
  FAKE_WIND: 1.45,
  VARY_FROM: 3,           // 4球目から緩急がつく
  WIND_VARY: [0.8, 1, 1.35],      // 構えの長さの倍率
  PACE_VARY: [0.85, 1, 1, 1.14],  // 届くまでの時間の倍率

  // ぴったりを続けた時のごほうび（よけても途切れない）
  STREAK_STOP: 0.03,      // 続くほど止める長さが増える
  STREAK_BOOST: 0.08,     // 続くほど投げ返しが速くなる
  STREAK_MAX: 5,

  BGM_VOL: 0.34,
  BGM_LAST_RATE: 1.07,    // 時間が少ないと曲が速くなる

  // 受けた瞬間の手ごたえ
  STOP_PERFECT: 0.15,     // ぴったりの時に画面を止める長さ
  STOP_CATCH: 0.07,       // はじいた球を取った時
  STOP_FUMBLE: 0.04,
  STOP_HIT: 0.08,         // 相手に当てた時
  SHAKE: 0.10,
  SLIDE: 0.42,            // 受けて後ろへずれる距離
  DUST: 22,

  // 自分の動き
  SWIPE_GRACE: 0.045,     // 押してから「はじき」かどうかを見分ける時間
  SWIPE_CONVERT: 0.18,    // 押した指がこの時間内に動けば「よける」に変わる
  CATCH_LOCK: 0.45,       // 受ける構えの間は、よけられない
  DODGE_LOCK: 0.70,       // よけている間は、受けられない
  DODGE_FROM: 0.10,       // よけ始めてから安全になるまで
  DODGE_TO: 0.64,         // 安全が終わる時間
  DODGE_DIST: 1.15,

  // はじいた球
  POP_UP: 4.4,
  POP_GRAVITY: 11,
  POP_WAIT: 0.12,

  // 投げ返す
  THROW_FAST: 27,         // すぐ投げた時の速さ
  THROW_SLOW: 12,
  THROW_FAST_UNTIL: 0.45,
  THROW_SLOW_AT: 2.2,
  THROW_LIMIT: 3.2,       // 持ちすぎると自動で投げる
  PERFECT_BOOST: 1.25,    // ぴったり受けた次の1球
  AIM_ASSIST: 0.82,        // 0=なし 1=必ず相手へ
  AIM_RANGE: 2.4,
  RELEASE: 0.12,          // はじいてから手を離すまで
  HIT_RADIUS: 0.58,

  // 相手
  WINDUP: 1.0,
  READY: 0.55,
  OPP_REACT: 0.34,
  OPP_RUN: 2.7,
  OPP_REACT_DOWN: 0.02,   // 1人減るごとに、相手の反応が速くなる
  OPP_Z: -8.3,            // 投げる人が立つ位置
  SIDE_RADIUS: 0.36,      // 狙っていない相手に当たる幅

  // 端末への負荷
  DPR_MOBILE: 1.5,
  DPR_DESKTOP: 2,
  DPR_MIN: 0.85,
};
