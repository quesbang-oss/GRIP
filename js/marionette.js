/* =========================================================================
 * GRIP: THE HUNT — マリオネ・ツイン
 * 本体(Hunter)は「下半身」= 索敵担当。上半身は糸でつながった相方 h.twin。
 * ・下半身が獲物を見つける → サイン → 上半身が糸で引き寄せられて強打
 * ・発狂モードで合体して完全体になり、その瞬間に一定時間だけ出口を封鎖する
 * 判定はホスト(ソロ含む)が行い、ゲストはスナップショットから同じ状態を再現する。
 * 音と画面演出は、状態の変化を各端末で見て鳴らす。
 * ========================================================================= */
window.MarionetteTwin = (() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const STATES = ['follow', 'signal', 'reel', 'windup', 'strike', 'recover', 'merging', 'merged'];
  const UR = 26;            // 上半身の当たり半径
  const MERGE_TIME = 2.2;
  let env = null;           // main.js が渡すゲーム側の機能
  const install = e => { env = e; };

  const P = (h, key, def) => { const v = h.type.params ? Number(h.type.params[key]) : NaN; return Number.isFinite(v) ? v : def; };
  const is = h => !!h && h.beh === 'marionette';
  const merged = h => is(h) && !!h.twin && h.twin.state === 'merged';
  const split = h => is(h) && !!h.twin && h.twin.live && h.twin.state !== 'merged';
  const hunters = () => env.World.actors.filter(a => a.role === 'hunter' && is(a.body));

  function fresh(h) {
    return { live: false, x: h.x, y: h.y, vx: 0, vy: 0, nx: h.x, ny: h.y, state: 'follow', t: 0, tx: h.x, ty: h.y, cd: 1.5, facing: -1, phase: false, stall: 0, hits: 0, seenHits: 0, shown: 'follow', force: null, sfx: 0, flash: 0 };
  }
  function setRadius(h) {
    const r = merged(h) ? 34 : (h.type.appearance.radius || 28);
    h.radius = r; if (h.rig) h.rig.radius = r;
  }
  function reset(h) { h.twin = is(h) ? fresh(h) : null; if (is(h)) setRadius(h); }

  const solidAt = (lv, x, y, pad = 0) => lv.rects.some(q => x > q.x - pad && x < q.x + q.w + pad && y > q.y - pad && y < q.y + q.h + pad);
  function pushOut(w, lv) {
    let ground = false;
    for (const q of lv.rects) {
      const cx = clamp(w.x, q.x, q.x + q.w), cy = clamp(w.y, q.y, q.y + q.h), dx = w.x - cx, dy = w.y - cy, d = Math.hypot(dx, dy);
      if (d >= UR) continue;
      if (d > 0.001) { w.x += dx / d * (UR - d); w.y += dy / d * (UR - d); if (dy / d < -0.5) ground = true; }
      else {
        // 中心が壁の中に入ったら、一番近い面から外へ出す
        const out = [[w.x - q.x, -1, 0], [q.x + q.w - w.x, 1, 0], [w.y - q.y, 0, -1], [q.y + q.h - w.y, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        w.x += out[1] * (out[0] + UR); w.y += out[2] * (out[0] + UR); if (out[2] < 0) ground = true;
      }
    }
    w.x = clamp(w.x, UR, lv.width - UR); w.y = clamp(w.y, UR, lv.height - UR);
    return ground;
  }
  // 体が壁に重ならない場所を、希望の点の近くから探す
  function freeSpot(lv, x, y, r) {
    for (let k = 0; k <= 12; k++) for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1]]) {
      const px = clamp(x + dx * k * 24, r, lv.width - r), py = clamp(y + dy * k * 24, r, lv.height - r);
      if (!lv.rects.some(q => Math.hypot(px - clamp(px, q.x, q.x + q.w), py - clamp(py, q.y, q.y + q.h)) < r - 1)) return { x: px, y: py };
    }
    return { x, y };
  }

  const go = (w, state, t = 0) => { w.state = state; w.t = t; w.stall = 0; w.phase = false; };

  /** 下半身が獲物を見つけたかどうか */
  function spot(h, level, runners) {
    const range = P(h, 'sight', 620);
    let best = null, bd = range;
    for (const r of runners) {
      const d = Math.hypot(r.x - h.x, r.y - h.y);
      if (d < bd && env.lineOfSight(h.x, h.y - 10, r.x, r.y, level.rects)) { bd = d; best = r; }
    }
    return best;
  }

  // 上半身を目標へ引っ張る。引っかかったら一時的に壁をすり抜けて抜け出す
  function pull(w, lv, tx, ty, speed, dt) {
    const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy) || 1, step = Math.min(d, speed * dt);
    const ox = w.x, oy = w.y;
    w.x += dx / d * step; w.y += dy / d * step;
    if (!w.phase) {
      pushOut(w, lv);
      w.stall = Math.hypot(w.x - ox, w.y - oy) < step * 0.45 ? w.stall + dt : 0;
      if (w.stall > 0.08) w.phase = true;
    } else if (!solidAt(lv, w.x, w.y, UR)) { w.phase = false; w.stall = 0; }
    w.vx = (w.x - ox) / Math.max(dt, 0.001); w.vy = (w.y - oy) / Math.max(dt, 0.001);
  }

  function strike(h, m) {
    const w = h.twin, R = P(h, 'strikeRadius', 170), dmg = h.power(P(h, 'strikeDmg', 48));
    for (const r of m.runners) {
      if (r.invuln > 0 || Math.hypot(r.x - w.tx, r.y - w.ty) > R + r.radius * 0.5) continue;
      env.hurt(env.ownerOf(h), r, dmg, (Math.sign(r.x - w.x) || 1) * 620, -520, h.kind);
      w.hits++;
    }
  }

  /** 鬼の skillTick から毎フレーム呼ぶ */
  function tick(h, m) {
    const { dt, level, runners, auth } = m;
    const w = h.twin || (h.twin = fresh(h));
    if (!w.live) { w.live = true; const s = freeSpot(level, h.x - h.facing * 90, h.y - 20, UR); w.x = w.nx = s.x; w.y = w.ny = s.y; }
    // 合体中は、下半身が上半身のもとへ吸い寄せられる（操作しているゲストの画面でも同じ動き）
    if (w.state === 'merging') {
      const k = clamp(dt * (2 + w.t * 7), 0, 1);
      h.release(); h.x = lerp(h.x, w.x, k); h.y = lerp(h.y, w.y, k); h.vx = 0; h.vy = 0;
      h.recoverTimer = Math.max(h.recoverTimer, 0.1); h.attackCooldown = Math.max(h.attackCooldown, 0.2); h.lungeCooldown = Math.max(h.lungeCooldown, 0.4);
      h.slashWindup = 0; h.slashPending = null; h.spWindup = 0; h.spPending = null;
    }
    if (!auth) return;

    const frenzy = env.frenzy();
    if (frenzy && w.state !== 'merging' && w.state !== 'merged') go(w, 'merging');
    if (!frenzy && (w.state === 'merging' || w.state === 'merged')) { go(w, 'follow'); setRadius(h); }
    w.t += dt; w.cd = Math.max(0, w.cd - dt);

    if (w.state === 'merging') {
      if (w.t >= MERGE_TIME) {
        go(w, 'merged'); setRadius(h);
        const s = freeSpot(level, w.x, w.y - 6, h.radius);
        h.x = s.x; h.y = s.y; if (h.rig) { h.rig.x = s.x; h.rig.y = s.y; h.rig.vx = h.rig.vy = 0; }
        h.recoverTimer = 0.35; h.attackCooldown = 0.6; h.lungeCooldown = 2;
        const W = env.World;
        if (!W.sealUsed) { W.sealUsed = true; W.seal = P(h, 'sealTime', 10); }
      }
      return;
    }
    if (w.state === 'merged') { w.x = h.x; w.y = h.y; return; }

    const dist = Math.hypot(w.x - h.x, w.y - h.y), maxLen = P(h, 'threadLength', 900);
    // 下半身が復帰などで遠くへ飛んだときは、糸を巻き直す
    if (dist > maxLen * 1.8) { const s = freeSpot(level, h.x, h.y - 30, UR); w.x = s.x; w.y = s.y; go(w, 'follow'); }

    const target = h.state === 'WAIT' ? null : spot(h, level, runners);
    if (w.state === 'follow') {
      if (target && (w.cd <= 0 || w.force)) {
        w.tx = target.x; w.ty = target.y; w.force = null; go(w, 'signal');
        h.mouthOpenTimer = 0.5; h.recoverTimer = Math.max(h.recoverTimer, 0.25);
      } else if (dist > maxLen) pull(w, level, h.x, h.y, 950, dt);
      else {
        // ゆっくり這って下半身を追う
        const dx = h.x - w.x;
        w.vx = Math.abs(dx) > 130 ? Math.sign(dx) * P(h, 'crawlSpeed', 85) : 0;
        w.vy = Math.min(900, w.vy + 900 * dt);
        w.x += w.vx * dt; w.y += w.vy * dt;
        if (pushOut(w, level)) w.vy = 0;
      }
    } else if (w.state === 'signal') {
      if (w.t >= 0.22) go(w, 'reel');
    } else if (w.state === 'reel') {
      // 下半身の方へ引き寄せられる。獲物が近ければ、そのまま獲物へ振り子のように飛ぶ
      const prey = target || runners.reduce((b, r) => !b || Math.hypot(r.x - w.x, r.y - w.y) < Math.hypot(b.x - w.x, b.y - w.y) ? r : b, null);
      if (!prey || w.t > 2.4) { go(w, 'recover'); w.cd = P(h, 'signalCooldown', 5.5); }
      else {
        const toLegs = Math.hypot(h.x - w.x, h.y - w.y);
        const nearPrey = Math.hypot(prey.x - w.x, prey.y - w.y);
        if (nearPrey < 230 && w.t > 0.05) { w.tx = prey.x; w.ty = prey.y; w.facing = Math.sign(prey.x - w.x) || w.facing; go(w, 'windup'); }
        else if (toLegs > 120 && nearPrey > Math.hypot(prey.x - h.x, prey.y - h.y) + 60) pull(w, level, h.x, h.y - 40, 1500, dt);
        else pull(w, level, prey.x, prey.y - 60, 1400, dt);
      }
    } else if (w.state === 'windup') {
      w.vx = w.vy = 0;
      const wind = P(h, 'windup', 0.4);
      // 振り下ろす直前までは狙いが獲物を追う。最後の一瞬は固定されるので、そこで離れればかわせる
      if (w.t < wind * 0.55) {
        const prey = runners.reduce((b, r) => !b || Math.hypot(r.x - w.tx, r.y - w.ty) < Math.hypot(b.x - w.tx, b.y - w.ty) ? r : b, null);
        if (prey) {
          const dx = prey.x - w.tx, dy = prey.y - w.ty, d = Math.hypot(dx, dy), k = d > 0 ? Math.min(1, 900 * dt / d) : 0;
          w.tx += dx * k; w.ty += dy * k; w.facing = Math.sign(w.tx - w.x) || w.facing;
        }
      }
      if (w.t >= wind) { go(w, 'strike'); strike(h, m); }
    } else if (w.state === 'strike') {
      pull(w, level, w.tx, w.ty - UR, 1900, dt);
      if (w.t >= 0.2) { go(w, 'recover'); w.cd = P(h, 'signalCooldown', 5.5); }
    } else if (w.state === 'recover') {
      w.vy = Math.min(900, w.vy + 900 * dt); w.vx = 0; w.y += w.vy * dt;
      if (pushOut(w, level)) w.vy = 0;
      if (w.t >= 1.2) go(w, 'follow');
    }
    if (w.state !== 'merging' && Math.abs(w.vx) > 20) w.facing = Math.sign(w.vx);
  }

  // ---------------- 通信 ----------------
  const snapshot = h => {
    const w = h.twin;
    return w && w.live ? [STATES.indexOf(w.state), Math.round(w.x), Math.round(w.y), Math.round(w.tx), Math.round(w.ty), Math.round(w.t * 100) / 100, w.hits, w.facing, Math.round(w.cd * 10) / 10] : 0;
  };
  function apply(h, d) {
    if (!is(h) || !Array.isArray(d)) return;
    const w = h.twin || (h.twin = fresh(h));
    const state = STATES[d[0]] || 'follow', was = w.state;
    if (!w.live) { w.live = true; w.x = d[1]; w.y = d[2]; w.seenHits = d[6]; }
    w.state = state; w.nx = d[1]; w.ny = d[2]; w.tx = d[3]; w.ty = d[4]; w.t = d[5]; w.hits = d[6]; w.facing = d[7]; w.cd = d[8];
    if (was !== state) setRadius(h);
  }

  // ---------------- 毎フレーム（全端末） ----------------
  const near = (x, y) => { const f = env.focus(); return f ? clamp(1 - Math.hypot(f.x - x, f.y - y) / 1300, 0.08, 1) : 0.5; };
  const T = (...a) => env.audio.tone(...a), N = (...a) => env.audio.noise(...a);

  function enter(h, w) {
    const v = near(w.x, w.y), p = env.particles;
    switch (w.state) {
      case 'signal': // 下半身の合図と、糸が張る音
        T('square', 1320, 1320, 0.07, 0.16 * v); T('square', 1760, 1760, 0.1, 0.16 * v, 0.1); T('triangle', 240, 900, 0.3, 0.14 * v, 0.14);
        p.ring(h.x, h.y - 20, '#ff4fd8', 90, 0.4); p.ring(w.x, w.y, '#ffe6fb', 70, 0.45);
        p.text(h.x, h.y - 90, '！発見', '#ff7be0', 26); p.text(w.x, w.y - 80, '…キタ', '#ffe6fb', 22);
        break;
      case 'reel': N('bandpass', 300, 2600, 0.5, 0.32 * v, 0, 4); T('sawtooth', 110, 520, 0.45, 0.14 * v); break;
      case 'windup': T('sawtooth', 70, 45, 0.4, 0.3 * v); N('lowpass', 200, 900, 0.4, 0.2 * v); break;
      case 'strike':
        T('sine', 90, 20, 0.7, 0.6 * v); N('lowpass', 1500, 50, 0.7, 0.55 * v); T('square', 320, 60, 0.18, 0.18 * v);
        p.ring(w.tx, w.ty, '#ff2a70', P(h, 'strikeRadius', 170), 0.35); p.debris(w.tx, w.ty + 20, 22, '#b7a5b4', 420);
        if (v > 0.35) env.shake(22 * v);
        break;
      case 'merging':
        T('sawtooth', 55, 440, MERGE_TIME, 0.3); T('sine', 880, 110, MERGE_TIME, 0.16); for (let i = 0; i < 14; i++) T('triangle', 500 + i * 90, 300, 0.07, 0.1, i * 0.15);
        env.announce('糸が震えている… 2体が合体する！', 2.2);
        break;
      case 'merged':
        T('sawtooth', 140, 40, 1.2, 0.42); T('sawtooth', 147, 38, 1.2, 0.36); T('sine', 60, 22, 1.4, 0.6); N('lowpass', 3500, 80, 1.1, 0.5);
        p.ring(h.x, h.y, '#ffffff', 420, 0.5); p.ring(h.x, h.y, '#ff4fd8', 300, 0.7); p.burst(h.x, h.y, 60, '#f3d9ee', 620, 5, 0.9);
        p.text(h.x, h.y - 130, '完全体', '#ff4fd8', 48); env.shake(34); env.flash(0.6);
        break;
      default:
    }
  }

  function seal() {
    const W = env.World, ed = W.level.exitDoor, p = env.particles, on = W.seal > 0;
    if (on === !!W.sealShown) return;
    W.sealShown = on;
    const x = ed.x + ed.w / 2, y = ed.y + ed.h / 2;
    if (on) {
      for (let i = 0; i < 6; i++) T('triangle', 1500 - i * 150, 260, 0.16, 0.2, i * 0.06);
      N('highpass', 5000, 900, 0.6, 0.3); T('sine', 70, 40, 0.8, 0.4, 0.3);
      p.ring(x, y, '#ff4fd8', 200, 0.7); env.announce('出口が糸で封鎖された！', 2.8);
    } else {
      for (let i = 0; i < 5; i++) T('sine', 500 + i * 190, 900 + i * 190, 0.14, 0.18, i * 0.07);
      N('bandpass', 2600, 300, 0.7, 0.3, 0, 2);
      p.burst(x, y, 50, '#f3d9ee', 380, 3.5, 0.9); p.debris(x, y, 24, '#e8c9e2', 260); env.announce('糸が崩れた！ 出口が開いた', 2.2);
    }
  }

  function step(dt, auth) {
    const W = env.World, lv = W.level;
    if (!lv) return;
    if (auth && W.seal > 0) W.seal = Math.max(0, W.seal - dt);
    seal();
    for (const a of hunters()) {
      const h = a.body, w = h.twin;
      if (!w || !w.live) continue;
      if (!auth) {
        w.t += dt;
        if (w.state === 'merged') { w.x = h.x; w.y = h.y; }
        else { const k = clamp(dt * 14, 0, 1); w.vx = (w.nx - w.x) * 14; w.x = lerp(w.x, w.nx, k); w.y = lerp(w.y, w.ny, k); }
      }
      if (w.state !== w.shown) { w.shown = w.state; enter(h, w); }
      if (w.hits !== w.seenHits) { // 強打が当たった
        w.seenHits = w.hits; w.flash = 0.6;
        T('sawtooth', 1200, 90, 0.35, 0.22); N('highpass', 2400, 600, 0.25, 0.35); T('sine', 55, 25, 0.5, 0.5);
        env.shake(18); W.twinSlash = 0.55;
      }
      // 移動音（上半身は引きずる音、下半身は細かく跳ねる音）
      w.sfx -= dt;
      if (w.sfx <= 0) {
        w.sfx = 0.16;
        w.beat = (w.beat || 0) + 1;
        if (w.state === 'follow' && Math.abs(w.vx) > 30 && w.beat % 4 === 0) { const v = near(w.x, w.y) * 0.8; N('lowpass', 320, 90, 0.3, 0.18 * v); T('sine', 62, 40, 0.2, 0.14 * v); }
        if (w.state !== 'merged' && w.state !== 'merging' && Math.abs(h.vx) > 90 && h.grounded) { const v = near(h.x, h.y); T('triangle', 900 + (w.beat % 2) * 260, 300, 0.035, 0.07 * v); }
        if (w.state === 'merged' && Math.abs(h.vx) > 70 && h.grounded && w.beat % 2 === 0) { const v = near(h.x, h.y); T('sine', 85, 30, 0.16, 0.3 * v); N('bandpass', 1500, 700, 0.06, 0.07 * v, 0, 6); }
      }
    }
    if (W.twinSlash > 0) W.twinSlash = Math.max(0, W.twinSlash - dt);
  }

  // ---------------- 描画 ----------------
  function stroke(c, pts, w, col) {
    c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.strokeStyle = col; c.lineWidth = w; c.stroke();
  }
  const limb = (c, pts, w, col) => { stroke(c, pts, w + 4, '#07040a'); stroke(c, pts, w, col); };
  function blob(c, pts, fill, lw = 3) {
    c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath(); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = '#07040a'; c.lineWidth = lw; c.stroke(); }
  }
  const oval = (c, x, y, rx, ry, fill, lw = 2.5) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = '#07040a'; c.lineWidth = lw; c.stroke(); } };

  /** 上半身の絵。(0,0) が胴の中心。pose: {t, state, k(状態内の時間), f(向き), arm, body, eye} */
  function drawUpper(c, o) {
    const { t, state, k } = o;
    c.save(); c.scale(o.f, 1); c.lineCap = 'round'; c.lineJoin = 'round';
    const breathe = Math.sin(t * 2.4) * 2;
    let lean = 0.12, hands = [[34, 24 + breathe], [-30, 28 - breathe]], elbows = [[34, -8], [-36, -4]];
    if (state === 'follow') { const s = Math.sin(t * 4); hands = [[30 + s * 16, 28], [-22 - s * 16, 30]]; elbows = [[40, -2], [-38, 2]]; lean = 0.28; }
    else if (state === 'signal') { lean = -0.2; hands = [[26, -34], [-34, -20]]; elbows = [[44, -6], [-44, 2]]; }
    else if (state === 'reel') { lean = 0.75; hands = [[-34, 22 + Math.sin(t * 22) * 5], [-46, 2 + Math.cos(t * 19) * 5]]; elbows = [[-2, 18], [-24, -14]]; }
    else if (state === 'windup') { const r = clamp(k / (o.raise || 0.5), 0, 1), q = Math.sin(t * 40) * 2.5 * r; lean = -0.42 * r; hands = [[lerp(34, -6, r) + q, lerp(24, -82, r)], [lerp(-30, -30, r) - q, lerp(28, -74, r)]]; elbows = [[lerp(34, 36, r), lerp(-8, -44, r)], [-48, lerp(-4, -38, r)]]; }
    else if (state === 'strike') { lean = 0.8; hands = [[74, 34], [56, 42]]; elbows = [[52, -16], [24, -10]]; }
    else if (state === 'recover') { lean = 0.55; hands = [[58, 30], [34, 34]]; elbows = [[50, 0], [6, 6]]; }
    c.rotate(lean * 0.6);
    const arm = (i, col) => {
      const [ex, ey] = elbows[i], [hx, hy] = hands[i], sx = i ? -16 : 15;
      limb(c, [sx, -14, ex, ey, hx, hy], 9, col);
      oval(c, ex, ey, 6, 6, '#d9cfc0'); // 球体関節
      for (let n = -1; n <= 1; n++) limb(c, [hx, hy, hx + 9 + n * 2, hy + n * 7, hx + 16, hy + n * 10 + 5], 2.4, '#e9e1d3');
    };
    arm(1, '#6d5566');
    // 胴: 継ぎはぎの木と布。腰から下はちぎれて糸が垂れる
    blob(c, [-19, -22, 18, -24, 22, -2, 14, 18, 7, 13, 2, 24, -5, 14, -12, 22, -20, 6, -23, -6], o.body);
    stroke(c, [-2, -22, 1, -8, -3, 4, 2, 14], 2, '#14080f');
    for (let i = 0; i < 4; i++) stroke(c, [-7, -17 + i * 9, 5, -19 + i * 9], 2, '#d9cfc0');
    oval(c, 9, -6, 5, 6.5, '#2a0d1c'); oval(c, 9, -6, 2, 2.6, o.eye, 0);
    for (let i = 0; i < 5; i++) stroke(c, [-12 + i * 6, 15, -14 + i * 7 + Math.sin(t * 5 + i) * 4, 31 + (i % 2) * 6], 1.6, '#f0c8e8');
    // 頭: 割れた操り人形の顔。首は傾いている
    const hx = 6 + Math.sin(t * 1.7) * 2, hy = -40 + (state === 'signal' ? -6 : 0);
    limb(c, [2, -22, hx - 2, hy + 11], 7, '#6d5566');
    c.save(); c.translate(hx, hy); c.rotate(state === 'recover' ? 0.5 : 0.22 + Math.sin(t * 2.2) * 0.07);
    oval(c, 0, 0, 14, 16, '#e9e1d3', 3);
    blob(c, [-14, -6, -10, -17, 2, -19, 12, -13, 5, -11, 1, -6, -5, -10], '#1c1020', 2);
    for (let i = 0; i < 4; i++) stroke(c, [-11 + i * 3, -12, -18 + i * 2 + Math.sin(t * 3 + i) * 2, 6 + i * 3], 2, '#1c1020');
    oval(c, -3, -2, 4.4, 5, '#10060c', 1.5); oval(c, 8, -2, 3.6, 4.2, '#10060c', 1.5);
    oval(c, -3, -2, 1.8, 1.8, o.eye, 0); oval(c, 8, -2, 1.5, 1.5, o.eye, 0);
    const jaw = state === 'windup' || state === 'strike' ? 7 : 2 + Math.abs(Math.sin(t * 6)) * 1.5;
    blob(c, [-6, 7, 10, 6, 8, 9 + jaw, -4, 10 + jaw], '#3a0a18', 2);
    stroke(c, [-6, 7, -6, 14 + jaw], 1.4, '#07040a'); stroke(c, [10, 6, 10, 13 + jaw], 1.4, '#07040a');
    stroke(c, [1, -16, 3, -9, 0, -7, 4, 1], 1.2, '#6a5a50');
    c.restore();
    arm(0, o.arm);
    c.restore();
  }

  /** 下半身(R は足元までの高さ) */
  function drawLegs(c, a) {
    const { s, t, R, h } = a;
    const run = Math.min(1, s.speed / 160), air = !h.grounded && Math.abs(h.vy) > 60;
    const hip = -2 + Math.abs(Math.sin(s.walk * 1.2)) * -5 * run + Math.sin(t * 3) * 1.5;
    for (const i of [1, 0]) {
      const ph = s.walk * 1.2 + i * Math.PI, side = i ? -1 : 1;
      let fx = side * 20 + Math.sin(ph) * 24 * run, fy = R - Math.max(0, Math.cos(ph)) * 14 * run;
      if (air) { fx = side * 12 - 10; fy = R - 12 - i * 8; }
      const col = i ? '#7c6470' : a.arm;
      // 逆関節の長い脚
      const kx = side * 10 + 20 + Math.sin(ph) * 10 * run, ky = hip + 4 - i * 3;
      const ax = fx - 13, ay = fy - 17;
      limb(c, [side * 7, hip, kx, ky], 10, col); limb(c, [kx, ky, ax, ay], 7, col); limb(c, [ax, ay, fx, fy - 2], 5, '#e9e1d3');
      oval(c, kx, ky, 5.5, 5.5, '#d9cfc0'); oval(c, ax, ay, 4, 4, '#d9cfc0');
      for (const d of [-7, 3, 12]) limb(c, [fx, fy - 2, fx + d, fy], 2.4, '#e9e1d3');
      stroke(c, [kx - 4, ky + 2, ax + 3, ay - 2], 1.3, '#f0c8e8');
    }
    blob(c, [-14, hip - 9, 13, hip - 10, 15, hip + 5, 4, hip + 11, -12, hip + 6], a.body);
    stroke(c, [-13, hip - 4, 13, hip - 5], 3, '#8a2a4e');
    for (let i = 0; i < 6; i++) stroke(c, [-11 + i * 4.5, hip - 9, -12 + i * 4.8 + Math.sin(t * 6 + i) * 3, hip - 20 - (i % 3) * 5], 1.5, '#f0c8e8');
    // 腰に付いた一つ目（索敵）。見つけると大きく開く
    const wide = s.mouth;
    oval(c, 9, hip, 6 + wide * 3, 5.5 + wide * 3, '#fbf2e4', 2); oval(c, 11, hip, 2.4 + wide, 2.4 + wide, '#b3125a', 0);
    a.lamp(11, hip, 1.8 + wide * 1.5);
    a.head(2, hip - 18, 12);
  }

  /** 完全体 */
  function drawWhole(c, a) {
    const { s, t, R, h } = a;
    const run = Math.min(1, s.speed / 180), slash = h.slashActiveTimer > 0, wind = h.slashWindup > 0 || h.state === 'WINDUP' || h.spWindup > 0;
    const bob = Math.sin(s.walk * 2) * 3 * run, by = -30 + bob;
    const bone = '#e9e1d3';
    // 背に広がる糸の後光と操り棒
    for (let i = 0; i < 9; i++) {
      const g = -2.7 + i * 0.27, len = 66 + Math.sin(t * 3 + i * 1.7) * 7;
      stroke(c, [0, by - 20, Math.cos(g) * len, by - 20 + Math.sin(g) * len], 1.4, i % 2 ? '#ff7be0' : '#f7dcf2');
    }
    limb(c, [-30, by - 84, 30, by - 74], 5, '#4a2a1c'); limb(c, [-16, by - 68, 14, by - 94], 5, '#4a2a1c');
    // 四本脚: 下半身の脚と、背後のもう一組
    for (let i = 3; i >= 0; i--) {
      const ph = s.walk + i * Math.PI / 2, side = i % 2 ? -1 : 1, back = i > 1;
      const fx = side * (back ? 36 : 20) + Math.sin(ph) * 20 * run, fy = R - Math.max(0, Math.cos(ph)) * 12 * run;
      const kx = side * (back ? 40 : 14) + 12, ky = by + (back ? 20 : 34);
      limb(c, [side * 8, by + 20, kx, ky, fx - 7, fy - 14, fx, fy], back ? 5 : 10, back ? '#5d4655' : a.arm);
      oval(c, kx, ky, 5, 5, '#d9cfc0');
      for (const d of [-6, 9]) limb(c, [fx, fy - 2, fx + d, fy], 2.4, bone);
    }
    const arm = (i, up) => {
      const sx = i ? -22 : 22, sy = by - 16;
      let pts;
      if (slash && !i) { const [tx, ty] = a.hand(0, 92, by + 24); pts = [sx, sy, (sx + tx) / 2, sy - 26, tx, ty]; }
      else if (slash) pts = [sx, sy, 20, by - 40, 70, by + 30];
      else if (wind) pts = [sx, sy, sx * 2, by - 52, sx * 0.9 + Math.sin(t * 40 + i) * 3, by - 86];
      else { const sw = Math.sin(s.walk + i * Math.PI) * 14 * run + Math.sin(t * 2 + i) * 3; pts = [sx, sy + up, sx * 1.9, by + 10 + up, sx * 1.6 + sw, by + 40 + up]; }
      limb(c, pts, 10 - up * 0.2, i ? '#6d5566' : a.arm);
      const n = pts.length, hx = pts[n - 2], hy = pts[n - 1];
      oval(c, pts[2], pts[3], 6.5, 6.5, '#d9cfc0');
      for (let k = -1; k <= 2; k++) limb(c, [hx, hy, hx + 10, hy + k * 7, hx + 21, hy + k * 11 + 7], 2.6, bone);
    };
    arm(1, 0); arm(1, 14);
    // 胴: 上下がねじれて縫い合わされた体
    blob(c, [-27, by - 24, 26, by - 27, 30, by - 2, 13, by + 10, 18, by + 27, -15, by + 28, -12, by + 10, -31, by - 4], a.body, 3.5);
    stroke(c, [-24, by + 10, 24, by + 7], 5, '#8a2a4e');
    for (let i = 0; i < 9; i++) stroke(c, [-22 + i * 5.5, by + 3, -18 + i * 5.5, by + 15], 2, bone);
    oval(c, 5, by - 8, 11, 13, '#2a0d1c'); const beat = Math.sin(t * 7) * 1.5;
    oval(c, 5, by - 8, 5 + beat, 6.5 + beat, '#ff3fa8', 0); a.lamp(5, by - 8, 3.5);
    for (let i = -2; i <= 2; i++) stroke(c, [5 + i * 5, by - 21, 5 + i * 2.5, by - 8, 5 + i * 5, by + 5], 1.4, '#f7dcf2');
    // 体に絡みつく糸
    for (let i = 0; i < 6; i++) { const y = by - 22 + i * 9 + Math.sin(t * 2 + i) * 2; stroke(c, [-30, y, 30, y + (i % 2 ? 9 : -7)], 1.1, 'rgba(247,220,242,0.85)'); }
    arm(0, 0); arm(0, 14);
    // 二つ重なった顔
    const hx = 9 + Math.sin(t * 1.9) * 2, hy = by - 45;
    oval(c, hx - 13, hy + 4, 11, 13, '#a8909c', 2.5); oval(c, hx - 16, hy + 2, 2.6, 3.4, '#10060c', 0); a.lamp(hx - 16, hy + 2, 1.3);
    oval(c, hx, hy, 16, 18, bone, 3);
    blob(c, [hx - 17, hy - 6, hx - 14, hy - 22, hx - 4, hy - 14, hx, hy - 27, hx + 6, hy - 15, hx + 17, hy - 22, hx + 15, hy - 6], '#1c1020', 2);
    oval(c, hx - 4, hy - 2, 4.6, 5.4, '#10060c', 1.5); oval(c, hx + 9, hy - 2, 4, 5, '#10060c', 1.5);
    a.lamp(hx - 4, hy - 2, 2.2); a.lamp(hx + 9, hy - 2, 2);
    const jaw = wind || slash ? 12 : 4 + Math.abs(Math.sin(t * 5)) * 2;
    blob(c, [hx - 10, hy + 7, hx + 15, hy + 6, hx + 10, hy + 11 + jaw, hx - 5, hy + 12 + jaw], '#3a0a18', 2);
    for (let i = 0; i < 6; i++) blob(c, [hx - 9 + i * 4, hy + 7, hx - 6 + i * 4, hy + 7, hx - 7.5 + i * 4, hy + 13], bone, 0);
    stroke(c, [hx + 1, hy - 18, hx + 3, hy - 9, hx - 1, hy - 5, hx + 2, hy + 6], 1.4, '#8a2a4e');
    a.head(hx, hy - 6, 19);
  }

  function design(c, a) {
    const { h, t } = a, w = h.twin;
    if (w && w.state === 'merged') return drawWhole(c, a);
    drawLegs(c, a);
    if (!w || !w.live) { // 一覧用の絵: 2体を糸でつないで見せる
      stroke(c, [0, -12, 22, -34, 30, -58], 1.6, '#ff7be0'); stroke(c, [-8, -12, 6, -40, 22, -58], 1.2, '#f7dcf2');
      c.save(); c.translate(36, -66); drawUpper(c, { t, state: 'windup', k: 0.25, f: -1, arm: a.arm, body: a.body, eye: h.col('eye') }); c.restore();
    }
  }

  // 下半身と上半身をつなぐ糸。地形の中を通る部分は描かない
  function thread(c, lv, ax, ay, bx, by, bow, w, col) {
    const d = Math.hypot(bx - ax, by - ay);
    let mx = (ax + bx) / 2, my = (ay + by) / 2;
    const clear = s => { for (let i = 1; i < 14; i++) { const k = i / 14, q = 1 - k; if (solidAt(lv, q * q * ax + 2 * q * k * mx + k * k * bx, q * q * ay + 2 * q * k * (my + s) + k * k * by)) return false; } return true; };
    const sag = Math.max(0, 900 - d) * 0.14 + bow;
    const s = [sag, 0, -90, -190, 160, -300].find(clear);
    my += s === undefined ? 0 : s;
    c.strokeStyle = col; c.lineWidth = w; c.beginPath();
    let pen = false;
    for (let i = 0; i <= 28; i++) {
      const k = i / 28, q = 1 - k, x = q * q * ax + 2 * q * k * mx + k * k * bx, y = q * q * ay + 2 * q * k * my + k * k * by;
      if (solidAt(lv, x, y, -2)) { pen = false; continue; }
      if (pen) c.lineTo(x, y); else c.moveTo(x, y);
      pen = true;
    }
    c.stroke();
  }

  function draw(c) {
    const W = env.World, lv = W.level, t = env.time();
    if (!lv) return;
    for (const a of hunters()) {
      const h = a.body, w = h.twin;
      if (!w || !w.live || w.state === 'merged') continue;
      const taut = ['signal', 'reel', 'windup'].includes(w.state), merging = w.state === 'merging';
      const q = merging ? Math.sin(t * 70) * 16 : taut ? Math.sin(t * 60) * 2 : 0;
      c.save(); c.lineCap = 'round';
      const col = w.state === 'signal' ? '#ffffff' : taut || merging ? '#ff7be0' : 'rgba(240,200,232,0.6)';
      const width = w.state === 'signal' ? 5 + Math.sin(t * 40) * 2 : taut || merging ? 2.6 : 1.5;
      if (w.state === 'signal' || merging) { c.globalAlpha = 0.35; thread(c, lv, h.x, h.y, w.x, w.y - 30, q, width * 3.5, '#ff4fd8'); c.globalAlpha = 1; }
      thread(c, lv, h.x - 6, h.y, w.x - 10, w.y - 10, q, width, col);
      thread(c, lv, h.x + 6, h.y - 6, w.x + 10, w.y - 20, -q + 14, width * 0.6, col);
      if (merging) {
        const k = clamp(w.t / MERGE_TIME, 0, 1);
        c.lineWidth = 2;
        for (let i = 0; i < 22; i++) {
          const g = t * (3 + (i % 5)) + i * 1.7, rad = (1 - k) * 90 + 26 + (i % 4) * 7;
          c.strokeStyle = i % 2 ? '#ff7be0' : '#fbe8f7'; c.beginPath(); c.ellipse(w.x, w.y - 8, rad, rad * (0.35 + (i % 3) * 0.2), g, 0, TAU * k); c.stroke();
        }
      }
      if (w.state === 'windup' || w.state === 'strike') { // 強打の予告
        const R = P(h, 'strikeRadius', 170), k = w.state === 'strike' ? 1 : clamp(w.t / P(h, 'windup', 0.4), 0, 1);
        c.fillStyle = `rgba(255,30,90,${0.1 + k * 0.22})`; c.beginPath(); c.arc(w.tx, w.ty, R * k, 0, TAU); c.fill();
        c.strokeStyle = '#ff2a70'; c.lineWidth = 3; c.setLineDash([14, 10]); c.beginPath(); c.arc(w.tx, w.ty, R, 0, TAU); c.stroke(); c.setLineDash([]);
        c.font = '900 24px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ff5c8a'; c.fillText('！！', w.tx, w.ty - R - 8);
      }
      c.restore();
      c.save(); c.translate(w.x, w.y - 6); c.scale(1.25, 1.25);
      if (w.phase) c.globalAlpha = 0.55;
      drawUpper(c, { t, state: w.state === 'merging' ? 'signal' : w.state, k: w.t, raise: P(h, 'windup', 0.4) * 0.6, f: w.facing || 1, arm: h.col('arm'), body: h.col('body'), eye: w.state === 'follow' ? h.col('eye') : '#ff2a55' });
      c.restore();
    }
  }

  /** 暗闇の上に重ねる発光: 上半身の目と糸、封鎖された出口 */
  function drawOver(c) {
    const W = env.World, lv = W.level, t = env.time();
    if (!lv) return;
    c.save(); c.lineCap = 'round';
    for (const a of hunters()) {
      const h = a.body, w = h.twin;
      if (!w || !w.live || w.state === 'merged') continue;
      c.globalAlpha = w.state === 'follow' || w.state === 'recover' ? 0.28 : 0.75;
      thread(c, lv, h.x, h.y, w.x, w.y - 12, 0, 1.4, '#ff9ae6');
      c.globalAlpha = 1; c.fillStyle = w.state === 'follow' ? h.col('eye') : '#ff2a55';
      const f = w.facing || 1;
      for (const [x, y] of [[3, -50], [17, -49]]) { c.beginPath(); c.arc(w.x + x * f, w.y - 6 + y, 2.6, 0, TAU); c.fill(); }
    }
    if (W.seal > 0) {
      const ed = lv.exitDoor, x = ed.x + ed.w / 2, y = ed.y + ed.h / 2, fade = clamp(W.seal / 1.2, 0, 1);
      c.globalAlpha = 0.4 + 0.6 * fade;
      for (let i = 0; i < 18; i++) {
        const g = i * TAU / 18 + Math.sin(t * 2 + i) * 0.05;
        stroke(c, [x + Math.cos(g) * (ed.w * 1.15), y + Math.sin(g) * (ed.h * 0.8), x - Math.cos(g + 0.7) * ed.w * 0.5, y - Math.sin(g + 0.7) * ed.h * 0.48], i % 3 ? 1.6 : 3, i % 2 ? '#ff7be0' : '#fbe8f7');
      }
      for (let i = 0; i < 5; i++) stroke(c, [ed.x - 6, ed.y + 12 + i * 31, ed.x + ed.w + 6, ed.y + 30 + i * 27 + Math.sin(t * 5 + i) * 2], 3.5, '#f3cbea');
      c.globalAlpha = 1; c.font = '900 22px sans-serif'; c.textAlign = 'center'; c.lineWidth = 4;
      const label = `封鎖 ${Math.ceil(W.seal)}`;
      c.strokeStyle = '#000'; c.strokeText(label, x, ed.y - 30); c.fillStyle = '#ff9ae6'; c.fillText(label, x, ed.y - 30);
    }
    c.restore();
  }

  /** 画面全体の演出（強打が当たった時の糸の斬痕） */
  function drawScreen(c, vw, vh, low) {
    const k = env.World.twinSlash || 0;
    if (k <= 0) return;
    c.save(); c.globalAlpha = Math.min(1, k * 2.2);
    c.fillStyle = `rgba(120,0,50,${low ? 0.12 : 0.28})`; c.fillRect(0, 0, vw, vh);
    for (let i = 0; i < 6; i++) { const y = vh * (0.08 + i * 0.17); stroke(c, [-20, y, vw + 20, y + vh * (i % 2 ? 0.24 : -0.2)], i % 2 ? 2 : 5, i % 2 ? '#fbe8f7' : '#ff4fd8'); }
    c.restore();
  }

  // ---------------- 敵システムへの登録 ----------------
  window.EnemySystem.designs.marionette = design;
  window.EnemySystem.behaviors.marionette = {
    prepRadius: () => 60,
    // 固有技: 分離中は「強制サイン」、完全体では「糸裂き」
    cast(h, p) {
      if (!merged(h)) { if (h.twin) h.twin.force = true; return []; }
      const out = [], fy = h.floorAt(p.level, h.x, h.y);
      for (let i = -2; i <= 2; i++) {
        const g = p.angle + i * 0.2;
        out.push({ h: 'dart', k: h.kind, x: Math.round(h.x), y: Math.round(h.y - 20), vx: Math.round(Math.cos(g) * 640), vy: Math.round(Math.sin(g) * 640), life: 0.9, dmg: h.power(14) });
      }
      if (fy !== null) for (const d of [-1, 1]) out.push({ h: 'wave', k: h.kind, x: Math.round(h.x + d * 60), y: fy, vx: d * 560, delay: 0.25, life: 0.9, dmg: h.power(22) });
      return out;
    },
    tick,
    // 完全体の通常攻撃は、地面を走る衝撃を伴う
    onSlash(h, angle) {
      if (!merged(h) || !env) return [];
      const lv = env.World.level, fy = h.floorAt(lv, h.x, h.y), d = Math.cos(angle) >= 0 ? 1 : -1;
      return fy === null ? [] : [{ h: 'wave', k: h.kind, x: Math.round(h.x + d * 80), y: fy, vx: d * 620, delay: 0.1, life: 0.45, dmg: h.power(20) }];
    },
    slashStats: h => merged(h) ? { dmg: P(h, 'mergedDmg', 44), range: P(h, 'mergedRange', 215) } : null,
    soundPrep(audio) { audio.tone('triangle', 300, 1200, 0.18, 0.16); audio.noise('bandpass', 2400, 3200, 0.18, 0.14, 0, 8); },
    soundCast(audio) { audio.tone('square', 990, 990, 0.08, 0.12); audio.tone('square', 1480, 1480, 0.1, 0.12, 0.09); },
    soundImpact(audio) { audio.noise('lowpass', 1200, 90, 0.35, 0.4); audio.tone('sine', 80, 28, 0.35, 0.35); }
  };

  return { install, reset, merged, split, step, snapshot, apply, draw, drawOver, drawScreen };
})();
