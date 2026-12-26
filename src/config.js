// 手ざわりの調整はすべてこのファイルで行う。時間は秒、距離はメートル。
export const CFG = {
  URL: 'https://techgymjp.github.io/dodge/',
  BALLS: 10,

  // 球の種類。time=届くまでの時間、perfect/early/late=受ける判定の幅、hump=山の高さ、y=届く高さ（顔には届かせない）
  BALL: {
    straight: { time: 0.92, perfect: 0.055, early: 0.14, late: 0.10, hump: 0.22, y: 0.93 },
    arch:     { time: 1.45, perfect: 0.075, early: 0.18, late: 0.12, hump: 2.3,  y: 0.95 },
    low:      { time: 0.86, perfect: 0.030, early: 0.07, late: 0.05, hump: 0.05, y: 0.28 },
  },
  SPEED_UP: 0.022,        // 1球ごとに届く時間が縮む割合
  FIRST: ['straight', 'straight', 'arch', 'low'], // 最初に見せる順番
  REST: ['straight', 'straight', 'arch', 'arch', 'low', 'low'], // 残りは混ぜる

  // かけひき（球の番号は0から）
  FAKE_FROM: 4,           // 5球目から見せかけの構えが混ざる
  FAKES: 3,               // 1試合に混ぜる回数
  FAKE_LEFT: 0.52,        // 本当の構えに変わってから投げるまで
  FAKE_WIND: 1.45,
  VARY_FROM: 3,           // 4球目から緩急がつく
  WIND_VARY: [0.8, 1, 1.35],      // 構えの長さの倍率
  PACE_VARY: [0.85, 1, 1, 1.14],  // 届くまでの時間の倍率
  LAST_PACE: 0.84,        // 最後の1球は速い

  // ぴったりを続けた時のごほうび（よけても途切れない）
  STREAK_STOP: 0.03,      // 続くほど止める長さが増える
  STREAK_BOOST: 0.08,     // 続くほど投げ返しが速くなる
  STREAK_MAX: 5,

  BGM_VOL: 0.34,
  BGM_LAST_RATE: 1.07,    // 残り3球で曲が速くなる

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
  AIM_ASSIST: 0.7,        // 0=なし 1=必ず相手へ
  AIM_RANGE: 2.4,
  RELEASE: 0.12,          // はじいてから手を離すまで
  HIT_RADIUS: 0.58,

  CLOSEUP: 1.55,          // 当たった人の顔を映す長さ

  // 相手
  WINDUP: 1.05,
  READY: 0.55,
  OPP_REACT: 0.34,
  OPP_RUN: 2.7,
  OPP_Z: -8.5,

  // 端末への負荷
  DPR_MOBILE: 1.5,
  DPR_DESKTOP: 2,
  DPR_MIN: 0.85,
};
