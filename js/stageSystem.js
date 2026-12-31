// ステージ管理: data/stages.json の検証・複製と、ステージ選択画面のプレビュー描画。
(() => {
  'use strict';

  let list = [];
  const TAU = Math.PI * 2;

  function validate(data, enemyIds) {
    const errors = [];
    if (!data || !Array.isArray(data.stages) || !data.stages.length) return ['stages.json に "stages" の配列がありません。'];
    data.stages.forEach((s, i) => {
      const where = `stages[${i}]${s && s.name ? ` (${s.name})` : ''}`;
      if (!s || typeof s !== 'object') return errors.push(`${where}: オブジェクトではありません。`);
      for (const k of ['name', 'label', 'title', 'theme', 'bgColor', 'enemy', 'desc']) if (typeof s[k] !== 'string' || !s[k]) errors.push(`${where}: "${k}"（文字列）がありません。`);
      for (const k of ['width', 'height']) if (!Number.isFinite(s[k])) errors.push(`${where}: "${k}"（数値）がありません。`);
      for (const k of ['rects', 'keys', 'checkpoints', 'lights', 'graffiti', 'waypoints', 'features']) if (!Array.isArray(s[k])) errors.push(`${where}: "${k}"（配列）がありません。`);
      for (const k of ['spawn', 'hunterSpawn', 'exitDoor']) if (!s[k] || !Number.isFinite(s[k].x) || !Number.isFinite(s[k].y)) errors.push(`${where}: "${k}" の座標がありません。`);
      if (Array.isArray(s.waypoints) && !s.waypoints.length) errors.push(`${where}: "waypoints" が空です。`);
      if (s.enemy && !enemyIds.includes(s.enemy)) errors.push(`${where}: enemy "${s.enemy}" は enemies.json にありません。`);
    });
    return errors;
  }

  // ゲーム中に鍵の取得状態などが書き換わるので、毎回複製を返す
  const clone = v => JSON.parse(JSON.stringify(v));

  function thumbnail(cv, index) {
    const s = list[index]; if (!s) return;
    const c = cv.getContext('2d'), W = cv.width, H = cv.height;
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, s.accent + '55'); sky.addColorStop(1, s.bgColor);
    c.fillStyle = s.bgColor; c.fillRect(0, 0, W, H);
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    const z = Math.min(W / s.width, H / s.height) * 1.04, ox = (W - s.width * z) / 2, oy = H - s.height * z;
    // 背景の月や煙
    c.fillStyle = s.accent + '30';
    if (s.theme === 'smoke') for (let i = 0; i < 16; i++) { c.beginPath(); c.arc((i * 97) % W, H * 0.25 + (i * 53) % (H * 0.6), 14 + (i % 4) * 7, 0, TAU); c.fill(); }
    else { c.beginPath(); c.arc(W * 0.8, H * 0.26, H * 0.15, 0, TAU); c.fill(); }
    c.save(); c.translate(ox, oy); c.scale(z, z);
    for (const l of s.lights) {
      const g = c.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
      g.addColorStop(0, l.color + '77'); g.addColorStop(1, l.color + '00');
      c.fillStyle = g; c.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    for (const r of s.rects) {
      c.fillStyle = '#05030a'; c.fillRect(r.x, r.y, r.w, r.h);
      c.fillStyle = s.accent; c.fillRect(r.x, r.y, r.w, Math.min(1.6 / z, r.h));
    }
    const e = s.exitDoor; c.fillStyle = '#4ee47a'; c.fillRect(e.x, e.y, e.w, e.h);
    c.fillStyle = '#f5b942'; for (const k of s.keys) { c.beginPath(); c.arc(k.x, k.y, 3.4 / z, 0, TAU); c.fill(); }
    c.restore();
  }

  window.StageSystem = {
    validate,
    init(data) { list = data.stages; },
    get count() { return list.length; },
    get labels() { return list.map(s => s.label); },
    info: i => list[i],
    build: i => clone(list[i]),
    thumbnail
  };
})();
