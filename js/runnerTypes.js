/* =========================================================================
 * GRIP: THE HUNT — 逃げ役の種類（アーム族 / フログ族）
 * 数値を変えたいときは、下の TYPES を書き換える。
 * ========================================================================= */
window.RunnerTypes = (() => {
  'use strict';
  const TYPES = {
    arm: {
      name: 'アーム族', armLen: 132, groundAccel: 780, fallSafe: 960, charge: false,
      desc: '長い腕で壁や足場をつかみ、振り子の勢いで飛び回る逃げ役。',
      good: '腕のリーチが長い', bad: 'ジャンプは普通'
    },
    frog: {
      name: 'フログ族', armLen: 90, groundAccel: 1000, fallSafe: 1250, charge: true,
      tapTime: 0.14,        // これより短い押しは通常ジャンプ（秒）
      chargeTime: 0.85,     // 押し始めから最大チャージまで（秒）
      maxHeightMul: 2,      // 最大チャージの高さ（通常ジャンプの何倍か）
      chargeMove: 0.4,      // チャージ中の移動の効き
      desc: '強靭な脚力と驚異的な跳躍力を持つ逃げ役。チャージジャンプで鬼の追跡を振り切れ。ただし、腕のリーチは短い。',
      good: '走りが速い・大ジャンプ・高所の着地に強い', bad: '腕のリーチが短い'
    }
  };
  const id = t => TYPES[t] ? t : 'arm';
  const of = t => TYPES[id(t)];

  // 重力980と空気抵抗（毎秒0.89倍）を含めた、初速 v で届く高さ
  const G = 980, K = -Math.log(0.89), BASE_V = 760;
  const height = v => v / K - (G / (K * K)) * Math.log(1 + v * K / G);
  /** チャージ量 p(0〜1) に対する初速の倍率。高さが p に比例して上がる */
  function velocityMul(cfg, p) {
    if (!(p > 0)) return 1;
    const goal = height(BASE_V) * (1 + (cfg.maxHeightMul - 1) * Math.min(1, p));
    let lo = BASE_V, hi = BASE_V * 4;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (height(m) < goal) lo = m; else hi = m; }
    return lo / BASE_V;
  }

  function cancel(r) { r.charging = false; r.chargeT = 0; r.charge = 0; r.chargeMax = false; r.jumpBuffer = 0; }

  /** フログ族のジャンプ入力。押している間ためて、離したら跳ぶ */
  function jumpControl(r, dt, ctrl, fx) {
    const cfg = of(r.tribe);
    if (ctrl.jumpCancel) { cancel(r); return; }
    const can = r.canJump();
    if (ctrl.jump && !r.charging) r.jumpBuffer = 0.22;
    if (!r.charging && r.jumpBuffer > 0) {
      if (can) { r.charging = true; r.chargeT = 0; r.jumpBuffer = 0; }
      // 空中で押しっぱなしなら、着地した瞬間からためる
      else if (!ctrl.jumpHeld) r.jumpBuffer -= dt;
    }
    if (!r.charging) return;
    if (r.hitFlash > 0.2) { cancel(r); return; } // 被弾
    if (!can && r.jumpCooldown <= 0) { // 足場から落ちた。押し続けていれば、着地してためなおす
      cancel(r);
      if (ctrl.jumpHeld) r.jumpBuffer = 0.22;
      return;
    }
    if (!ctrl.jumpHeld) {
      const p = r.charge;
      cancel(r);
      r.tryJump(ctrl, fx, p);
      return;
    }
    r.chargeT += dt;
    r.charge = r.chargeT <= cfg.tapTime ? 0 : Math.max(0.001, Math.min(1, (r.chargeT - cfg.tapTime) / (cfg.chargeTime - cfg.tapTime)));
    if (r.charge >= 1 && !r.chargeMax) { r.chargeMax = true; fx({ e: 'chargemax', x: r.x, y: r.y }); }
  }

  return { TYPES, id, of, velocityMul, jumpControl, cancel };
})();
