/* =========================================================================
 * GRIP: THE HUNT — 発狂モード（最後の鍵を取ってから脱出するまで）
 * ・鬼が赤く光り、少し速くなる  ・固有技が進化する  ・一部の足場が崩れては戻る
 * 発動条件は「出口が開いている(World.door)」なので、オンラインでも全員が同じ状態になる。
 * ========================================================================= */
window.Frenzy = (() => {
  'use strict';
  const SPEED = 1.1;        // 鬼の移動速度の倍率
  const COOLDOWN = 0.8;     // 固有技の再使用時間の倍率
  const CYCLE = 9, WARN = 5, FALL = 6.4, GRACE = 1.5; // 足場の周期（秒）

  // 進化後の技名
  const SKILLS = {
    tackle: '双連タックル', stein: '連鎖震撃', spidey: '蜘蛛の巣結界', polly: '三連の渦', shout: '三重咆哮',
    blink: '千手', tracker: '追尾乱射', trapMaster: '爆裂トラップ', speedDemon: '業火ドライブ', titan: '地殻崩壊',
    thinking: '爆煙', numimesunoru: '絶叫衝撃波', tori: '産卵ラッシュ', hanpe: '無音影襲'
  };

  let env = null;
  const install = e => { env = e; };
  const on = () => !!env && env.World.door && !env.World.over && !env.inTutorial();

  // ---------------- 足場の崩落 ----------------
  function prepare(lv) {
    const keep = [lv.spawn, lv.hunterSpawn, { x: lv.exitDoor.x + 35, y: lv.exitDoor.y + 75 }, ...lv.checkpoints];
    const thin = lv.rects.filter(r => r.h <= 50 && r.w <= 320 && r.y + r.h < lv.height - 60 &&
      !keep.some(p => p.x > r.x - 80 && p.x < r.x + r.w + 80 && p.y > r.y - 150 && p.y < r.y + 100));
    // 追加ルートのパイプは全部、それ以外の細い足場は1つおき
    const list = thin.filter((r, i) => r.route || i % 2 === 0);
    list.forEach((r, i) => { r.crumble = { offset: ((i * 0.381966) % 1) * CYCLE, gone: false, shake: 0 }; });
    lv.crumbleList = list;
    lv.baseRects = lv.rects.slice();
  }
  const overlaps = (r, b, pad) => b.x > r.x - b.radius - pad && b.x < r.x + r.w + b.radius + pad && b.y > r.y - b.radius - pad && b.y < r.y + r.h + b.radius + pad;
  function releaseGrips(r) {
    for (const a of env.World.actors) {
      const rig = a.role === 'hunter' ? a.body.rig : a.body;
      if (!rig || !rig.arms) continue;
      for (const arm of Object.values(rig.arms)) if (arm.gripping && !arm.playerTarget && arm.gripX >= r.x - 2 && arm.gripX <= r.x + r.w + 2 && arm.gripY >= r.y - 2 && arm.gripY <= r.y + r.h + 2) arm.gripping = false;
    }
  }
  function crumble(lv) {
    const W = env.World, t = W.frenzyT;
    if (!lv.crumbleList) prepare(lv);
    let changed = false;
    for (const r of lv.crumbleList) {
      const c = r.crumble;
      const ph = t > GRACE ? (t - GRACE + c.offset) % CYCLE : 0;
      // 周期の途中から始まって、警告なしで消えないようにする
      const armed = t - GRACE > ((WARN - c.offset + CYCLE) % CYCLE);
      let gone = on() && armed && ph >= FALL;
      c.shake = on() && armed && ph >= WARN && ph < FALL ? (ph - WARN) / (FALL - WARN) : 0;
      // 体が重なる場所には戻さない（めり込み防止）
      if (!gone && c.gone && W.actors.some(a => a.status !== 'escaped' && overlaps(r, a.body, 4))) gone = true;
      if (gone !== c.gone) {
        c.gone = gone; changed = true;
        if (gone) { releaseGrips(r); env.debris(r.x + r.w / 2, r.y + r.h / 2, r.w); }
      }
    }
    if (changed) lv.rects.splice(0, lv.rects.length, ...lv.baseRects.filter(r => !(r.crumble && r.crumble.gone)));
  }

  /** 毎フレーム呼ぶ（ホスト・ゲスト・ソロ共通） */
  function step(dt) {
    const W = env.World, lv = W.level;
    if (!lv) return;
    const active = on();
    if (active && !W.frenzyOn) { W.frenzyOn = true; env.announce(); for (const a of W.actors) if (a.role === 'hunter') a.body.lungeCooldown = Math.min(a.body.lungeCooldown, 1.5); }
    else if (!active && W.frenzyOn) W.frenzyOn = false;
    if (active) W.frenzyT = (W.frenzyT || 0) + dt; else W.frenzyT = 0;
    if (!env.inTutorial() && (active || (lv.crumbleList && lv.crumbleList.some(r => r.crumble.gone || r.crumble.shake)))) crumble(lv);
  }

  /** 崩れる足場の見た目。描画したら true */
  function drawBlock(c, r, time, draw) {
    const s = r.crumble;
    if (!s || !env.World.frenzyOn) return false;
    const sx = s.shake ? Math.sin(time * 60) * 3.5 * s.shake : 0;
    c.save(); c.translate(sx, s.shake * 3); draw(r);
    c.strokeStyle = s.shake ? '#ff3a30' : 'rgba(255, 90, 60, 0.55)'; c.lineWidth = s.shake ? 3 : 1.6;
    c.beginPath();
    for (let x = r.x + 18; x < r.x + r.w - 8; x += 46) { c.moveTo(x, r.y); c.lineTo(x + 9, r.y + r.h * 0.45); c.lineTo(x - 2, r.y + r.h * 0.7); c.lineTo(x + 7, r.y + r.h); }
    c.stroke(); c.restore();
    return true;
  }
  function drawGone(c) {
    const lv = env.World.level;
    if (!env.World.frenzyOn || !lv || !lv.crumbleList) return;
    c.save(); c.strokeStyle = 'rgba(255, 70, 60, 0.4)'; c.lineWidth = 2; c.setLineDash([8, 9]);
    for (const r of lv.crumbleList) if (r.crumble.gone) c.strokeRect(r.x, r.y, r.w, r.h);
    c.restore();
  }

  // ---------------- 固有技の進化 ----------------
  const nearest = (h, runners) => runners.reduce((b, r) => !b || Math.hypot(r.x - h.x, r.y - h.y) < Math.hypot(b.x - h.x, b.y - h.y) ? r : b, null);
  const burst = (h, x, y, r, delay, dmg) => ({ h: 'burst', k: h.kind, x: Math.round(x), y: Math.round(y), r, delay, life: 0.25, dmg: h.power(dmg) });
  const ring = (h, x, y, r, delay, dmg) => ({ h: 'ring', k: h.kind, x: Math.round(x), y: Math.round(y), r, delay, life: 0.6, dmg: h.power(dmg) });
  function waves(h, level, x, y, speed, delay, dmg) {
    const fy = h.floorAt(level, x, y + h.radius);
    return fy === null ? [] : [-1, 1].map(d => ({ h: 'wave', k: h.kind, x: Math.round(x + d * 50), y: fy, vx: d * speed, delay, life: 0.8, dmg: h.power(dmg) }));
  }

  /** 通常の技を出した直後に追加する。p は finishSpecial の引数、ox/oy は発動位置 */
  function evolve(h, p, m) {
    if (!on()) return;
    const { level, runners, posAt, angle } = p, { spawn, ox, oy, addTrap, custom } = m;
    const c = Math.cos(angle), s = Math.sin(angle), at = runners.map(posAt);
    let list = [];
    switch (h.beh) {
      case 'tackle': h.fzChain = 1; h.fzWait = null; break;
      case 'stein': list = [...waves(h, level, ox, oy, 680, 0.55, 18), ...waves(h, level, ox, oy, 420, 1.05, 18), burst(h, ox, oy, 190, 0.8, 16)]; break;
      case 'spidey':
        for (const o of [-0.32, 0.32]) {
          const ex = ox + Math.cos(angle + o) * 430, ey = oy + Math.sin(angle + o) * 430;
          list.push({ h: 'thread', k: h.kind, x: Math.round(ox), y: Math.round(oy), tx: Math.round(ex), ty: Math.round(ey), delay: 0.3, life: 0.35 });
          for (const d of [200, 380]) if (m.auth) { const spot = h.findTrapSpot(ox + Math.cos(angle + o) * d, oy + Math.sin(angle + o) * d, level); if (spot) addTrap('web', spot.x, spot.y, h); }
        }
        break;
      case 'polly': list = [{ h: 'spin', k: h.kind, x: Math.round(ox), y: Math.round(oy), r: 155, delay: 0.5, life: 0.3, dmg: h.power(14) }, { h: 'spin', k: h.kind, x: Math.round((ox + h.x) / 2), y: Math.round((oy + h.y) / 2), r: 140, delay: 0.8, life: 0.3, dmg: h.power(14) }]; break;
      case 'shout': list = [ring(h, ox, oy, 520, 0.5, 10), ring(h, ox, oy, 620, 1.05, 10)]; break;
      case 'blink':
        for (const r of at) if (Math.hypot(r.x - ox, r.y - oy) < 620) for (const [dx, delay] of [[-130, 1.3], [130, 1.3], [0, 1.75]]) list.push({ h: 'hand', k: h.kind, x: Math.round(r.x + dx), y: Math.round(r.y), r: 46, delay, life: 0.4, dmg: h.power(14) });
        break;
      case 'tracker':
        for (const [o, delay] of [[-0.4, 0], [0.4, 0]]) list.push({ h: 'dart', k: h.kind, x: Math.round(ox + c * 30), y: Math.round(oy - 8 + s * 30), vx: Math.round(Math.cos(angle + o) * 660), vy: Math.round(Math.sin(angle + o) * 660), delay, life: 0.9, dmg: h.power(10) });
        for (const r of at) { const g = Math.atan2(r.y - oy + 8, r.x - ox); for (const [o, delay] of [[-0.09, 0.45], [0.09, 0.6], [0, 0.75]]) list.push({ h: 'dart', k: h.kind, x: Math.round(ox), y: Math.round(oy - 8), vx: Math.round(Math.cos(g + o) * 760), vy: Math.round(Math.sin(g + o) * 760), delay, life: 1.0, dmg: h.power(9) }); }
        break;
      case 'trapMaster': {
        const pts = [-80, 340, 430].map(d => h.findTrapSpot(ox + h.facing * d, oy, level)).filter(Boolean);
        list = pts.map((q, i) => ({ h: 'toss', k: h.kind, x: Math.round(ox), y: Math.round(oy - 20), tx: q.x, ty: q.y, delay: 0.25 + i * 0.07, life: 0.34 }));
        for (const q of [...(p.pts || []), ...pts]) list.push(burst(h, q.x, q.y - 8, 72, 1.7, 12));
        break;
      }
      case 'speedDemon': h.fzTrail = 0; break;
      case 'thinking': {
        const cloud = custom && custom[0];
        if (cloud) { cloud.r = Math.round(cloud.r * 1.3); cloud.life += 1.5; list = [burst(h, cloud.x, cloud.y, 150, 2.2, 16), burst(h, cloud.x, cloud.y, 210, 3.8, 16)]; }
        break;
      }
      case 'numimesunoru': list = [ring(h, ox, oy - 24, 380, 0.35, 12), ring(h, ox, oy - 24, 500, 1.0, 12)]; break;
      case 'tori': h.fzTrail = 0; break;
      case 'hanpe':
        list = [burst(h, ox, oy, 110, 0.12, 12)];
        h.fzTrail = 0.45;
        break;
    }
    if (list.length) spawn(list);
  }

  /** 突進中・加速中などの継続効果（鬼の skillTick から） */
  function tick(h, m) {
    const { dt, level, runners, fx, auth, spawn } = m;
    if (!on()) { h.fzChain = 0; return; }
    if (h.beh === 'tackle' && h.fzChain > 0 && h.lungeTimer <= 0) {
      const P = h.type.params || {}, t = nearest(h, runners);
      if (!t) { h.fzChain = 0; return; }
      if (h.fzWait === null || h.fzWait === undefined) {
        h.fzWait = 0.6; h.fzDir = Math.sign(t.x - h.x) || h.facing;
        if (auth) fx({ e: 'sp_prep', kind: h.kind, x: h.x, y: h.y, wx: h.x, wy: h.y, dur: 0.6, a: h.fzDir > 0 ? 0 : Math.PI });
      }
      h.facing = h.fzDir; h.vx *= Math.pow(0.01, dt); h.recoverTimer = Math.max(h.recoverTimer, 0.05);
      h.fzWait -= dt;
      if (h.fzWait <= 0) {
        h.fzChain = 0; h.fzWait = null; h.recoverTimer = 0;
        h.release(); h.lungeTimer = P.dashTime || 0.95; h.dashDir = h.fzDir; h.dashSpeed = P.dashSpeed || 640;
        h.vx = h.dashDir * h.dashSpeed; h.vy = -160;
      }
      return;
    }
    const firing = h.beh === 'speedDemon' ? h.boostTimer > 0
      : h.beh === 'tori' ? h.lungeTimer > 0.1 && h.lungeTimer <= 0.65
      : h.beh === 'hanpe' ? h.stealthTimer > 0
      : false;
    if (!firing || !auth) return;
    h.fzTrail = (h.fzTrail || 0) - dt;
    if (h.fzTrail > 0) return;
    h.fzTrail = h.beh === 'tori' ? 0.14 : h.beh === 'hanpe' ? 0.65 : 0.24;
    const fy = h.floorAt(level, h.x, h.y);
    spawn([burst(h, h.x, fy === null ? h.y : fy - 14, h.beh === 'tori' ? 66 : h.beh === 'hanpe' ? 84 : 70, h.beh === 'tori' ? 0.85 : h.beh === 'hanpe' ? 0.65 : 0.55, 9)]);
  }

  /** タイタンの着地 */
  function slam(h, m) {
    if (!on()) return;
    const rocks = [];
    [-620, -470, 470, 620].forEach((d, i) => {
      const x = h.x + d, fy = h.floorAt(m.level, x, h.y);
      if (fy !== null) rocks.push({ h: 'rock', k: h.kind, x: Math.round(x), y: fy, r: 56, delay: 0.65 + (i % 2) * 0.2, life: 0.5, dmg: h.power(16) });
    });
    m.spawn([...rocks, ...waves(h, m.level, h.x, h.y, 560, 0.4, 16)]);
  }

  return { SPEED, COOLDOWN, SKILLS, install, on, step, drawBlock, drawGone, evolve, tick, slam };
})();
