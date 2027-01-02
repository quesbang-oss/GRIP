/* =========================================================================
 * GRIP: THE HUNT — BGM
 * 画面（タイトル・ロビー・ショップ）と、対戦中の鬼に合わせて曲を切り替える。
 * 曲のファイル名は audio/bgm/<画面名 または 鬼のid>.mp3
 * ========================================================================= */
window.Bgm = (() => {
  'use strict';
  const DIR = 'audio/bgm/';
  const FADE = 0.35;          // 曲の切り替えにかける秒数
  const LEVEL = 0.85;         // 設定の音量に掛ける倍率（効果音が埋もれないように）
  const RESUME = ['title', 'lobby']; // 戻ってきたら続きから流す曲

  let env = null, el = null, gain = null, unlocked = false, current = '', want = '', switchAt = 0;
  const pos = {};

  const install = e => {
    env = e;
    // ブラウザは、最初の操作があるまで音を鳴らせない
    const unlock = () => {
      env.initAudio();
      if (!el) create();
      if (!el) return;
      unlocked = true;
      if (current && el.paused && env.volume() > 0 && !document.hidden) play();
    };
    for (const type of ['pointerdown', 'keydown', 'touchend', 'click']) document.addEventListener(type, unlock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!el) return; if (document.hidden) el.pause(); else if (unlocked && current && env.volume() > 0) play(); });
  };

  function create() {
    const a = env.audio();
    if (!a.ctx || !a.master) return;
    el = new Audio(); el.loop = true; el.preload = 'auto';
    gain = a.ctx.createGain(); gain.gain.value = 0;
    // WebAudio を通すと、iPhone でも音量とフェードが効き、MASTER VOLUME にも従う
    a.ctx.createMediaElementSource(el).connect(gain); gain.connect(a.master);
    el.addEventListener('error', () => console.warn('BGMを読み込めませんでした:', el.src));
  }
  const play = () => { const p = el.play(); if (p) p.catch(() => {}); };
  const ramp = v => gain.gain.setTargetAtTime(v, env.audio().ctx.currentTime, FADE / 4);

  /** 毎フレーム呼ぶ。key は 'title' / 'lobby' / 'shop' / 鬼のid */
  function update(key) {
    if (!el || !unlocked) return;
    const now = performance.now(), vol = env.volume();
    if (key !== want) { want = key; switchAt = current ? now + FADE * 1000 : now; }
    if (want !== current) {
      if (now < switchAt) { ramp(0); return; }
      if (current && RESUME.includes(current)) pos[current] = el.currentTime;
      current = want;
      el.src = DIR + current + '.mp3';
      const from = RESUME.includes(current) ? pos[current] || 0 : 0;
      if (from) el.addEventListener('loadedmetadata', () => { el.currentTime = from; }, { once: true });
      if (vol > 0 && !document.hidden) play();
    }
    if (vol <= 0) { if (!el.paused) el.pause(); return; }
    if (el.paused && !document.hidden && !el.error) play();
    ramp(vol * LEVEL);
  }

  return {
    install, update,
    get playing() { return !!el && !el.paused && !el.error && env.volume() > 0; },
    get track() { return current; },
    get element() { return el; },
    get level() { return gain ? gain.gain.value : 0; }
  };
})();
