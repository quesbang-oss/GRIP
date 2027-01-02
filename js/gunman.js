/* =========================================================================
 * GRIP: THE HUNT — ガンマン（海賊風のアニマトロニクス射撃ロボ）
 * ・通常攻撃はショットガン: 8発が扇状に広がる（1発ずつダメージ）
 * ・固有技「フックハンド」: 鎖付きの鉤爪を撃ち、当たった相手を手元まで引きずって鈍らせる
 * 数値は data/enemies.json の "params"。
 * ========================================================================= */
(() => {
  'use strict';
  const { behaviors, designs, hazards } = window.EnemySystem;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let env = null;
  const install = e => { env = e; };
  const P = (h, key, def, min, max) => {
    const v = h.type.params ? Number(h.type.params[key]) : NaN;
    return clamp(Number.isFinite(v) ? v : def, min, max);
  };

  // ---------------- 能力 ----------------
  const MUZZLE = 40;

  behaviors.gunman = {
    prepRadius: () => 44,
    /** 通常攻撃を近接斬りから散弾に置き換える */
    attack(h, angle) {
      const c = Math.cos(angle), s = Math.sin(angle);
      h.vx -= c * 230; h.vy -= s * 130; // 反動
      h.shotFlash = 0.18;
      return [{
        h: 'buckshot', k: h.kind,
        x: Math.round(h.x + c * MUZZLE), y: Math.round(h.y - 8 + s * MUZZLE), a: +angle.toFixed(3),
        n: Math.round(P(h, 'pellets', 8, 1, 16)), spread: P(h, 'spread', 0.22, 0.02, 0.8),
        speed: P(h, 'pelletSpeed', 1150, 400, 2000), life: P(h, 'pelletLife', 0.4, 0.1, 1),
        dmg: h.power(P(h, 'pelletDmg', 10, 1, 40))
      }];
    },
    /** フックハンド。発狂中は扇状に3本（つかめる相手は1人につき1本） */
    cast(h, p) {
      h.release(); h.recoverTimer = 0.3;
      const speed = P(h, 'hookSpeed', 950, 400, 1600), range = P(h, 'hookRange', 470, 200, 800);
      return (env && env.frenzy() ? [-0.2, 0, 0.2] : [0]).map(o => ({
        h: 'hook', k: h.kind, x: Math.round(h.x + Math.cos(p.angle + o) * 30), y: Math.round(h.y - 8 + Math.sin(p.angle + o) * 30),
        vx: Math.round(Math.cos(p.angle + o) * speed), vy: Math.round(Math.sin(p.angle + o) * speed),
        life: range / speed, dmg: h.power(P(h, 'hookDmg', 6, 0, 30)),
        pull: P(h, 'hookPull', 0.45, 0.2, 1), slow: P(h, 'hookSlow', 2.5, 0, 5)
      }));
    },
    soundPrep(audio) { audio.tone('square', 240, 120, 0.1, 0.12); audio.tone('square', 310, 150, 0.1, 0.12, 0.14); },
    soundCast(audio) { audio.noise('bandpass', 2600, 900, 0.35, 0.22, 0, 5); audio.tone('sawtooth', 700, 180, 0.3, 0.16); },
    soundImpact(audio) { audio.tone('triangle', 1600, 300, 0.16, 0.2); }
  };

  // 散弾（8発まとめて1つの弾群）
  hazards.buckshot = {
    update(z, dt, auth) {
      if (!z.p) {
        z.got = [];
        z.p = Array.from({ length: z.n }, (_, i) => {
          const a = z.a + (z.n > 1 ? (i / (z.n - 1) - 0.5) * 2 * z.spread : 0);
          return { x: z.x, y: z.y, vx: Math.cos(a) * z.speed, vy: Math.sin(a) * z.speed, on: true };
        });
        const ear = env.focus() || z, v = clamp(1 - Math.hypot(ear.x - z.x, ear.y - z.y) / 1600, 0.12, 1);
        env.audio.noise('lowpass', 3200, 140, 0.42, 0.55 * v);
        env.audio.tone('sine', 140, 32, 0.3, 0.45 * v);
        env.audio.noise('highpass', 5000, 1800, 0.08, 0.25 * v);
        env.audio.tone('square', 900, 500, 0.05, 0.06 * v, 0.38); // 排莢
        env.particles.burst(z.x, z.y, 16, '#ffd27a', 340, 4, 0.18);
        env.particles.burst(z.x, z.y, 10, '#8d8698', 120, 6, 0.4);
        if (v > 0.6) env.shake(9 * v);
      }
      z.t += dt;
      const runners = env.runnersAlive(), count = new Map();
      for (const q of z.p) {
        if (!q.on) continue;
        for (let step = 0; step < 2 && q.on; step++) {
          q.x += q.vx * dt / 2; q.y += q.vy * dt / 2;
          if (env.solid(q.x, q.y)) { q.on = false; env.particles.burst(q.x, q.y, 3, '#c9b89a', 100, 2, 0.2); break; }
          for (const a of runners) {
            const r = a.body;
            // 無敵中でも、同じ射撃の残りの弾は当たる
            if ((r.invuln > 0 && !z.got.includes(a.id)) || Math.hypot(r.x - q.x, r.y - q.y) > r.radius + 5) continue;
            q.on = false; count.set(a, (count.get(a) || 0) + 1);
            env.particles.burst(q.x, q.y, 3, '#ff5a40', 130, 2.5, 0.22);
            break;
          }
        }
      }
      for (const [a, n] of count) {
        if (!z.got.includes(a.id)) z.got.push(a.id);
        z.hits = (z.hits || 0) + n;
        if (auth) env.hurt(z.o, a.body, z.dmg * n, Math.sign(Math.cos(z.a) || 1) * (80 + 50 * n), -(70 + 28 * n), z.k);
      }
      return z.t >= z.life || z.p.every(q => !q.on);
    },
    draw(c, z) {
      if (!z.p) return;
      c.lineCap = 'round';
      for (const q of z.p) {
        if (!q.on) continue;
        const tail = Math.min(0.03, z.t);
        c.strokeStyle = 'rgba(255,170,70,0.55)'; c.lineWidth = 4;
        c.beginPath(); c.moveTo(q.x - q.vx * tail, q.y - q.vy * tail); c.lineTo(q.x, q.y); c.stroke();
        c.fillStyle = '#fff1c0'; c.beginPath(); c.arc(q.x, q.y, 3.4, 0, TAU); c.fill();
      }
    }
  };

  function drawChain(c, x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(d / 13)), g = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      c.save(); c.translate(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k); c.rotate(g);
      c.strokeStyle = '#000'; c.lineWidth = 4.5; c.beginPath(); c.ellipse(0, 0, 8, i % 2 ? 2 : 4.5, 0, 0, TAU); c.stroke();
      c.strokeStyle = '#b9c0c9'; c.lineWidth = 2; c.stroke(); c.restore();
    }
  }
  function drawHook(c, x, y, g) {
    c.save(); c.translate(x, y); c.rotate(g); c.lineCap = 'round';
    for (const [col, w] of [['#000', 9], ['#dfe4ea', 4.5]]) {
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(-10, 0); c.lineTo(4, 0); c.arc(4, 10, 10, -Math.PI / 2, Math.PI * 0.75); c.stroke();
    }
    c.restore();
  }

  // 飛んでいく鉤爪
  hazards.hook = {
    update(z, dt, auth) {
      z.t += dt; z.x += z.vx * dt; z.y += z.vy * dt;
      if (env.solid(z.x, z.y)) { env.particles.burst(z.x, z.y, 8, '#dfe4ea', 180, 2.5, 0.25); env.audio.tone('square', 1500, 700, 0.07, 0.1); return true; }
      if (auth) for (const a of env.runnersAlive()) {
        const r = a.body;
        if (r.invuln > 0 || (r.hookUntil || 0) > env.now() || Math.hypot(r.x - z.x, r.y - z.y) > r.radius + 14) continue;
        r.hookUntil = env.now() + z.pull + 0.1;
        if (z.dmg) env.hurt(z.o, r, z.dmg, 0, 0, z.k);
        env.emitAs(z.o, { e: 'hz', list: [{ h: 'hookreel', k: z.k, tid: a.id, x: Math.round(r.x), y: Math.round(r.y), life: z.pull, slow: z.slow }] });
        return true;
      }
      return z.t >= z.life;
    },
    draw(c, z) {
      const owner = env.bodyOf(z.o);
      if (owner) drawChain(c, owner.x, owner.y - 8, z.x, z.y);
      drawHook(c, z.x, z.y, Math.atan2(z.vy, z.vx));
    }
  };

  // 引き寄せ（ホストもゲストも同じように相手を動かす）
  hazards.hookreel = {
    update(z, dt, auth) {
      const holder = env.runnersAlive().find(a => a.id === z.tid), owner = env.bodyOf(z.o);
      if (!holder || !owner) return true;
      const r = holder.body;
      if (!z.t) { env.audio.noise('bandpass', 700, 2600, z.life, 0.24, 0, 6); env.audio.tone('sawtooth', 90, 260, z.life, 0.12); env.shake(7); }
      z.t += dt; z.x = r.x; z.y = r.y;
      const tx = owner.x + (owner.facing || 1) * (owner.radius + r.radius + 16), ty = owner.y - 6;
      const dx = tx - r.x, dy = ty - r.y, d = Math.hypot(dx, dy), done = z.t >= z.life || d < 22;
      if (!done) {
        const v = Math.min(1300, d / Math.max(0.06, z.life - z.t));
        r.release(); r.vx = dx / d * v; r.vy = dy / d * v - 30;
        return false;
      }
      r.vx *= 0.12; r.vy *= 0.12;
      env.particles.ring(r.x, r.y, '#dfe4ea', 46, 0.25);
      if (auth && z.slow) {
        const dur = z.slow / (1 + (r.mods ? r.mods.escape_resist || 0 : 0) * 0.8);
        r.slow = Math.max(r.slow, dur);
        env.emitAs(z.o, { e: 'slow', x: r.x, y: r.y, dur }, r);
      }
      return true;
    },
    draw(c, z) {
      const owner = env.bodyOf(z.o);
      if (!owner) return;
      drawChain(c, owner.x, owner.y - 8, z.x, z.y);
      drawHook(c, z.x, z.y, Math.atan2(z.y - owner.y, z.x - owner.x));
    }
  };

  // ---------------- 見た目: 海賊船の下半身 + 機械仕掛けの船長 ----------------
  designs.gunman = (c, a) => {
    const { s, t, R, h } = a;
    const run = Math.min(1, s.speed / 150), rock = Math.sin(s.walk * 1.4) * 2.2 * run + Math.sin(t * 2) * 0.8;
    const brass = '#c99a3c', wood = '#6b4226', wood2 = '#4a2c18', steel = '#9aa5b1', dark = '#140f10', coat = a.body, metal = a.arm;
    const deck = R - 30 + rock * 0.4;

    // 後ろのマストと海賊旗
    a.line(c, [-26, deck, -30, deck - 66], 5, '#000'); a.line(c, [-26, deck, -30, deck - 66], 2.6, wood);
    const w = Math.sin(t * 5) * 3 + run * 6;
    a.shape(c, [-30, deck - 65, -54 - run * 8, deck - 62 + w, -51 - run * 8, deck - 47 - w, -29, deck - 48], '#17131c', 2);
    a.oval(c, -41, deck - 57 + w * 0.3, 4, 4, '#e8e1cd', 0, 1.2);
    a.line(c, [-46, deck - 52, -36, deck - 49], 2, '#e8e1cd'); a.line(c, [-36, deck - 53, -46, deck - 49], 2, '#e8e1cd');

    // 船体
    a.shape(c, [-40, deck - 4, -34, deck + 2, 36, deck, 50, deck - 12, 44, deck + 10, 30, R - 9, -26, R - 9, -38, deck + 10], wood, 3);
    for (const y of [6, 13]) a.line(c, [-36, deck + y, 40 - y * 0.6, deck + y - 1], 1.6, wood2);
    a.line(c, [-40, deck - 2, 36, deck - 1], 4, brass); a.line(c, [36, deck - 1, 50, deck - 12], 4, brass);
    for (const x of [-18, 6]) { a.oval(c, x, deck + 8, 5.5, 5.5, dark, 0, 2); a.oval(c, x, deck + 8, 2.4, 2.4, '#3a3238', 0, 1); }
    // 船首の髑髏
    a.oval(c, 45, deck - 2, 6, 6.5, '#d9d0b8', 0, 2); a.oval(c, 43.5, deck - 3, 1.5, 1.8, dark, 0, 0); a.oval(c, 48, deck - 3, 1.5, 1.8, dark, 0, 0);

    // 車輪（移動に合わせて回る）
    for (const x of [-24, 24]) {
      const wy = R - 11, rad = 11, g = s.walk * 2.2;
      a.oval(c, x, wy, rad, rad, '#241712', 0, 3);
      a.oval(c, x, wy, rad - 3.5, rad - 3.5, wood, 0, 1.5);
      for (let i = 0; i < 4; i++) { const q = g + i * Math.PI / 4; a.line(c, [x - Math.cos(q) * (rad - 2), wy - Math.sin(q) * (rad - 2), x + Math.cos(q) * (rad - 2), wy + Math.sin(q) * (rad - 2)], 1.8, brass); }
      a.oval(c, x, wy, 3, 3, steel, 0, 1.5);
    }

    const by = deck - 20 + rock;
    // 腰の軸と歯車
    a.limb(c, [0, deck, 0, by + 12], [6], '#5d646e');
    const gear = (x, y, r, dir) => {
      for (let i = 0; i < 8; i++) { const q = t * 2 * dir + s.walk * dir + i * TAU / 8; a.line(c, [x, y, x + Math.cos(q) * (r + 3), y + Math.sin(q) * (r + 3)], 2.6, brass); }
      a.oval(c, x, y, r, r, brass, 0, 1.6); a.oval(c, x, y, r * 0.35, r * 0.35, dark, 0, 0);
    };
    gear(-9, by + 14, 5, 1); gear(9, by + 15, 4, -1);

    // 奥の腕: フックハンド（撃っている間は手首から先がない）
    const hookGone = h.lungeCooldown > (h.type.spCd || 7) - 0.9;
    const lx = -31 - run * 3, ly = by + 6 + Math.sin(t * 2.4) * 2;
    a.limb(c, [-13, by - 10, -28, by + 4, lx, ly], [5, 4], '#6d7682');
    a.oval(c, -28, by + 4, 4.6, 4.6, brass, 0, 2);
    a.oval(c, lx, ly, 5.5, 5.5, '#4a515c', 0, 2.5);
    if (!hookGone) drawHook(c, lx - 5, ly + 5, Math.PI * 0.72);

    // 胴: 裂けた船長コートと鉄の胸板
    a.shape(c, [-19, by - 18, 19, by - 18, 22, by + 14, 13, by + 8, 7, by + 17, 0, by + 7, -8, by + 16, -14, by + 8, -23, by + 15], coat, 3);
    a.shape(c, [-8, by - 16, 11, by - 16, 9, by + 5, -6, by + 5], metal, 2);
    for (const [x, y] of [[-4, -12], [7, -12], [-3, 1], [6, 1]]) a.oval(c, x, by + y, 1.4, 1.4, dark, 0, 0);
    a.lamp(1.5, by - 5, 2.6 + Math.sin(t * 5) * 0.6);
    a.line(c, [-18, by - 16, -9, by + 5], 2.4, brass); a.line(c, [18, by - 16, 12, by + 5], 2.4, brass);
    a.line(c, [-19, by + 7, 20, by + 6], 4.5, '#2b1a10'); a.shape(c, [-3, by + 3, 7, by + 3, 7, by + 10, -3, by + 10], brass, 1.5);
    for (const x of [-19, 19]) { a.oval(c, x, by - 16, 9, 5.5, brass, 0, 2); for (let i = -6; i <= 6; i += 4) a.line(c, [x + i, by - 13, x + i, by - 7], 1.8, brass); }

    // 頭: 機械の髑髏顔、眼帯、三角帽、開閉するあご
    const hx = 4 + Math.sin(t * 1.7), hy = by - 31;
    a.limb(c, [0, by - 17, hx - 1, hy + 8], [4], '#5d646e');
    a.oval(c, hx, hy, 11.5, 11, metal);
    a.line(c, [hx - 9, hy - 2, hx + 11, hy - 6], 2.2, dark);
    a.oval(c, hx - 3, hy - 1.5, 4.2, 3.6, dark, -0.15, 1.5);
    a.oval(c, hx + 6, hy - 1, 3.6, 3.8, dark, 0, 1.5); a.lamp(hx + 6, hy - 1, 2.2);
    const jaw = s.mouth * 5 + (h.shotFlash > 0 ? 3 : 0) + Math.max(0, Math.sin(t * 9)) * run;
    a.shape(c, [hx - 7, hy + 5, hx + 12, hy + 4, hx + 10, hy + 11 + jaw, hx - 3, hy + 12 + jaw], '#5d646e', 2);
    for (let i = 0; i < 5; i++) a.line(c, [hx - 3 + i * 3, hy + 6, hx - 3 + i * 3, hy + 9 + jaw * 0.4], 1.5, i === 2 ? '#ffd34a' : '#f1ead2');
    a.shape(c, [hx - 22, hy - 5, hx - 13, hy - 12, hx - 9, hy - 23, hx + 3, hy - 19, hx + 12, hy - 24, hx + 15, hy - 12, hx + 25, hy - 6, hx + 2, hy - 10], '#1d1520', 2.5);
    a.line(c, [hx - 20, hy - 6, hx + 2, hy - 11], 2, brass); a.line(c, [hx + 2, hy - 11, hx + 23, hy - 7], 2, brass);
    a.oval(c, hx + 2, hy - 16, 3, 3, '#e8e1cd', 0, 1.2);

    // 手前の腕: 水平二連のショットガン
    const shooting = h.slashActiveTimer > 0, aiming = h.state === 'WINDUP';
    let gx = 22, gy = by + 4, dx = 0.97, dy = 0.24;
    if (shooting) {
      const g = Number.isFinite(h.slashAngle) ? h.slashAngle : 0;
      dx = Math.abs(Math.cos(g)); dy = Math.sin(g);
    } else if (aiming) { dx = 1; dy = Math.sin(t * 30) * 0.02; }
    if (shooting || aiming) { const kick = shooting ? h.slashActiveTimer * 30 : 0; gx = 10 + dx * (17 - kick); gy = by - 6 + dy * (17 - kick); }
    a.limb(c, [12, by - 11, (12 + gx) / 2 - 4, (by - 11 + gy) / 2 + 9, gx, gy], [5, 4], metal);
    const nx = -dy, ny = dx, Q = (k, v) => [gx + dx * k + nx * v, gy + dy * k + ny * v];
    a.shape(c, [...Q(-14, -1), ...Q(2, -4), ...Q(6, 4), ...Q(-4, 5), ...Q(-16, 10)], wood, 2);
    for (const v of [-3, 2.4]) { a.line(c, [...Q(2, v), ...Q(38, v)], 7, '#000'); a.line(c, [...Q(3, v), ...Q(37, v)], 3.6, steel); a.oval(c, ...Q(38, v), 3, 3, '#000', 0, 1); }
    for (const k of [10, 27]) a.line(c, [...Q(k, -6), ...Q(k, 5.5)], 2.6, brass);
    a.oval(c, gx, gy, 5, 5, metal, 0, 2);
    if (aiming) { // 射撃の予告: 散る範囲
      c.save(); c.globalAlpha = 0.35 + Math.sin(t * 30) * 0.15; c.fillStyle = '#ff4030';
      const [mx, my] = Q(40, 0), spread = 0.22, len = 130, g = Math.atan2(dy, dx);
      c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + Math.cos(g - spread) * len, my + Math.sin(g - spread) * len); c.lineTo(mx + Math.cos(g + spread) * len, my + Math.sin(g + spread) * len); c.closePath(); c.fill(); c.restore();
    }
    if (shooting && h.slashActiveTimer > 0.12) {
      const [mx, my] = Q(46, 0);
      a.shape(c, [...Q(40, -9), ...Q(70, -3), ...Q(52, 0), ...Q(74, 5), ...Q(40, 9)], '#ffd27a', 1.5);
      a.oval(c, mx, my, 7, 7, '#fff4c8', 0, 0);
    }
    a.head(hx, hy - 6, 14);
  };

  window.Gunman = { install };
})();
