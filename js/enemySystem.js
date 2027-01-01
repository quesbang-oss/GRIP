// 敵の共通処理: 行動(behavior)と見た目(design)の登録簿、データ検証、特殊能力の実装。
// 数値や文章は data/enemies.json、複雑な挙動はこのファイルに置く。
(() => {
  'use strict';

  // main.js に組み込まれている行動・見た目の名前（既存の10体）
  const BUILTIN = ['tackle', 'stein', 'spidey', 'polly', 'shout', 'blink', 'tracker', 'trapMaster', 'speedDemon', 'titan'];
  const behaviors = Object.create(null);
  const designs = Object.create(null);
  const hazards = Object.create(null);
  let env = null; // main.js が渡すゲーム側の機能

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  // JSONの値が極端でもゲームが壊れないように上限と下限を掛ける
  const param = (h, key, def, min, max) => {
    const v = h.type.params ? Number(h.type.params[key]) : NaN;
    return clamp(Number.isFinite(v) ? v : def, min, max);
  };

  const REQUIRED_TEXT = ['id', 'behavior', 'name', 'roleTag', 'desc', 'sp', 'tip', 'body', 'arm', 'eye', 'counter'];
  const REQUIRED_NUM = ['spCd', 'prep', 'speed', 'move', 'range', 'dmg', 'atkCd'];

  function validate(data) {
    const errors = [];
    if (!data || !Array.isArray(data.enemies) || !data.enemies.length) return ['enemies.json に "enemies" の配列がありません。'];
    const seen = new Set();
    data.enemies.forEach((e, i) => {
      const where = `enemies[${i}]${e && e.id ? ` (${e.id})` : ''}`;
      if (!e || typeof e !== 'object') return errors.push(`${where}: オブジェクトではありません。`);
      for (const k of REQUIRED_TEXT) if (typeof e[k] !== 'string' || !e[k]) errors.push(`${where}: "${k}"（文字列）がありません。`);
      for (const k of REQUIRED_NUM) if (!Number.isFinite(e[k])) errors.push(`${where}: "${k}"（数値）がありません。`);
      if (!Array.isArray(e.stats) || e.stats.length !== 3 || !e.stats.every(n => Number.isInteger(n) && n >= 0 && n <= 5)) errors.push(`${where}: "stats" は 0〜5 の整数3個です。`);
      for (const k of ['appearance', 'ai', 'whiff']) if (!e[k] || typeof e[k] !== 'object') errors.push(`${where}: "${k}" がありません。`);
      if (e.id && seen.has(e.id)) errors.push(`${where}: id が重複しています。`);
      seen.add(e.id);
      if (e.behavior && !BUILTIN.includes(e.behavior) && !behaviors[e.behavior]) errors.push(`${where}: behavior "${e.behavior}" は未登録です。`);
      const d = e.appearance && e.appearance.design;
      if (e.appearance && !BUILTIN.includes(d) && !designs[d]) errors.push(`${where}: appearance.design "${d}" は未登録です。`);
    });
    return errors;
  }

  const inEnv = () => env;

  // ---------------------------------------------------------------------------
  // 共通の描画素材
  // ---------------------------------------------------------------------------
  const puffCache = new Map();
  function puff(color) {
    let s = puffCache.get(color);
    if (!s) {
      s = document.createElement('canvas'); s.width = s.height = 96;
      const g = s.getContext('2d'), gr = g.createRadialGradient(48, 48, 4, 48, 48, 48);
      gr.addColorStop(0, `rgba(${color},0.95)`); gr.addColorStop(0.55, `rgba(${color},0.55)`); gr.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, 96, 96); puffCache.set(color, s);
    }
    return s;
  }
  const blob = (c, color, x, y, r, alpha) => {
    const prev = c.globalAlpha; c.globalAlpha = prev * alpha;
    c.drawImage(puff(color), x - r, y - r, r * 2, r * 2); c.globalAlpha = prev;
  };

  // ---------------------------------------------------------------------------
  // シンキング（煙の怪物）
  // ---------------------------------------------------------------------------
  designs.thinking = (c, a) => {
    const { s, t, R, h } = a;
    const moving = Math.min(1, s.speed / 160), inhale = h.spWindup > 0 ? 1 : 0;
    // 後ろに流れる煙の尾
    for (let i = 7; i >= 1; i--) {
      const x = -i * (5 + moving * 6) + Math.sin(t * 3 + i) * 5, y = 8 - i * 1.5 + Math.cos(t * 2.4 + i * 1.7) * 6;
      blob(c, '74,70,92', x, y, 25 - i * 2.2, 0.85);
    }
    // 不定形の胴体（黒い輪郭の上に煙を重ねる）
    const lumps = [[0, -4, 27], [-17, 6, 18], [17, 5, 17], [-11, -22, 17], [13, -23, 18], [1, -36, 17], [-6, 17, 16], [10, 18, 15]];
    for (const [pass, grow, fill] of [[0, 3.5, '#06050a'], [1, 0, a.body]]) {
      c.fillStyle = fill; c.beginPath();
      lumps.forEach(([x, y, r], i) => {
        const wob = Math.sin(t * (2.2 + i * 0.23) + i * 2.1) * 2.6 * (1 + inhale);
        const rr = r + grow + wob * 0.6 - inhale * 2 + (pass ? 0 : 0.4);
        const cx = x + Math.cos(t * 1.7 + i) * 2.4, cy = y + wob;
        c.moveTo(cx + rr, cy); c.arc(cx, cy, rr, 0, TAU);
      });
      c.fill();
    }
    for (let i = 0; i < 6; i++) {
      const g = t * 0.9 + i * TAU / 6;
      blob(c, '150,142,176', Math.cos(g) * 16, -10 + Math.sin(g * 1.3) * 18, 15, 0.35);
    }
    // 立ちのぼる煙の房
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.55 + i * 0.21) % 1;
      blob(c, '110,104,134', -20 + i * 10 + Math.sin(t * 2 + i) * 4, -36 - k * 28, 6 + k * 9, (1 - k) * 0.8);
    }
    // 煙の腕
    for (const i of [1, 0]) {
      const side = i ? -1 : 1;
      const [hx, hy] = a.hand(i, side * 40 + Math.sin(t * 1.8 + i * 3) * 6, 4 + Math.cos(t * 2.1 + i * 2) * 9);
      for (let n = 0; n <= 7; n++) {
        const k = n / 7;
        blob(c, '92,86,116', lerp(side * 14, hx, k) + Math.sin(t * 5 + n + i) * 3, lerp(-8, hy, k) + Math.sin(k * Math.PI) * 11, 12 - k * 5, 0.95);
      }
      for (let n = -1; n <= 1; n++) blob(c, '150,142,176', hx + side * 9, hy + n * 6, 4.5, 0.9);
    }
    // 顔: 大小そろわない眼窩と、吸い込む口
    for (const [x, y, rx, ry] of [[-2, -24, 6.5, 8], [14, -21, 4.2, 5]]) a.oval(c, x, y, rx, ry, '#050309', 0.2, 2);
    a.lamp(-1, -23, 2.6); a.lamp(14.5, -21, 1.7);
    const open = 3 + s.mouth * 9;
    a.oval(c, 8, -6, 7 + s.mouth * 3, open, '#050309', -0.1, 2.5);
    if (inhale) for (let n = 0; n < 6; n++) {
      const k = (t * 1.8 + n / 6) % 1, g = n * 1.1 - 0.4;
      blob(c, '180,170,210', 8 + Math.cos(g) * (1 - k) * 46, -6 + Math.sin(g) * (1 - k) * 40, 3 + (1 - k) * 4, k);
    }
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.8 + i * 0.25) % 1;
      blob(c, '100,94,124', -18 + i * 12, R - 4 - k * 8, 8 + k * 8, (1 - k) * 0.7);
    }
    a.head(2, -26, 16);
  };

  const inCloud = (z, r) => Math.hypot(r.x - z.cx, r.y - z.cy) < z.r + r.radius * 0.4;
  const cloudCenter = z => ({ cx: z.x + Math.sin(z.t * 0.9 + z.x) * 18, cy: z.y - Math.min(30, z.t * 7) + Math.sin(z.t * 1.4) * 8 });
  const cloudFade = z => clamp(Math.min(z.t / 0.45, (z.life - z.t) / 1.6), 0, 1);

  behaviors.thinking = {
    prepRadius: h => param(h, 'radius', 230, 120, 300),
    cast(h, p) {
      const { angle, fx } = p;
      const reach = param(h, 'castDistance', 150, 0, 240);
      const c = Math.cos(angle), s = Math.sin(angle);
      h.recoverTimer = 0.3;
      // 煙の中心が床や壁の中・向こう側に入らない位置まで手前に寄せる
      let spot = { x: h.x, y: h.y };
      for (let k = 1; k > 0; k -= 0.2) {
        const x = clamp(h.x + c * reach * k, 90, p.level.width - 90), y = clamp(h.y + Math.min(0, s) * reach * 0.5 * k, 90, p.level.height - 90);
        if (inEnv().lineOfSight(h.x, h.y, x, y, p.level.rects)) { spot = { x, y }; break; }
      }
      return [{
        h: 'smoke', k: h.kind, x: Math.round(spot.x), y: Math.round(spot.y),
        r: param(h, 'radius', 230, 120, 300), life: param(h, 'duration', 5, 2, 8),
        pull: param(h, 'pull', 380, 0, 440), slow: param(h, 'moveMultiplier', 0.6, 0.45, 1)
      }];
    },
    // 同じ持ち主の古い煙は消して、重ねがけを防ぐ
    onSpawn(list, z) { return !(list.h === 'smoke' && list.o === z.o); },
    useRange: true,
    soundPrep(audio) { audio.noise('bandpass', 1500, 250, 0.55, 0.2, 0, 3); audio.tone('sine', 190, 60, 0.55, 0.18); },
    soundCast(audio) { audio.noise('lowpass', 2200, 140, 1.0, 0.36); audio.tone('sawtooth', 75, 34, 0.9, 0.2); },
    soundImpact(audio) { audio.noise('bandpass', 420, 900, 0.3, 0.2, 0, 2); },
    onCastFx(ev, e) { e.particles.ring(ev.x, ev.y, '#b7a8e8', 200, 0.6); e.particles.burst(ev.x, ev.y - 10, 28, '#6d6788', 210, 7, 0.7); },
    // 移動中に残る煙
    ambient(h, dt, e) {
      h.smokeT = (h.smokeT || 0) - dt;
      if (h.smokeT > 0 || e.lowFx()) return;
      h.smokeT = Math.abs(h.vx) > 60 ? 0.07 : 0.18;
      e.particles.emit(h.x - h.facing * 18 + (Math.random() - 0.5) * 30, h.y + (Math.random() - 0.3) * 34, (Math.random() - 0.5) * 26, -34, Math.random() < 0.5 ? '#4f4a66' : '#787192', 6, 0.7, -30);
    }
  };

  hazards.smoke = {
    update(z, dt, auth, e) {
      z.t += dt;
      Object.assign(z, cloudCenter(z));
      // 漂った先が壁の中なら、発生した場所を中心にする
      if (!e.hasLineOfSight(z.x, z.y, z.cx, z.cy)) { z.cx = z.x; z.cy = z.y; }
      const strength = cloudFade(z);
      if (strength < 0.15) return z.t >= z.life;
      for (const a of e.runnersAlive()) {
        const r = a.body;
        // 壁や棒をつかんでいる間は踏みとどまれる
        if (!inCloud(z, r) || r.arms.left.gripping || r.arms.right.gripping) continue;
        // 壁で遮られた相手には届かない
        if (!e.hasLineOfSight(z.cx, z.cy, r.x, r.y)) continue;
        const dx = z.cx - r.x, dy = z.cy - r.y, d = Math.hypot(dx, dy) || 1;
        const resist = r.mods ? (r.mods.escape_resist || 0) : 0;
        const power = z.pull * (0.35 + 0.65 * (1 - Math.min(1, d / z.r))) * strength / (1 + resist);
        if (d > 24) { r.vx += dx / d * power * dt; r.vy += dy / d * power * 0.35 * dt; }
        r.smoked = 0.2; r.smokedMul = z.slow + (1 - z.slow) * Math.min(0.6, resist);
        if (auth && !z.near.has(r)) { z.near.set(r, 1); e.emitAs(z.o, { e: 'smoked', x: r.x, y: r.y }, r); }
      }
      z.snd = (z.snd || 0) - dt;
      const f = e.focus();
      if (z.snd <= 0 && f && Math.hypot(f.x - z.cx, f.y - z.cy) < z.r + 160) { z.snd = 0.55; e.audio.noise('bandpass', 260, 780, 0.6, 0.1 * strength, 0, 4); }
      return z.t >= z.life;
    },
    draw(c, z, e) {
      if (z.cx === undefined) Object.assign(z, cloudCenter(z));
      const fade = cloudFade(z), t = z.t, low = e.lowFx();
      c.globalAlpha = 1;
      const count = low ? 10 : 24;
      for (let i = 0; i < count; i++) {
        const ring = 0.2 + ((i * 0.618) % 1) * 0.72;
        const g = i * 2.4 + t * (0.55 - ring * 0.35) * (i % 2 ? 1 : -1);
        const x = z.cx + Math.cos(g) * z.r * ring, y = z.cy + Math.sin(g) * z.r * ring * 0.82 + Math.sin(t * 1.3 + i) * 9;
        blob(c, i % 3 ? '92,86,118' : '140,130,170', x, y, z.r * (0.2 + 0.1 * Math.sin(i + t)), 0.34 * fade);
      }
      // 吸い込みの向きが分かる流れ
      c.strokeStyle = '#d9d0ff'; c.lineWidth = 2.5; c.globalAlpha = 0.55 * fade;
      for (let i = 0; i < 12; i++) {
        const k = 1 - ((t * 0.9 + i / 12) % 1), g = i * TAU / 12 + k * 1.1;
        c.beginPath(); c.arc(z.cx, z.cy, 26 + k * (z.r - 36), g, g + 0.16 + (1 - k) * 0.2); c.stroke();
      }
      c.setLineDash([9, 12]); c.lineDashOffset = t * 40; c.globalAlpha = 0.6 * fade;
      c.beginPath(); c.arc(z.cx, z.cy, z.r, 0, TAU); c.stroke(); c.setLineDash([]);
    }
  };

  // ---------------------------------------------------------------------------
  // ヌミメスノル（跳ねる一本足の怨霊）
  // ---------------------------------------------------------------------------
  designs.numimesunoru = (c, a) => {
    const { s, t, R, h } = a;
    const air = !h.grounded && Math.abs(h.vy) > 40;
    const scream = h.spWindup > 0 ? 1 : (a.cast < 0.6 ? 1 - a.cast / 0.6 : 0);
    const squash = air ? 0 : h.hopWait > 0 ? 6 : Math.abs(Math.sin(s.walk * 0.9)) * 3;
    const by = -14 + squash, jig = scream ? Math.sin(t * 70) * 2.5 : 0;
    // 一本足と高下駄
    const knee = air ? [12, 10] : [8 + squash * 0.8, 10 + squash * 0.3], foot = air ? [-4, R - 10] : [0, R - 8];
    a.limb(c, [0, by + 14, knee[0], knee[1], foot[0], foot[1]], [9, 7], '#b9b4c2');
    a.shape(c, [foot[0] - 14, foot[1], foot[0] + 17, foot[1], foot[0] + 17, foot[1] + 4, foot[0] - 14, foot[1] + 4], '#7a4a2a', 2.5);
    for (const x of [-8, 9]) a.shape(c, [foot[0] + x - 3, foot[1] + 4, foot[0] + x + 3, foot[1] + 4, foot[0] + x + 2, R, foot[0] + x - 2, R], '#5a351d', 2.5);
    // 後ろ髪（跳ねると逆立つ）
    const lift = air ? clamp(h.vy / 500, -1, 1) * 14 : 0;
    for (let i = 0; i < 7; i++) {
      const x = -14 + i * 2.5, wave = Math.sin(t * 3.2 + i) * 4;
      c.strokeStyle = '#08060c'; c.lineWidth = 6; c.beginPath(); c.moveTo(-2 + i, by - 30);
      c.quadraticCurveTo(-26 - i * 1.5 - scream * 10, by - 18 - lift * 0.5 + wave, x - 14 - scream * (16 - i * 2), by + 16 - i * 2 - lift - scream * 24 + wave); c.stroke();
    }
    // 袖の長い白装束
    const sleeve = i => {
      const side = i ? -1 : 1;
      const [hx, hy] = a.hand(i, side * (26 + scream * 14) + Math.sin(t * 4 + i * 2) * 3, by + 2 - scream * 22 + Math.cos(t * 3 + i) * 3);
      a.shape(c, [side * 6, by - 12, hx + jig, hy - 4, hx + jig - side * 2, hy + 18 + Math.sin(t * 5 + i) * 3, hx - side * 8, hy + 11, side * 6, by + 4], i ? '#b7b2c4' : a.arm, 3);
      for (let n = -1; n <= 1; n++) a.line(c, [hx + jig, hy + 1, hx + jig + side * 4, hy + 11 + n * 3], 2.2, '#8fa0ac');
    };
    sleeve(1);
    a.shape(c, [-13, by - 12, 13, by - 12, 19, by + 16, 12, by + 12, 7, by + 22, 1, by + 14, -6, by + 21, -11, by + 13, -18, by + 18], a.body, 3.5);
    a.line(c, [-8, by - 11, 3, by + 2, 10, by - 11], 2.5, '#7d7890');
    a.line(c, [-14, by + 4, 14, by + 4], 5, '#8d1f2f');
    sleeve(0);
    // 頭
    const hy = by - 27 - scream * 3;
    a.oval(c, 3 + jig, hy, 15, 17 + scream * 2, '#e9e4dc');
    // 天冠（額の三角布）
    a.line(c, [-11 + jig, hy - 10, 17 + jig, hy - 9], 2.5, '#cfcad8');
    a.shape(c, [-1 + jig, hy - 11, 13 + jig, hy - 10, 8 + jig, hy - 23], '#f4f1ea', 2.5);
    // 前髪
    for (let i = 0; i < 5; i++) {
      c.strokeStyle = '#08060c'; c.lineWidth = i === 2 ? 2.5 : 4.5; c.beginPath(); c.moveTo(-6 + i * 2 + jig, hy - 15);
      c.quadraticCurveTo(-14 + i * 4 + jig, hy - 4, -13 + i * 3 + Math.sin(t * 2 + i) * 2 + jig, hy + 8 + (i % 2) * 7); c.stroke();
    }
    a.oval(c, 7 + jig, hy - 3, 3.6, 4.6, '#14060c', 0.1, 0); a.oval(c, 15 + jig, hy - 2, 2.2, 3, '#14060c', 0.1, 0);
    a.lamp(7.5 + jig, hy - 3, 1.7); a.lamp(15 + jig, hy - 2, 1.1);
    // 縦に裂ける口
    const open = 2 + s.mouth * 5 + scream * 9;
    a.oval(c, 10 + jig, hy + 8 + open * 0.3, 3.5 + scream * 3, open, '#35040e', 0, 2);
    if (scream) for (let n = 0; n < 3; n++) {
      const k = (t * 2.6 + n / 3) % 1;
      c.strokeStyle = `rgba(255,90,200,${(1 - k) * 0.85})`; c.lineWidth = 2.5;
      c.beginPath(); c.arc(10, hy + 9, 16 + k * 34, -0.8, 0.8); c.stroke();
      c.beginPath(); c.arc(10, hy + 9, 16 + k * 34, Math.PI - 0.8, Math.PI + 0.8); c.stroke();
    }
    a.head(3, hy - 2, 15);
  };

  behaviors.numimesunoru = {
    prepRadius: h => param(h, 'radius', 340, 160, 420),
    cast(h, p) {
      const { fx, runners, posAt, level } = p;
      const radius = param(h, 'radius', 340, 160, 420), dur = param(h, 'duration', 2.6, 1, 3.5), immune = param(h, 'immunity', 4, 2, 10);
      for (const r of runners) {
        const rp = posAt(r);
        if (Math.hypot(rp.x - h.x, rp.y - h.y) >= radius || !inEnv().lineOfSight(h.x, h.y - 20, rp.x, rp.y, level.rects)) continue;
        if (r.reverse > 0 || r.reverseImmune > 0) continue;
        const t = dur / (1 + (r.mods ? (r.mods.escape_resist || 0) : 0) * 0.8);
        r.reverse = t; r.reverseImmune = t + immune;
        fx({ e: 'reverse', x: r.x, y: r.y, dur: t }, r);
      }
      h.recoverTimer = 0.35;
      return [{ h: 'scream', k: h.kind, x: Math.round(h.x), y: Math.round(h.y - 24), r: radius, life: 0.6 }];
    },
    soundPrep(audio) { audio.tone('sine', 420, 1500, 0.85, 0.12); audio.noise('bandpass', 600, 3400, 0.85, 0.14, 0, 6); },
    soundCast(audio) {
      audio.tone('sawtooth', 1750, 1180, 0.7, 0.2); audio.tone('square', 1860, 1010, 0.7, 0.11, 0.02);
      audio.tone('sawtooth', 2500, 1700, 0.55, 0.08, 0.05); audio.noise('highpass', 3200, 1800, 0.6, 0.2);
    },
    soundImpact(audio) { audio.tone('triangle', 900, 300, 0.3, 0.16); },
    onCastFx(ev, e) { e.particles.ring(ev.x, ev.y - 20, '#ff5ac8', 340, 0.5); e.particles.burst(ev.x, ev.y - 30, 24, '#ffd0f0', 280, 3.5, 0.45); },
    // AI: 緩急のある跳躍移動。共通の移動処理の代わりに呼ばれる
    move(h, m, e) {
      const { dt, df, target } = m;
      let { sp } = m;
      const dx = m.tx - h.x, dy = m.ty - h.y, dir = Math.sign(dx) || h.facing;
      if (h.hopWait === undefined) { h.hopWait = 0; h.hopDir = dir; h.hopSpeed = 0; h.burst = false; }
      if (h.spWindup > 0 || h.slashWindup > 0 || h.recoverTimer > 0 || h.state === 'WINDUP') {
        h.vx *= Math.pow(0.02, dt); h.vy += 880 * dt; if (Math.abs(dx) > 12) h.facing = dir; return;
      }
      const wall = h.wallAhead(m.level, 18);
      if (sp > 0 && wall && dy < -30) { h.vy = lerp(h.vy, df.climbSp, Math.min(1, 8 * dt)); h.vx = lerp(h.vx, dir * sp, Math.min(1, 6 * dt)); h.facing = dir; h.hopWait = 0; return; }
      if (h.grounded) {
        if (h.hopWait > 0) { h.hopWait -= dt; h.vx *= Math.pow(0.001, dt); h.vy += 880 * dt; if (Math.abs(dx) > 12) h.facing = dir; return; }
        const roll = Math.random(), chase = h.state === 'CHASE';
        if (sp <= 0) { h.vy = -260; h.hopSpeed = 0; h.hopWait = 0.35; }
        else if (dy < -95) { h.vy = df.leapSp * 1.12; h.hopSpeed = dir * sp * 0.9; }
        else if (h.burst) { h.burst = false; h.vy = -300; h.hopSpeed = dir * sp * 1.55; }
        else if (roll < 0.4) { h.vy = -290; h.hopSpeed = dir * sp * 1.25; }
        else if (roll < 0.68) { h.vy = -560; h.hopSpeed = dir * sp * 1.05; h.hopWait = 0.05; }
        else if (roll < 0.82 && chase) { h.vy = -340; h.hopSpeed = -dir * sp * 0.65; h.burst = true; }
        else { h.hopWait = (0.18 + Math.random() * 0.2) * df.windup; h.burst = true; h.vy += 880 * dt; return; }
        h.grounded = false;
        if (h.vy < -500) e.particles.burst(h.x, h.y + h.radius, 8, '#d9d0e8', 130, 3, 0.3);
      }
      h.vx = lerp(h.vx, Math.abs(dx) < 30 ? 0 : h.hopSpeed, Math.min(1, 9 * dt));
      h.vy += 940 * dt;
      h.facing = Math.sign(h.vx) || dir;
    },
    // 人が操作する鬼: 走ると自然に小さく跳ね続ける
    autoHop(h, body, ctrl) {
      if (body.grounded && Math.abs(ctrl.leanX) > 0.2 && !ctrl.jump && !(body.arms && (body.arms.left.gripping || body.arms.right.gripping))) {
        body.vy = -340; body.grounded = false;
      }
    }
  };

  hazards.scream = {
    update(z, dt) { z.t += dt; return z.t >= z.life; },
    draw(c, z) {
      const k = clamp(z.t / z.life, 0, 1);
      for (let n = 0; n < 4; n++) {
        const R = z.r * clamp(k * 1.3 - n * 0.12, 0, 1); if (R <= 0) continue;
        c.globalAlpha = (1 - k) * 0.9; c.strokeStyle = n % 2 ? '#ffffff' : '#ff5ac8'; c.lineWidth = 7 - n;
        c.beginPath();
        for (let i = 0; i <= 48; i++) {
          const g = i / 48 * TAU, rr = R + Math.sin(g * 16 + z.t * 40) * 7;
          const x = z.x + Math.cos(g) * rr, y = z.y + Math.sin(g) * rr;
          if (i) c.lineTo(x, y); else c.moveTo(x, y);
        }
        c.stroke();
      }
    }
  };

  // ---------------------------------------------------------------------------
  // トリ（腐った鶏の怪物）
  // ---------------------------------------------------------------------------
  designs.tori = (c, a) => {
    const { s, t, R, h } = a;
    const biting = h.slashWindup > 0 || h.slashActiveTimer > 0 || h.state === 'WINDUP';
    const charged = h.spWindup > 0 || h.lungeTimer > 0;
    const run = Math.min(1, s.speed / 140), bob = Math.sin(s.walk * 2) * 3 * run;
    const lean = h.lungeTimer > 0 ? 10 : 0, by = -19 + bob;
    const bone = '#e8e0c4', flesh = a.arm, dark = '#2a0c14';
    // 左右で違う脚: 奥は骨だけの棒足、手前は肥大した鉤爪の脚
    for (const i of [1, 0]) {
      const sw = Math.sin(s.walk + i * Math.PI) * 15 * run, lift = Math.max(0, Math.cos(s.walk + i * Math.PI)) * 9 * run;
      const x = (i ? -13 : 9) + sw, y = R - lift;
      const pts = [i ? -10 : 5, by + 18, (i ? -25 : -9) + sw * 0.5, by + 35, x, y - 3];
      if (i) { a.limb(c, pts, [4, 3], bone); a.oval(c, pts[2], pts[3], 4, 4, bone, 0, 2); }
      else {
        a.limb(c, pts, [11, 7], '#d98a2b');
        for (let n = 0; n < 3; n++) a.line(c, [x - 4 + n * 0.5, y - 9 - n * 5, x + 3, y - 10 - n * 5], 1.6, '#6a3a10');
        a.shape(c, [x - 8, y - 9, x - 20, y - 13, x - 9, y - 4], bone, 2);
      }
      for (const d of [-9, 6, 16]) a.limb(c, [x, y - 3, x + d * 0.6, y - 4, x + d, y], [3.5, 2], i ? bone : '#d98a2b');
    }
    // 尾: 羽の抜けた軸だけの尾羽
    for (let i = 0; i < 5; i++) {
      const w = Math.sin(t * 4 + i) * 3, ex = -46 - (i % 2) * 9, ey = by - 34 + i * 10 + w;
      a.line(c, [-20, by + i * 2, -34, by - 14 + i * 6, ex, ey], 4.5, '#000'); a.line(c, [-20, by + i * 2, -34, by - 14 + i * 6, ex, ey], 2, bone);
      if (i % 2 === 0) a.shape(c, [ex, ey, ex + 13, ey - 3, ex + 8, ey + 8], '#5b2a6e', 2);
    }
    // 背中から生えた、叫び続けるヒヨコの頭
    const cx = -20 + Math.sin(t * 3.1) * 3, cy = by - 31 + Math.cos(t * 4.3) * 2, peep = 2 + Math.abs(Math.sin(t * 7)) * 4;
    a.limb(c, [-10, by - 14, -20, by - 20, cx, cy], [8, 6], flesh);
    a.oval(c, cx, cy, 8.5, 8, '#d9c94a', 0, 2.5);
    a.shape(c, [cx - 6, cy - 1, cx - 17, cy - peep * 0.6, cx - 6, cy + 2], '#d9822b', 2);
    a.shape(c, [cx - 6, cy + 2, cx - 15, cy + 2 + peep * 0.7, cx - 4, cy + 6], '#a85a18', 2);
    a.line(c, [cx - 5, cy - 5, cx - 1, cy - 1], 2, '#000'); a.line(c, [cx - 1, cy - 5, cx - 5, cy - 1], 2, '#000');
    // 骨の手のように開く翼
    const wing = i => {
      const flap = Math.sin(t * (charged ? 30 : 4) + i * 2) * (charged ? 12 : 4);
      const sx = i ? -16 : -4, ex = sx - 16, ey = by - 18 + flap * 0.5, wx = sx - 26, wy = by - 4 + flap;
      a.limb(c, [sx, by - 6, ex, ey, wx, wy], [4, 3], i ? '#a39c84' : bone);
      for (let n = 0; n < 3; n++) a.limb(c, [wx, wy, wx - 7 + n * 3, wy + 5 + n * 2, wx - 5 + n * 6, wy + 11 + n], [2.2, 1.4], i ? '#a39c84' : bone);
    };
    wing(1);
    // 胴体: 縫い目だらけの皮と、裂けた腹
    a.oval(c, -3, by, 28, 24, a.body, -0.16);
    a.line(c, [-22, by - 11, -12, by - 1, -16, by + 13], 2.2, dark);
    for (const [x, y] of [[-20, -9], [-15, -5], [-13, 1], [-14, 8]]) a.line(c, [x - 4, by + y + 1, x + 3, by + y - 2], 1.8, dark);
    a.oval(c, 7, by + 3, 16, 15, dark, -0.1, 3);
    // 腹の中で脈打つ卵爆弾（能力を使う時は赤く点滅する）
    const rate = charged ? 22 : 4, hot = Math.sin(t * rate) > (charged ? 0 : 0.6);
    for (const [x, y, rx, ry, p] of [[1, 8, 6, 7.5, 0], [13, 9, 5.5, 7, 2], [8, -3, 5.5, 7, 4]]) {
      const beat = Math.sin(t * rate + p) * 0.8;
      a.oval(c, x, by + y, rx + beat, ry + beat, hot ? '#ff4a2e' : '#f1e6b8', (x - 7) * 0.04, 2);
      a.line(c, [x - rx * 0.6, by + y, x - 1, by + y + 2, x + 1, by + y - 2, x + rx * 0.6, by + y], 1.3, '#7a1220');
    }
    a.lamp(7, by + 4, charged ? 3.4 : 1.8, hot ? '#ff4a2e' : '#ffb020');
    for (let i = 0; i < 4; i++) a.line(c, [-7 + i * 2, by - 10 + i * 8, 5 + i, by - 13 + i * 9, 21 - i, by - 8 + i * 8], 2.6, bone);
    wing(0);
    // 長くよじれた首と頭（かじる時は狙った先まで伸びる）
    let hx = 27 + lean + Math.sin(t * 2.3) * 2, hy = by - 36 + bob * 0.5 + lean * 0.8;
    if (biting) {
      const [tx, ty] = a.hand(0, 52, by - 14);
      const k = h.slashActiveTimer > 0 ? 1 : 0.15, dx = tx - 12, dy = ty - (by - 10), d = Math.hypot(dx, dy) || 1, len = Math.min(d, 62);
      hx = lerp(16, 12 + dx / d * len, k); hy = lerp(by - 46, by - 10 + dy / d * len, k);
    }
    const mx = (12 + hx) / 2 - 12, my = (by - 12 + hy) / 2 - 3;
    a.limb(c, [13, by - 12, mx, my, hx - 3, hy + 3], [10, 8], flesh);
    for (let i = 1; i <= 4; i++) { const k = i / 5; a.oval(c, lerp(lerp(13, mx, k), lerp(mx, hx, k), k) - 4, lerp(lerp(by - 12, my, k), lerp(my, hy, k), k), 2.4, 2.4, bone, 0, 1.6); }
    // ぶら下がる肉垂れ
    for (let i = 0; i < 2; i++) a.oval(c, hx + 1 + i * 7, hy + 13 + Math.sin(t * 5 + i * 2) * 2, 3.5, 8 - i * 2, '#9c1730', 0.25 - i * 0.3, 2);
    a.oval(c, hx, hy, 13, 12, a.body, 0.1);
    // 牙の並ぶ大きく裂けたくちばし
    const open = h.slashActiveTimer > 0 ? 3 + Math.abs(Math.sin(t * 45)) * 12 : 4 + s.mouth * 11;
    const up = -open * 0.55, lo = open * 0.75;
    a.shape(c, [hx + 3, hy - 1, hx + 34, hy + up, hx + 34, hy + 2 + lo, hx + 3, hy + 6], dark, 0);
    a.shape(c, [hx + 6, hy - 8, hx + 26, hy - 6 + up, hx + 38, hy + up + 1, hx + 36, hy + up + 9, hx + 31, hy + up + 3, hx + 5, hy + 1], '#e0a52e', 2.5);
    a.shape(c, [hx + 4, hy + 4, hx + 30, hy + 2 + lo, hx + 33, hy - 2 + lo, hx + 29, hy + 7 + lo, hx + 7, hy + 11], '#a8701c', 2.5);
    for (let i = 0; i < 4; i++) {
      const k = (i + 0.6) / 4.6;
      const ux = lerp(hx + 5, hx + 31, k), uy = lerp(hy + 1, hy + up + 3, k), lx = lerp(hx + 4, hx + 30, k), ly = lerp(hy + 4, hy + 2 + lo, k);
      a.shape(c, [ux - 2.4, uy, ux + 2.4, uy, ux, uy + 5], '#fff6dc', 1);
      a.shape(c, [lx - 2.2, ly, lx + 2.2, ly, lx + 1, ly - 4.5], '#fff6dc', 1);
    }
    // 割れた卵の殻をかぶっている
    a.shape(c, [hx - 14, hy - 4, hx - 13, hy - 17, hx - 4, hy - 24, hx + 7, hy - 22, hx + 12, hy - 12, hx + 7, hy - 14, hx + 4, hy - 8, hx, hy - 14, hx - 5, hy - 7, hx - 9, hy - 12], '#f3ecd2', 2.5);
    a.line(c, [hx - 6, hy - 22, hx - 3, hy - 18, hx - 7, hy - 15], 1.4, '#6a5a3a');
    // 飛び出した大きな目と、垂れ下がった目
    a.oval(c, hx + 4, hy - 5, 7.5, 7.5, '#fbf7dc', 0, 2.2);
    a.line(c, [hx - 2, hy - 8, hx + 2, hy - 5], 0.9, '#c0182e'); a.line(c, [hx + 10, hy - 2, hx + 6, hy - 4], 0.9, '#c0182e');
    const jit = Math.sin(t * 17) * (charged ? 1.5 : 0.5);
    a.lamp(hx + 6 + jit, hy - 5, 1.8);
    const sw = Math.sin(t * 3 + s.walk) * 4;
    a.line(c, [hx - 7, hy - 1, hx - 11 + sw * 0.5, hy + 8, hx - 8 + sw, hy + 15], 2, '#b02a3a');
    a.oval(c, hx - 8 + sw, hy + 18, 4, 4, '#fbf7dc', 0, 1.6); a.oval(c, hx - 7 + sw, hy + 19, 1.5, 1.5, '#7a1220', 0, 0);
    a.head(hx - 1, hy - 9, 13);
  };

  // 突進の段階は残り時間(lungeTimer)から決める（通信で共有される値だけで再現できる）
  const TORI = { total: 1.25, feintAt: 1.0, strikeAt: 0.65 };
  behaviors.tori = {
    prepRadius: () => 46,
    cast(h, p) {
      h.release();
      h.lungeTimer = TORI.total; h.toriStruck = false; h.toriAim = false; h.toriFeinted = false;
      h.dashDir = Math.sign(Math.cos(p.angle)) || h.facing;
      h.vx = h.dashDir * param(h, 'fakeSpeed', 430, 200, 600); h.vy = -90;
      return [];
    },
    tick(h, m) {
      const { runners, fx, auth, spawn } = m, T = h.lungeTimer;
      if (T <= 0) return;
      const E = inEnv();
      let target = null, best = Infinity;
      for (const r of runners) { const d = Math.hypot(r.x - h.x, r.y - h.y); if (d < best) { best = d; target = r; } }
      if (T > TORI.feintAt) {
        // 突っ込むふり。近づきすぎる前に止まる
        h.vx = h.dashDir * (best < 110 ? 0 : param(h, 'fakeSpeed', 430, 200, 600)); h.toriStruck = false;
      } else if (T > TORI.strikeAt) {
        // フェイント: 一瞬後ずさりして、狙い直す
        h.vx = -h.dashDir * 120; h.toriAim = false;
        if (!h.toriFeinted) { h.toriFeinted = true; h.vy = -260; fx({ e: 'jump', x: h.x, y: h.y + h.radius }); }
      } else {
        h.toriFeinted = false;
        if (!h.toriAim) {
          h.toriAim = true;
          const speed = param(h, 'dashSpeed', 720, 400, 900);
          if (target) {
            h.dashDir = Math.sign(target.x - h.x) || h.dashDir;
            h.vy = clamp((target.y - h.y) * 2.2, -520, 260) - 80;
          }
          h.toriSpeed = speed; h.facing = h.dashDir;
          fx({ e: 'impact', k: h.kind, x: h.x, y: h.y, r: 60 });
        }
        if (T <= 0.1) return;
        h.vx = h.dashDir * (h.toriSpeed || 720); h.facing = h.dashDir;
        if (!auth || h.toriStruck) return;
        for (const r of runners) {
          if (r.invuln > 0 || Math.hypot(r.x - h.x, r.y - h.y) >= h.radius + r.radius + 18) continue;
          h.toriStruck = true;
          // 植え付けたら跳ね返って距離を取る（逃げる時間を残す）
          h.lungeTimer = 0.1; h.recoverTimer = 0.6; h.vx = -h.dashDir * 260; h.vy = -260;
          E.hurt(E.ownerOf(h), r, h.power(12), h.dashDir * 340, -260, h.kind);
          const id = E.runnersAlive().find(a => a.body === r);
          if (!id || E.now() < (r.eggUntil || 0)) continue;
          const fuse = param(h, 'fuse', 3, 2, 6);
          r.eggUntil = E.now() + fuse;
          spawn([{ h: 'egg', k: h.kind, tid: id.id, x: Math.round(r.x), y: Math.round(r.y), life: fuse, r: param(h, 'blastRadius', 170, 100, 260), dmg: h.power(param(h, 'blastDamage', 30, 5, 45)) }]);
        }
      }
    },
    soundPrep(audio) { for (let i = 0; i < 3; i++) audio.tone('square', 760 - i * 60, 420, 0.08, 0.11, i * 0.13); },
    soundCast(audio) { audio.tone('sawtooth', 900, 1500, 0.18, 0.16); audio.tone('sawtooth', 1400, 320, 0.4, 0.18, 0.18); audio.noise('bandpass', 1800, 700, 0.3, 0.2, 0, 3); },
    soundImpact(audio) { audio.tone('square', 520, 180, 0.12, 0.14); audio.noise('highpass', 2500, 1200, 0.08, 0.2); }
  };

  hazards.egg = {
    update(z, dt, auth, e) {
      z.t += dt;
      const holder = e.runnersAlive().find(a => a.id === z.tid);
      if (!holder) return true;
      const r = holder.body;
      z.x = r.x; z.y = r.y;
      // 残り時間が減るほど速くなる警告音
      z.snd = (z.snd || 0) - dt;
      if (z.snd <= 0) { z.snd = Math.max(0.12, (z.life - z.t) * 0.22); e.audio.tone('square', 1100, 1100, 0.05, 0.09); }
      if (z.t < z.life) return false;
      e.particles.ring(z.x, z.y, '#ffd34a', z.r, 0.45); e.particles.ring(z.x, z.y, '#ffffff', z.r * 0.6, 0.3);
      e.particles.burst(z.x, z.y, 40, '#ffcf3d', 420, 6, 0.6); e.particles.burst(z.x, z.y, 18, '#f4f1ea', 260, 4, 0.5);
      e.audio.noise('lowpass', 1600, 70, 0.55, 0.45); e.audio.tone('sine', 130, 30, 0.4, 0.4);
      if (auth) for (const a of e.runnersAlive()) {
        const q = a.body, own = a.id === z.tid;
        // 植え付けられた本人は必ず受ける。周りは半径内で、無敵中でなければ受ける
        if (!own && (q.invuln > 0 || Math.hypot(q.x - z.x, q.y - z.y) >= z.r)) continue;
        e.hurt(z.o, q, z.dmg, own ? 0 : (Math.sign(q.x - z.x) || 1) * 460, -430, z.k);
      }
      return true;
    },
    draw(c, z, e) {
      const left = Math.max(0, z.life - z.t), beat = Math.sin(z.t * (8 + (z.life - left) * 9));
      const y = z.y - 6;
      c.globalAlpha = 0.55; c.strokeStyle = '#ffb020'; c.lineWidth = 2.5; c.setLineDash([8, 10]);
      c.beginPath(); c.arc(z.x, z.y, z.r, 0, TAU); c.stroke(); c.setLineDash([]);
      c.globalAlpha = 1;
      c.fillStyle = beat > 0 ? '#ff5a3c' : '#f4ecd0'; c.strokeStyle = '#000'; c.lineWidth = 2.5;
      c.beginPath(); c.ellipse(z.x, y, 9 + beat, 12 + beat, 0, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = '#5a1020'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(z.x - 7, y - 2); c.lineTo(z.x - 2, y + 2); c.lineTo(z.x + 2, y - 3); c.lineTo(z.x + 7, y + 1); c.stroke();
      c.font = '900 20px sans-serif'; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = '#000'; c.fillStyle = '#ffd34a';
      c.strokeText(left.toFixed(1), z.x, z.y - 74); c.fillText(left.toFixed(1), z.x, z.y - 74);
    }
  };

  // ---------------------------------------------------------------------------
  // ハンぺ（腕を封じられた高速・壁登り・隠密の影怪物）
  // ---------------------------------------------------------------------------
  designs.hanpe = (c, a) => {
    const { s, t, R, h } = a;
    const run = Math.min(1, s.speed / 150);
    const stealth = h.stealthTimer > 0 ? 1 : 0;
    const attack = h.slashActiveTimer > 0 || h.slashWindup > 0 || h.state === 'WINDUP';
    const climb = !h.grounded && Math.abs(h.vy) > 60 ? 1 : 0;
    const bob = Math.sin(s.walk * 1.4) * 2 * run;
    const by = -8 + bob + (h.spWindup > 0 ? 4 : 0);
    const steel = '#8d96a8', silver = '#d7dfeb', darkSteel = '#485164';
    const black = '#11131d', violet = '#a96cff';

    // Narrow split armor streamers leave a sharp silhouette while sprinting.
    for (let i = 0; i < 3; i++) {
      const len = 30 + i * 9 + a.spd * 16;
      const wave = Math.sin(t * 7 + i * 1.4) * (3 + run * 5);
      a.shape(c, [-4, by - 20 + i * 4, -len * .52, by - 31 + wave, -len, by - 12 + wave, -len * .45, by - 4 + i * 4], i === 0 ? '#252333' : '#191b27', 1.2);
      a.line(c, [-7, by - 18 + i * 4, -len + 2, by - 12 + wave], i === 0 ? 2 : 1, i === 0 ? violet : darkSteel);
      a.shape(c, [3, by - 17 + i * 4, len * .5, by - 28 - wave, len * .78, by - 9 - wave, len * .35, by - 2 + i * 4], '#1b1d29', 1);
      a.line(c, [6, by - 16 + i * 4, len * .76, by - 9 - wave], 1.2, i === 1 ? violet : darkSteel);
    }

    // Long, narrow legs with exposed dark actuators and beveled greaves.
    for (const i of [1, 0]) {
      const ph = s.walk * 1.1 + i * Math.PI;
      const swing = Math.sin(ph) * 12 * run;
      const lift = Math.max(0, Math.cos(ph)) * 8 * run;
      const side = i ? -1 : 1, footX = side * 8 + swing;
      const footY = R - lift - (climb && i ? 6 : 0), kneeX = footX - side * 4;
      const kneeY = by + 20;
      a.limb(c, [side * 4, by + 7, kneeX, kneeY, footX, footY - 7], [5, 3.8], black);
      a.shape(c, [side * 2, by + 9, side * 8, by + 10, kneeX + side * 5, kneeY - 1, kneeX, kneeY + 3], darkSteel, 1.5);
      a.shape(c, [kneeX - 4, kneeY, kneeX + 5, kneeY - 1, footX + 4, footY - 8, footX - 4, footY - 7], steel, 1.8);
      a.shape(c, [kneeX - 1, kneeY + 1, kneeX + 3, kneeY, footX + 1, footY - 9], silver, 0);
      a.line(c, [kneeX - 3, kneeY + 4, footX + 3, footY - 7], 1.5, violet);
      a.shape(c, [footX - 5, footY - 6, footX + 4, footY - 7, footX + 9, footY - 1, footX + 7, footY + 1, footX - 6, footY + 1], '#555e70', 1.8);
      a.line(c, [footX - 3, footY - 3, footX + 6, footY - 4], 1.2, silver);
    }

    // Stacked waist and narrow torso plates over a visible black mechanical frame.
    a.shape(c, [-7, by - 37, 6, by - 38, 9, by + 11, -8, by + 12], black, 2);
    a.shape(c, [-7, by - 39, 6, by - 40, 9, by - 11, -8, by - 9], steel, 2);
    a.shape(c, [-5, by - 36, 1, by - 38, 3, by - 15, -5, by - 13], silver, 0);
    a.shape(c, [-8, by - 10, 9, by - 12, 8, by - 5, -7, by - 3], darkSteel, 1.8);
    a.line(c, [-6, by - 8, 7, by - 10], 1.5, violet);
    a.shape(c, [-7, by - 4, 7, by - 6, 10, by + 2, 4, by + 5, -9, by + 4], '#303646', 2);
    a.shape(c, [-3, by - 3, 5, by - 4, 7, by + 1, -3, by + 2], '#c0cad8', 0);
    a.oval(c, 1, by - 1, 1.5, 1.5, violet, 0, 0);
    a.line(c, [-5, by + 8, 7, by + 6], 1.5, silver);

    // Asymmetric shoulder guards, articulated arms, and a compact back-mounted sheath.
    a.shape(c, [-8, by - 33, -16, by - 29, -18, by - 21, -12, by - 17, -7, by - 23], '#6b7486', 2);
    a.shape(c, [-11, by - 29, -16, by - 27, -16, by - 23, -10, by - 21], silver, 0);
    a.shape(c, [7, by - 33, 14, by - 30, 16, by - 23, 11, by - 18, 7, by - 23], '#465064', 2);
    a.line(c, [9, by - 30, 14, by - 26, 12, by - 22], 1.5, silver);
    a.limb(c, [11, by - 27, 16, by - 17, 14, by - 7], [5, 3.5], black);
    a.shape(c, [12, by - 26, 17, by - 22, 18, by - 16, 14, by - 13], steel, 1.5);
    a.shape(c, [12, by - 13, 17, by - 12, 16, by - 7, 13, by - 5], '#626b7e', 1.5);
    a.oval(c, 15, by - 8, 2, 2, violet, 0, 0);
    a.shape(c, [-13, by - 19, -17, by - 15, -15, by - 7, -11, by - 10], '#353b4b', 1.5);
    a.line(c, [-14, by - 16, -12, by - 11], 1.2, silver);

    // Long straight energy katana with a metallic spine and violet cutting edge.
    const swordX = attack ? 25 : 22;
    const swordY = by - 12 + (attack ? -5 : Math.sin(t * 2.5));
    c.save();
    c.shadowColor = violet; c.shadowBlur = stealth ? 22 : 10;
    a.line(c, [swordX - 7, swordY + 16, swordX + 24, swordY - 43], 6, '#151722');
    a.line(c, [swordX - 5, swordY + 13, swordX + 25, swordY - 41], 3.5, steel);
    a.line(c, [swordX + 25, swordY - 41, swordX + 30, swordY - 49], 2.2, silver);
    a.line(c, [swordX + 26, swordY - 40, swordX + 31, swordY - 48], 1.4, violet);
    c.restore();
    a.line(c, [swordX - 11, swordY + 20, swordX - 1, swordY + 10], 5, '#202431');
    a.line(c, [swordX - 10, swordY + 19, swordX, swordY + 9], 1.2, silver);
    a.shape(c, [swordX - 4, swordY + 12, swordX + 2, swordY + 8, swordX + 5, swordY + 11, swordX - 1, swordY + 15], '#8992a4', 1);

    // Full angular kabuto helmet, black face recess, and a single luminous visor.
    const hx = 2 + (attack ? 3 : 0);
    const hy = by - 49;
    a.shape(c, [hx - 11, hy + 5, hx - 10, hy - 9, hx - 6, hy - 18, hx + 5, hy - 20, hx + 12, hy - 12, hx + 11, hy + 4, hx + 5, hy + 11, hx - 7, hy + 10], '#303747', 2.5);
    a.shape(c, [hx - 7, hy - 10, hx - 4, hy - 16, hx + 4, hy - 17, hx + 9, hy - 10, hx + 7, hy - 6, hx - 8, hy - 6], silver, 1.5);
    a.shape(c, [hx - 4, hy - 14, hx + 3, hy - 15, hx + 7, hy - 10, hx - 7, hy - 10], '#edf1f8', 0);
    a.shape(c, [hx - 8, hy - 5, hx + 8, hy - 6, hx + 7, hy + 5, hx + 2, hy + 10, hx - 6, hy + 7], '#10131d', 1.5);
    a.shape(c, [hx - 7, hy - 3, hx + 7, hy - 4, hx + 5, hy - 1, hx - 6, hy], violet, 0);
    c.save(); c.shadowColor = violet; c.shadowBlur = 12;
    a.line(c, [hx - 6, hy - 2, hx + 6, hy - 3], 1, '#eadbff');
    a.lamp(hx + 4, hy - 2, 1.5, '#e9d8ff');
    c.restore();
    a.shape(c, [hx - 4, hy + 4, hx + 4, hy + 3, hx + 1, hy + 8, hx - 3, hy + 7], darkSteel, 1);
    a.shape(c, [hx - 12, hy - 9, hx - 17, hy - 14, hx - 15, hy - 5, hx - 10, hy - 2], '#596274', 1.5);
    a.shape(c, [hx + 11, hy - 10, hx + 16, hy - 15, hx + 15, hy - 5, hx + 10, hy - 2], '#596274', 1.5);
    a.line(c, [hx - 15, hy - 11, hx - 12, hy - 7], 1.3, silver);
    a.line(c, [hx + 14, hy - 11, hx + 12, hy - 7], 1.3, silver);
    a.shape(c, [hx - 3, hy - 18, hx, hy - 30, hx + 3, hy - 18, hx + 1, hy - 13], '#717b8e', 1.7);
    a.line(c, [hx, hy - 27, hx + 1, hy - 19], 1.2, silver);

    // Faint violet edge light remains visible as the armor phases into stealth.
    if (stealth) {
      c.save(); c.globalAlpha = .24 + Math.sin(t * 5) * .06;
      c.strokeStyle = '#c4a0ff'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(hx - 14, hy - 12); c.lineTo(hx - 7, hy - 23); c.lineTo(hx + 1, hy - 31); c.lineTo(hx + 13, hy - 14); c.stroke();
      c.restore();
    }
  };

  behaviors.hanpe = {
    prepRadius: () => 55,
    cast(h, p) {
      const dur = param(h, 'duration', 4.5, 2, 7) + (window.Frenzy && window.Frenzy.on() ? 1.2 : 0);
      h.stealthTimer = dur;
      h.footT = 0.06;
      return [];
    },
    tick() {},
    ambient(h, dt, e) {
      const sp = Math.hypot(h.vx, h.vy);
      const lv = window.__grip && window.__grip.World && window.__grip.World.level;
      const wall = lv && h.wallSide ? h.wallSide(lv, 20) : 0;
      const moving = sp > 55 && (h.grounded || wall !== 0);
      if (!moving) { h.footT = 0.04; return; }
      const stealth = h.stealthTimer > 0;
      h.footT = (h.footT || 0) - dt;
      if (h.footT > 0) return;
      h.footT = clamp(0.28 - sp * 0.00022, 0.12, 0.28);

      const f = e.focus();
      const d = f ? Math.hypot(f.x - h.x, f.y - h.y) : 9999;
      if (d < 960) {
        const gain = clamp(1 - d / 960, 0, 1) * (stealth ? 1 : 0.45);
        if (gain > 0.02) {
          if (wall && !h.grounded) {
            e.audio.noise('bandpass', 2200, 900, 0.07, 0.16 * gain, 0, 3);
            e.audio.tone('triangle', 320, 140, 0.05, 0.1 * gain);
          } else {
            e.audio.tone('sine', 145, 52, 0.075, 0.22 * gain);
            e.audio.noise('bandpass', 1100, 380, 0.06, 0.14 * gain, 0, 2);
          }
        }
      }
      if (stealth && (!e.lowFx() || Math.random() < 0.5)) {
        const ry = wall && !h.grounded ? h.y : h.y + h.radius - 2;
        const rx = wall && !h.grounded ? h.x + wall * h.radius : h.x;
        e.particles.ring(rx, ry, 'rgba(155, 124, 255, 0.45)', 24, 0.28);
        e.particles.emit(rx, ry, (Math.random() - 0.5) * 45, -25, '#8e6cff', 2.4, 0.25, 160);
      }
    },
    soundPrep(audio) {
      audio.noise('bandpass', 1400, 320, 0.34, 0.18, 0, 3);
      audio.tone('sine', 340, 120, 0.32, 0.14);
    },
    soundCast(audio) {
      audio.noise('highpass', 1800, 420, 0.35, 0.22);
      audio.tone('triangle', 620, 160, 0.25, 0.16);
    },
    soundImpact(audio) {
      audio.tone('sawtooth', 260, 70, 0.16, 0.18);
    },
    onCastFx(ev, e) {
      e.particles.ring(ev.x, ev.y, '#9b7cff', 95, 0.35);
      e.particles.burst(ev.x, ev.y, 18, '#56478c', 220, 4, 0.4);
    }
  };

  // ---------------------------------------------------------------------------
  // 状態異常の画面表示（自分が受けている時）
  // ---------------------------------------------------------------------------
  let banner = null, veil = null, warble = 0;
  function statusFrame(dt, body, playing) {
    if (!banner) {
      veil = document.createElement('div'); veil.id = 'status-veil'; veil.className = 'hidden';
      banner = document.createElement('div'); banner.id = 'status-banner'; banner.className = 'hidden';
      banner.append(document.createElement('b'), document.createElement('span'));
      const root = document.getElementById('game-wrapper');
      root.append(veil, banner);
    }
    const reversed = playing && body && body.reverse > 0, smoked = playing && body && body.smoked > 0;
    const cls = reversed ? 'reversed' : smoked ? 'smoked' : 'hidden';
    if (veil.className !== cls) { veil.className = cls; banner.className = cls; }
    if (cls === 'hidden') { warble = 0; return; }
    const title = reversed ? '⇄ 操作反転' : '🌫 吸引中';
    const sub = reversed ? `左右が逆！ ${body.reverse.toFixed(1)}s` : '壁や棒をつかむと耐えられる';
    const [b, s] = banner.children;
    if (b.textContent !== title) b.textContent = title;
    if (s.textContent !== sub) s.textContent = sub;
    if (reversed && (warble -= dt) <= 0 && env) { warble = 0.42; env.audio.tone('sine', 620, 300, 0.18, 0.09); env.audio.tone('sine', 330, 640, 0.18, 0.09, 0.2); }
  }

  window.EnemySystem = {
    BUILTIN, behaviors, designs, hazards, validate, statusFrame,
    install(e) { env = e; },
    get env() { return env; }
  };
})();
