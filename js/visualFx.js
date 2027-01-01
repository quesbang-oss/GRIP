/* =========================================================================
 * GRIP: THE HUNT — VisualFx
 * 見た目・演出・アニメーション専用。座標・速度・当たり判定・AI には一切書き込まない
 * （本体オブジェクトは読み取るだけ。状態は WeakMap とこのファイル内に持つ）。
 * ========================================================================= */
window.VisualFx = (() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------------- 敵ごとの見た目テーマ ----------------
  // stiff/damp: 体の揺れの硬さ（重い敵ほど遅く大きく揺れる） float: 浮遊 twitch: 不自然な痙攣 trail: 残像が出る速さ
  const THEMES = {
    tackle:       { accent: '#ff8a2a', light: '#9a5cc0', tex: 'plates', stiff: 150, damp: 13, lean: 1.25, trail: 420 },
    stein:        { accent: '#9dff3a', light: '#8c9a66', tex: 'stitch', stiff: 70,  damp: 9,  lean: 0.7,  heavy: 1, trail: 520 },
    spidey:       { accent: '#ff3fd0', light: '#6a46a8', tex: 'stripes', stiff: 190, damp: 15, lean: 0.8, twitch: 0.6, trail: 430 },
    polly:        { accent: '#6fe6ff', light: '#ffffff', tex: 'cracks', stiff: 45,  damp: 6,  lean: 1.1,  float: 1, trail: 330 },
    shout:        { accent: '#ff7a1a', light: '#b02a3a', tex: 'veins',  stiff: 95,  damp: 8,  lean: 0.8,  twitch: 0.5, trail: 440 },
    blink:        { accent: '#7ac8ff', light: '#3b5580', tex: 'cracks', stiff: 60,  damp: 7,  lean: 0.9,  float: 1, trail: 330 },
    tracker:      { accent: '#d8ff3a', light: '#c9a640', tex: 'spots',  stiff: 130, damp: 12, lean: 1.0,  trail: 430 },
    trapMaster:   { accent: '#ffac2e', light: '#a87850', tex: 'stitch', stiff: 110, damp: 8,  lean: 0.85, twitch: 0.9, trail: 440 },
    speedDemon:   { accent: '#ff2340', light: '#c0304a', tex: 'stripes', stiff: 210, damp: 16, lean: 1.45, trail: 360 },
    titan:        { accent: '#ffc22e', light: '#9a948a', tex: 'cracks', stiff: 55,  damp: 9,  lean: 0.55, heavy: 1, trail: 520 },
    thinking:     { accent: '#b99bff', light: '#7a6aa8', tex: 'veins',  stiff: 38,  damp: 5,  lean: 1.0,  float: 1, trail: 310 },
    numimesunoru: { accent: '#ff5ac8', light: '#ffffff', tex: 'spots',  stiff: 55,  damp: 6,  lean: 0.9,  float: 1, trail: 330 },
    tori:         { accent: '#ffd34a', light: '#d8d4ac', tex: 'veins',  stiff: 105, damp: 7,  lean: 1.0,  twitch: 1, trail: 440 },
    hanpe:        { accent: '#9b7cff', light: '#d0c4ff', tex: 'stripes', stiff: 195, damp: 15, lean: 1.35, trail: 360 }
  };
  const theme = k => THEMES[k] || THEMES.tackle;

  // ---------------- 体の動き（傾き・伸縮・振り向き） ----------------
  function newPose(face) {
    return { face, sx: face, sy: 1, lean: 0, leanV: 0, drift: 0, driftV: 0, bob: 0, sq: 0, sqV: 0, pvx: 0, pvy: 0, ax: 0, fall: 0, turn: 0, recoil: 0, active: false, init: false };
  }
  /** p: newPose の状態 / h: 鬼本体（読み取りのみ） */
  function updatePose(p, h, dt, t, kind, walk) {
    const th = theme(kind), f = h.facing < 0 ? -1 : 1;
    if (!p.init) { p.init = true; p.face = f; p.pvx = h.vx; p.pvy = h.vy; }
    if (dt <= 0) return p;
    const rawAx = clamp((h.vx - p.pvx) / dt, -4000, 4000);
    p.ax += (rawAx - p.ax) * Math.min(1, 14 * dt);

    // 着地（落下が急に止まった）
    if (p.pvy > 260 && Math.abs(h.vy) < 70) {
      const power = clamp(p.pvy / 900, 0.35, 1.2);
      p.sqV -= power * (th.heavy ? 3.4 : 2.4) * (th.float ? 0.35 : 1);
      if (!th.float && !(h.stealthTimer > 0)) spawn('dust', h.x, h.y + h.radius, { power: power * (th.heavy ? 1.8 : 1), color: th.accent });
    }
    // 急な方向転換
    if (f !== (p.face < 0 ? -1 : 1) && p.turn <= 0) {
      const sp = Math.max(Math.abs(h.vx), Math.abs(p.pvx));
      if (sp > 140) { p.turn = 0.28; if (sp > 260 && !(h.stealthTimer > 0)) spawn('streak', h.x, h.y, { dir: -f, color: th.accent, r: h.radius }); }
    }
    p.turn = Math.max(0, p.turn - dt);
    p.pvx = h.vx; p.pvy = h.vy;

    // 振り向き：約0.14秒かけて反転（幅ゼロにはしない）
    const step = dt / 0.07;
    p.face += clamp(f - p.face, -step, step);
    p.sx = (p.face < 0 ? -1 : p.face > 0 ? 1 : f) * Math.max(0.42, Math.abs(p.face));

    // 傾き：速度に応じた前傾＋加速で踏み込み・急停止で前へ流れる（ばね）
    const braking = p.ax * h.vx < 0 || Math.abs(h.vx) < 40;
    let target = clamp(h.vx * 0.00030, -0.2, 0.2) * th.lean;
    target += (braking ? -p.ax : p.ax) * 0.000035 * th.lean;
    target += (f - p.face) * 0.13;                       // 頭が先に新しい向きへ
    const windup = h.slashWindup > 0 || h.state === 'WINDUP' || h.spWindup > 0;
    const striking = h.slashActiveTimer > 0 || h.lungeTimer > 0;
    if (p.active && !striking) p.recoil = 0.3;            // 攻撃後の反動
    p.active = striking;
    p.recoil = Math.max(0, p.recoil - dt);
    if (windup) target -= f * 0.13;
    if (striking) target += f * 0.14;
    if (p.recoil > 0) target -= f * Math.sin(p.recoil / 0.3 * Math.PI) * 0.16;
    p.leanV += ((target - p.lean) * th.stiff - p.leanV * th.damp) * dt;
    p.lean = clamp(p.lean + p.leanV * dt, -0.34, 0.34);

    p.driftV += (-p.drift * th.stiff - p.driftV * th.damp - (braking ? p.ax * 0.09 : 0)) * dt;
    p.drift = clamp(p.drift + p.driftV * dt, -11, 11);

    // 伸縮：着地で沈み、空中で伸びる
    p.sqV += (-p.sq * (th.heavy ? 120 : 220) - p.sqV * (th.heavy ? 11 : 16)) * dt;
    p.sq = clamp(p.sq + p.sqV * dt, -0.24, 0.2);
    const air = th.float ? 0 : clamp((Math.abs(h.vy) - 120) * 0.00014, 0, 0.11);
    p.fall += (air - p.fall) * Math.min(1, 10 * dt);
    const speed01 = clamp(Math.abs(h.vx) / 420, 0, 1);
    let sy = 1 + p.sq + p.fall + Math.sin(t * (th.heavy ? 1.6 : 2.4)) * 0.018;
    if (windup) sy -= 0.05;
    p.sy = clamp(sy, 0.74, 1.24);
    p.bob = th.float
      ? Math.sin(t * 2.1) * 3.5 - 2
      : -Math.abs(Math.sin(walk * (th.heavy ? 0.55 : 0.9))) * speed01 * (th.heavy ? 4 : 3);
    if (th.twitch) {                                      // 不自然な関節の痙攣
      const n = Math.sin(Math.floor(t * 11) * 91.7) * 43758.5; const r = n - Math.floor(n);
      if (r > 0.86) p.sy += (r - 0.93) * 0.5 * th.twitch;
    }
    return p;
  }

  // ---------------- 色 ----------------
  function rgb(col) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(col || '');
    if (!m) return null;
    const s = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  function mix(a, b, k) {
    const x = rgb(a), y = rgb(b); if (!x || !y) return a;
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('');
  }
  function bodyFill(c, base, kind, R) {
    if (!rgb(base)) return base;
    const th = theme(kind), g = c.createLinearGradient(-14, -72, 16, R);
    g.addColorStop(0, mix(base, th.light, 0.5));
    g.addColorStop(0.45, mix(base, th.accent, 0.08));
    g.addColorStop(1, mix(base, '#05020a', 0.42));
    return g;
  }

  // ---------------- 質感 ----------------
  const texCache = new Map();
  function texture(kind) {
    let cv = texCache.get(kind); if (cv) return cv;
    cv = document.createElement('canvas'); cv.width = cv.height = 48;
    const g = cv.getContext('2d'), type = theme(kind).tex;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.lineCap = 'round';
    const stroke = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
    if (type === 'plates') for (let y = 0; y <= 48; y += 12) for (let x = (y / 12 % 2) * 8; x <= 48; x += 16) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 8, 0, Math.PI); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y - 2, 7, 0.4, 2.2); g.stroke(); }
    else if (type === 'stitch') for (let i = 0; i < 5; i++) { const x = rnd() * 40 + 4, y = rnd() * 40 + 4; stroke([x, y, x + 12, y + 5], 1.4, 'rgba(0,0,0,.45)'); for (let n = 0; n < 4; n++) stroke([x + n * 3.5 + 1, y + n * 1.5 - 2.5, x + n * 3.5, y + n * 1.5 + 3], 1, 'rgba(225,230,200,.24)'); }
    else if (type === 'stripes') for (let x = -48; x < 96; x += 12) { stroke([x, 0, x + 22, 48], 3.5, 'rgba(0,0,0,.28)'); stroke([x + 4, 0, x + 26, 48], 1, 'rgba(255,255,255,.1)'); }
    else if (type === 'cracks') for (let i = 0; i < 7; i++) { let x = rnd() * 48, y = rnd() * 48; const p = [x, y]; for (let n = 0; n < 3; n++) { x += rnd() * 16 - 8; y += rnd() * 12 - 3; p.push(x, y); } stroke(p, 1.3, 'rgba(0,0,0,.38)'); stroke(p.map((v, j) => j % 2 ? v + 1.4 : v), 0.7, 'rgba(255,255,255,.16)'); }
    else if (type === 'veins') for (let i = 0; i < 5; i++) { const x = rnd() * 40 + 4, y = rnd() * 40 + 4; g.strokeStyle = 'rgba(40,0,20,.42)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 8, y - 6, x + 4, y + 10, x + 14, y + 8); g.moveTo(x + 6, y + 1); g.lineTo(x + 5, y - 8); g.stroke(); }
    else for (let i = 0; i < 26; i++) { g.fillStyle = i % 4 ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(rnd() * 46 + 1, rnd() * 46 + 1, rnd() * 2.4 + 0.6, 0, TAU); g.fill(); }
    texCache.set(kind, cv); return cv;
  }
  /** バッファ上の本体シルエットにだけ質感と陰影を重ねる */
  function surface(c, kind, R) {
    const th = theme(kind);
    c.save(); c.globalCompositeOperation = 'source-atop';
    c.fillStyle = c.createPattern(texture(kind), 'repeat'); c.fillRect(-420, -420, 840, 840);
    const g = c.createLinearGradient(0, -80, 0, R);
    g.addColorStop(0, th.accent + '24'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(6,0,14,0.38)');
    c.fillStyle = g; c.fillRect(-420, -420, 840, 840);
    c.restore();
  }

  // ---------------- 追加パーツ ----------------
  const orb = (c, x, y, r, col, core = '#fff') => {
    const g = c.createRadialGradient(x, y, 0, x, y, r * 2.4);
    g.addColorStop(0, core); g.addColorStop(0.3, col); g.addColorStop(1, col.slice(0, 7) + '00');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 2.4, 0, TAU); c.fill();
  };
  /** 根元が太く先が細い、しなる触手/尾 */
  const tendril = (c, x, y, ang, len, w, col, t, wave, seg = 7) => {
    const pts = [[x, y]];
    for (let i = 1; i <= seg; i++) { const a = ang + Math.sin(t * 3 - i * 0.8) * wave * (i / seg); x += Math.cos(a) * len / seg; y += Math.sin(a) * len / seg; pts.push([x, y]); }
    for (const pass of [0, 1]) for (let i = 0; i < seg; i++) {
      c.strokeStyle = pass ? col : '#000'; c.lineWidth = w * (1 - i / (seg + 1)) + (pass ? 0 : 3.5);
      c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i + 1][0], pts[i + 1][1]); c.stroke();
    }
    return pts[seg];
  };
  const bolt = (c, x1, y1, x2, y2, col, t, w = 2) => {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1);
    for (let i = 1; i < 6; i++) { const u = i / 6, j = Math.sin(Math.floor(t * 18) * 13.1 + i * 7.3) * 7; c.lineTo(x1 + (x2 - x1) * u + j * 0.5, y1 + (y2 - y1) * u + j); }
    c.lineTo(x2, y2); c.stroke();
  };
  const ringStroke = (c, x, y, rx, ry, col, w, rot = 0, a0 = 0, a1 = TAU) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(x, y, rx, ry, rot, a0, a1); c.stroke(); };

  // under: 本体の後ろ / over: 本体の手前。a は HunterArt の描画ヘルパー。
  const PARTS = {
    tackle: {
      under(c, a) {
        const { t, R } = a, tip = tendril(c, -20, 4, Math.PI + 0.35 - a.spd * 0.3, 52, 11, a.arm, t, 0.55);
        a.shape(c, [tip[0] + 4, tip[1] - 3, tip[0] - 14, tip[1] - 9, tip[0] - 2, tip[1] + 6], '#e8d6c0', 2.5);
        for (let i = 0; i < 5; i++) { const x = -20 + i * 8.5, y = -8 - i * 2.6 + a.s.chase * 5; a.shape(c, [x - 4, y + 5, x - 11 - a.spd * 7, y - 11 - (i % 2) * 6, x + 5, y + 2], i % 2 ? '#e8d6c0' : '#8a4fb0', 2.5); }
      },
      over(c, a, [hx, hy]) {
        a.shape(c, [hx - 3, hy - 9, hx + 10, hy - 23, hx + 32, hy - 19, hx + 14, hy - 15, hx + 7, hy - 7], '#e8d6c0', 2.8);
        a.shape(c, [hx - 11, hy - 7, hx - 10, hy - 24, hx + 4, hy - 34, hx - 3, hy - 20, hx - 1, hy - 10], '#b9a391', 2.8);
        a.line(c, [hx - 26, hy - 2, hx - 20, hy + 6, hx - 14, hy], 2.6, '#ff8a2a');
        a.lamp(hx + 2, hy - 11, 1.4, '#ffb04a'); a.lamp(hx - 22, hy + 1, 2.4, '#ff7a1a');
      }
    },
    stein: {
      under(c, a) {
        const { t } = a, tips = [[-40, -66], [-6, -74]];
        a.limb(c, [-22, -24, -34, -48, -40, -66], [9, 6], '#5f6458');
        a.limb(c, [-2, -34, -10, -54, -6, -74], [8, 5], '#5f6458');
        for (const [x, y] of tips) { for (let i = 1; i <= 2; i++) ringStroke(c, x, y + i * 9, 8, 3, '#b08a4a', 2.4); a.oval(c, x, y, 6, 6, '#cfd6b0'); }
        if (Math.sin(t * 7) + Math.sin(t * 2.3) > 0.2 || a.angry) { bolt(c, -40, -66, -6, -74, '#d9ffb0', t, a.angry ? 3 : 1.8); a.lamp(-23, -70, 2.2, '#9dff3a'); }
      },
      over(c, a) {
        const p = 1 + Math.sin(a.t * 3) * 0.18 + (a.angry ? 0.35 : 0);
        a.oval(c, 21, -10, 10.5, 10.5, '#14180f', 0, 3); orb(c, 21, -10, 3.4 * p, '#7ee61e');
        ringStroke(c, 21, -10, 13.5, 13.5, '#a8a28c', 2.5, a.t * 1.4, 0, 4.4);
        a.lamp(21, -10, 3.2, '#9dff3a');
        for (const i of [-1, 1]) a.line(c, [-4 + i * 9, -31, -4 + i * 17, -32], 4.5, '#b6b9a4');
      }
    },
    spidey: {
      under(c, a) {
        const { t, R } = a, low = Math.min(1, a.s.speed / 220) * 10, x = -34, y = -2 + low + Math.sin(t * 2.4) * 2;
        a.line(c, [x - 16, y + 6, x - 26 - a.spd * 18, R], 1.2, 'rgba(225,235,255,.75)');
        a.oval(c, x, y, 25, 19, a.body, -0.45, 3.5);
        a.shape(c, [x - 10, y - 12, x + 8, y - 12, x - 1, y - 1, x + 7, y + 11, x - 11, y + 11, x - 2, y - 1], '#ff3fd0', 2);
        for (let i = 0; i < 7; i++) { const g = Math.PI * 0.85 + i * 0.27; a.line(c, [x + Math.cos(g) * 22, y + Math.sin(g) * 17, x + Math.cos(g) * 33 - a.spd * 5, y + Math.sin(g) * 27], 1.6, '#c9b8e8'); }
        a.lamp(x - 1, y - 2, 2.6, '#ff3fd0');
      },
      over(c, a, [hx, hy]) {
        for (const i of [-1, 1]) a.shape(c, [hx + i * 5, hy + 10, hx + i * 13, hy + 18, hx + i * 5 + Math.sin(a.t * 6) * i * 2, hy + 29, hx + i * 7, hy + 18], '#e8e0f0', 2.4);
        const d = (a.t * 0.9) % 1; c.save(); c.globalAlpha *= 1 - d; orb(c, hx + 5, hy + 29 + d * 18, 2, '#9dff6a'); c.restore();
      }
    },
    polly: {
      under(c, a) {
        const { t } = a, [hx, hy] = a.anchor;
        for (let i = 0; i < 4; i++) tendril(c, hx - 4 + i * 2, hy + 10 + i * 6, Math.PI - 0.5 + i * 0.28 + (1 - a.spd) * (i - 1.5) * 0.3, 44 + i * 7 + a.spd * 26, 5, i % 2 ? '#dff6ff' : '#7fd8ff', t + i, 0.7);
        c.save(); c.globalAlpha *= 0.85;
        for (let i = 0; i < 5; i++) {
          const g = t * 0.9 + i * TAU / 5, x = hx + Math.cos(g) * 34, y = hy + 4 + Math.sin(g) * 13;
          a.shape(c, [x - 5, y - 8, x + 6, y - 5, x + 4, y + 7, x - 2, y + 11, x - 6, y + 2], '#e9f1f7', 2.2);
          a.line(c, [x - 3, y - 2, x, y - 1], 2, '#0a1620');
        }
        c.restore();
      },
      over(c, a, [hx, hy, r]) { a.line(c, [hx - 2, hy - r, hx + 1, hy - 4, hx - 5, hy + 2, hx, hy + 8], 1.8, '#27485c'); a.lamp(hx - 7, hy - 3, 2, '#6fe6ff'); }
    },
    shout: {
      under(c, a) {
        const { t } = a, open = a.s.mouth;
        for (let i = 0; i < 5; i++) {
          const x = -12 - i * 9, h = 36 + (2 - Math.abs(i - 2)) * 12 + Math.sin(t * 9 + i) * open * 5, tx = x - 13 - i * 3 - a.spd * 9;
          a.limb(c, [x, -8 + i * 4, tx, -8 + i * 4 - h], [10], i % 2 ? '#8a1f2e' : '#b0414a');
          a.oval(c, tx, -8 + i * 4 - h, 7, 3.6, '#12040a', -0.35, 2.6);
          if (open > 0.4) a.lamp(tx, -8 + i * 4 - h, 2, '#ffb02e');
        }
      },
      over(c, a, [hx, hy, r]) {
        for (let i = 0; i < 3; i++) { const u = (a.t * (a.angry ? 1.8 : 0.7) + i / 3) % 1; c.save(); c.globalAlpha *= (1 - u) * (a.angry ? 0.9 : 0.5); ringStroke(c, hx + r + 4, hy + 8, 6 + u * 30, 10 + u * 40, '#ffb02e', 3 - u * 2, 0, -1.1, 1.1); c.restore(); }
        a.lamp(hx - r - 3, hy + 2, 1.8, '#ff5a2a'); a.lamp(hx - r + 2, hy - 8, 1.2, '#ff5a2a');
      }
    },
    blink: {
      under(c, a) {
        const { t } = a, [hx, hy] = a.anchor;
        c.save(); ringStroke(c, hx, hy, 27, 27, '#000', 8, t * 0.8, 0, 5.2); ringStroke(c, hx, hy, 27, 27, '#7ac8ff', 3, t * 0.8, 0, 5.2); ringStroke(c, hx, hy, 34, 34, '#c8e8ff', 1.4, -t * 1.3, 0, 2.6);
        for (let i = 0; i < 6; i++) {
          const x = -22 - i * 7 - a.spd * i * 7, y = -36 + i * 11 + Math.sin(t * 3 + i * 2) * 5, z = 9 - i;
          c.globalAlpha = 0.95 - i * 0.1; a.shape(c, [x, y - z, x + z * 0.6, y, x, y + z, x - z * 0.6, y], i % 2 ? '#1a2a44' : '#9ad4ff', 2);
        }
        c.restore();
      },
      over(c, a, [hx, hy, r]) { a.oval(c, hx - 3, hy - r - 5, 2.6, 6, '#e4f6ff', 0, 2); a.slit(hx - 3, hy - r - 5, 3, 10, '#a8dcff'); }
    },
    tracker: {
      under(c, a) {
        const { t } = a, tip = tendril(c, -18, -4, Math.PI - 0.65, 55, 10, '#8a6f2a', t * 0.8, 0.7);
        a.oval(c, tip[0], tip[1], 8, 8, '#d9e6a0', 0, 3); a.oval(c, tip[0] - 1, tip[1], 2.4, 5.6, '#14160a', 0, 0); a.lamp(tip[0], tip[1], 2.2, '#d8f25a');
        for (let i = 0; i < 2; i++) { const s = tendril(c, -6 - i * 9, -14, -1.9 - i * 0.45 - a.spd * 0.5, 34 - i * 5, 4.5, '#5c7a46', t + i * 2, 0.5); a.oval(c, s[0], s[1], 5, 5, '#d9e6a0', 0, 2.5); a.oval(c, s[0] + 1, s[1], 1.5, 3, '#14160a', 0, 0); }
      },
      over(c, a, [hx, hy, r]) {
        const sweep = Math.sin(a.t * 1.7) * 0.35 + 0.15, g = c.createLinearGradient(hx + r, hy, hx + r + 76, hy);
        g.addColorStop(0, 'rgba(216,242,90,.38)'); g.addColorStop(1, 'rgba(216,242,90,0)');
        c.fillStyle = g; c.beginPath(); c.moveTo(hx + r, hy); c.lineTo(hx + r + 76, hy + sweep * 60 - 16); c.lineTo(hx + r + 76, hy + sweep * 60 + 16); c.closePath(); c.fill();
        for (const i of [0, 1]) tendril(c, hx + r, hy + 3 + i * 4, 0.5 + i * 0.5, 20, 3, '#e4d078', a.t * 2 + i, 0.8, 5);
      }
    },
    trapMaster: {
      under(c, a) {
        const { t } = a, sw = Math.sin(t * 2.6) * 2 - a.spd * 4;
        a.shape(c, [-48 + sw, -56, -14 + sw, -56, -10, -12, -50, -12], 'rgba(20,12,8,.88)', 3.5);
        for (let x = -41; x <= -17; x += 8) a.line(c, [x + sw, -55, x, -13], 2.4, '#8a7a60');
        a.shape(c, [-52 + sw, -56, -30 + sw, -70, -10 + sw, -56], '#5a3b28', 3);
        orb(c, -30 + sw * 0.6, -33, 4.5, '#ffac2e'); a.lamp(-30, -33, 2.6, '#ffac2e');
      },
      over(c, a) {
        const { t, R } = a;
        [[-14, 0], [4, 2]].forEach(([x, y], i) => {
          const g = Math.sin(t * 3.4 + i * 2) * 0.22 + a.spd * 0.65, L = 18, ex = x - Math.sin(g) * L, ey = y + Math.cos(g) * L;
          for (let n = 1; n <= 3; n++) ringStroke(c, x + (ex - x) * n / 3.6, y + (ey - y) * n / 3.6, 2.4, 3.6, '#b9b2a4', 1.8, g);
          c.save(); c.translate(ex, ey); c.rotate(g);
          ringStroke(c, 0, 5, 7, 6, '#000', 5, 0, 0, Math.PI); ringStroke(c, 0, 5, 7, 6, '#c9c2b4', 2.4, 0, 0, Math.PI);
          a.shape(c, [-7, 5, -4, 0, -2, 5, 0, -1, 2, 5, 4, 0, 7, 5], '#c9c2b4', 1.6);
          c.restore();
        });
      }
    },
    speedDemon: {
      under(c, a) {
        const { t } = a, [hx, hy] = a.anchor, boost = a.h.boostTimer > 0 ? 1 : 0;
        for (let i = 0; i < 6; i++) {
          const len = 30 + a.spd * 42 + boost * 20 + Math.sin(t * 14 + i * 2.1) * 7, y = hy - 12 + i * 6, x = hx - 10 - i * 3, ey = y - 14 + i * 4 + Math.sin(t * 11 + i) * 4;
          c.fillStyle = i % 2 ? '#ff2340' : '#ff7a2a'; c.beginPath(); c.moveTo(x, y - 5); c.quadraticCurveTo(x - len * 0.55, y - 12, x - len, ey); c.quadraticCurveTo(x - len * 0.45, y + 2, x, y + 5); c.closePath(); c.fill();
        }
        tendril(c, -20, 8, Math.PI - 0.15, 48 + a.spd * 18, 7, '#8a1d31', t * 1.7, 0.7);
      },
      over(c, a, [hx, hy, r]) {
        a.shape(c, [hx - 2, hy - r * 0.7, hx - 26 - a.spd * 14, hy - r - 20, hx - 12, hy - r * 0.3], '#f4d4d8', 2.6);
        a.shape(c, [-12, 0, -34 - a.spd * 10, -10, -18, 8], '#ff4a60', 2.6);
        a.lamp(hx - 6, hy + 3, 1.6, '#ffd0a0');
      }
    },
    titan: {
      under(c, a) {
        const { t } = a;
        for (const [x, y, dx, dy, w] of [[-34, -24, -34, -30, 12], [-16, -40, -16, -46, 14], [10, -52, 2, -40, 12], [-42, -2, -32, -8, 10]]) {
          a.shape(c, [x - w, y + 4, x + dx, y + dy, x + w, y - 2], '#b9831a', 4);
          a.line(c, [x, y - 2, x + dx * 0.8, y + dy * 0.8], 3, '#ffe27a');
          a.lamp(x + dx * 0.7, y + dy * 0.7, 2, '#ffc22e');
        }
        for (let i = 0; i < 3; i++) { const g = t * 0.6 + i * TAU / 3; if (Math.sin(g) < 0) rock(c, a, Math.cos(g) * 84, -34 + Math.sin(g) * 22, 9 + i * 2); }
      },
      over(c, a) {
        const p = 1 + Math.sin(a.t * 2.2) * 0.2;
        a.shape(c, [-4, -12, 10, -24, 24, -10, 12, 6], '#1a0e04', 3.5); orb(c, 10, -10, 4.6 * p, '#ff9a1a'); a.lamp(10, -10, 3.4, '#ffc22e');
        for (let i = 0; i < 3; i++) { const g = a.t * 0.6 + i * TAU / 3; if (Math.sin(g) >= 0) rock(c, a, Math.cos(g) * 84, -34 + Math.sin(g) * 22, 9 + i * 2); }
      }
    },
    thinking: {
      under(c, a) {
        const { t } = a, [hx, hy] = a.anchor;
        for (let i = 0; i < 5; i++) tendril(c, -22 + i * 11, 4, Math.PI / 2 + (i - 2) * 0.35 + a.spd * 0.9, 32, 7, '#5c5674', t + i * 1.3, 0.9);
        ringStroke(c, hx, hy - 4, 46, 13, '#b99bff', 1.8, -0.25, t, t + 4.6);
        ringStroke(c, hx, hy + 6, 54, 17, '#6a58a8', 1.4, 0.3, -t * 0.8, -t * 0.8 + 3.8);
      },
      over(c, a, [hx, hy]) {
        [[-34, 10, 0], [27, 15, 2.1], [-14, -31, 4.2]].forEach(([dx, dy, ph], i) => {
          const x = hx + dx + Math.sin(a.t * 1.3 + ph) * 4, y = hy + dy + Math.cos(a.t * 1.1 + ph) * 4, open = Math.sin(a.t * 0.9 + ph) > -0.55;
          a.oval(c, x, y, 10, 12, '#d8d0ee', Math.sin(ph) * 0.3, 2.6);
          a.line(c, [x - 5, y - 2, x - 1, y - 2], open ? 3.4 : 1.6, '#160c26'); a.line(c, [x + 2, y - 2, x + 6, y - 2], open ? 3.4 : 1.6, '#160c26');
          a.oval(c, x, y + 5, 2.6, i === 1 ? 4 : 1.5, '#160c26', 0, 0);
          if (open) { a.lamp(x - 3, y - 2, 1, '#c9b6ff'); a.lamp(x + 4, y - 2, 1, '#c9b6ff'); }
        });
      }
    },
    numimesunoru: {
      under(c, a) {
        const { t } = a, [hx, hy] = a.anchor;
        for (let i = 0; i < 8; i++) tendril(c, hx - 6 + (i % 3) * 4, hy - 10 + i * 2, Math.PI * 0.5 + 0.25 + i * 0.17 + a.spd * 0.9 + (i > 5 ? 0.5 : 0), 46 + (i % 3) * 14, 4.5, '#24102a', t * 0.8 + i, 0.6);
        for (let i = 0; i < 2; i++) flame(c, a, hx - 38 - i * 14 - a.spd * 18, hy + 4 + i * 20 + Math.sin(t * 2.5 + i * 3) * 6, 7 - i * 1.5, t + i);
      },
      over(c, a, [hx, hy, r]) {
        c.save(); c.translate(hx + 6, hy - r + 2); c.rotate(Math.sin(a.t * 3) * 0.12 - a.spd * 0.5);
        a.shape(c, [-5, -6, 5, -6, 6, 17, -4, 18], '#f3ead2', 2); a.line(c, [0, -2, -1, 4, 2, 7, -1, 13], 1.8, '#c02040'); c.restore();
        flame(c, a, hx + 34 + Math.cos(a.t * 1.9) * 5, hy + 18 + Math.sin(a.t * 2.3) * 7, 5.5, a.t + 2);
      }
    },
    tori: {
      under(c, a) {
        const { t } = a;
        for (let i = 0; i < 6; i++) { const u = (t * 0.55 + i * 0.173) % 1, x = -24 - u * (36 + a.spd * 60) - i * 2, y = -34 + i * 8 + u * 30 + Math.sin(u * 9 + i) * 6; c.save(); c.translate(x, y); c.rotate(u * 7 + i); c.globalAlpha *= 1 - u; a.shape(c, [-8, 0, 0, -3.5, 9, 0, 0, 3.5], i % 2 ? '#d8d4ac' : '#96606a', 1.6); c.restore(); }
        for (let i = 0; i < 3; i++) tendril(c, -30, -14 + i * 7, Math.PI + 0.75 - i * 0.4 - a.spd * 0.4, 40 - i * 4, 7, i === 1 ? '#96606a' : '#e8e0c0', t * 1.4 + i, 0.5);
      },
      over(c, a, [hx, hy, r]) {
        for (let i = 0; i < 2; i++) { const d = (a.t * 0.8 + i * 0.5) % 1; c.save(); c.globalAlpha *= 1 - d * d; a.oval(c, hx + r + 10 - i * 8, hy + 10 + d * 34, 2.2, 3.6 + d * 2, '#c01830', 0, 1.4); c.restore(); }
      }
    },
    hanpe: {
      under(c, a) {
        const { t } = a;
        for (let i = 0; i < 4; i++) {
          const x = -10 - i * 4, y = -28 + i * 8;
          a.shape(c, [x, y, x - 16 - a.spd * 12, y - 8 + Math.sin(t * 7 + i) * 3, x + 2, y + 6], '#3c3459', 2);
        }
      },
      over(c, a, [hx, hy]) {
        c.save();
        c.translate(hx + 3, hy - 14);
        c.rotate(-0.18 + Math.sin(a.t * 4) * 0.08 - a.spd * 0.3);
        a.shape(c, [-3, -2, 3, -2, 4, 14, -4, 13], '#e8e0f4', 1.8);
        a.line(c, [0, 1, 0, 10], 1.5, '#7b5cff');
        c.restore();
      }
    }
  };
  function rock(c, a, x, y, z) {
    a.shape(c, [x - z, y - z * 0.3, x - z * 0.2, y - z, x + z, y - z * 0.4, x + z * 0.6, y + z * 0.8, x - z * 0.6, y + z * 0.7], '#77726a', 3.5);
    a.line(c, [x - z * 0.4, y - z * 0.4, x + z * 0.1, y, x - z * 0.1, y + z * 0.5], 2, '#ffc22e');
  }
  function flame(c, a, x, y, z, t) {
    c.fillStyle = 'rgba(255,90,200,.8)'; c.beginPath(); c.moveTo(x - z, y);
    c.quadraticCurveTo(x - z, y + z, x, y + z); c.quadraticCurveTo(x + z, y + z, x + z, y);
    c.quadraticCurveTo(x + z * 0.6, y - z, x - z * 0.4 + Math.sin(t * 8) * 3, y - z * 2.4); c.quadraticCurveTo(x - z * 0.3, y - z, x - z, y); c.fill();
    orb(c, x, y + z * 0.2, z * 0.42, '#ff9ae0'); a.lamp(x, y, z * 0.28, '#ff5ac8');
  }

  function parts(layer, c, a, kind, head) {
    const p = PARTS[kind]; if (!p || !p[layer]) return;
    c.save(); p[layer](c, a, head); c.restore();
  }

  // ---------------- 輪郭の発光と残像（オフスクリーン合成） ----------------
  const mk = () => document.createElement('canvas');
  const grow = (cv, w, h) => { if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w + 32); cv.height = Math.max(cv.height, h + 32); } };
  let buf = null, tint = null, small = null;
  function newLayers() { return { ring: mk(), rect: null, ghosts: [], next: 0, timer: 0, alpha: 1 }; }
  function tinted(src, w, h, color) {
    grow(tint, w, h);
    const g = tint.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
    g.drawImage(src, 0, 0, w, h, 0, 0, w, h);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, h);
    return tint;
  }
  /**
   * drawBody(ctx) を一度バッファに描き、輪郭光と残像を付けて c へ合成する。
   * box = [x0, y0, x1, y1]（c の座標系）
   */
  function compose(c, L, box, kind, o, drawBody) {
    if (!buf) { buf = mk(); tint = mk(); small = mk(); }
    const m = c.getTransform(), k = clamp(Math.hypot(m.a, m.b), 0.7, 1.25), th = theme(kind);
    const x0 = Math.floor(box[0]), y0 = Math.floor(box[1]), w = Math.ceil((box[2] - x0) * k), h = Math.ceil((box[3] - y0) * k);
    grow(buf, w, h);
    const b = buf.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, w + 2, h + 2);
    b.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    b.lineCap = 'round'; b.lineJoin = 'round';
    drawBody(b);

    // 輪郭だけを抜き出す（半分の解像度で作って軽くする）
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    grow(small, hw, hh);
    const sm = small.getContext('2d');
    sm.clearRect(0, 0, small.width, small.height); sm.drawImage(buf, 0, 0, w, h, 0, 0, hw, hh);
    const t = tinted(small, hw, hh, o.color || th.accent);
    grow(L.ring, hw, hh);
    const r = L.ring.getContext('2d'), d = 1.25 * k;
    r.globalCompositeOperation = 'source-over'; r.clearRect(0, 0, L.ring.width, L.ring.height);
    for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) r.drawImage(t, 0, 0, hw, hh, dx, dy, hw, hh);
    r.globalCompositeOperation = 'destination-out'; r.drawImage(small, 0, 0, hw, hh, 0, 0, hw, hh);
    L.rect = [x0, y0, hw, hh, k / 2]; L.alpha = o.alpha;

    // 残像（高速移動・急旋回の時だけ）
    for (const g of L.ghosts) {
      if (!g || g.life <= 0) continue;
      g.life -= o.dt;
      if (g.life <= 0) continue;
      c.save(); c.globalAlpha *= Math.min(1, g.life / 0.22) * 0.34;
      c.drawImage(g.cv, 0, 0, g.sw, g.sh, g.x, g.y, g.w, g.h); c.restore();
    }
    L.timer -= o.dt;
    if (o.ghost && o.dt > 0 && L.timer <= 0) {
      L.timer = 0.045;
      const g = L.ghosts[L.next] || (L.ghosts[L.next] = { cv: mk() });
      L.next = (L.next + 1) % 5;
      g.cv.width = hw; g.cv.height = hh;
      g.cv.getContext('2d').drawImage(tinted(small, hw, hh, o.color || th.accent), 0, 0, hw, hh, 0, 0, hw, hh);
      Object.assign(g, { sw: hw, sh: hh, x: x0, y: y0, w: w / k, h: h / k, life: 0.22 });
    }
    c.save(); c.globalAlpha *= 0.7 * o.alpha; c.drawImage(L.ring, 0, 0, hw, hh, x0, y0, w / k, h / k); c.restore();
    c.drawImage(buf, 0, 0, w, h, x0, y0, w / k, h / k);
  }
  /** 暗闇レイヤーの後に薄く輪郭を重ねる */
  function outline(c, L, strength) {
    if (!L || !L.rect) return;
    const [x, y, w, h, k] = L.rect;
    c.save(); c.globalAlpha *= strength * L.alpha; c.globalCompositeOperation = 'lighter';
    c.drawImage(L.ring, 0, 0, w, h, x, y, w / k, h / k); c.restore();
  }

  // ---------------- ワールド／画面の演出 ----------------
  let fx = [], screen = null, last = 0, now = 0;
  function spawn(type, x, y, data) {
    if (fx.length > 40) fx.shift();
    fx.push(Object.assign({ type, x, y, t: 0, dur: { dust: 0.42, streak: 0.24, claw: 0.55, cast: 0.6 }[type] || 0.5 }, data));
  }
  function reset() { fx = []; screen = null; }
  function update(time) {
    const dt = clamp(time - last, 0, 0.05); last = time; now = time;
    for (const e of fx) e.t += dt;
    fx = fx.filter(e => e.t < e.dur);
    if (screen) { screen.t += dt; if (screen.t >= screen.dur) screen = null; }
  }
  /** 能力発動：敵のタイプごとに形が違う */
  function ability(x, y, kind) { spawn('cast', x, y, { kind, color: theme(kind).accent }); }
  /** 攻撃命中／捕獲。full=true で捕獲成功の大きい演出、local=true なら画面全体にも出す */
  function strike(x, y, kind, full, local) {
    const color = theme(kind).accent;
    spawn('claw', x, y, { color, full, seed: x + y, dur: full ? 0.75 : 0.32 });
    if (local) screen = { t: 0, dur: full ? 0.9 : 0.28, color, full };
  }
  function slashes(c, x, y, len, prog, color, w, ang) {
    c.save(); c.translate(x, y); c.rotate(ang);
    for (let i = -1; i <= 1; i++) {
      const u = clamp(prog * 1.4 - (i + 1) * 0.12, 0, 1); if (!u) continue;
      const ox = i * len * 0.28, y0 = -len * 0.75, y1 = y0 + len * 1.5 * u;
      for (const [col, ww] of [[color, w], ['#fff', w * 0.35]]) {
        c.fillStyle = col; c.beginPath(); c.moveTo(ox + 5, y0); c.quadraticCurveTo(ox - 10 + ww, (y0 + y1) / 2, ox - 7, y1); c.quadraticCurveTo(ox - 10 - ww, (y0 + y1) / 2, ox + 5, y0); c.fill();
      }
    }
    c.restore();
  }
  function drawWorld(c) {
    for (const e of fx) {
      const u = e.t / e.dur, q = 1 - u;
      c.save(); c.lineCap = 'round';
      if (e.type === 'dust') {
        c.globalAlpha = q * 0.75;
        ringStroke(c, e.x, e.y, 14 + u * 52 * e.power, 3 + u * 8 * e.power, '#cbbcd8', 3.5 * q + 0.5);
        for (let i = 0; i < 8; i++) { const dir = i % 2 ? 1 : -1, d = (12 + i * 6) * (0.4 + u) * e.power; c.fillStyle = i % 3 ? '#8d8098' : e.color; c.beginPath(); c.arc(e.x + dir * d, e.y - u * (8 + i * 2) * e.power, (4.5 - i * 0.35) * q + 0.5, 0, TAU); c.fill(); }
      } else if (e.type === 'streak') {
        c.globalAlpha = q * 0.85; c.strokeStyle = e.color;
        for (let i = 0; i < 5; i++) { const y = e.y - e.r + i * e.r * 0.5, x = e.x - e.dir * (10 + u * 30); c.lineWidth = (3 - Math.abs(i - 2)) * q + 0.5; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - e.dir * 34, y - 6, x - e.dir * (52 + (i % 2) * 22), y + 2); c.stroke(); }
      } else if (e.type === 'claw') {
        c.globalAlpha = Math.min(1, q * 2);
        slashes(c, e.x, e.y, e.full ? 86 : 38, u * 2.2, e.color, e.full ? 13 : 7, -0.65 + Math.sin(e.seed) * 0.25);
        if (e.full) {
          slashes(c, e.x, e.y, 64, u * 2.2 - 0.35, '#c9182b', 10, 0.75);
          ringStroke(c, e.x, e.y, 20 + u * 130, 20 + u * 130, e.color, 7 * q + 0.5);
          for (let i = 0; i < 12; i++) { const g = i * TAU / 12 + e.seed; c.strokeStyle = i % 2 ? '#fff' : e.color; c.lineWidth = 3 * q; c.beginPath(); c.moveTo(e.x + Math.cos(g) * (30 + u * 80), e.y + Math.sin(g) * (30 + u * 80)); c.lineTo(e.x + Math.cos(g) * (44 + u * 120), e.y + Math.sin(g) * (44 + u * 120)); c.stroke(); }
        }
      } else drawCast(c, e, u, q);
      c.restore();
    }
  }
  function drawCast(c, e, u, q) {
    const { x, y, color, kind } = e, out = 1 - q * q;
    c.globalAlpha = q; c.strokeStyle = color; c.fillStyle = color;
    const th = theme(kind);
    if (th.heavy) {                                  // 巨大型：重い衝撃波と地割れ
      for (let i = 0; i < 2; i++) ringStroke(c, x, y + 20, 30 + out * (150 - i * 50), 8 + out * (34 - i * 12), color, 8 * q + 1);
      for (let i = -3; i <= 3; i++) { if (!i) continue; c.lineWidth = 3.5 * q; c.beginPath(); c.moveTo(x + i * 12, y + 24); c.lineTo(x + i * (18 + out * 26), y + 30 - (i % 2) * 6); c.lineTo(x + i * (24 + out * 40), y + 26); c.stroke(); }
    } else if (th.float) {                           // 浮遊型：渦を巻く光
      for (let i = 0; i < 9; i++) { const g = i * TAU / 9 + out * 4, r = 20 + out * 80; orb(c, x + Math.cos(g) * r, y - 14 + Math.sin(g) * r * 0.8, 3 * q + 1, color); }
      ringStroke(c, x, y - 14, 14 + out * 60, 14 + out * 60, color, 2 * q + 0.5);
    } else if (kind === 'spidey' || kind === 'trapMaster') { // 放射状の糸／鎖
      c.lineWidth = 1.8;
      for (let i = 0; i < 10; i++) { const g = i * TAU / 10; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(g) * out * 110, y + Math.sin(g) * out * 110); c.stroke(); }
      for (const r of [0.45, 0.8]) { c.beginPath(); for (let i = 0; i <= 10; i++) { const g = i * TAU / 10; c.lineTo(x + Math.cos(g) * out * 110 * r, y + Math.sin(g) * out * 110 * r); } c.stroke(); }
    } else if (kind === 'shout') {                   // 音波
      for (let i = 0; i < 4; i++) { const w = clamp(out * 1.5 - i * 0.18, 0, 1); ringStroke(c, x, y - 16, w * 170, w * 170, color, 6 * q * (1 - i * 0.18) + 0.5); }
    } else if (kind === 'tracker') {                 // 走査
      ringStroke(c, x, y - 14, out * 150, out * 150, color, 2.5);
      const g = out * TAU * 1.2; c.globalAlpha = q * 0.4; c.beginPath(); c.moveTo(x, y - 14); c.arc(x, y - 14, out * 150, g - 0.6, g); c.closePath(); c.fill();
    } else if (kind === 'tori') {                    // 羽根が舞う
      for (let i = 0; i < 12; i++) { const g = i * TAU / 12, r = 18 + out * 80; c.save(); c.translate(x + Math.cos(g) * r, y - 14 + Math.sin(g) * r + u * 24); c.rotate(g + u * 6); c.fillStyle = i % 2 ? '#d8d4ac' : color; c.beginPath(); c.ellipse(0, 0, 10, 3.4, 0, 0, TAU); c.fill(); c.restore(); }
    } else if (kind === 'hanpe') {                   // 影が散って姿が消える
      ringStroke(c, x, y - 10, 20 + out * 95, 20 + out * 95, color, 4 * q + 0.5);
      for (let i = 0; i < 10; i++) { const g = i * TAU / 10 + out * 1.4, r = 12 + out * 72; orb(c, x + Math.cos(g) * r, y - 10 + Math.sin(g) * r, 4 * q + 1, color, '#1b1829'); }
    } else {                                         // 細身型：鋭く速い線
      for (let i = 0; i < 12; i++) { const g = i * TAU / 12 + 0.2, a = 18 + out * 60, b = a + 38 * q + 6; c.lineWidth = 4 * q + 0.5; c.beginPath(); c.moveTo(x + Math.cos(g) * a, y - 10 + Math.sin(g) * a); c.lineTo(x + Math.cos(g) * b, y - 10 + Math.sin(g) * b); c.stroke(); }
    }
  }
  function drawScreen(c, W, H, low) {
    if (!screen) return;
    const u = screen.t / screen.dur, q = 1 - u;
    c.save();
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, Math.max(W, H) * 0.68);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, screen.full ? `rgba(40,0,10,${0.82 * q})` : `rgba(140,0,20,${0.42 * q})`);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (screen.full && !low) {
      c.globalAlpha = Math.min(1, q * 1.6) * 0.8;
      slashes(c, W * 0.2, H * 0.46, H * 0.34, u * 3, screen.color, H * 0.02, -0.5);
      slashes(c, W * 0.8, H * 0.54, H * 0.34, u * 3 - 0.3, '#c9182b', H * 0.02, 0.5);
    }
    c.restore();
  }

  return { theme, newPose, updatePose, bodyFill, surface, parts, newLayers, compose, outline, ability, strike, update, reset, drawWorld, drawScreen };
})();
