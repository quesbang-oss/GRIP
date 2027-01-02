(() => {
  'use strict';

  const APP_VERSION = 'v2.6.1-beta';
  const $ = id => document.getElementById(id);
  const Ext = {};
  const ext = (name, ...args) => { try { return Ext[name] ? Ext[name](...args) : undefined; } catch (e) { console.warn('community', e); } };
  const canvas = $('gameCanvas');
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');

  const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
  };
  const Settings = Object.assign(
    { volume: 0.65, bgmVolume: 0.6, darkness: 0.88, shake: true, showVectors: true, autoFullscreen: true, touchMode: 'auto', quality: 'auto', vibrate: true, hitstop: true, scheme: 'easy', padScale: 1, eyeScale: 1, eyePos: null, showFps: true, assistGrip: false, assistJump: false, aimGuide: true, guide: true, sens: 1, camZoom: 1, padAlpha: 1, fxLevel: 'full' },
    store.get('grip_settings') || {}
  );
  const AI_DIFFS = {
    easy:   { label: 'EASY',   vision: 660,  hear: 430,  wake: 360, patrolSp: 170, investSp: 230, searchSp: 155, chaseSp: 295, climbSp: -280, leapSp: -530, windup: 1.45, recover: 0.62, atkCdMul: 1.45, spCdScale: 2.8,  dmgMul: 0.72, lead: 0.08, searchTime: 3.0, runnerFlee: 230, runnerPhase: 0.03,  runnerJumpProb: 0.008 },
    normal: { label: 'NORMAL', vision: 920,  hear: 650,  wake: 490, patrolSp: 210, investSp: 295, searchSp: 190, chaseSp: 375, climbSp: -340, leapSp: -590, windup: 1.0,  recover: 0.38, atkCdMul: 1.0,  spCdScale: 1.8,  dmgMul: 1.0,  lead: 0.30, searchTime: 4.5, runnerFlee: 340, runnerPhase: 0.04,  runnerJumpProb: 0.015 },
    hard:   { label: 'HARD',   vision: 1120, hear: 850,  wake: 620, patrolSp: 255, investSp: 345, searchSp: 235, chaseSp: 430, climbSp: -395, leapSp: -635, windup: 0.78, recover: 0.26, atkCdMul: 0.85, spCdScale: 1.35, dmgMul: 1.15, lead: 0.45, searchTime: 6.2, runnerFlee: 440, runnerPhase: 0.05,  runnerJumpProb: 0.025 },
    extra:  { label: 'EXTRA',  vision: 1350, hear: 1050, wake: 780, patrolSp: 290, investSp: 390, searchSp: 265, chaseSp: 475, climbSp: -440, leapSp: -670, windup: 0.64, recover: 0.20, atkCdMul: 0.72, spCdScale: 1.05, dmgMul: 1.28, lead: 0.55, searchTime: 8.0, runnerFlee: 520, runnerPhase: 0.058, runnerJumpProb: 0.035 }
  };
  const BOT_PERSONALITIES = [
    { id: 'scout', name: 'ハヤテ', trait: '先行探索', flee: 0.92, jump: 1.15, jumpCooldown: 0.8, keyDanger: 0.35, exitBias: 0.12, armSpeed: 1.25, phase: 0, rescue: false, hunterSpeed: 1.08, hunterWindup: 0.9 },
    { id: 'guardian', name: 'コハク', trait: '仲間思い', flee: 1.08, jump: 0.95, jumpCooldown: 1.05, keyDanger: 0.7, exitBias: 0.05, armSpeed: 0.9, phase: 1, rescue: true, hunterSpeed: 0.94, hunterWindup: 1.12 },
    { id: 'cautious', name: 'ユキ', trait: '慎重派', flee: 1.38, jump: 0.8, jumpCooldown: 1.35, keyDanger: 1.35, exitBias: 0.08, armSpeed: 0.8, phase: 2, rescue: false, hunterSpeed: 0.9, hunterWindup: 1.2 },
    { id: 'daredevil', name: 'レン', trait: '大胆不敵', flee: 0.72, jump: 1.55, jumpCooldown: 0.62, keyDanger: 0.2, exitBias: 0.02, armSpeed: 1.35, phase: 3, rescue: false, hunterSpeed: 1.18, hunterWindup: 0.78 },
    { id: 'trickster', name: 'ミナト', trait: '変幻自在', flee: 1.02, jump: 1.1, jumpCooldown: 0.95, keyDanger: 0.55, exitBias: 0.04, armSpeed: 1.1, phase: 4, rescue: false, hunterSpeed: 1, hunterWindup: 1 }
  ];
  const botPersonality = id => BOT_PERSONALITIES.find(p => p.id === id) || null;
  const botPersonalityAt = index => BOT_PERSONALITIES[index % BOT_PERSONALITIES.length];
  const validDiff = d => !!AI_DIFFS[d];
  const savedDiff = store.get('grip_ai_diff');
  const savedHK = store.get('grip_hunter_kind');
  const GameState = {
    mode: 'TITLE', stageIndex: 0, prevMenu: 'TITLE', soloRole: 'runner', netMode: 'solo',
    soloHunterKind: Number.isInteger(savedHK) && savedHK >= -1 && savedHK < window.GRIP_DATA.enemies.length ? savedHK : -1,
    aiDiff: validDiff(savedDiff) ? savedDiff : 'normal',
    time: 0, toastTimer: 0, scareFlash: 0, glitchTimer: 0, whisperTimer: 3.5, hitstop: 0, slowmo: 0
  };

  // ---------------- viewport / quality ----------------
  let VIEW_W = 1280, VIEW_H = 720, RS = 1, lowFx = false, frameAvg = 16, slowTime = 0;
  function resizeViewport() {
    const w = Math.max(320, canvas.parentElement.clientWidth || window.innerWidth), h = Math.max(240, canvas.parentElement.clientHeight || window.innerHeight);
    const aspect = w / h;
    if (aspect >= 1.05) { VIEW_H = 720; VIEW_W = Math.round(720 * aspect); }
    else { VIEW_W = 780; VIEW_H = Math.round(780 / aspect); }
    lowFx = Settings.quality === 'low' || (Settings.quality === 'auto' && slowTime >= 2);
    RS = lowFx ? 0.7 : 1;
    canvas.width = Math.round(VIEW_W * RS); canvas.height = Math.round(VIEW_H * RS);
    lightCanvas.width = Math.ceil(VIEW_W / 2); lightCanvas.height = Math.ceil(VIEW_H / 2);
  }
  const onResize = () => { resizeViewport(); placeToast(); };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => { setTimeout(onResize, 120); setTimeout(onResize, 500); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
  for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
  resizeViewport();
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  async function enterFullscreen() {
    const el = document.documentElement;
    try {
      if (!isFullscreen()) {
        if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      }
      if (isTouchDevice && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    } catch (_) {}
  }
  async function toggleFullscreen() {
    try {
      if (isFullscreen()) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } else await enterFullscreen();
    } catch (_) {}
  }

  class AudioEngine {
    constructor() {
      this.ctx = null; this.master = null; this.droneOsc1 = null; this.droneOsc2 = null;
      this.droneGain = null; this.droneFilter = null; this.heartbeatTimer = 0; this.initialized = false;
    }
    init() {
      if (this.initialized) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain(); this.master.gain.value = Settings.volume;
      this.master.connect(this.ctx.destination);
      this.droneOsc1 = this.ctx.createOscillator(); this.droneOsc2 = this.ctx.createOscillator();
      this.droneOsc1.type = 'sawtooth'; this.droneOsc2.type = 'sawtooth';
      this.droneOsc1.frequency.value = 41; this.droneOsc2.frequency.value = 43.5;
      this.droneFilter = this.ctx.createBiquadFilter(); this.droneFilter.type = 'lowpass'; this.droneFilter.frequency.value = 95;
      this.droneGain = this.ctx.createGain(); this.droneGain.gain.value = 0.08;
      this.droneOsc1.connect(this.droneFilter); this.droneOsc2.connect(this.droneFilter);
      this.droneFilter.connect(this.droneGain); this.droneGain.connect(this.master);
      this.droneOsc1.start(); this.droneOsc2.start(); this.initialized = true;
    }
    setVolume(v) { if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
    updateAmbience(dt, threatLevel, isPlaying) {
      if (!this.initialized || !this.ctx) return;
      const targetDrone = isPlaying ? (0.07 + threatLevel * 0.18) : 0.03;
      this.droneGain.gain.setTargetAtTime(targetDrone, this.ctx.currentTime, 0.1);
      this.droneFilter.frequency.setTargetAtTime(85 + threatLevel * 310, this.ctx.currentTime, 0.1);
      this.droneOsc2.frequency.setTargetAtTime(43.5 + threatLevel * 4.5, this.ctx.currentTime, 0.15);
      if (isPlaying && threatLevel > 0.16) {
        this.heartbeatTimer -= dt * (0.95 + threatLevel * 2.4);
        if (this.heartbeatTimer <= 0) { this.playHeartbeat(threatLevel); this.heartbeatTimer = 0.85; }
      }
    }
    playFrenzy() {
      this.tone('sine', 90, 28, 0.9, 0.35); // 不協和音は鳴らさず、低い一撃だけ
    }
    playHeartbeat(intensity) {
      if (!this.initialized) return;
      const t = this.ctx.currentTime;
      [0, 0.14].forEach((offset, idx) => {
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(idx === 0 ? 64 : 52, t + offset);
        osc.frequency.exponentialRampToValueAtTime(26, t + offset + 0.13);
        g.gain.setValueAtTime(0.001, t + offset);
        g.gain.linearRampToValueAtTime((idx === 0 ? 0.25 : 0.18) * intensity, t + offset + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.16);
        osc.connect(g); g.connect(this.master); osc.start(t + offset); osc.stop(t + offset + 0.18);
      });
    }
    playWhisperChitter() {
      if (!this.initialized) return;
      const t = this.ctx.currentTime, bs = Math.floor(this.ctx.sampleRate * 0.32);
      const buf = this.ctx.createBuffer(1, bs, this.ctx.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < bs; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / bs) * Math.PI);
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(1100 + Math.random() * 600, t); bp.Q.value = 6;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.11, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      src.connect(bp); bp.connect(g); g.connect(this.master); src.start(t);
    }
    playGrip(isMetal = false) {
      if (!this.initialized) return;
      const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = isMetal ? 'triangle' : 'sine'; osc.frequency.setValueAtTime(isMetal ? 260 : 145, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.07);
      g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + 0.09);
    }
    playRelease() {
      if (!this.initialized) return;
      const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(175, t); osc.frequency.exponentialRampToValueAtTime(280, t + 0.05);
      g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + 0.07);
    }
    playJump() {
      if (!this.initialized) return;
      const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'triangle'; osc.frequency.setValueAtTime(125, t); osc.frequency.exponentialRampToValueAtTime(360, t + 0.12);
      g.gain.setValueAtTime(0.24, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + 0.15);
    }
    playSlash(hit = false) {
      if (!this.initialized) return;
      const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(hit ? 380 : 520, t);
      osc.frequency.exponentialRampToValueAtTime(hit ? 70 : 140, t + 0.16);
      g.gain.setValueAtTime(hit ? 0.34 : 0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + 0.2);
    }
    playHunterScreech() {
      if (!this.initialized) return;
      const t = this.ctx.currentTime, o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), g = this.ctx.createGain();
      o1.type = 'sawtooth'; o2.type = 'square';
      o1.frequency.setValueAtTime(510, t); o1.frequency.linearRampToValueAtTime(860, t + 0.09); o1.frequency.exponentialRampToValueAtTime(160, t + 0.48);
      o2.frequency.setValueAtTime(535, t); o2.frequency.exponentialRampToValueAtTime(145, t + 0.48);
      g.gain.setValueAtTime(0.24, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      o1.connect(g); o2.connect(g); g.connect(this.master); o1.start(t); o2.start(t); o1.stop(t + 0.52); o2.stop(t + 0.52);
    }
    playHeavyThud() {
      if (!this.initialized) return;
      const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(24, t + 0.35);
      g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.4);
    }
    playTelegraph() {
      if (!this.initialized) return;
      const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.linearRampToValueAtTime(480, t + 0.22);
      g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.25);
    }
    playKey() {
      if (!this.initialized) return;
      const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(freq, t + i * 0.06);
        g.gain.setValueAtTime(0.16, t + i * 0.06); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.24);
        osc.connect(g); g.connect(this.master); osc.start(t + i * 0.06); osc.stop(t + i * 0.06 + 0.25);
      });
    }
    playDoorOpen() {
      if (!this.initialized) return;
      const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(85, t); osc.frequency.linearRampToValueAtTime(145, t + 0.35);
      g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + 0.46);
    }
    playCaught() {
      if (!this.initialized) return;
      const t = this.ctx.currentTime, o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), g = this.ctx.createGain();
      o1.type = 'sawtooth'; o2.type = 'square';
      o1.frequency.setValueAtTime(220, t); o1.frequency.exponentialRampToValueAtTime(28, t + 0.72);
      o2.frequency.setValueAtTime(235, t); o2.frequency.exponentialRampToValueAtTime(24, t + 0.72);
      g.gain.setValueAtTime(0.42, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.76);
      o1.connect(g); o2.connect(g); g.connect(this.master); o1.start(t); o2.start(t); o1.stop(t + 0.78); o2.stop(t + 0.78);
    }
  }
  AudioEngine.prototype.playCombo = function (n) {
    if (!this.initialized) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(330 * Math.pow(1.0905, Math.min(n, 14)), t);
    o.frequency.exponentialRampToValueAtTime(660 * Math.pow(1.0905, Math.min(n, 14)), t + 0.08);
    g.gain.setValueAtTime(0.13, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.18);
  };
  AudioEngine.prototype.tone = function (type, f0, f1, dur, vol, at = 0) {
    if (!this.initialized) return;
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  };
  AudioEngine.prototype.noise = function (filter, f0, f1, dur, vol, at = 0, q = 1) {
    if (!this.initialized) return;
    if (!this.noiseBuf) {
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = this.ctx.currentTime + at, src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = this.noiseBuf; f.type = filter; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.02);
  };
  AudioEngine.prototype.skill = function (k, phase) {
    const T = (...a) => this.tone(...a), N = (...a) => this.noise(...a);
    const R = {
      tackle: { prep: () => T('sawtooth', 70, 190, 0.28, 0.14), cast: () => { N('bandpass', 300, 2400, 0.35, 0.3); T('sawtooth', 190, 60, 0.3, 0.18); }, impact: () => { N('lowpass', 900, 80, 0.3, 0.4); T('square', 90, 30, 0.22, 0.2); } },
      stein: { prep: () => { T('square', 55, 95, 0.42, 0.14); N('lowpass', 200, 500, 0.4, 0.12); }, cast: () => { T('sine', 130, 22, 0.55, 0.55); N('lowpass', 1400, 70, 0.6, 0.45); N('highpass', 2500, 900, 0.14, 0.18); }, impact: () => T('sine', 80, 30, 0.2, 0.3) },
      spidey: { prep: () => { for (let i = 0; i < 4; i++) T('square', 1700 - i * 90, 900, 0.035, 0.09, i * 0.06); }, cast: () => { N('highpass', 1800, 6500, 0.18, 0.25); T('triangle', 900, 1900, 0.14, 0.14); }, impact: () => T('triangle', 420, 90, 0.2, 0.22) },
      polly: { prep: () => T('sine', 300, 1200, 0.3, 0.12), cast: () => { T('sine', 1400, 180, 0.35, 0.2); T('sine', 1480, 200, 0.35, 0.14, 0.04); }, impact: () => { N('bandpass', 700, 2600, 0.28, 0.25, 0, 3); } },
      shout: { prep: () => N('bandpass', 250, 900, 0.38, 0.22, 0, 4), cast: () => { T('sawtooth', 190, 72, 0.9, 0.28); T('sawtooth', 197, 66, 0.9, 0.24); N('bandpass', 900, 350, 0.9, 0.3, 0, 2); }, impact: () => T('square', 160, 50, 0.2, 0.2) },
      blink: { prep: () => { T('sine', 900, 60, 0.34, 0.16); }, cast: () => { T('sine', 48, 36, 1.1, 0.4); N('lowpass', 3000, 60, 0.8, 0.2); }, impact: () => { T('triangle', 140, 40, 0.3, 0.3); N('bandpass', 500, 150, 0.25, 0.25); } },
      tracker: { prep: () => { N('bandpass', 1600, 700, 0.12, 0.18, 0, 5); N('bandpass', 1900, 800, 0.12, 0.18, 0.15, 5); }, cast: () => { for (let i = 0; i < 3; i++) { N('highpass', 3500, 900, 0.12, 0.22, i * 0.05); T('triangle', 780 - i * 80, 240, 0.12, 0.1, i * 0.05); } }, impact: () => T('sawtooth', 300, 70, 0.14, 0.2) },
      trapMaster: { prep: () => { for (let i = 0; i < 3; i++) T('square', 240, 200, 0.04, 0.12, i * 0.09); }, cast: () => { for (let i = 0; i < 3; i++) T('triangle', 500 + i * 160, 200, 0.12, 0.18, i * 0.07); }, impact: () => { N('highpass', 3000, 1200, 0.1, 0.35); T('square', 620, 110, 0.18, 0.2); N('lowpass', 1200, 90, 0.3, 0.3); } },
      speedDemon: { prep: () => T('sawtooth', 90, 700, 0.26, 0.15), cast: () => { T('sawtooth', 220, 1300, 0.45, 0.16); N('highpass', 600, 5000, 0.5, 0.2); }, impact: () => { N('bandpass', 2600, 500, 0.14, 0.3); T('square', 260, 60, 0.12, 0.16); } },
      titan: { prep: () => { T('sawtooth', 40, 75, 0.45, 0.2); N('lowpass', 150, 350, 0.45, 0.2); }, cast: () => T('triangle', 80, 260, 0.35, 0.22), impact: () => { T('sine', 90, 18, 0.8, 0.6); T('square', 55, 24, 0.4, 0.2); N('lowpass', 900, 40, 1.0, 0.5); } }
    };
    const custom = EnemySystem.behaviors[k];
    if (custom) {
      const fn = custom[{ prep: 'soundPrep', cast: 'soundCast', impact: 'soundImpact' }[phase]];
      if (fn) fn(this);
      return;
    }
    if (R[k] && R[k][phase]) R[k][phase]();
  };
  AudioEngine.prototype.playShopBuy = function () {
    if (!this.initialized) return;
    this.tone('triangle', 523, 784, 0.11, 0.18, 0);
    this.tone('triangle', 784, 1046, 0.18, 0.2, 0.08);
  };
  AudioEngine.prototype.playShopEquip = function () {
    if (!this.initialized) return;
    this.tone('sine', 440, 660, 0.09, 0.15, 0);
  };
  AudioEngine.prototype.playShopError = function () {
    if (!this.initialized) return;
    this.tone('sawtooth', 180, 110, 0.16, 0.16, 0);
  };
  const audio = new AudioEngine();

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  function closestPointOnRect(px, py, r) { return { x: clamp(px, r.x, r.x + r.w), y: clamp(py, r.y, r.y + r.h) }; }
  function pushOutOfRects(b, rects) {
    const rad = b.radius;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i], cp = closestPointOnRect(b.x, b.y, r);
      const dx = b.x - cp.x, dy = b.y - cp.y, d = Math.hypot(dx, dy);
      if (d < rad && d > 0.0001) { b.x += (dx / d) * (rad - d); b.y += (dy / d) * (rad - d); }
    }
  }
  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0.0001) t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    const cx = x1 + dx * t, cy = y1 + dy * t;
    return { d: Math.hypot(px - cx, py - cy), x: cx, y: cy, t };
  }
  function segmentIntersectsRect(x1, y1, x2, y2, r) {
    let t0 = 0, t1 = 1;
    const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy], q = [x1 - r.x, r.x + r.w - x1, y1 - r.y, r.y + r.h - y1];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-8) { if (q[i] < 0) return false; }
      else {
        const t = q[i] / p[i];
        if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
        else { if (t < t0) return false; if (t < t1) t1 = t; }
      }
    }
    return t0 <= t1;
  }
  function hasLineOfSight(x1, y1, x2, y2, rects) {
    for (let i = 0; i < rects.length; i++) if (segmentIntersectsRect(x1, y1, x2, y2, rects[i])) return false;
    return true;
  }
  function solve2BoneIK(sx, sy, tx, ty, l1, l2, bendDir = 1) {
    let dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy);
    const maxR = l1 + l2 - 0.5, minR = Math.abs(l1 - l2) + 0.5;
    if (d < 0.001) { dx = 1; dy = 0; d = 1; }
    const cd = clamp(d, minR, maxR), angle = Math.atan2(dy, dx);
    const cosA = clamp((l1 * l1 + cd * cd - l2 * l2) / (2 * l1 * cd), -1, 1);
    const shoulderAngle = angle + Math.acos(cosA) * bendDir;
    return { ex: sx + Math.cos(shoulderAngle) * l1, ey: sy + Math.sin(shoulderAngle) * l1, hx: sx + (dx / d) * Math.min(d, maxR), hy: sy + (dy / d) * Math.min(d, maxR) };
  }

  function toUrlB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromUrlB64(str) {
    let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  async function encodeSignal(desc) {
    const rawBytes = new TextEncoder().encode(JSON.stringify({ type: desc.type, sdp: desc.sdp }));
    if (typeof CompressionStream !== 'undefined') {
      try {
        const cs = new CompressionStream('deflate-raw'), writer = cs.writable.getWriter();
        writer.write(rawBytes); writer.close();
        return 'GRIPZ:' + toUrlB64(new Uint8Array(await new Response(cs.readable).arrayBuffer()));
      } catch (_) {}
    }
    return 'GRIP1:' + toUrlB64(rawBytes);
  }
  async function decodeSignal(raw) {
    let text = (raw || '').trim();
    if (!text) throw new Error('Code is empty.');
    if (text.startsWith('{')) { const obj = JSON.parse(text); if (obj && obj.type && obj.sdp) return obj; }
    const isCompressed = text.includes('GRIPZ:');
    const zIdx = text.indexOf('GRIPZ:'), pIdx = text.indexOf('GRIP1:');
    if (zIdx !== -1) text = text.slice(zIdx + 6); else if (pIdx !== -1) text = text.slice(pIdx + 6);
    text = text.replace(/[\s\u200B-\u200D\uFEFF]/g, '');
    const bytes = fromUrlB64(text);
    let jsonBytes = bytes;
    if (isCompressed) {
      if (typeof DecompressionStream === 'undefined') throw new Error('Browser cannot decompress GRIPZ code.');
      const ds = new DecompressionStream('deflate-raw'), writer = ds.writable.getWriter();
      writer.write(bytes); writer.close();
      jsonBytes = new Uint8Array(await new Response(ds.readable).arrayBuffer());
    }
    const obj = JSON.parse(new TextDecoder().decode(jsonBytes));
    if (!obj || !obj.type || !obj.sdp) throw new Error('Invalid signal format.');
    return obj;
  }

  class MqttLite {
    constructor() {
      this.ws = null; this.rxBuf = new Uint8Array(0); this.packetId = 1;
      this.pingTimer = null; this.connected = false; this.closed = false;
      this.onMessage = null; this.onClose = null;
      this.encoder = new TextEncoder(); this.decoder = new TextDecoder();
    }
    encodeVarInt(len) {
      const out = [];
      do { let b = len % 128; len = Math.floor(len / 128); if (len > 0) b |= 0x80; out.push(b); } while (len > 0);
      return out;
    }
    encodeStr(str) { const bytes = this.encoder.encode(str); return [(bytes.length >> 8) & 0xff, bytes.length & 0xff, ...bytes]; }
    connect(urls) {
      this.closed = false;
      return new Promise(async (resolve, reject) => {
        for (const url of urls) {
          if (this.closed) return reject(new Error('Cancelled'));
          try { await this.trySingleBroker(url); return resolve(url); } catch (_) { this.cleanupSocket(); }
        }
        reject(new Error('Could not reach signaling broker.'));
      });
    }
    trySingleBroker(url) {
      return new Promise((resolve, reject) => {
        let settled = false;
        const clientId = 'gh_' + Math.random().toString(36).slice(2, 11);
        const ws = new WebSocket(url, 'mqtt');
        ws.binaryType = 'arraybuffer'; this.ws = ws; this.rxBuf = new Uint8Array(0);
        const timeout = setTimeout(() => { if (!settled) { settled = true; try { ws.close(); } catch (_) {} reject(new Error('Timeout')); } }, 3500);
        ws.onopen = () => {
          const varHdr = [0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02, 0x00, 0x3c];
          const payload = this.encodeStr(clientId);
          ws.send(new Uint8Array([0x10, ...this.encodeVarInt(varHdr.length + payload.length), ...varHdr, ...payload]));
        };
        ws.onmessage = ev => {
          const chunk = new Uint8Array(ev.data);
          const merged = new Uint8Array(this.rxBuf.length + chunk.length);
          merged.set(this.rxBuf); merged.set(chunk, this.rxBuf.length); this.rxBuf = merged;
          while (this.rxBuf.length >= 2) {
            let mul = 1, val = 0, idx = 1, completeHdr = false;
            while (idx < this.rxBuf.length) {
              const enc = this.rxBuf[idx++]; val += (enc & 127) * mul;
              if ((enc & 128) === 0) { completeHdr = true; break; }
              mul *= 128;
            }
            if (!completeHdr || this.rxBuf.length < idx + val) break;
            const packet = this.rxBuf.slice(0, idx + val); this.rxBuf = this.rxBuf.slice(idx + val);
            const pType = packet[0] & 0xf0;
            if (pType === 0x20) {
              clearTimeout(timeout);
              if (!settled) {
                settled = true;
                if (packet[3] === 0) {
                  this.connected = true;
                  this.pingTimer = setInterval(() => { if (this.ws && this.ws.readyState === 1) this.ws.send(new Uint8Array([0xc0, 0x00])); }, 25000);
                  resolve();
                } else reject(new Error('CONNACK error'));
              }
            } else if (pType === 0x30) {
              let p = idx; const topicLen = (packet[p] << 8) | packet[p + 1]; p += 2;
              const topic = this.decoder.decode(packet.slice(p, p + topicLen)); p += topicLen;
              if (((packet[0] & 0x06) >> 1) > 0) p += 2;
              if (this.onMessage) this.onMessage(topic, this.decoder.decode(packet.slice(p)));
            }
          }
        };
        ws.onerror = () => { clearTimeout(timeout); if (!settled) { settled = true; reject(new Error('WebSocket error')); } };
        ws.onclose = () => {
          clearTimeout(timeout);
          if (!settled) { settled = true; reject(new Error('Closed')); }
          else if (this.connected) {
            this.connected = false;
            if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
            if (this.onClose && !this.closed) this.onClose();
          }
        };
      });
    }
    subscribe(topic) {
      if (!this.ws || this.ws.readyState !== 1) return;
      const pid = this.packetId++, varHdr= [(pid >> 8) & 0xff, pid & 0xff], payload = [...this.encodeStr(topic), 0x00];
      this.ws.send(new Uint8Array([0x82, ...this.encodeVarInt(varHdr.length + payload.length), ...varHdr, ...payload]));
    }
    publish(topic, obj) {
      if (!this.ws || this.ws.readyState !== 1) return;
      const varHdr = this.encodeStr(topic), payload = this.encoder.encode(typeof obj === 'string' ? obj : JSON.stringify(obj));
      this.ws.send(new Uint8Array([0x30, ...this.encodeVarInt(varHdr.length + payload.length), ...varHdr, ...payload]));
    }
    cleanupSocket() { this.connected = false; if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; } if (this.ws) { try { this.ws.close(); } catch (_) {} this.ws = null; } }
    close() { this.closed = true; this.cleanupSocket(); }
  }

  // =========================================================================
  // STAGES
  // =========================================================================
  const STAGE_LABELS = StageSystem.labels;

  // =========================================================================
  // PROFILE / SKINS / SHOP ACCESSORY RENDERER
  // =========================================================================
  const ACCESSORIES = [['none', 'なし'], ['cap', 'キャップ'], ['cat', 'ネコ耳'], ['horns', 'ツノ'], ['sprout', 'ふたば'], ['antenna', 'しょっかく'], ['halo', '天使の輪'], ['ribbon', 'リボン'], ['tophat', 'シルクハット'], ['phones', 'ヘッドホン'], ['crown', '王冠']];
  const TRAILS = [['none', 'なし'], ['ember', '火の粉'], ['ghost', '残像'], ['spark', '電撃'], ['bubble', 'あわ']];
  const PALETTE = {
    body: ['#c9b3e6', '#7ccf4a', '#f2a7b8', '#9fd8c4', '#ffd98a', '#1d1826', '#3a1620', '#132c4a', '#14391f', '#4a2a10', '#4a1747', '#5b5b66', '#d8d2e0'],
    arm: ['#a893c9', '#5aa834', '#c97f93', '#6fae9b', '#d1a95a', '#221c2e', '#7a1f30', '#1f4f86', '#24683a', '#8a5316', '#7a2a76', '#80808c', '#e8e2ee'],
    eye: ['#ffdf78', '#ff2a40', '#ff9922', '#4ee47a', '#45c8ff', '#d838ff', '#ffffff', '#ff7ac0'],
    acc: ['#c9182b', '#f5b942', '#4ee47a', '#45c8ff', '#d838ff', '#ff7ac0', '#ffffff', '#15111c']
  };
  const MOUTHS = [['grin', 'にんまり'], ['bean', 'まめ型'], ['cat', 'ねこ口'], ['round', 'ぽかん'], ['zig', 'ギザ口']];
  const TEETH = [['uneven', 'ふぞろい'], ['square', '四角'], ['fang', 'キバ'], ['needle', '針'], ['gap', 'すきっ歯'], ['one', '一本']];
  const PATTERNS = [['none', 'なし'], ['spots', 'ぶち'], ['stripes', 'しま'], ['stitches', 'ぬい目'], ['swirl', 'うず'], ['stars', '星']];
  const EXPRS = [['calm', 'おだやか'], ['chatter', 'カチカチ'], ['tongue', 'ぺろり'], ['hum', 'はなうた']];
  const VARIANTS = [['none', 'ふつう'], ['jelly', '★ゼリー'], ['galaxy', '★星空'], ['gold', '★黄金'], ['aurora', '★オーロラ']];
  const EXTRA_OPTS = { mouth: MOUTHS, teeth: TEETH, pattern: PATTERNS, expr: EXPRS, variant: VARIANTS };
  const DEFAULT_SKIN = {
    runner: { body: '#c9b3e6', arm: '#a893c9', eye: '#ff7ac0', accColor: '#c9182b', acc: 'none', shopAcc: null, trail: 'none', mouth: 'grin', teeth: 'uneven', pattern: 'none', expr: 'calm', variant: 'none', tribe: 'arm' },
    hunter: { body: '#140a1a', arm: '#241225', eye: '#ff9922', accColor: '#c9182b', acc: 'none', shopAcc: null, trail: 'none' }
  };
  const isColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const validShopAccId = id => typeof id === 'string' && /^acc_[a-z0-9_]{1,24}$/.test(id);
  function cleanSkin(kind, s) {
    const d = DEFAULT_SKIN[kind], o = Object.assign({}, d);
    if (s && typeof s === 'object') {
      for (const k of ['body', 'arm', 'eye', 'accColor']) if (isColor(s[k])) o[k] = s[k];
      if (ACCESSORIES.some(a => a[0] === s.acc)) o.acc = s.acc;
      if (validShopAccId(s.shopAcc)) o.shopAcc = s.shopAcc;
      if (TRAILS.some(a => a[0] === s.trail)) o.trail = s.trail;
      if (kind === 'runner') for (const k in EXTRA_OPTS) if (EXTRA_OPTS[k].some(a => a[0] === s[k])) o[k] = s[k];
      if (kind === 'runner' && RunnerTypes.TYPES[s.tribe]) o.tribe = s.tribe;
    }
    return o;
  }
  const cleanName = n => String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 10);
  const cleanSkins = s => ({ runner: cleanSkin('runner', s && s.runner), hunter: cleanSkin('hunter', s && s.hunter) });
  const saved = store.get('grip_profile') || {};
  const Profile = { name: cleanName(saved.name) || 'P' + Math.floor(100 + Math.random() * 900), skins: cleanSkins(saved.skins) };
  const saveProfile = () => store.set('grip_profile', Profile);

  function drawAccessory(c, kind, color, x, y, r, facing) {
    if (kind === 'none') return;
    c.save(); c.translate(x, y); c.scale(r / 12, r / 12);
    c.fillStyle = color; c.strokeStyle = '#000'; c.lineWidth = 2; c.lineJoin = 'round';
    const poly = pts => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fill(); c.stroke(); };
    if (kind === 'cap') { c.beginPath(); c.arc(0, -4, 11, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); c.fillRect(facing > 0 ? 4 : -18, -6, 14, 4); c.strokeRect(facing > 0 ? 4 : -18, -6, 14, 4); }
    else if (kind === 'cat') { poly([-11, -5, -10, -21, -1, -11]); poly([11, -5, 10, -21, 1, -11]); }
    else if (kind === 'horns') { poly([-8, -8, -17, -23, -2, -12]); poly([8, -8, 17, -23, 2, -12]); }
    else if (kind === 'sprout') { c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -10); c.lineTo(0, -19); c.stroke(); poly([0, -18, -11, -24, -8, -16]); poly([0, -19, 10, -27, 9, -17]); }
    else if (kind === 'antenna') { for (const i of [-1, 1]) { c.beginPath(); c.moveTo(i * 5, -10); c.quadraticCurveTo(i * 6, -22, i * 13, -23); c.stroke(); c.beginPath(); c.arc(i * 13, -23, 3.4, 0, Math.PI * 2); c.fill(); c.stroke(); } }
    else if (kind === 'halo') { c.lineWidth = 3.5; c.strokeStyle = color; c.beginPath(); c.ellipse(0, -19, 11, 4, 0, 0, Math.PI * 2); c.stroke(); }
    else if (kind === 'ribbon') { poly([0, -12, -13, -20, -12, -7]); poly([0, -12, 13, -20, 12, -7]); c.beginPath(); c.arc(0, -12, 3.5, 0, Math.PI * 2); c.fill(); c.stroke(); }
    else if (kind === 'tophat') { poly([-8, -10, -7, -27, 7, -27, 8, -10]); poly([-14, -10, 14, -10, 14, -7, -14, -7]); }
    else if (kind === 'phones') { c.lineWidth = 4; c.strokeStyle = color; c.beginPath(); c.arc(0, 0, 14, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); c.lineWidth = 2; c.strokeStyle = '#000'; for (const sx of [-16, 9]) { c.fillRect(sx, -5, 7, 11); c.strokeRect(sx, -5, 7, 11); } }
    else if (kind === 'crown') poly([-10, -9, -12, -23, -5, -15, 0, -25, 5, -15, 12, -23, 10, -9]);
    c.restore();
  }

  // ショップアクセサリー（全30種）専用レンダラー（見た目専用・能力影響なし）
  function drawShopAccessory(c, accId, x, y, r, facing, t = 0) {
    if (!accId || !window.ShopSystem) return;
    const acc = window.ShopSystem.getAccessory(accId);
    if (!acc || !acc.visual) return;
    const v = acc.visual, type = v.type, p = v.primary || '#fff', s = v.secondary || '#f5b942';
    const TAU = Math.PI * 2;
    c.save();
    c.translate(x, y);
    c.scale(r / 14, r / 14);
    c.lineJoin = 'round'; c.lineCap = 'round';
    const poly = (pts, fill = p, lw = 2, stroke = '#000') => {
      c.beginPath(); c.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.closePath();
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (lw) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
    };
    const f = facing < 0 ? -1 : 1;

    switch (type) {
      case 'fedora': {
        poly([-20, -4, 20, -4, 18, -8, -18, -8], p);
        poly([-12, -8, -10, -24, 0, -21, 10, -24, 12, -8], p);
        poly([-11, -8, 11, -8, 10.5, -12, -10.5, -12], s, 1.5);
        break;
      }
      case 'hardhat': {
        c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 2.2;
        c.beginPath(); c.arc(0, -6, 15, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
        poly([-17, -6, 17, -6, 18, -2, -18, -2], p);
        c.fillStyle = s; c.beginPath(); c.arc(f * 10, -13, 4.5, 0, TAU); c.fill(); c.stroke();
        break;
      }
      case 'viking': {
        c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 2.2;
        c.beginPath(); c.arc(0, -6, 15, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
        for (const i of [-1, 1]) {
          c.beginPath(); c.moveTo(i * 11, -13); c.quadraticCurveTo(i * 25, -16, i * 21, -30);
          c.quadraticCurveTo(i * 16, -21, i * 9, -18); c.closePath();
          c.fillStyle = s; c.fill(); c.stroke();
        }
        break;
      }
      case 'witch_hat': {
        poly([-23, -5, 23, -5, 16, -9, -16, -9], p);
        poly([-13, -8, 3 * f, -35, 13, -8], p);
        poly([-12, -8, 12, -8, 10, -13, -10, -13], s, 1.5);
        break;
      }
      case 'cyber_helm': {
        c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 2.2;
        c.beginPath(); c.arc(0, -5, 16, Math.PI * 0.95, Math.PI * 0.05); c.closePath(); c.fill(); c.stroke();
        c.strokeStyle = s; c.lineWidth = 3.2; c.shadowColor = s; c.shadowBlur = 8;
        c.beginPath(); c.moveTo(-12, -10); c.lineTo(14 * f, -10); c.stroke();
        c.shadowBlur = 0;
        break;
      }
      case 'king_crown': {
        poly([-14, -5, -16, -24, -7, -14, 0, -28, 7, -14, 16, -24, 14, -5], p);
        c.fillStyle = s; c.strokeStyle = '#000'; c.lineWidth = 1.5;
        c.beginPath(); c.arc(0, -11, 3.2, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#4ee47a';
        for (const gx of [-8, 8]) { c.beginPath(); c.arc(gx, -10, 2.2, 0, TAU); c.fill(); c.stroke(); }
        break;
      }
      case 'shades': {
        c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 2;
        for (const sx of [-11, 2]) { c.fillRect(sx, -4, 10, 7); c.strokeRect(sx, -4, 10, 7); }
        c.fillRect(-2, -3, 5, 2.5);
        c.strokeStyle = s; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(-9, 1); c.lineTo(-4, -3); c.moveTo(4, 1); c.lineTo(9, -3); c.stroke();
        break;
      }
      case 'pixel_shades': {
        c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 1.5;
        c.fillRect(-14, -4, 28, 3);
        c.fillRect(-12, -1, 9, 4); c.fillRect(3, -1, 9, 4);
        c.fillRect(-10, 3, 5, 2); c.fillRect(5, 3, 5, 2);
        c.fillStyle = s; c.fillRect(-9, -2, 2, 2); c.fillRect(6, -2, 2, 2);
        break;
      }
      case 'heart_glasses': {
        const heart = (hx, hy) => {
          c.beginPath(); c.moveTo(hx, hy + 5);
          c.bezierCurveTo(hx - 8, hy, hx - 7, hy - 7, hx, hy - 3);
          c.bezierCurveTo(hx + 7, hy - 7, hx + 8, hy, hx, hy + 5);
          c.fillStyle = p; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 1.8; c.stroke();
        };
        c.strokeStyle = p; c.lineWidth = 2; c.beginPath(); c.moveTo(-5, -1); c.lineTo(5, -1); c.stroke();
        heart(-7, 0); heart(7, 0);
        break;
      }
      case 'cyber_visor': {
        c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 2;
        c.fillRect(-14, -5, 28, 9); c.strokeRect(-14, -5, 28, 9);
        c.fillStyle = s; c.shadowColor = s; c.shadowBlur = 10;
        const scan = Math.sin(t * 5) * 7;
        c.fillRect(-11, -2.5, 22, 4);
        c.fillStyle = '#fff'; c.fillRect(scan - 2, -3, 4, 5);
        c.shadowBlur = 0;
        break;
      }
      case 'star_glasses': {
        const star = (sx, sy) => {
          c.beginPath();
          for (let i = 0; i < 10; i++) {
            const ang = i * Math.PI / 5 - Math.PI / 2, rad = i % 2 ? 4 : 9.5;
            c[i ? 'lineTo' : 'moveTo'](sx + Math.cos(ang) * rad, sy + Math.sin(ang) * rad);
          }
          c.closePath(); c.fillStyle = p; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 1.8; c.stroke();
        };
        star(-8, 0); star(8, 0);
        break;
      }
      case 'surgical_mask': {
        c.strokeStyle = s; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(-14, 0); c.lineTo(14, 0); c.stroke();
        poly([-11, -4, 11, -4, 10, 9, 0, 12, -10, 9], p);
        c.strokeStyle = s; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(-7, 2); c.lineTo(7, 2); c.moveTo(-6, 6); c.lineTo(6, 6); c.stroke();
        break;
      }
      case 'fox_mask': {
        poly([-13, -6, -12, -19, -4, -10, 4, -10, 12, -19, 13, -6, 0, 11], p);
        c.strokeStyle = s; c.lineWidth = 2;
        c.beginPath(); c.moveTo(-8, -4); c.lineTo(-3, -2); c.moveTo(8, -4); c.lineTo(3, -2);
        c.moveTo(-5, 4); c.lineTo(-2, 7); c.moveTo(5, 4); c.lineTo(2, 7); c.stroke();
        break;
      }
      case 'gas_mask': {
        poly([-12, -8, 12, -8, 11, 10, -11, 10], p);
        for (const lx of [-6, 6]) {
          c.fillStyle = s; c.strokeStyle = '#000'; c.lineWidth = 2;
          c.beginPath(); c.arc(lx, -1, 4.2, 0, TAU); c.fill(); c.stroke();
        }
        c.fillStyle = '#202422'; c.beginPath(); c.arc(0, 8, 5.5, 0, TAU); c.fill(); c.stroke();
        break;
      }
      case 'neon_jester_mask': {
        poly([-13, -10, 0, -16, 13, -10, 11, 10, 0, 13, -11, 10], p);
        c.strokeStyle = s; c.lineWidth = 2.2; c.shadowColor = s; c.shadowBlur = 8;
        c.beginPath(); c.arc(0, 2, 7, 0.2, Math.PI - 0.2); c.stroke();
        c.beginPath(); c.moveTo(-7, -4); c.lineTo(-4, -7); c.lineTo(-1, -4); c.moveTo(1, -4); c.lineTo(4, -7); c.lineTo(7, -4); c.stroke();
        c.shadowBlur = 0;
        break;
      }
      case 'bunny_ears': {
        for (const i of [-1, 1]) {
          c.save(); c.translate(i * 7, -8); c.rotate(i * 0.16 + Math.sin(t * 4 + i) * 0.06);
          c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 2.2;
          c.beginPath(); c.ellipse(0, -12, 4.8, 14, 0, 0, TAU); c.fill(); c.stroke();
          c.fillStyle = s; c.beginPath(); c.ellipse(0, -12, 2.3, 9, 0, 0, TAU); c.fill();
          c.restore();
        }
        break;
      }
      case 'devil_horns': {
        for (const i of [-1, 1]) {
          c.beginPath(); c.moveTo(i * 6, -4); c.quadraticCurveTo(i * 18, -10, i * 16, -24);
          c.quadraticCurveTo(i * 11, -15, i * 11, -4); c.closePath();
          c.fillStyle = p; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 2; c.stroke();
        }
        break;
      }
      case 'antlers': {
        c.strokeStyle = '#000'; c.lineWidth = 5.5;
        for (const pass of [0, 1]) {
          c.strokeStyle = pass ? p : '#000'; c.lineWidth = pass ? 3 : 6;
          for (const i of [-1, 1]) {
            c.beginPath(); c.moveTo(i * 6, -5); c.lineTo(i * 14, -21); c.lineTo(i * 21, -28);
            c.moveTo(i * 11, -14); c.lineTo(i * 6, -24);
            c.moveTo(i * 15, -21); c.lineTo(i * 23, -18); c.stroke();
          }
        }
        break;
      }
      case 'cyber_cat_ears': {
        for (const i of [-1, 1]) {
          poly([i * 4, -5, i * 15, -24, i * 16, -3], p);
          poly([i * 7, -7, i * 13, -18, i * 14, -6], s, 1, s);
        }
        break;
      }
      case 'backpack': {
        const bx = -f * 14;
        poly([bx - 9, -11, bx + 9, -11, bx + 10, 12, bx - 10, 12], p);
        c.fillStyle = s; c.strokeStyle = '#000'; c.lineWidth = 1.8;
        c.fillRect(bx - 7, 1, 14, 7); c.strokeRect(bx - 7, 1, 14, 7);
        break;
      }
      case 'bat_wings': {
        const flap = Math.sin(t * 7) * 4;
        for (const i of [-1, 1]) {
          poly([i * 5, -4, i * 32, -18 + flap, i * 28, 8 + flap * 0.5, i * 19, 3, i * 14, 10, i * 6, 4], p);
          c.strokeStyle = s; c.lineWidth = 1.5;
          c.beginPath(); c.moveTo(i * 5, -4); c.lineTo(i * 30, -16 + flap); c.stroke();
        }
        break;
      }
      case 'demon_wings': {
        const flap = Math.sin(t * 6) * 3.5;
        for (const i of [-1, 1]) poly([i * 6, -4, i * 34, -22 + flap, i * 25, 10, i * 14, 5, i * 6, 4], p);
        c.strokeStyle = '#000'; c.lineWidth = 4; c.beginPath(); c.moveTo(-f * 6, 8); c.quadraticCurveTo(-f * 26, 18, -f * 30, 3); c.stroke();
        c.strokeStyle = s; c.lineWidth = 2; c.stroke();
        poly([-f * 30, 3, -f * 36, -3, -f * 27, -2], s, 1.5);
        break;
      }
      case 'jetpack': {
        const bx = -f * 13;
        for (const ox of [-5, 5]) {
          c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 2;
          c.fillRect(bx + ox - 4, -12, 8, 22); c.strokeRect(bx + ox - 4, -12, 8, 22);
          const fl = 8 + Math.sin(t * 28 + ox) * 4;
          poly([bx + ox - 3, 10, bx + ox + 3, 10, bx + ox, 10 + fl], s, 0);
        }
        break;
      }
      case 'angel_wings': {
        const flap = Math.sin(t * 4) * 3;
        for (const i of [-1, 1]) {
          c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(i * 6, -2);
          c.quadraticCurveTo(i * 38, -26 + flap, i * 38, -4 + flap);
          c.quadraticCurveTo(i * 30, 12, i * 16, 10);
          c.closePath(); c.fill(); c.stroke();
          c.strokeStyle = s; c.lineWidth = 1.6;
          c.beginPath(); c.moveTo(i * 12, -2); c.lineTo(i * 28, -9 + flap); c.stroke();
        }
        break;
      }
      case 'lightbulb': {
        const bob = Math.sin(t * 5) * 2.5;
        c.save(); c.translate(0, -14 + bob);
        c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 2;
        c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#9aa0ad'; c.fillRect(-3.5, 6, 7, 4); c.strokeRect(-3.5, 6, 7, 4);
        c.strokeStyle = s; c.lineWidth = 2;
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI + (i / 4) * Math.PI;
          c.beginPath(); c.moveTo(Math.cos(a) * 11, Math.sin(a) * 11); c.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); c.stroke();
        }
        c.restore();
        break;
      }
      case 'anger_mark': {
        const pulse = 1 + Math.sin(t * 10) * 0.14;
        c.save(); c.translate(10 * f, -10); c.scale(pulse, pulse);
        c.strokeStyle = '#000'; c.lineWidth = 5;
        for (const pass of [0, 1]) {
          c.strokeStyle = pass ? p : '#000'; c.lineWidth = pass ? 2.6 : 5;
          for (let i = 0; i < 4; i++) {
            c.save(); c.rotate(i * Math.PI / 2);
            c.beginPath(); c.moveTo(3, -7); c.quadraticCurveTo(3, -3, 7, -3); c.stroke();
            c.restore();
          }
        }
        c.restore();
        break;
      }
      case 'neon_halo': {
        c.save(); c.translate(0, -12 + Math.sin(t * 3.5) * 2);
        c.shadowColor = p; c.shadowBlur = 9;
        c.strokeStyle = p; c.lineWidth = 3;
        c.beginPath(); c.ellipse(0, 0, 15, 5, Math.sin(t * 2) * 0.15, 0, TAU); c.stroke();
        c.strokeStyle = s; c.lineWidth = 1.8;
        c.beginPath(); c.ellipse(0, -3, 10, 3.2, -Math.sin(t * 2) * 0.2, 0, TAU); c.stroke();
        c.shadowBlur = 0; c.restore();
        break;
      }
      case 'spirit_flames': {
        for (let i = 0; i < 3; i++) {
          const ang = t * 2.4 + (i * TAU) / 3, fx = Math.cos(ang) * 16, fy = -10 + Math.sin(ang) * 5;
          c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 1.5;
          c.beginPath(); c.arc(fx, fy, 4.2, 0, TAU); c.fill(); c.stroke();
          poly([fx - 3, fy - 1, fx + 3, fy - 1, fx, fy - 10], s, 0);
        }
        break;
      }
      case 'mini_ghost': {
        const gx = -18 * f, gy = -10 + Math.sin(t * 4.5) * 4;
        c.fillStyle = p; c.strokeStyle = '#000'; c.lineWidth = 2;
        c.beginPath(); c.arc(gx, gy - 2, 7.5, Math.PI, 0);
        c.lineTo(gx + 7.5, gy + 8); c.lineTo(gx + 3, gy + 5); c.lineTo(gx, gy + 9); c.lineTo(gx - 3, gy + 5); c.lineTo(gx - 7.5, gy + 8);
        c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#000'; c.fillRect(gx - 3, gy - 3, 2, 2.5); c.fillRect(gx + 1.5, gy - 3, 2, 2.5);
        break;
      }
      case 'galaxy_orbit': {
        c.save(); c.translate(0, -14);
        c.strokeStyle = s; c.lineWidth = 1.8;
        c.beginPath(); c.ellipse(0, 0, 17, 5.5, 0.1, 0, TAU); c.stroke();
        for (let i = 0; i < 4; i++) {
          const ang = t * 2.2 + i * (TAU / 4), sx = Math.cos(ang) * 17, sy = Math.sin(ang) * 5.5;
          c.fillStyle = i % 2 ? '#fff' : p;
          c.beginPath(); c.arc(sx, sy, i % 2 ? 2.2 : 3.2, 0, TAU); c.fill();
        }
        c.restore();
        break;
      }
    }
    c.restore();
  }

  // =========================================================================
  // PARTICLES / FLOATING TEXT
  // =========================================================================
  class ParticleSystem {
    constructor() { this.clear(); }
    clear() { this.items = []; this.slashes = []; this.rings = []; this.texts = []; this.preps = []; }
    emit(x, y, vx, vy, color, size, life, g = 420) {
      if (this.items.length >= (lowFx ? 140 : 420)) this.items.shift();
      this.items.push({ x, y, vx, vy, color, size, life, maxLife: life, g });
    }
    burst(x, y, count, color, speed = 150, size = 4, life = 0.45) {
      if (lowFx) count = Math.ceil(count / 2);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random() * 0.8);
        this.emit(x, y, Math.cos(a) * sp, Math.sin(a) * sp, color, size * (0.6 + Math.random() * 0.7), life * (0.6 + Math.random() * 0.6));
      }
    }
    debris(x, y, count, color, speed = 300, dir = 0) {
      if (lowFx) count = Math.ceil(count / 2);
      for (let i = 0; i < count; i++) {
        const sp = speed * (0.35 + Math.random() * 0.75);
        this.emit(x + (Math.random() - 0.5) * 30, y, (Math.random() - 0.5 + dir * 0.6) * sp, -Math.random() * sp, color, 2.5 + Math.random() * 3.5, 0.45 + Math.random() * 0.35, 900);
      }
    }
    addSlashArc(x, y, angle, radius) { this.slashes.push({ x, y, angle, radius, life: 0.22, maxLife: 0.22 }); }
    ring(x, y, color, radius = 80, life = 0.35) { this.rings.push({ x, y, color, radius, life, maxLife: life }); }
    prep(x, y, color, radius, dur) { this.preps.push({ x, y, color, radius, life: dur, maxLife: dur }); }
    text(x, y, str, color, size = 24) { if (window.gripTr) str = window.gripTr(str); this.texts.push({ x, y, str, color, size, life: 0.9, maxLife: 0.9 }); }
    update(dt) {
      let n = 0;
      for (const p of this.items) { p.life -= dt; if (p.life <= 0) continue; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; this.items[n++] = p; }
      this.items.length = n;
      for (const list of [this.slashes, this.rings, this.texts, this.preps]) for (let i = list.length - 1; i >= 0; i--) { list[i].life -= dt; if (list[i].life <= 0) list.splice(i, 1); }
      for (const t of this.texts) t.y -= 46 * dt;
    }
    draw(c) {
      for (const p of this.items) { c.globalAlpha = clamp(p.life / p.maxLife, 0, 1); c.fillStyle = p.color; c.fillRect(p.x - p.size * 0.8, p.y - p.size * 0.8, p.size * 1.6, p.size * 1.6); }
      for (const r of this.rings) { const k = 1 - r.life / r.maxLife; c.globalAlpha = 1 - k; c.strokeStyle = r.color; c.lineWidth = 7 * (1 - k) + 1; c.beginPath(); c.arc(r.x, r.y, 8 + r.radius * k, 0, Math.PI * 2); c.stroke(); }
      for (const w of this.preps) {
        const k = clamp(1 - w.life / w.maxLife, 0, 1);
        c.globalAlpha = 0.72; c.strokeStyle = w.color; c.lineWidth = 3; c.setLineDash([8, 6]);
        c.beginPath(); c.arc(w.x, w.y, w.radius, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
        c.globalAlpha = w.radius > 300 ? 0.1 : 0.25; c.fillStyle = w.color;
        c.beginPath(); c.arc(w.x, w.y, w.radius * k, 0, Math.PI * 2); c.fill();
      }
      for (const s of this.slashes) {
        const a = clamp(s.life / s.maxLife, 0, 1);
        c.globalAlpha = a; c.lineCap = 'round';
        c.strokeStyle = '#ff2a40'; c.lineWidth = 18 * a; c.beginPath(); c.arc(s.x, s.y, s.radius, s.angle - 0.95, s.angle + 0.95); c.stroke();
        c.strokeStyle = '#fff'; c.lineWidth = 6 * a; c.beginPath(); c.arc(s.x, s.y, s.radius - 4, s.angle - 0.75, s.angle + 0.75); c.stroke();
      }
      c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = '#000';
      for (const t of this.texts) {
        const age = t.maxLife - t.life;
        c.globalAlpha = clamp(t.life / 0.3, 0, 1);
        c.font = `900 ${Math.round(t.size * (1 + Math.max(0, 0.15 - age) * 4))}px Impact, sans-serif`;
        c.strokeText(t.str, t.x, t.y); c.fillStyle = t.color; c.fillText(t.str, t.x, t.y);
      }
      c.globalAlpha = 1;
    }
  }
  const particles = new ParticleSystem();

  // =========================================================================
  // RUNNER ART
  // =========================================================================
  const RunnerArt = (() => {
    const TAU = Math.PI * 2;
    const states = new WeakMap();
    const SHAPES = { grin: { w: 12, h: 9, curve: 3 }, bean: { w: 14, h: 7, curve: 1 }, cat: { w: 12, h: 8, curve: 1, cat: 1 }, round: { w: 8, h: 12, curve: 0 }, zig: { w: 13, h: 8, curve: 2, zig: 1 } };
    function mouth(c, x, y, m, teeth, inner, t) {
      const N = 22, W = m.w, top = [], bot = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N * 2 - 1, e = Math.sqrt(Math.max(0, 1 - u * u));
        let ty = -m.curve * u * u - (m.cat ? Math.abs(Math.sin(u * Math.PI)) * 2.6 : 0) + (m.zig ? (i % 2) * 1.8 : 0);
        ty += (m.tilt || 0) * u * 4 + (m.wave ? Math.sin(u * 8 + t * (m.fast ? 42 : 3)) * m.wave : 0);
        top.push([x + u * W, y + ty - e * m.h * 0.18]);
        bot.push([x + u * W, y + ty + e * m.h * 0.82]);
      }
      const trace = () => { c.beginPath(); top.forEach(([px, py], i) => i ? c.lineTo(px, py) : c.moveTo(px, py)); for (let i = bot.length - 1; i >= 0; i--) c.lineTo(bot[i][0], bot[i][1]); c.closePath(); };
      trace(); c.fillStyle = '#2a0713'; c.fill();
      c.save(); trace(); c.clip();
      c.fillStyle = inner; c.globalAlpha *= 0.85; c.beginPath(); c.ellipse(x + 1, y + m.h * 0.75, W * 0.55, m.h * 0.3 + 1, 0, 0, TAU); c.fill(); c.globalAlpha /= 0.85;
      c.fillStyle = '#fbf3e4';
      const at = (arr, i) => arr[Math.round(clamp(i, 0, N))];
      const tri = (arr, i, hw, len) => { const a = at(arr, i - hw), b = at(arr, i + hw), mid = at(arr, i), d = arr === top ? 1 : -1; c.beginPath(); c.moveTo(a[0], a[1] - d); c.lineTo(b[0], b[1] - d); c.lineTo(mid[0] + 0.6, mid[1] + d * len); c.closePath(); c.fill(); };
      const box = (arr, i, w, len) => { const p = at(arr, i), d = arr === top ? 1 : -1; c.fillRect(p[0] - w / 2, Math.min(p[1] - d, p[1] + d * len), w, len + 1); };
      if (teeth === 'square') { for (let i = 4; i <= 18; i += 3.5) box(top, i, 3, 2.8); for (let i = 7; i <= 16; i += 4.5) box(bot, i, 3, 2.2); }
      else if (teeth === 'fang') { tri(top, 5, 2, 5.5); tri(top, 17, 2, 4.6); for (let i = 9; i <= 13; i += 2) tri(top, i, 1, 1.8); tri(bot, 11, 1.5, 2.6); }
      else if (teeth === 'needle') { for (let i = 3; i <= 19; i += 2) tri(top, i, 1, 3 + (i % 4) * 0.6); for (let i = 4; i <= 18; i += 2) tri(bot, i, 1, 2.4); }
      else if (teeth === 'gap') { box(top, 6, 3.4, 3.4); box(top, 15, 3, 2.6); box(bot, 11, 3.2, 2.6); }
      else if (teeth === 'one') box(top, 13, 4.4, 4.2);
      else {
        for (const [i, hw, len] of [[4, 1, 2.2], [7, 1.5, 3.6], [11, 1, 1.8], [14, 1.5, 3], [18, 1, 2]]) tri(top, i, hw, len);
        for (const [i, hw, len] of [[6, 1, 1.8], [12, 1.5, 2.8], [17, 1, 1.6]]) tri(bot, i, hw, len);
      }
      c.restore();
      trace(); c.strokeStyle = m.glow || '#14070f'; c.lineWidth = 2.2; c.lineJoin = 'round'; c.stroke();
    }
    function headPath(c) {
      c.beginPath(); c.moveTo(0, -18);
      c.bezierCurveTo(4, -27, 17, -26, 16, -15); c.bezierCurveTo(22, -9, 24, 4, 22, 9);
      c.bezierCurveTo(19, 19, 8, 19, 0, 19); c.bezierCurveTo(-9, 19, -20, 18, -22, 8);
      c.bezierCurveTo(-24, 1, -20, -11, -15, -14); c.bezierCurveTo(-17, -25, -5, -27, 0, -18); c.closePath();
    }
    function torsoPath(c) {
      c.beginPath(); c.moveTo(-11, -9); c.quadraticCurveTo(0, -13, 11, -9);
      c.quadraticCurveTo(13, -1, 7, 9); c.quadraticCurveTo(0, 14, -7, 9); c.quadraticCurveTo(-13, -1, -11, -9); c.closePath();
    }
    function body(c, skin, t, hurt, bodyPath = headPath) {
      const v = skin.variant;
      let fill = skin.body;
      if (v === 'gold') { const g = c.createLinearGradient(-20, -24, 20, 20); g.addColorStop(0, '#fff0a8'); g.addColorStop(0.45, '#e5ae2e'); g.addColorStop(0.7, '#ffe27a'); g.addColorStop(1, '#a8701a'); fill = g; }
      else if (v === 'galaxy') { const g = c.createLinearGradient(-20, -24, 20, 20); g.addColorStop(0, '#1b1350'); g.addColorStop(0.55, '#4a1f6e'); g.addColorStop(1, '#0c2b52'); fill = g; }
      else if (v === 'aurora') { const h = (t * 40) % 360, g = c.createLinearGradient(-20, -24, 20, 20); g.addColorStop(0, `hsl(${h},70%,70%)`); g.addColorStop(1, `hsl(${(h + 110) % 360},70%,55%)`); fill = g; }
      bodyPath(c);
      c.save(); if (v === 'jelly') c.globalAlpha *= 0.66; c.fillStyle = hurt ? '#c0405a' : fill; c.fill(); c.restore();
      c.save(); bodyPath(c); c.clip();
      const p = skin.pattern;
      if (p === 'spots') { c.fillStyle = 'rgba(0,0,0,0.22)'; for (const [x, y, r] of [[-12, -10, 4.5], [11, -15, 3], [14, 8, 5], [-15, 11, 3.4], [2, -20, 2.4]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } }
      else if (p === 'stripes') { c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = 4; for (let y = -18; y <= 20; y += 10) { c.beginPath(); c.moveTo(-24, y + 4); c.quadraticCurveTo(0, y - 6, 24, y + 4); c.stroke(); } }
      else if (p === 'stitches') { c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-14, -20); c.quadraticCurveTo(-4, -8, -17, 14); for (let i = 0; i < 6; i++) { const u = i / 6, y = -18 + u * 30, x = -13 + Math.sin(u * 3) * 4 - u * 4; c.moveTo(x - 3.4, y - 1); c.lineTo(x + 3.4, y + 1); } c.stroke(); }
      else if (p === 'swirl') { c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 2; for (const [cx, cy] of [[-10, -11], [13, 10]]) { c.beginPath(); for (let a = 0; a < 10; a += 0.4) c.lineTo(cx + Math.cos(a) * a * 0.75, cy + Math.sin(a) * a * 0.75); c.stroke(); } }
      else if (p === 'stars') { c.fillStyle = 'rgba(255,255,255,0.6)'; for (const [x, y, r] of [[-12, -12, 4], [12, -8, 3], [-14, 10, 2.6], [13, 12, 3.4]]) { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.35 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); } }
      if (v === 'galaxy') for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(255,255,255,${0.35 + 0.65 * Math.abs(Math.sin(t * 2 + i * 1.3))})`; c.fillRect((i * 17 % 37) - 18, (i * 29 % 41) - 22, 1.7, 1.7); }
      if (v === 'jelly') { c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.ellipse(3, 8, 9, 7, 0, 0, TAU); c.fill(); }
      c.fillStyle = 'rgba(0,0,0,0.14)'; c.beginPath(); c.ellipse(0, 25, 26, 11, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.ellipse(-9, -14, 6, 4, -0.6, 0, TAU); c.fill();
      c.restore();
      bodyPath(c); c.strokeStyle = '#000'; c.lineWidth = 3.2; c.stroke();
    }
    function moodMouth(skin, mood, t, speed) {
      const m = Object.assign({}, SHAPES[skin.mouth] || SHAPES.grin);
      if (mood === 'surprised') { m.w *= 0.8; m.h *= 1.75; m.curve = 0; }
      else if (mood === 'hurt') { m.tilt = 1.3; m.wave = 2.2; m.h *= 0.9; }
      else if (mood === 'shiver') { m.wave = 1.8; m.fast = 1; m.curve = -2.5; }
      else if (speed > 520) { m.h *= 1.35; m.w *= 1.08; }
      else if (skin.expr === 'chatter') { if (t % 3 < 0.7) m.h *= 0.55 + Math.abs(Math.sin(t * 24)) * 0.6; }
      else if (skin.expr === 'hum') { m.h *= 0.85 + Math.sin(t * 3) * 0.3; m.wave = 0.7; }
      return m;
    }
    // 色を初期設定から変えていないフログ族は、カエルの緑で描く
    function frogSkin(skin) {
      const d = DEFAULT_SKIN.runner;
      return Object.assign({}, skin, { body: skin.body === d.body ? '#7ccf4a' : skin.body, arm: skin.arm === d.arm ? '#5aa834' : skin.arm, eye: skin.eye === d.eye ? '#ff6f8f' : skin.eye });
    }
    function frogHeadPath(c) { // 横に広くて平たい頭
      c.beginPath(); c.moveTo(-25, 2); c.bezierCurveTo(-27, -12, -15, -19, 0, -18); c.bezierCurveTo(15, -19, 27, -12, 25, 2);
      c.bezierCurveTo(24, 13, 13, 17, 0, 17); c.bezierCurveTo(-13, 17, -24, 13, -25, 2); c.closePath();
    }
    function headClearance(r, height = 46, cap = 16) {
      if (!World.level) return 0;
      let push = 0;
      for (const q of World.level.rects) {
        if (r.x + 14 < q.x || r.x - 14 > q.x + q.w) continue;
        const under = q.y + q.h;
        if (under <= r.y - 10 && under > r.y - height) push = Math.max(push, under - (r.y - height));
      }
      return Math.min(cap, push);
    }
    function leg(c, hx, hy, fx, fy, bend, color) {
      const kx = (hx + fx) / 2 + bend, ky = (hy + fy) / 2;
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(hx, hy); c.quadraticCurveTo(kx, ky, fx, fy);
      c.strokeStyle = '#000'; c.lineWidth = 9; c.stroke(); c.strokeStyle = color; c.lineWidth = 4.5; c.stroke();
    }
    function foot(c, x, y, f) {
      c.fillStyle = '#14101b'; c.strokeStyle = '#000'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(x + f * 2, y - 2.5, 6.5, 3.8, 0, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = '#d8d2e0'; c.lineWidth = 1.3; c.beginPath();
      for (const n of [0, 3]) { c.moveTo(x + f * (5 + n), y - 2.5 - n * 0.4); c.lineTo(x + f * (8 + n * 0.6), y - 0.5); }
      c.stroke();
    }
    function draw(c, r) {
      let s = states.get(r);
      const t = GameState.time;
      if (!s) { s = { t, vy: r.vy, land: 0, landDur: 0.22, landPow: 0, peak: r.y, charge: 0, ang: 0, av: 0, lx: 0, ly: 0, spin: 0, spinDir: 1, hurtSeen: r.hurtAt, hx: 0, hy: 0, run: 0, down: 0 }; states.set(r, s); }
      const dt = clamp(t - s.t, 0, 0.05); s.t = t;
      const downed = r.health <= 0, frog = r.tribe === 'frog';
      let grip = null;
      for (const side of ['left', 'right']) if (r.arms[side].gripping) { const a = r.arms[side]; grip = grip ? { x: (grip.x + a.gripX) / 2, y: (grip.y + a.gripY) / 2 } : { x: a.gripX, y: a.gripY }; }
      if (dt > 0) {
        if (s.vy > 260 && Math.abs(r.vy) < 90) {
          // フログ族は高い所から降りるほど、深く長くしゃがむ
          s.landPow = frog ? clamp((r.y - s.peak - 60) / 420, 0, 1) : 0;
          s.land = s.landDur = 0.22 + s.landPow * 0.2;
        }
        s.peak = r.grounded || grip ? r.y : Math.min(s.peak, r.y);
        s.charge = lerp(s.charge, r.charge || 0, Math.min(1, 20 * dt));
        s.vy = r.vy; s.land = Math.max(0, s.land - dt);
        if (r.hurtAt !== undefined && r.hurtAt !== s.hurtSeen) {
          s.hurtSeen = r.hurtAt;
          const dir = Math.sign(r.hurtKx || -r.facing) || 1;
          s.av += dir * 11; s.spin = Math.abs(r.hurtKx || 0) > 250 ? 0.45 : 0; s.spinDir = dir;
        }
        const ax = clamp((r.vx - (s.pvx === undefined ? r.vx : s.pvx)) / dt, -3000, 3000); s.pvx = r.vx;
        // 走行中は前傾、急停止では体が前へ流れる。空中は従来どおりのスイング。
        let target = r.grounded ? clamp(r.vx / 2400, -0.22, 0.22) : clamp(-r.vx / 2200, -0.45, 0.45);
        if (r.grounded) s.av += (ax * r.vx < 0 || Math.abs(r.vx) < 40 ? -ax : ax) * dt * 0.0022;
        s.turn = clamp((s.turn === undefined ? 1 : s.turn) + (r.facing < 0 ? -1 : 1) * dt / 0.065, -1, 1);
        if (grip && !r.grounded) target = clamp(Math.atan2(grip.x - r.x, Math.max(40, r.y - grip.y)) * 0.6 - r.vx / 5000, -0.6, 0.6);
        s.av += (target - s.ang) * 130 * dt; s.av *= Math.pow(0.002, dt); s.ang = clamp(s.ang + s.av * dt, -1, 1);
        const k = Math.min(1, 7 * dt);
        s.lx = lerp(s.lx, r.grounded ? 0 : clamp(-r.vx * 0.016, -13, 13), k);
        s.ly = lerp(s.ly, r.grounded ? 0 : clamp(-r.vy * 0.012, -8, 5), k);
        const mx = (r.arms.left.hx + r.arms.right.hx) / 2 - r.x, my = (r.arms.left.hy + r.arms.right.hy) / 2 - r.y;
        s.hx = lerp(s.hx, clamp(mx * 0.045, -4, 4), Math.min(1, 12 * dt));
        s.hy = lerp(s.hy, clamp(my * 0.03, -2.5, 2.5), Math.min(1, 12 * dt));
        if (s.spin > 0) s.spin = Math.max(0, s.spin - dt);
        s.run += Math.min(Math.abs(r.vx), 650) * dt * 0.06;
        s.down = lerp(s.down, frog ? headClearance(r, 66, 34) : headClearance(r), Math.min(1, 18 * dt));
      }
      const skin = frog ? frogSkin(r.skin) : r.skin, speed = Math.hypot(r.vx, r.vy);
      const hurt = r.hitFlash > 0 || (r.hurtAt !== undefined && t - r.hurtAt < 0.4);
      let near = r.surprisedAt !== undefined && t - r.surprisedAt < 0.8;
      if (!near && World.level) near = huntersOf().some(h => !(h.body.invisTimer > 0) && dist(h.body.x, h.body.y, r.x, r.y) < 200);
      const mood = downed ? 'shiver' : hurt ? 'hurt' : near ? 'surprised' : 'calm';
      let sy = 1 + Math.sin(t * 2.2) * 0.022;
      if (Math.abs(r.vy) > 140 && !r.grounded) sy += clamp(Math.abs(r.vy) / 2600, 0, 0.22);
      if (s.land > 0) sy -= Math.sin((s.land / s.landDur) * Math.PI) * (0.26 + s.landPow * 0.2);
      const charging = frog && (r.charge || 0) > 0, full = charging && r.charge >= 1;
      if (charging) sy -= s.charge * 0.14;
      const run = r.grounded ? clamp(Math.abs(r.vx) / 200, 0, 1) : 0, f = r.facing < 0 ? -1 : 1;
      const shopAcc = skin.shopAcc && window.ShopSystem ? window.ShopSystem.getAccessory(skin.shopAcc) : null;

      c.save(); c.translate(r.x, r.y);
      if (r.invuln > 0 && Math.floor(r.invuln * 12) % 2) c.globalAlpha *= 0.55;
      if (downed) c.translate(Math.sin(t * 46) * 1.2, 0);
      if (s.spin > 0) c.rotate(s.spinDir * TAU * (1 - s.spin / 0.45));
      const legCol = skin.arm;
      // フログ族の胴の高さ: ふだんは脚で持ち上がり、ためと着地で沈む
      const land = s.land > 0 ? Math.sin((s.land / s.landDur) * Math.PI) : 0;
      // 脚が長いぶん胴は高い位置。走ると大きく弾み、天井が低いと縮む
      const duck = frog ? Math.min(18, s.down) : 0, squash = s.down - duck;
      const lift = !frog ? 0 : Math.min(4, (r.grounded ? -17 : -11) + (charging ? 9 + s.charge * 11 : 0) + land * (17 + s.landPow * 5)
        - (r.grounded ? Math.abs(Math.sin(s.run * 0.8)) * 11 * run : 0) + duck);
      r.visLift = lift;
      const shake = full ? Math.sin(t * 70) * 1.4 : 0;
      if (frog) frogLegs(c, r, s, { run, land, charging, f, t, lift, color: skin.body, body: skin.body });
      else for (const i of [-1, 1]) {
        const ph = s.run + (i > 0 ? Math.PI : 0);
        let fx = i * 8, fy = 18, bend = i * 3;
        if (r.grounded) { fx += Math.sin(ph) * 7 * run; fy -= Math.max(0, Math.cos(ph)) * 6 * run; if (s.land > 0) bend = i * 8; }
        else { fx += s.lx + i * (r.vy < -200 ? -3 : 1); fy += s.ly + (r.vy < -250 ? 3 : 0); bend = i * (r.vy > 100 ? 7 : 2) - f * 2; }
        leg(c, i * 5 - s.ang * 8, 7, fx, fy - 3, bend, legCol); foot(c, fx, fy, f);
      }
      const turnW = s.turn === undefined ? 1 : Math.max(0.5, Math.abs(s.turn));
      if (frog) {
        c.translate(shake + Math.sin(s.run * 0.8) * 5 * run, lift);
        c.translate(0, 8); c.rotate(Math.sin(s.run * 0.8) * 0.26 * run); c.translate(0, -8); // 左右にぐねぐね揺れる
      }
      c.translate(0, 8); c.rotate(s.ang + Math.sin(s.run * 2) * 0.05 * run); c.scale(turnW / Math.sqrt(sy), sy); c.translate(0, -8);
      if (shopAcc && shopAcc.slot === 'back') drawShopAccessory(c, shopAcc.id, 0, -2, 13, f, t);
      c.save(); if (squash > 0) c.translate(0, squash * 0.25); body(c, skin, t, hurt, torsoPath); c.restore();
      if (frog) { // 白っぽいおなか
        c.fillStyle = 'rgba(244,255,205,0.75)'; c.beginPath(); c.ellipse(f * 2, 2, 6.5, 8.5, 0, 0, TAU); c.fill();
      }
      const bob = Math.abs(Math.sin(s.run)) * 2 * run;
      const wob = frog ? Math.sin(s.run * 1.6 - 1.2) * 4 * run : 0; // 頭が遅れてぼよんと揺れる
      c.save(); c.translate(f * 2.5 + s.hx + (frog ? f * 5 * run : 0), -23 + s.hy - bob + squash + wob); if (squash > 0) c.scale(1 + squash / 90, 1 - squash / 60);
      if (frog) c.rotate(-Math.sin(s.run * 0.8 - 0.7) * 0.2 * run);
      c.scale(0.86, 0.86);
      const fx = f * (frog ? 3 : 5);
      if (frog) frogFace(c, s, skin, { t, f, run, hurt, charging, full, mood, speed });
      else {
        body(c, skin, t, hurt);
        mouth(c, fx, 3, moodMouth(skin, mood, t, speed), skin.teeth, skin.eye, t);
      }
      if (skin.expr === 'tongue' && mood === 'calm' && t % 4 < 1) { c.fillStyle = skin.eye; c.strokeStyle = '#000'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(fx + 5, 12, 3.6, 4.6, -0.3, 0, TAU); c.fill(); c.stroke(); }
      drawAccessory(c, skin.acc, skin.accColor, 0, -12, 12, f);
      if (shopAcc && shopAcc.slot !== 'back') {
        const syOff = shopAcc.slot === 'overhead' ? -28 : shopAcc.slot === 'eyes' ? -6 : shopAcc.slot === 'face' ? 2 : -15;
        const sxOff = (shopAcc.slot === 'eyes' || shopAcc.slot === 'face') ? f * 4 : 0;
        drawShopAccessory(c, shopAcc.id, sxOff, syOff, 14, f, t);
      }
      c.restore();
      c.restore();
      if (charging) chargeGauge(c, r, t);
    }
    // カエルの顔: のど袋、広い口、飛び出た大きな目、なびく舌
    function frogFace(c, s, skin, o) {
      const { t, f, run, hurt, charging, full, mood, speed } = o;
      // のど袋: ときどきケロッとふくらみ、ためるほど大きくなる
      const croak = Math.max(0, Math.sin(t * 2.6) - 0.6) * 2.2;
      const sac = charging ? 0.35 + s.charge * 0.85 : Math.max(croak, run * Math.abs(Math.sin(s.run * 1.6)) * 0.7);
      if (sac > 0.04) {
        c.fillStyle = '#f1ffc4'; c.strokeStyle = '#000'; c.lineWidth = 2.6;
        c.beginPath(); c.ellipse(f * 5, 13 + sac * 5, 9 + sac * 9, 5 + sac * 9, 0, 0, TAU); c.fill(); c.stroke();
      }
      body(c, skin, t, hurt, frogHeadPath);
      // 鼻の穴
      c.fillStyle = '#000'; for (const i of [-1, 1]) { c.beginPath(); c.arc(f * 6 + i * 3.5, -8, 1.2, 0, TAU); c.fill(); }
      c.save(); c.translate(f * 3, 3); c.scale(1.5, 0.95); mouth(c, 0, 0, moodMouth(skin, mood, t, speed), skin.teeth, skin.eye, t); c.restore();
      if (run > 0.55) { // 走ると舌が後ろへべろべろ流れる
        const flap = Math.sin(s.run * 2.4) * 6;
        c.lineCap = 'round';
        for (const [col, w] of [['#000', 8.5], [skin.eye, 5]]) {
          c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(f * 8, 7);
          c.quadraticCurveTo(-f * 10, 18 + flap, -f * (24 + run * 12), 6 - flap); c.stroke();
        }
      }
      // 飛び出た目（走ると瞳がぐるぐる回る）
      for (const i of [-1, 1]) {
        const bounce = Math.sin(s.run * 1.6 + i * 1.5) * 3.5 * run;
        const ex = i * 13 + f * 2, ey = -18 + bounce - (full ? 3 : 0), R = full ? 11 : 10;
        c.fillStyle = hurt ? '#c0405a' : skin.body; c.strokeStyle = '#000'; c.lineWidth = 3; c.beginPath(); c.arc(ex, ey, R, 0, TAU); c.fill(); c.stroke();
        if (charging && !full || s.land > 0) { c.lineWidth = 2.6; c.beginPath(); c.moveTo(ex - i * 5, ey - 3); c.lineTo(ex + i * 3, ey); c.lineTo(ex - i * 5, ey + 3); c.stroke(); continue; }
        c.fillStyle = '#fffbe6'; c.lineWidth = 1.6; c.beginPath(); c.arc(ex + f, ey, R - 3.2, 0, TAU); c.fill(); c.stroke();
        const a = s.run * 1.3 * i, spin = run > 0.5 ? 2.6 : 0;
        c.fillStyle = '#0d0a10'; c.beginPath(); c.ellipse(ex + f * 2 + Math.cos(a) * spin, ey + Math.sin(a) * spin, full ? 2 : 3.8, full ? 2 : 2.8, 0, 0, TAU); c.fill();
      }
    }
    // フログ族の脚: 長いガニ股。走るとひざが胸まで上がり、足が後ろへ跳ね上がる
    function frogLegs(c, r, s, o) {
      const { run, land, charging, f, t, lift, color } = o;
      const air = !r.grounded, rise = air ? clamp(-r.vy / 600, 0, 1) : 0, fall = air ? clamp(r.vy / 600, 0, 1) : 0;
      for (const i of [-1, 1]) {
        const ph = s.run * 0.8 + (i > 0 ? Math.PI : 0), hx = i * 7 - s.ang * 8 + Math.sin(s.run * 0.8) * 5 * run, hy = 6 + lift;
        let fx = i * 19, fy = 18, kx = i * 31 - f * 4, ky = hy - 5, toe = f, tilt = 0;
        if (!air) {
          if (run > 0.05) {
            const swing = Math.sin(ph), up = Math.max(0, Math.cos(ph)), w = 1 - run;
            fx = fx * w + (swing * 33 * f + i * 4) * run; fy = 18 - up * 30 * run;
            kx = kx * w + (f * (swing * 14 + 12 + up * 10) + i * 15) * run;
            ky = hy - 5 * w + (6 - up * 27) * run;
            tilt = f * (up * 1.3 - Math.max(0, -swing) * 0.5) * run; // 足首がぷらぷら
          }
          if (charging) { const p = s.charge; fx = i * (21 + p * 7); fy = 18; kx = i * (34 + p * 9); ky = hy - 9 - p * 7; tilt = 0; }
          else if (land > 0) { fx = i * (19 + land * 10); kx = i * (31 + land * (11 + s.landPow * 7)); ky = hy - 5 - land * 8; }
        } else {
          // 上昇は長い脚を一直線に伸ばし、頂点でガニ股、落下は前へ投げ出す
          const tuck = 1 - Math.max(rise, fall);
          fx = i * (6 * rise + 20 * tuck + 27 * fall) + s.lx * 0.9; fy = 54 * rise + 18 * tuck + 30 * fall + s.ly * 0.5;
          kx = i * (13 * rise + 35 * tuck + 27 * fall) - f * 5 * tuck; ky = hy + 24 * rise - 6 * tuck + 6 * fall;
          toe = i; tilt = i * (rise * 1.35 - fall * 0.45) + Math.sin(t * 17 + i) * 0.18;
        }
        c.lineCap = 'round'; c.lineJoin = 'round';
        // ももは太く、ひざはぼこっと、すねは細い
        for (const [col, w1, w2, knee] of [['#000', 18, 11, 8], [color, 13, 6, 5.5]]) {
          c.strokeStyle = col; c.lineWidth = w1; c.beginPath(); c.moveTo(hx, hy); c.lineTo(kx, ky); c.stroke();
          c.lineWidth = w2; c.beginPath(); c.moveTo(kx, ky); c.lineTo(fx, fy - 3); c.stroke();
          c.fillStyle = col; c.beginPath(); c.arc(kx, ky, knee, 0, TAU); c.fill();
        }
        // 水かきと吸盤のある大きな足
        c.save(); c.translate(fx, fy - 3); c.rotate(tilt); c.scale(toe, 1);
        const pads = [[19, -6], [22, 2], [15, 7]];
        c.fillStyle = o.body; c.strokeStyle = '#000'; c.lineWidth = 2.4; c.beginPath();
        c.moveTo(-5, -3); c.lineTo(pads[0][0], pads[0][1]); c.quadraticCurveTo(13, -1, pads[1][0], pads[1][1]); c.quadraticCurveTo(12, 2, pads[2][0], pads[2][1]); c.lineTo(-4, 4); c.closePath(); c.fill(); c.stroke();
        for (const [px, py] of pads) { c.beginPath(); c.arc(px, py, 3.2, 0, TAU); c.fill(); c.stroke(); }
        c.restore();
      }
      if (air && r.vy < -760) { // 大ジャンプの風切り線
        c.strokeStyle = 'rgba(190,255,170,0.65)'; c.lineWidth = 2; c.beginPath();
        for (const x of [-18, -6, 8, 19]) { const y = 30 + ((t * 260 + x * 7) % 20); c.moveTo(x, y); c.lineTo(x - r.vx * 0.012, y + 16); }
        c.stroke();
      }
    }
    // 頭の上のチャージ量ゲージ
    function chargeGauge(c, r, t) {
      const p = Math.min(1, r.charge), full = p >= 1, w = 46, x = r.x - w / 2, y = r.y - 80;
      c.save();
      c.fillStyle = 'rgba(0,0,0,0.75)'; c.fillRect(x - 3, y - 3, w + 6, 13);
      c.fillStyle = full ? (Math.floor(t * 12) % 2 ? '#ffffff' : '#fff27a') : p > 0.6 ? '#ffd34a' : '#6dff7a';
      c.fillRect(x, y, w * p, 7);
      c.strokeStyle = full ? '#fff27a' : 'rgba(255,255,255,0.7)'; c.lineWidth = 1.5; c.strokeRect(x - 3, y - 3, w + 6, 13);
      if (full) {
        c.font = '900 13px sans-serif'; c.textAlign = 'center'; c.lineWidth = 3.5; c.strokeStyle = '#000'; c.strokeText('MAX!', r.x, y - 8); c.fillStyle = '#fff27a'; c.fillText('MAX!', r.x, y - 8);
        c.strokeStyle = 'rgba(255,242,122,0.85)'; c.lineWidth = 2.5;
        for (let i = 0; i < 6; i++) { const g = t * 5 + i * TAU / 6, a = 30, b = 39 + Math.sin(t * 22 + i) * 4; c.beginPath(); c.moveTo(r.x + Math.cos(g) * a, r.y + Math.sin(g) * a * 0.7 + 4); c.lineTo(r.x + Math.cos(g) * b, r.y + Math.sin(g) * b * 0.7 + 4); c.stroke(); }
      }
      c.restore();
    }
    return { draw, body, mouth, SHAPES };
  })();

  // =========================================================================
  // RUNNER
  // =========================================================================
  class Runner {
    constructor(x, y, skin) {
      this.radius = 18; this.maxHealth = 100; this.skin = skin || DEFAULT_SKIN.runner;
      this.tribe = RunnerTypes.id(this.skin.tribe);
      this.mods = { max_hp: 0, hp_regen: 0, arm_reach: 0, arm_power: 0, grip_stability: 0, stamina_recovery: 0, fall_resist: 0, jump_boost: 0, move_speed: 0, escape_resist: 0 };
      this.arms = { left: this.createArm('left', -8, -4), right: this.createArm('right', 8, -4) };
      this.resetAt(x, y);
    }
    createArm(side, offX, offY) { return { side, shoulderOffX: offX, shoulderOffY: offY, hx: 0, hy: 0, ex: 0, ey: 0, gripping: false, gripX: 0, gripY: 0, maxLen: this.cfg.armLen, l1: this.cfg.armLen / 2, l2: this.cfg.armLen / 2, pushForceX: 0, pushForceY: 0 }; }
    get cfg() { return RunnerTypes.of(this.tribe); }
    applyMedals(mods) {
      if (!mods) return;
      this.mods = Object.assign({}, this.mods, mods);
      this.maxHealth = Math.round(100 + (this.mods.max_hp || 0));
      this.health = this.maxHealth;
      const len = Math.round(this.cfg.armLen * (1 + (this.mods.arm_reach || 0)));
      for (const side of ['left', 'right']) {
        this.arms[side].maxLen = len;
        this.arms[side].l1 = len / 2;
        this.arms[side].l2 = len / 2;
      }
    }
    resetAt(x, y) {
      this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.health = this.maxHealth;
      this.grabResistance = 0; this.stumble = 0;
      this.grounded = false; this.coyoteTimer = 0; this.jumpCooldown = 0; this.jumpBuffer = 0; this.hitFlash = 0; this.invuln = 0;
      this.blindUntil = 0; this.smoked = 0; this.smokedMul = 1; this.reverse = 0; this.reverseImmune = 0; this.hurtAt = undefined; this.surprisedAt = undefined;
      this.facing = 1; this.blast = 0; this.noiseLevel = 0; this.charging = false; this.chargeT = 0; this.charge = 0; this.chargeMax = false; this.airTop = y; this.aiArmPhase = 0; this.aiJumpTimer = 0; this.aiTargetKey = null; this.aiRouteGoalIndex = -1; this.aiRouteTargetIndex = -1; this.aiFleeing = false; this.aiFleeDir = 0; this.aiProgressTimer = 0; this.aiProgressValue = null; this.aiProgressGoalX = x; this.aiProgressGoalY = y; this.aiProgressFlee = false; this.aiRecoveryTimer = 0; this.aiRecoveryJumped = false; this.slow = 0; this.combo = 0; this.airGrace = 0; this.groundTime = 0;
      for (const side of ['left', 'right']) { const a = this.arms[side]; a.gripping = false; a.playerTarget = null; a.hx = x + a.shoulderOffX; a.hy = y + 25; }
      this.solveArms();
    }
    release() { for (const a of Object.values(this.arms)) { a.gripping = false; a.playerTarget = null; } }
    heldByOther() { return GameState.netMode !== 'guest' && World.actors.some(actor => actor.body !== this && actor.body.arms && Object.values(actor.body.arms).some(arm => arm.playerTarget && arm.playerTarget.body === this)); }
    canJump() { return this.jumpCooldown <= 0 && (this.grounded || this.coyoteTimer > 0 || this.arms.left.gripping || this.arms.right.gripping || this.heldByOther()); }
    tryJump(ctrl, fx, power = 0) {
      if (this.jumpCooldown > 0) return false;
      const gripping = this.arms.left.gripping || this.arms.right.gripping;
      const heldByOther = this.heldByOther();
      if (!this.grounded && this.coyoteTimer <= 0 && !gripping && !heldByOther) return false;
      this.release();
      if (GameState.netMode !== 'guest') {
        for (const actor of World.actors) if (actor.body && actor.body !== this && actor.body.arms)
          for (const arm of Object.values(actor.body.arms)) if (arm.playerTarget && arm.playerTarget.body === this) this.grabResistance = (this.grabResistance || 0) + 0.6 * (1 + (this.mods.escape_resist || 0));
      }
      const jb = (1 + (this.mods.jump_boost || 0)) * RunnerTypes.velocityMul(this.cfg, power);
      // ためたジャンプは、直前の上下の速さに左右されず同じ高さになる
      this.vy = power > 0 && !heldByOther ? -760 * jb : Math.min(this.vy - (heldByOther ? 110 : 280 * jb), heldByOther ? -410 : -760 * jb);
      if (Math.abs(ctrl.leanX) > 0.15) this.vx += Math.sign(ctrl.leanX) * 290 * (1 + (this.mods.move_speed || 0) * 0.5);
      else if (Math.abs(ctrl.aimX - this.x) > 35) this.vx += Math.sign(ctrl.aimX - this.x) * 135;
      this.grounded = false; this.coyoteTimer = 0; this.jumpCooldown = 0.2 / (1 + (this.mods.stamina_recovery || 0));
      this.noiseLevel = Math.min(1, this.noiseLevel + 0.34);
      fx({ e: 'jump', x: this.x, y: this.y + 16, p: Math.round(power * 100) / 100, frog: this.cfg.charge ? 1 : 0 });
      return true;
    }
    computeAIControl(level, hunter, doorUnlocked, dt) {
      const df = AI_DIFFS[this.aiDiff] || AI_DIFFS.normal;
      const personality = botPersonality(this.aiPersonality) || { flee: 1, jump: 1, jumpCooldown: 1, keyDanger: 0.7, exitBias: 0, armSpeed: 1, phase: 0, rescue: false };
      let goalX = level.exitDoor.x + 35, goalY = level.exitDoor.y + 70;
      if (!doorUnlocked) {
        if (!this.aiTargetKey || this.aiTargetKey.collected || !level.keys.includes(this.aiTargetKey)) {
          this.aiTargetKey = null;
          let bestD = Infinity;
          for (const k of level.keys) if (!k.collected) {
            const d = dist(this.x, this.y, k.x, k.y);
            const danger = Math.max(0, df.runnerFlee * personality.flee - dist(k.x, k.y, hunter.x, hunter.y));
            const assigned = runnersOf().filter(a => a.ai && a.body !== this && a.status === 'alive' && a.body.aiTargetKey === k).length;
            const score = d + danger * personality.keyDanger + dist(k.x, k.y, level.exitDoor.x, level.exitDoor.y) * personality.exitBias + assigned * Math.hypot(level.width, level.height);
            if (score < bestD) { bestD = score; this.aiTargetKey = k; }
          }
        }
        if (this.aiTargetKey) { goalX = this.aiTargetKey.x; goalY = this.aiTargetKey.y; }
      }
      if (personality.rescue) {
        const owner = World.actors.find(a => a.body === this);
        let closest = null, closestD = 520;
        for (const ally of runnersOf()) {
          if (ally === owner || ally.status !== 'down') continue;
          const d = dist(this.x, this.y, ally.body.x, ally.body.y);
          if (d < closestD && dist(hunter.x, hunter.y, ally.body.x, ally.body.y) > df.runnerFlee * 0.6) {
            closest = ally; closestD = d;
          }
        }
        if (closest) { goalX = closest.body.x; goalY = closest.body.y; }
      }
      const waypoints = level.waypoints || [];
      if (waypoints.length > 1) {
        const nearestIndex = (x, y) => waypoints.reduce((best, point, index) =>
          dist(x, y, point.x, point.y) < dist(x, y, waypoints[best].x, waypoints[best].y) ? index : best, 0);
        const goalIndex = nearestIndex(goalX, goalY);
        if (this.aiRouteGoalIndex !== goalIndex || this.aiRouteTargetIndex < 0) {
          const currentIndex = nearestIndex(this.x, this.y);
          this.aiRouteGoalIndex = goalIndex;
          this.aiRouteTargetIndex = currentIndex === goalIndex ? goalIndex : currentIndex + Math.sign(goalIndex - currentIndex);
        }
        for (let hops = 0; this.aiRouteTargetIndex !== goalIndex && hops < waypoints.length; hops++) {
          const current = waypoints[this.aiRouteTargetIndex], nextIndex = this.aiRouteTargetIndex + Math.sign(goalIndex - this.aiRouteTargetIndex);
          const next = waypoints[nextIndex], dx = next.x - current.x, dy = next.y - current.y;
          const segmentLengthSq = dx * dx + dy * dy;
          const along = segmentLengthSq ? ((this.x - current.x) * dx + (this.y - current.y) * dy) / segmentLengthSq : 1;
          const reached = dist(this.x, this.y, current.x, current.y) < 140 && hasLineOfSight(this.x, this.y, current.x, current.y, level.rects);
          if (reached || along >= 0.82) this.aiRouteTargetIndex = nextIndex;
          else break;
        }
        if (this.aiRouteTargetIndex !== goalIndex) {
          const waypoint = waypoints[this.aiRouteTargetIndex];
          goalX = waypoint.x; goalY = waypoint.y;
        }
      }
      // マリオネ・ツインは近い方の半身から逃げる
      const half = hunter.twin;
      if (half && half.live && half.state !== 'merged' && dist(this.x, this.y, half.x, half.y) < dist(this.x, this.y, hunter.x, hunter.y)) hunter = half;
      let dH = dist(this.x, this.y, hunter.x, hunter.y);
      if (this.blindUntil > GameState.time && dH > 170) dH = 9999;
      if (hunter.invisTimer > 0 && dH > 260) dH = 9999; // 透明な鬼は近くの足音でしか気づけない
      let moveX = Math.sign(goalX - this.x);
      const fleeRange = df.runnerFlee * personality.flee;
      const fleeing = dH < fleeRange * (this.aiFleeing ? 1.25 : 1);
      this.aiFleeing = fleeing;
      if (fleeing) {
        const away = Math.sign(this.x - hunter.x);
        const hunterBlocking = this.aiFleeDir && Math.sign(hunter.x - this.x) === this.aiFleeDir && Math.abs(hunter.x - this.x) < 150;
        if (!this.aiFleeDir || dH < 90 || hunterBlocking) this.aiFleeDir = away || Math.sign(goalX - this.x) || 1;
        moveX = this.aiFleeDir;
      } else this.aiFleeDir = 0;
      if (this.reverse > 0) moveX = -moveX;
      const wallAhead = moveX !== 0 && level.rects.some(r => {
        const x = this.x + moveX * (this.radius + 22);
        return x >= r.x && x <= r.x + r.w && this.y + this.radius > r.y && this.y - this.radius < r.y + r.h;
      });
      this.aiArmPhase += df.runnerPhase * personality.armSpeed;
      const highAim = goalY < this.y - 60 || wallAhead || (fleeing && hunter.y >= this.y - 30 && (this.aiDiff === 'hard' || this.aiDiff === 'extra'));
      this.aiJumpTimer = Math.max(0, this.aiJumpTimer - dt);
      this.aiRecoveryTimer = Math.max(0, this.aiRecoveryTimer - dt);
      const progressValue = fleeing ? -dH : dist(this.x, this.y, goalX, goalY);
      if (this.aiProgressValue === null || this.aiProgressFlee !== fleeing || dist(goalX, goalY, this.aiProgressGoalX, this.aiProgressGoalY) > 80) {
        this.aiProgressValue = progressValue;
        this.aiProgressGoalX = goalX; this.aiProgressGoalY = goalY; this.aiProgressFlee = fleeing;
        this.aiProgressTimer = 0;
      } else this.aiProgressTimer += dt;
      if (this.aiProgressTimer >= 0.75) {
        if (progressValue >= this.aiProgressValue - 18) {
          this.aiRecoveryJumped = false;
          this.aiRecoveryTimer = 0.8;
        }
        this.aiProgressValue = progressValue; this.aiProgressGoalX = goalX; this.aiProgressGoalY = goalY;
        this.aiProgressTimer = 0;
      }
      const stuck = this.aiRecoveryTimer > 0;
      const jumpReady = this.grounded || this.arms.left.gripping || this.arms.right.gripping;
      const jumpChance = dt * 120 * df.runnerJumpProb * personality.jump;
      const recoveryJump = stuck && !this.aiRecoveryJumped && jumpReady && this.jumpCooldown <= 0;
      const wantJump = recoveryJump || (jumpReady && this.aiJumpTimer <= 0 && (wallAhead || goalY < this.y - 70 || dH < fleeRange * 0.72 || Math.random() < jumpChance));
      if (recoveryJump) this.aiRecoveryJumped = true;
      if (wantJump) this.aiJumpTimer = personality.jumpCooldown;
      const swing = Math.sin(this.aiArmPhase + personality.phase);
      const feint = personality.id === 'trickster' ? Math.sin(GameState.time * 2.4 + personality.phase) * 28 : 0;
      return { leftHold: !stuck && swing > -0.25, rightHold: !stuck && swing < 0.25, aimX: this.x + moveX * 120 + feint, aimY: this.y + (highAim || stuck ? -110 : 85), leanX: moveX, leanY: highAim || stuck ? -0.85 : 0, jump: wantJump };
    }
    step(dt, ctrl, level, fx) {
      if (this.cfg.charge) {
        RunnerTypes.jumpControl(this, dt, ctrl, fx);
        if (this.charge > 0) ctrl = Object.assign({}, ctrl, { leanX: ctrl.leanX * this.cfg.chargeMove, leanY: 0 });
      } else {
        if (ctrl.jump) this.jumpBuffer = 0.22;
        if (this.jumpBuffer > 0) { this.jumpBuffer -= dt; if (this.tryJump(ctrl, fx)) this.jumpBuffer = 0; }
      }
      const recMul = 1 + (this.mods.stamina_recovery || 0);
      if (this.jumpCooldown > 0) this.jumpCooldown -= dt * recMul;
      if (this.hitFlash > 0) this.hitFlash -= dt;
      if (this.invuln > 0) this.invuln -= dt;
      if (this.grounded) this.coyoteTimer = 0.22; else if (this.coyoteTimer > 0) this.coyoteTimer -= dt;
      if (this.airGrace > 0) this.airGrace -= dt;
      if (this.blast > 0) this.blast -= dt;
      this.groundTime = this.grounded ? this.groundTime + dt : 0;
      if (this.groundTime > 0.3) this.combo = 0;
      if (this.slow > 0) {
        this.slow -= dt * (1 + (this.mods.escape_resist || 0));
        ctrl = Object.assign({}, ctrl, { leanX: ctrl.leanX * (0.4 + Math.min(0.25, (this.mods.escape_resist || 0) * 0.6)) });
        this.vx *= Math.pow(0.12, dt); if (this.vy < 0) this.vy *= Math.pow(0.25, dt);
      }
      if (this.reverseImmune > 0) this.reverseImmune -= dt;
      if (this.reverse > 0) this.reverse = Math.max(0, this.reverse - dt);
      if (this.smoked > 0) {
        this.smoked -= dt;
        ctrl = Object.assign({}, ctrl, { leanX: ctrl.leanX * this.smokedMul });
        this.vx *= Math.pow(0.6, dt);
      }
      this.vy += 980 * dt;
      const ms = 1 + (this.mods.move_speed || 0);
      if (Math.abs(ctrl.leanX) > 0.08) { this.vx += ctrl.leanX * (this.grounded ? this.cfg.groundAccel : 380) * ms * dt; this.facing = Math.sign(ctrl.leanX); }
      if (ctrl.leanY < -0.25) this.vy -= 220 * dt;
      if (ctrl.leanY > 0.25) this.vy += 280 * dt;
      this.vx *= Math.pow(this.grounded ? 0.12 : 0.74, dt);
      this.vy *= Math.pow(0.89, dt);
      this.updateArm(this.arms.left, ctrl.leftHold, ctrl.aimX, ctrl.aimY, dt, level, fx);
      this.updateArm(this.arms.right, ctrl.rightHold, ctrl.aimX, ctrl.aimY, dt, level, fx);
      if (Math.abs(this.vx) > 35) this.facing = Math.sign(this.vx);
      else if (Math.abs(ctrl.aimX - this.x) > 15) this.facing = Math.sign(ctrl.aimX - this.x);
      const speed = Math.hypot(this.vx, this.vy), cap = (1450 + Math.min(this.combo, 8) * 35) * ms;
      if (speed > cap) { this.vx = (this.vx / speed) * cap; this.vy = (this.vy / speed) * cap; }
      this.x += this.vx * dt; this.y += this.vy * dt;
      const wasGrounded = this.grounded;
      this.collide(level.rects, fx);
      // フログ族: 落ちた高さに応じた着地の演出
      if (this.cfg.charge) {
        if (this.grounded && !wasGrounded && this.y - this.airTop > 90) fx({ e: 'frogland', x: this.x, y: this.y + this.radius, h: Math.round(this.y - this.airTop) });
        this.airTop = this.grounded || this.arms.left.gripping || this.arms.right.gripping ? this.y : Math.min(this.airTop, this.y);
      }
      this.x = clamp(this.x, this.radius, level.width - this.radius);
      this.y = clamp(this.y, this.radius, level.height - this.radius);
      this.solveArms();
      this.noiseLevel = Math.max(0, this.noiseLevel - 1.4 * dt);
    }
    solveArms() {
      for (const side of ['left', 'right']) {
        const a = this.arms[side], ik = solve2BoneIK(this.x + a.shoulderOffX, this.y + a.shoulderOffY, a.hx, a.hy, a.l1, a.l2, side === 'left' ? -1 : 1);
        a.ex = ik.ex; a.ey = ik.ey;
      }
    }
    updateArm(arm, holding, aimX, aimY, dt, level, fx) {
      const sx = this.x + arm.shoulderOffX, sy = this.y + arm.shoulderOffY;
      let offX = aimX - sx, offY = aimY - sy;
      const offDist = Math.hypot(offX, offY) || 1, dirX = offX / offDist, dirY = offY / offDist;
      if (offDist > arm.maxLen) { offX = dirX * arm.maxLen; offY = dirY * arm.maxLen; }
      if (!holding) {
        if (arm.gripping) {
          const wasPlayerGrip = !!arm.playerTarget;
          if (arm.playerTarget) {
            const other = arm.playerTarget.body;
            if (other && GameState.netMode !== 'guest') { const speed = Math.hypot(this.vx, this.vy); const dx = (arm.hx - this.x) / (Math.hypot(arm.hx - this.x, arm.hy - this.y) || 1); const dy = (arm.hy - this.y) / (Math.hypot(arm.hx - this.x, arm.hy - this.y) || 1);
              other.vx += clamp(this.vx * 0.28 + dx * Math.min(220, speed * 0.25), -280, 280);
              other.vy += clamp(this.vy * 0.28 + dy * Math.min(220, speed * 0.25), -280, 280); }
            arm.playerTarget = null;
          }
          arm.gripping = false;
          const sp = Math.hypot(this.vx, this.vy);
          if (sp > 220 && !wasPlayerGrip) { const b = 1.14 + Math.min(this.combo, 8) * 0.012 + (this.mods.grip_stability || 0) * 0.14; this.vx *= b; this.vy *= b; }
          this.airGrace = 1.2; fx({ e: 'release', x: arm.hx, y: arm.hy, fast: sp > 450 ? 1 : 0 });
        }
        arm.pushForceX = 0; arm.pushForceY = 0;
        const k = Math.min(1, 18 * dt);
        arm.hx = lerp(arm.hx, sx + offX * 0.45 + arm.shoulderOffX * 1.4, k); arm.hy = lerp(arm.hy, sy + offY * 0.45 + 22, k);
        return;
      }
      if (!arm.gripping) {
        const targetX = sx + offX, targetY = sy + offY, k = Math.min(1, 34 * dt);
        arm.hx = lerp(arm.hx, targetX, k); arm.hy = lerp(arm.hy, targetY, k);
        const nearTarget = dist(arm.hx, arm.hy, targetX, targetY) < 46;
        if (GameState.netMode === 'host' || GameState.netMode === 'local2p') {
          const owner = World.actors.find(a => a.body === this);
          for (const target of World.actors) {
            if (!owner || target === owner || target.role !== 'runner' || target.status !== 'alive' || !target.body || target.body === this) continue;
            if (Math.hypot(arm.hx - target.body.x, arm.hy - target.body.y) < target.body.radius + 13 && Math.hypot(target.body.x - sx, target.body.y - sy) < arm.maxLen + 25) {
              arm.gripping = true; arm.holdAge = 0; arm.playerTarget = target; arm.gripX = target.body.x; arm.gripY = target.body.y; arm.hx = arm.gripX; arm.hy = arm.gripY; break;
            }
          }
        }
        const snapRad = 15 * (1 + (this.mods.grip_stability || 0) * 0.65);
        if (!arm.gripping) for (const r of level.rects) {
          const cp = closestPointOnRect(arm.hx, arm.hy, r);
          if (Math.hypot(arm.hx - cp.x, arm.hy - cp.y) <= snapRad) {
            const tx = cp.x - sx, ty = cp.y - sy, td = Math.hypot(tx, ty) || 1;
            if (!nearTarget && ((tx / td) * dirX + (ty / td) * dirY) < 0.45) continue;
            arm.gripping = true; arm.gripX = cp.x; arm.gripY = cp.y; arm.hx = cp.x; arm.hy = cp.y;
            if (this.airGrace > 0 && !this.grounded && Math.hypot(this.vx, this.vy) > 240) {
              this.combo++; this.airGrace = 0;
              if (this.combo >= 2) fx({ e: 'combo', x: this.x, y: this.y - 40, n: this.combo });
            }
            if (this.blast > 0 && !this.grounded) {
              this.blast = 0; this.vx *= 0.7; this.vy *= 0.7; fx({ e: 'recover', x: cp.x, y: cp.y });
            }
            this.noiseLevel = Math.min(1, this.noiseLevel + 0.16);
            fx({ e: 'grip', x: cp.x, y: cp.y, metal: r.style === 'metal' || r.style === 'pipe' ? 1 : 0 });
            break;
          }
        }
      } else {
        if (arm.playerTarget && arm.playerTarget.status === 'alive') { arm.gripX = arm.playerTarget.body.x; arm.gripY = arm.playerTarget.body.y; }
        else if (arm.playerTarget) { arm.playerTarget = null; arm.gripping = false; return; }
        arm.hx = arm.gripX; arm.hy = arm.gripY;
        const forceScale = (arm.playerTarget ? 8 : 60) * (1 + (this.mods.arm_power || 0));
        const forceX = (arm.gripX - arm.shoulderOffX - offX - this.x) * forceScale, forceY = (arm.gripY - arm.shoulderOffY - offY - this.y) * forceScale;
        arm.pushForceX = forceX; arm.pushForceY = forceY;
        this.vx += forceX * dt; this.vy += forceY * dt;
        const dx = this.x - arm.gripX, dy = this.y - arm.gripY, d = Math.hypot(dx, dy), hardMax = arm.maxLen + 18;
        if (d > hardMax && !arm.playerTarget) {
          const nx = dx / d, ny = dy / d;
          this.x = arm.gripX + nx * hardMax; this.y = arm.gripY + ny * hardMax;
          const vDot = this.vx * nx + this.vy * ny;
          if (vDot > 0) { this.vx -= vDot * nx * 0.85; this.vy -= vDot * ny * 0.85; }
        }
      }
    }
    collide(rects, fx) {
      this.grounded = false;
      for (const r of rects) {
        const cp = closestPointOnRect(this.x, this.y, r), dx = this.x - cp.x, dy = this.y - cp.y, d = Math.hypot(dx, dy);
        if (d >= this.radius) continue;
        if (d > 0.0001) {
          const nx = dx / d, ny = dy / d;
          this.x += nx * (this.radius - d); this.y += ny * (this.radius - d);
          const vn = this.vx * nx + this.vy * ny;
          if (vn < 0) {
            if (vn < -340) {
              this.noiseLevel = Math.min(1, this.noiseLevel + 0.45);
              if (vn < -this.cfg.fallSafe && !this.isAi && this.invuln <= 0) {
                const fallDmg = Math.max(0, Math.round((-vn - this.cfg.fallSafe) * 0.025 * (1 - (this.mods.fall_resist || 0))));
                if (fallDmg > 0) { this.health = Math.max(1, this.health - fallDmg); }
              }
              fx({ e: 'land', x: cp.x, y: cp.y, hard: vn < -700 ? 1 : 0 });
            }
            this.vx -= vn * nx * 1.05; this.vy -= vn * ny * 1.05;
          }
          if (ny < -0.55) this.grounded = true;
        } else {
          const left = this.x - r.x, right = r.x + r.w - this.x, top = this.y - r.y, bottom = r.y + r.h - this.y, m = Math.min(left, right, top, bottom);
          if (m === top) { this.y = r.y - this.radius; this.vy = Math.min(0, this.vy); this.grounded = true; }
          else if (m === bottom) { this.y = r.y + r.h + this.radius; this.vy = Math.max(0, this.vy); }
          else if (m === left) { this.x = r.x - this.radius; this.vx = Math.min(0, this.vx); }
          else { this.x = r.x + r.w + this.radius; this.vx = Math.max(0, this.vx); }
        }
      }
    }
    draw(c) {
      const s = this.skin;
      const armColor = this.cfg.charge && s.arm === DEFAULT_SKIN.runner.arm ? '#5aa834' : s.arm;
      this.drawArm(c, this.arms.left, armColor); this.drawArm(c, this.arms.right, armColor);
      RunnerArt.draw(c, this);
      if (this.slow > 0) {
        c.save(); c.translate(this.x, this.y); c.strokeStyle = 'rgba(240,240,255,0.8)'; c.lineWidth = 1.5; c.beginPath();
        for (let i = 0; i < 6; i++) { const g = i * 1.05; c.moveTo(Math.cos(g) * 26, Math.sin(g) * 26); c.lineTo(-Math.cos(g + 0.4) * 26, -Math.sin(g + 0.4) * 26); }
        c.stroke(); c.restore();
      }
    }
    armPose(arm) {
      const sx = this.x + arm.shoulderOffX;
      let sy = this.y + arm.shoulderOffY, hx = arm.hx, hy = arm.hy;
      if (!this.cfg.charge) return { sx, sy, ex: arm.ex, ey: arm.ey, hx, hy };
      sy += this.visLift || 0;
      if (!arm.gripping && this.grounded) {
        const run = clamp(Math.abs(this.vx) / 260, 0, 1), side = arm.side === 'left' ? -1 : 1, ph = GameState.time * 19 + side * 1.6;
        hx += Math.sin(ph) * 15 * run; hy += (this.visLift || 0) * 0.6 + Math.cos(ph * 1.3) * 17 * run;
      }
      const len = Math.max(arm.l1, Math.hypot(hx - sx, hy - sy) / 2);
      const ik = solve2BoneIK(sx, sy, hx, hy, len, len, arm.side === 'left' ? -1 : 1);
      // 立っているときは、手やひじを床の下に描かない
      const floor = !arm.gripping && this.grounded ? this.y + 12 : Infinity;
      return { sx, sy, ex: ik.ex, ey: Math.min(ik.ey, floor), hx, hy: Math.min(hy, floor) };
    }
    drawArm(c, arm, color) {
      const { sx, sy, ex, ey, hx, hy } = this.armPose(arm);
      if (arm.gripping && Settings.showVectors) {
        const mag = Math.hypot(arm.pushForceX, arm.pushForceY);
        if (mag > 40) {
          const len = clamp(mag * 0.04, 10, 75), ang = Math.atan2(arm.pushForceY, arm.pushForceX);
          c.strokeStyle = 'rgba(78, 228, 122, 0.65)'; c.lineWidth = 3.5;
          c.beginPath(); c.moveTo(this.x, this.y); c.lineTo(this.x + Math.cos(ang) * len, this.y + Math.sin(ang) * len); c.stroke();
        }
      }
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.lineTo(hx, hy);
      c.strokeStyle = '#000'; c.lineWidth = 13; c.stroke();
      c.strokeStyle = color; c.lineWidth = 7.5; c.stroke();
      c.beginPath(); c.moveTo(lerp(ex, hx, 0.3), lerp(ey, hy, 0.3)); c.lineTo(lerp(ex, hx, 0.8), lerp(ey, hy, 0.8));
      c.strokeStyle = '#000'; c.lineWidth = 15; c.stroke(); c.strokeStyle = color; c.lineWidth = 10; c.stroke();
      c.fillStyle = color; c.strokeStyle = '#000'; c.lineWidth = 2.5; c.beginPath(); c.arc(ex, ey, 5.5, 0, Math.PI * 2); c.fill(); c.stroke();
      const g = Math.atan2(hy - ey, hx - ex);
      c.beginPath();
      for (const o of [-0.8, 0, 0.8]) { c.moveTo(hx, hy); c.lineTo(hx + Math.cos(g + o) * 13, hy + Math.sin(g + o) * 13); }
      c.strokeStyle = '#000'; c.lineWidth = 5; c.stroke(); c.strokeStyle = '#d6c8dc'; c.lineWidth = 2; c.stroke();
      c.fillStyle = arm.gripping ? '#4ee47a' : '#4a3d5e'; c.strokeStyle = '#000'; c.lineWidth = 2.5;
      c.beginPath(); c.arc(hx, hy, arm.gripping ? 8 : 6.5, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  }

  // =========================================================================
  // HUNTERS
  // =========================================================================
  // 敵の定義は data/enemies.json（並び順が鬼の番号になる）
  const KINDS = window.GRIP_DATA.enemies;
  const kindOfId = id => Math.max(0, KINDS.findIndex(k => k.id === id));
  const stageKind = i => kindOfId(StageSystem.info(clamp(i, 0, StageSystem.count - 1)).enemy);
  const validKind = k => Number.isInteger(k) && k >= 0 && k < KINDS.length;

  // =========================================================================
  // HUNTER ART
  // =========================================================================
  const HunterArt = (() => {
    const states = new WeakMap();
    const TAU = Math.PI * 2;
    const FX = window.VisualFx;
    // 見た目だけの姿勢（傾き・伸縮・振り向き）。足元を支点にする。
    const place = (c, h, p) => {
      const z = h.type.appearance.scale;
      c.translate(h.x + p.drift, h.y + h.radius + p.bob);
      c.transform(1, 0, -p.lean, 1, 0, 0);
      c.scale(p.sx * z, p.sy * z); c.translate(0, -h.radius);
    };
    function anim(h) {
      let s = states.get(h);
      if (!s) { s = { t: GameState.time, walk: 0, speed: 0, stop: 0, lag: 0, slump: 0, attacking: false, chase: 0, trail: [], trailT: 0, glow: [], mouth: 0, pose: FX.newPose(h.facing < 0 ? -1 : 1), layers: FX.newLayers(), dt: 0, head: [0, -30, 14], mo: null }; states.set(h, s); }
      const dt = clamp(GameState.time - s.t, 0, 0.05); s.t = GameState.time; s.dt = dt;
      FX.updatePose(s.pose, h, dt, GameState.time, h.type.behavior, s.walk);
      if (dt > 0) {
        const sp = Math.abs(h.vx);
        if (s.speed > 210 && sp < 110) s.stop = 0.5;
        s.speed = lerp(s.speed, sp, Math.min(1, 12 * dt));
        s.walk += Math.min(sp, 700) * dt * 0.045 / Math.sqrt(h.type.appearance.scale);
        s.lag = lerp(s.lag, h.vx, Math.min(1, 3.2 * dt));
        s.stop = Math.max(0, s.stop - dt); s.slump = Math.max(0, s.slump - dt);
        const atk = h.slashActiveTimer > 0;
        if (s.attacking && !atk) s.slump = 0.5;
        s.attacking = atk;
        const chasing = h.state === 'CHASE' || h.state === 'WINDUP' || h.lungeTimer > 0 || h.boostTimer > 0 || h.enrageTimer > 0;
        s.chase = lerp(s.chase, chasing ? 1 : 0, Math.min(1, 6 * dt));
        const open = h.mouthOpenTimer > 0 || h.state === 'WINDUP' || h.spWindup > 0 || h.slashWindup > 0 || h.slashActiveTimer > 0;
        s.mouth = lerp(s.mouth, open ? 1 : h.enrageTimer > 0 ? 0.7 : 0, Math.min(1, 16 * dt));
      }
      return s;
    }

    const path = (c, pts) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); };
    const shape = (c, pts, fill, lw = 3.5) => { path(c, pts); c.closePath(); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = '#000'; c.lineWidth = lw; c.stroke(); } };
    const line = (c, pts, w, color) => { path(c, pts); c.strokeStyle = color; c.lineWidth = w; c.stroke(); };
    const oval = (c, x, y, rx, ry, fill, rot = 0, lw = 3.5) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = '#000'; c.lineWidth = lw; c.stroke(); } };
    function limb(c, pts, widths, color) {
      for (const pass of [0, 1]) for (let i = 0; i + 3 < pts.length; i += 2) {
        const w = widths[Math.min(i / 2, widths.length - 1)];
        line(c, pts.slice(i, i + 4), pass ? w : w + 6, pass ? color : '#000');
      }
    }
    const jointed = (c, sx, sy, hx, hy, len, bend, widths, color) => {
      const ik = solve2BoneIK(sx, sy, hx, hy, len, len, bend);
      limb(c, [sx, sy, ik.ex, ik.ey, hx, hy], widths, color);
      return Math.atan2(hy - ik.ey, hx - ik.ex);
    };
    const fingers = (c, x, y, ang, n, len, spread, w, color) => {
      for (let i = 0; i < n; i++) {
        const g = ang + (i - (n - 1) / 2) * spread, mx = x + Math.cos(g) * len * 0.55, my = y + Math.sin(g) * len * 0.55;
        limb(c, [x, y, mx, my, mx + Math.cos(g + 0.45) * len * 0.5, my + Math.sin(g + 0.45) * len * 0.5], [w, w * 0.55], color);
      }
    };

    function tackle(c, a) {
      const { s, R } = a, low = s.chase * 9, sh = s.stop > 0 ? Math.sin(a.t * 38) * s.stop * 16 : 0;
      const hip = [-18 + sh * 0.4, 2 + low * 0.6], chest = [14 + sh + s.chase * 8, -12 + low];
      for (const i of [-1, 1]) {
        const sw = Math.sin(s.walk + (i > 0 ? Math.PI : 0)) * 10;
        limb(c, [hip[0], hip[1], -38 + sw * 0.5 + i * 3, -16, -20 + sw + i * 8, R - 9, -8 + sw + i * 8, R], [8, 5, 4], a.body);
      }
      const hand = i => a.hand(i, (i ? -12 : 46) + Math.sin(s.walk + (i ? 0 : Math.PI)) * 17, R - Math.max(0, Math.cos(s.walk + (i ? 0 : Math.PI))) * 9 * Math.min(1, s.speed / 120));
      const arm = i => {
        const [hx, hy] = hand(i);
        const ang = jointed(c, chest[0] - 2, chest[1], hx, hy, 54, i ? 1 : -1, [8, 5], a.arm);
        fingers(c, hx, hy, ang * 0.3, 4, 22, 0.36, 3.2, a.arm);
      };
      arm(1);
      limb(c, [hip[0], hip[1], -3, -14 + low, chest[0], chest[1]], [13, 16], a.body);
      for (let n = 0; n < 4; n++) oval(c, lerp(hip[0], chest[0], n / 4 + 0.08), -12 + low - Math.sin(n) * 3, 2.6, 2.6, a.arm, 0, 2);
      arm(0);
      const hx = chest[0] + 14, hy = chest[1] - 2;
      oval(c, hx, hy, 12, 11, a.body, 0.25);
      oval(c, hx + 2, hy + 1, 11, 3 + s.mouth * 4, '#12040a', 0, 2);
      for (let n = -3; n <= 3; n++) shape(c, [hx + 2 + n * 2.7 - 1.2, hy - 1.6 - s.mouth * 3, hx + 2 + n * 2.7 + 1.2, hy - 1.6 - s.mouth * 3, hx + 2 + n * 2.7, hy + 1.4], '#e9ddd0', 0);
      a.lamp(hx - 3, hy - 6, 1.8); a.lamp(hx + 7, hy - 6, 1.8);
      a.head(hx, hy - 1, 11);
    }
    function stein(c, a) {
      const { s, R } = a, sway = Math.sin(s.walk * 0.7) * Math.min(1, s.speed / 90);
      for (const i of [-1, 1]) {
        const lift = Math.max(0, Math.sin(s.walk * 0.7 + (i > 0 ? Math.PI : 0))) * 6 * Math.min(1, s.speed / 90);
        limb(c, [i * 13, 8, i * 17, R - 10 - lift], [17], a.body);
        shape(c, [i * 17 - 12, R - 12 - lift, i * 17 + 12, R - 12 - lift, i * 17 + 15, R - lift, i * 17 - 13, R - lift], a.arm);
      }
      c.save(); c.translate(0, 8); c.rotate(sway * 0.09); c.translate(0, -8);
      const big = a.hand(0, 44, R - 8 + sway * 3), small = a.hand(1, -36, 10 - sway * 3);
      jointed(c, -24, -18, small[0], small[1], 36, 1, [9, 7], a.body);
      oval(c, small[0], small[1], 7, 8, a.arm);
      shape(c, [-30, -20, -20, -34, -2, -28, 14, -44, 38, -36, 44, -12, 26, 14, -16, 18, -32, 4], a.body, 4);
      shape(c, [8, -40, 36, -34, 40, -20, 20, -16], a.arm);
      shape(c, [-28, -8, -10, -14, -6, 8, -24, 6], '#595d52');
      line(c, [-22, -26, -6, -12, 4, 2, 0, 16], 2.5, '#0b0b0b');
      for (let n = 0; n < 5; n++) { const x = -20 + n * 5.6, y = -24 + n * 8.6; line(c, [x - 4, y + 4, x + 5, y - 4], 2.5, '#b9b79a'); }
      for (const [x, y] of [[14, -34], [32, -28], [-24, -2], [-12, 2]]) oval(c, x, y, 2.6, 2.6, '#22241f', 0, 1.5);
      oval(c, -4, -36, 10, 11, '#6a6e66', -0.15);
      for (const [x, y, rx, ry] of [[-8, -39, 2.6, 3.4], [-1, -40, 1.8, 1.8], [1, -33, 3.2, 2.2], [-7, -30, 1.6, 2.4]]) oval(c, x, y, rx, ry, '#070807', 0.4, 0);
      a.lamp(-8, -39, 1.6); a.lamp(1, -33, 2);
      a.head(-4, -38, 11);
      jointed(c, 30, -24, big[0], big[1], 44, -1, [20, 25], a.arm);
      oval(c, big[0], big[1], 17, 16, a.angry ? '#8a2b22' : a.body);
      for (let n = -1; n <= 1; n++) line(c, [big[0] + n * 8, big[1] - 12, big[0] + n * 9, big[1] - 3], 3, '#a9b06a');
      c.restore();
    }
    function spidey(c, a) {
      const { s, R } = a, low = Math.min(1, s.speed / 220) * 10;
      const leg = (n, back) => {
        const ph = s.walk * 1.3 + n * 1.9 + (back ? 0.9 : 0), step = Math.sin(ph) * 9 * Math.min(1, s.speed / 80) + Math.sin(a.t * 2.3 + n * 2) * 2;
        const dir = n < 2 ? -1 : 1, spread = n === 0 || n === 3 ? 48 : 28;
        const kx = dir * (spread - 8) + step * 0.4, ky = -38 + low * 1.4 + (n % 3 ? 8 : 0);
        const fx = dir * spread + step, fy = R - Math.max(0, Math.cos(ph)) * 8 * Math.min(1, s.speed / 80);
        limb(c, [-6 + dir * 3, -6 + low, kx, ky, kx + dir * 10, (ky + fy) / 2 - 4, fx, fy], [6, 4.5, 2.5], back ? '#3a3242' : a.arm);
        oval(c, kx, ky, 3.4, 3.4, '#8a8294', 0, 2);
      };
      for (const n of [0, 3]) leg(n, true);
      const arm = i => {
        const [hx, hy] = a.hand(i, (i ? -4 : 36) + Math.sin(s.walk + i * 3) * 8, 12 + low + Math.cos(a.t * 2 + i) * 3);
        const ang = jointed(c, 8, -6 + low, hx, hy, 34, i ? 1 : -1, [6, 4.5], '#8d8496');
        fingers(c, hx, hy, ang, 4, 9, 0.45, 2, '#8d8496');
      };
      arm(1);
      limb(c, [-20, 14 + low, -4, 2 + low, 10, -10 + low], [17, 11], a.body);
      line(c, [-16, 10 + low, -10, 16 + low], 3, '#77708a'); line(c, [-8, 4 + low, -2, 10 + low], 3, '#77708a');
      for (const n of [1, 2]) leg(n, false);
      arm(0);
      const hx = 18, hy = -21 + low;
      shape(c, [hx - 16, hy - 11, hx + 17, hy - 9, hx + 3, hy + 17], a.body);
      line(c, [hx - 12, hy - 8, hx + 13, hy - 7], 2, '#8a8294');
      for (const [x, y, r] of [[-7, -3, 2.6], [0, -5, 1.8], [8, -2, 2.8], [-2, 2, 1.6], [6, 4, 1.6], [2, 9, 1.4]]) a.lamp(hx + x, hy + y, r);
      a.head(hx, hy, 14);
    }
    function polly(c, a) {
      const { s, R } = a, float = Math.sin(a.t * 2.2) * 4 - 4, lag = clamp(-s.lag * a.f * 0.07, -26, 26);
      const born = a.cast < 0.35 ? a.cast / 0.35 : 1;
      c.save(); c.translate(0, float); c.scale(0.4 + born * 0.6, 1.5 - born * 0.5);
      const wave = n => Math.sin(a.t * 2.6 + n * 1.7) * 4;
      c.globalAlpha *= 0.55;
      for (const i of [-1, 1]) {
        const h = a.hand(i > 0 ? 0 : 1, i * 30 + lag, 18 + wave(i));
        c.beginPath(); c.moveTo(i * 6, -10); c.quadraticCurveTo(i * 22, -8 + wave(i), h[0], h[1]); c.quadraticCurveTo(i * 14 + lag * 0.5, 8, i * 4, 4);
        c.fillStyle = '#9fc3da'; c.fill();
        c.beginPath(); c.moveTo(i * 6, 16); c.quadraticCurveTo(i * 9 + lag, 28, i * 13 + lag * 1.4, R + 6 + wave(i + 3)); c.strokeStyle = '#8fb0c8'; c.lineWidth = 6; c.stroke();
      }
      c.globalAlpha /= 0.55;
      c.beginPath(); c.moveTo(-9, -12);
      c.quadraticCurveTo(-18, 4, -22 + lag, 26 + wave(0));
      for (let n = 1; n <= 6; n++) c.lineTo(-22 + n * 7.4 + lag * (1 - Math.abs(n - 3) * 0.12), (n % 2 ? 38 : 24) + wave(n));
      c.quadraticCurveTo(17, 4, 9, -12); c.closePath();
      c.fillStyle = a.body; c.fill(); c.strokeStyle = '#1b2530'; c.lineWidth = 3; c.stroke();
      line(c, [-6, -4, -12 + lag * 0.6, 22], 2, '#8fa9bd'); line(c, [3, -2, 6 + lag * 0.5, 26], 2, '#8fa9bd');
      const nx = Math.sin(a.t * 1.7) * 3 + 3;
      limb(c, [0, -11, nx - 3, -22, nx + 2, -32], [5, 4], '#aebdcc');
      const hx = nx + 3, hy = -44;
      c.beginPath(); c.moveTo(hx - 7, hy + 13); c.bezierCurveTo(hx - 24, hy + 6, hx - 17, hy - 22, hx + 3, hy - 17);
      c.bezierCurveTo(hx + 22, hy - 14, hx + 18, hy + 9, hx + 7, hy + 13); c.lineTo(hx + 12, hy + 19); c.lineTo(hx + 1, hy + 15); c.lineTo(hx - 11, hy + 20); c.closePath();
      c.fillStyle = a.arm; c.fill(); c.strokeStyle = '#1b2530'; c.lineWidth = 3; c.stroke();
      line(c, [hx - 8, hy + 13, hx + 8, hy + 13], 3.5, '#4f6275');
      line(c, [hx - 12, hy - 8, hx - 4, hy - 2, hx - 9, hy + 7], 1.6, '#8698ab'); line(c, [hx + 1, hy - 16, hx + 3, hy - 8], 1.6, '#8698ab');
      line(c, [hx + 2, hy + 3, hx + 8, hy + 1, hx + 12, hy + 4], 2.6 + s.mouth * 4, '#10151d');
      c.restore();
      a.lamp(hx + 4, float - 46, 1.8); a.lamp(hx + 11, float - 45, 1.4);
      a.head(hx, hy + float, 17);
    }
    function shout(c, a) {
      const { s, R } = a, shake = s.chase > 0.3 && s.speed > 40 ? Math.sin(a.t * 47) * 3 * s.chase : 0, m = s.mouth;
      for (const i of [-1, 1]) {
        const sw = Math.sin(s.walk + (i > 0 ? Math.PI : 0)) * 9;
        limb(c, [i * 12, 8, i * 20 + sw, 16, i * 16 + sw, R - 3], [15, 11], a.arm);
        oval(c, i * 16 + sw + 4, R - 3, 10, 5, a.body);
      }
      c.save(); c.translate(shake, 0);
      const arm = i => { const [hx, hy] = a.hand(i, i ? -36 : 38, 18); const g = jointed(c, i ? -20 : 14, 0, hx, hy, 30, i ? 1 : -1, [13, 9], a.arm); fingers(c, hx, hy, g, 3, 13, 0.55, 4, a.arm); };
      arm(1);
      for (const [x, y, r] of [[-27, -24, 11], [-34, -8, 9], [-32, 8, 7], [-17, -37, 8]]) { oval(c, x, y, r, r * 0.85, a.arm, -0.5); oval(c, x - 2, y - 3, r * 0.3, r * 0.25, '#b0374a', 0, 0); }
      oval(c, -3, -8, 33, 33, a.body, 0.1, 4);
      const mx = 8, my = -10, rx = 28, ry = 14 + m * 15;
      oval(c, mx, my, rx + 2, ry + 2, '#c23246', -0.08, 3.5);
      oval(c, mx, my, rx - 1, ry - 1, '#0d0104', -0.08, 2);
      c.save(); c.beginPath(); c.ellipse(mx, my, rx - 2, ry - 2, -0.08, 0, TAU); c.clip();
      c.globalAlpha = 0.5 + m * 0.4; c.drawImage(glowSprite('#ff7a22'), mx - 22, my - 20, 44, 40); c.restore();
      const teeth = [10, 6, 14, 7, 11, 5, 13, 8, 9];
      for (let n = 0; n < 9; n++) {
        const u = (n - 4) / 4.6, x = mx + u * rx, e = Math.sqrt(1 - u * u) * ry;
        shape(c, [x - 3.2, my - e, x + 3.2, my - e + 0.6, x + (n % 2 ? 1 : -1), my - e + teeth[n] * (0.6 + m * 0.5)], '#eadfce', 1.5);
        shape(c, [x - 2.8, my + e, x + 2.8, my + e - 0.6, x + (n % 3 - 1), my + e - teeth[8 - n] * (0.5 + m * 0.5)], '#d9c9b4', 1.5);
      }
      arm(0);
      c.restore();
      a.lamp(mx + shake, my + 1, 4 + m * 3, '#ff8a2a');
      a.lamp(mx - 8, my - ry - 7, 2); a.lamp(mx + 9, my - ry - 6, 2.6);
      a.head(mx, my - ry - 2, 20);
    }
    function blink(c, a) {
      const { s, R } = a, prep = a.h.spWindup > 0, reform = a.cast < 0.6 ? 1 - a.cast / 0.6 : 0;
      const amp = prep ? 6 : 0.9 + reform * 16;
      const jit = n => [Math.sin(a.t * (prep ? 41 : 2.1) + n * 2.3) * amp, Math.cos(a.t * (prep ? 33 : 1.7) + n * 3.1) * amp * 0.7];
      const rim = '#3f5872';
      c.save(); c.globalAlpha *= 0.75; c.drawImage(glowSprite('#9fd8ff'), -26, -38, 52, 64);
      line(c, [-12, -13, -2, -8, 14, -15], 4, '#bfe8ff'); line(c, [-13, 7, 2, 3, 12, 9], 4, '#bfe8ff'); c.restore();
      const piece = (n, pts) => { const [dx, dy] = jit(n); c.save(); c.translate(dx, dy); shape(c, pts, a.body, 0); c.closePath(); c.strokeStyle = rim; c.lineWidth = 1.8; c.stroke(); c.restore(); };
      const walk = Math.sin(s.walk) * 10;
      limb(c, [-6, 14, -18 - walk, 18, -10 - walk, R], [7, 4], a.body);
      limb(c, [8, 15, 12 + walk * 0.5, R - 2], [10], a.body);
      const long = a.hand(0, 40 + Math.sin(a.t * 1.8) * 3, R - 6), short = a.hand(1, -28, 2);
      { const g = jointed(c, -9, -12, short[0], short[1], 19, 1, [5, 4], a.body); fingers(c, short[0], short[1], g, 2, 8, 0.7, 3, a.body); }
      piece(1, [-13, 8, 1, 5, 13, 10, 9, 20, -3, 15, -11, 20]);
      piece(2, [-15, -10, -3, -7, -1, 3, -14, 5]);
      piece(3, [3, -9, 16, -14, 13, 7, 3, 1]);
      piece(4, [-13, -24, 5, -20, 16, -25, 14, -18, -2, -11, -15, -14]);
      piece(5, [-9, -46, 3, -50, 7, -42, 15, -44, 12, -30, -1, -26, -12, -33]);
      piece(6, [-20, -40, -13, -44, -15, -35]);
      { const g = jointed(c, 12, -20, long[0], long[1], 42, -1, [5.5, 3.5], a.body); fingers(c, long[0], long[1], g, 3, 18, 0.4, 2.4, a.body); }
      const [ex, ey] = jit(5);
      a.slit(5 + ex, -38 + ey, 2.4, 10 + s.mouth * 3);
      a.lamp(-5, -9, 1.3); a.lamp(9, 3, 1.1);
      a.head(1, -38, 13);
    }
    function tracker(c, a) {
      const { s, R } = a, ch = s.chase;
      const sensing = a.h.senseTimer > 0 || a.h.state === 'SEARCH' || a.h.state === 'INVESTIGATE';
      const tr = sensing ? Math.sin(a.t * 53) * (a.h.senseTimer > 0 ? 3 : 1.6) : 0;
      for (const i of [-1, 1]) {
        const sw = Math.sin(s.walk + (i > 0 ? Math.PI : 0)) * 13;
        limb(c, [-14, 2, -2 + sw * 0.4 + i * 3, 12, -18 + sw + i * 7, 20, -9 + sw + i * 7, R], [8, 5, 4], i < 0 ? '#2e3a22' : a.arm);
      }
      const arm = i => { const [hx, hy] = a.hand(i, (i ? -2 : 26) + Math.sin(s.walk + i * 3.1) * 10, 18); const g = jointed(c, 8, -6, hx, hy, 24, i ? 1 : -1, [5, 3.5], a.arm); fingers(c, hx, hy, g, 3, 8, 0.5, 2.2, a.arm); };
      arm(1);
      for (const [x, y, rot] of [[-20, -18, -0.75], [-7, -25, -0.25]]) {
        const flick = Math.sin(a.t * 6 + x) * (sensing ? 0.16 : 0.05);
        oval(c, x, y, 6.5, 15, a.body, rot + flick); oval(c, x + 1, y + 1, 2.8, 9, '#3a2418', rot + flick, 0);
      }
      limb(c, [-18, 4, -4, -5, 11, -9], [15, 13], a.body);
      line(c, [-13, -3, 4, -13], 3, '#34452a');
      const hx = lerp(22, 52, ch), hy = lerp(-50, -22, ch) + tr * 0.5;
      const mx = lerp(6, 28, ch), my = lerp(-30, -28, ch);
      c.beginPath(); c.moveTo(10, -10); c.quadraticCurveTo(mx, my, hx - 6, hy + 1); c.strokeStyle = '#000'; c.lineWidth = 14; c.stroke(); c.strokeStyle = a.body; c.lineWidth = 8; c.stroke();
      for (let n = 1; n < 5; n++) { const u = n / 5, v = 1 - u; oval(c, v * v * 10 + 2 * v * u * mx + u * u * (hx - 6), v * v * -10 + 2 * v * u * my + u * u * (hy + 1), 2.2, 2.2, '#34452a', 0, 0); }
      const rot = (1 - ch) * Math.sin(a.t * 1.3) * 0.5 + tr * 0.05;
      c.save(); c.translate(hx + tr, hy); c.rotate(rot);
      c.beginPath(); c.moveTo(-10, -7); c.quadraticCurveTo(8, -11, 26, -1); c.quadraticCurveTo(10, 10, -9, 8); c.quadraticCurveTo(-15, 0, -10, -7);
      c.fillStyle = a.body; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 3.5; c.stroke();
      for (const [x, y] of [[0, -9], [7, -8], [14, -6]]) { line(c, [x, y, x + 2, y - 6 - Math.sin(a.t * 5 + x) * 2], 2, '#c9a24a'); oval(c, x + 2, y - 7, 1.8, 1.8, '#2e3a22', 0, 0); }
      for (const [x, y] of [[-3, 3], [3, 5], [10, 3], [18, 1], [21, -2]]) oval(c, x, y, 1.6, 1.6, '#201607', 0, 0);
      c.restore();
      for (const [x, y, r] of [[-1, -2, 2.6], [8, -2, 2], [15, -1, 1.5]]) a.lamp(hx + tr + x * Math.cos(rot) - y * Math.sin(rot), hy + x * Math.sin(rot) + y * Math.cos(rot), r);
      arm(0);
      a.head(hx + 2, hy, 11);
    }
    function trapMaster(c, a) {
      const { s, R } = a, t = a.cast;
      const bend = t < 0.3 ? 1 : t < 1.3 ? 1 - (t - 0.3) : 0, open = t < 1.0 ? 1 : Math.max(0, 1 - (t - 1.0) * 2.5), low = bend * 17;
      const bone = '#d8ccae';
      for (const i of [-1, 1]) {
        const sw = Math.sin(s.walk + (i > 0 ? Math.PI : 0)) * 11;
        limb(c, [-4, 8 + low * 0.5, i * 12 + sw * 0.5 + bend * i * 9, 14 + low * 0.3, i * 9 + sw, R], [6, 4.5], a.arm);
      }
      const chest = [2 + bend * 14, -20 + low];
      c.save(); c.translate(chest[0] - 8, chest[1] + 4); c.rotate(bend * 0.45);
      if (open > 0.05) { c.globalAlpha = open; c.drawImage(glowSprite('#ffaa33'), -30, -22, 40, 44); c.globalAlpha = 1; }
      for (const i of [-1, 1]) {
        c.save(); c.rotate(i * (0.14 + open * 0.95));
        c.beginPath(); c.moveTo(2, 0); c.quadraticCurveTo(-18, i * 20, -36, i * 4); c.quadraticCurveTo(-22, i * -2, 2, 0);
        c.fillStyle = a.body; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 3; c.stroke();
        for (let n = 0; n < 3; n++) { const x = -9 - n * 8, y = i * (8 - Math.abs(n - 1) * 2); oval(c, x, y, 3.2, 3.2, '#e8a23a', 0, 1.5); oval(c, x, y, 1, 1, '#2a1606', 0, 0); }
        for (let n = 0; n < 3; n++) shape(c, [-10 - n * 8, i * 1, -14 - n * 8, i * -5, -16 - n * 8, i * 2], bone, 1.5);
        c.restore();
      }
      c.restore();
      const arm = i => {
        const rest = bend > 0.2 ? [i ? 6 : 34, R] : [(i ? -12 : 30) + Math.sin(s.walk + i * 3) * 7, 14];
        const [hx, hy] = a.hand(i, rest[0], rest[1]);
        const g = jointed(c, chest[0], chest[1] + 3, hx, hy, 27, i ? 1 : -1, [5, 4], a.arm);
        fingers(c, hx, hy, g, 4, 14, 0.62, 2.6, bone);
      };
      arm(1);
      limb(c, [-4, 9 + low * 0.5, chest[0] - 6, chest[1] + 14, chest[0], chest[1]], [7, 6], a.arm);
      for (let n = 0; n < 4; n++) { const y = chest[1] + 3 + n * 6, w = 12 - n * 1.6, x = chest[0] - n * 2; line(c, [x - w, y + 3, x, y, x + w, y + 4], 5, '#000'); line(c, [x - w, y + 3, x, y, x + w, y + 4], 2.4, bone); }
      const hx = chest[0] + 7, hy = chest[1] - 14 + bend * 5;
      shape(c, [hx - 8, hy - 12, hx + 5, hy - 13, hx + 13, hy - 1, hx + 6, hy + 11, hx - 6, hy + 9, hx - 11, hy - 2], bone);
      line(c, [hx - 5, hy - 10, hx - 1, hy - 4, hx - 4, hy + 1], 1.6, '#6e634c');
      oval(c, hx + 5, hy, 3.4, 3 + s.mouth * 3, '#160c04');
      arm(0);
      a.lamp(hx + 5, hy, 2); if (open > 0.5) { a.lamp(chest[0] - 24, chest[1] - 12, 2.4); a.lamp(chest[0] - 24, chest[1] + 16, 2.4); }
      a.head(hx, hy - 1, 12);
    }
    function speedDemon(c, a) {
      const { s, R } = a, fast = a.h.boostTimer > 0 ? 1 : clamp((s.speed - 420) / 200, 0, 1);
      const sh = s.stop > 0 ? Math.sin(a.t * 40) * s.stop * 18 : 0, low = lerp(4, 13, fast), red = '#ff2a40';
      const hip = [-17, -12 + low], neck = [20, -30 + low * 1.3];
      const legp = i => {
        const ph = s.walk * 0.9 + (i > 0 ? Math.PI : 0), sw = Math.sin(ph) * (9 + fast * 13) * Math.min(1, s.speed / 60);
        const knee = [10 + sw * 0.7 + i * 9, 1 + low * 0.3], heel = [-27 + sw + i * 9, 10 + low * 0.3], foot = [-10 + sw * 1.2 + i * 11, R];
        limb(c, [hip[0], hip[1], knee[0], knee[1], heel[0], heel[1], foot[0], foot[1]], [13, 6, 4], i < 0 ? '#3b0d17' : a.body);
        limb(c, [foot[0], foot[1], foot[0] + 11, foot[1]], [3], a.arm);
        line(c, [knee[0] - 4, knee[1] + 1, heel[0] + 4, heel[1] - 1], 2, red);
      };
      legp(-1);
      c.save(); c.translate(sh, 0); c.scale(1 + fast * 0.22, 1 - fast * 0.08);
      for (const [x, y, len] of [[-10, -23, 30], [0, -28, 36], [10, -33, 28]]) shape(c, [x, y + low, x - len - fast * 14, y - 13 + low + Math.sin(a.t * 14 + x) * 2, x + 7, y - 2 + low], a.arm, 2.5);
      const arm = i => { const [hx, hy] = a.hand(i, fast > 0.4 ? -30 - i * 8 : (i ? 4 : 28), 6 + low * 0.6); const g = jointed(c, 12, -24 + low, hx, hy, 24, i ? 1 : -1, [4, 2.8], a.arm); fingers(c, hx, hy, g, 2, 12, 0.6, 2.2, a.arm); };
      arm(1);
      limb(c, [hip[0], hip[1], 0, -17 + low, neck[0], neck[1]], [7, 9], a.body);
      line(c, [-12, -14 + low, 1, -19 + low, 17, -29 + low * 1.3], 2.4, red);
      const hx = 33 + fast * 6, hy = -35 + low * 1.6;
      c.beginPath(); c.moveTo(hx - 13, hy - 4); c.quadraticCurveTo(hx + 4, hy - 10, hx + 30, hy + 5); c.quadraticCurveTo(hx + 6, hy + 7, hx - 11, hy + 6); c.closePath();
      c.fillStyle = a.body; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 3.5; c.stroke();
      shape(c, [hx - 9, hy - 5, hx - 34, hy - 16, hx - 4, hy - 8], a.arm, 2.5);
      arm(0);
      c.restore();
      legp(1);
      const k = 1 + fast * 0.22;
      a.slit((hx + 10) * k + sh, hy * (1 - fast * 0.08), 14, 2.2, red);
      a.lamp(2 * k + sh, -18 + low, 1.8, red); a.lamp(hip[0], hip[1], 1.6, red);
      a.head(hx * k, hy - 1, 11);
    }
    function titan(c, a) {
      const { s, h, R } = a, mv = Math.min(1, s.speed / 80);
      const bob = Math.abs(Math.sin(s.walk * 0.55)) * 5 * mv, roll = Math.sin(s.walk * 0.55) * 0.06 * mv;
      const wind = h.state === 'WINDUP' || h.spWindup > 0 || h.slashWindup > 0, slump = !wind && h.slashActiveTimer <= 0 && (s.slump > 0 || h.state === 'RECOVER') ? 1 : 0;
      for (const i of [-1, 1]) {
        const lift = Math.max(0, Math.sin(s.walk * 0.55 + (i > 0 ? Math.PI : 0))) * 7 * mv;
        shape(c, [i * 8, 8, i * 30, 10, i * 36, R - lift, i * 8, R - lift], a.arm, 4);
      }
      c.save(); c.translate(0, -bob + slump * 8); c.rotate(roll + slump * 0.14);
      const arm = i => {
        let [hx, hy] = slump ? [i ? -40 : 46, R + 2] : wind ? [i ? -48 : 36, i ? -70 : -92] : a.hand(i, (i ? -54 : 58) + Math.sin(s.walk * 0.55 + i * 3) * 7 * mv, R - 2);
        jointed(c, i ? -34 : 36, i ? -20 : -28, hx, hy, i ? 42 : 52, i ? 1 : -1, i ? [15, 18] : [19, 24], a.body);
        const r = i ? 16 : 22;
        shape(c, [hx - r, hy - r * 0.4, hx - r * 0.4, hy - r, hx + r * 0.7, hy - r * 0.7, hx + r, hy + r * 0.3, hx + r * 0.2, hy + r * 0.8, hx - r * 0.8, hy + r * 0.6], a.angry ? '#7a4a3a' : a.arm, 4);
        line(c, [hx - r * 0.4, hy - r * 0.5, hx + 2, hy, hx - 3, hy + r * 0.5], 2.4, '#d9a62a');
      };
      arm(1);
      shape(c, [-42, -22, -30, -38, -10, -36, 6, -52, 32, -56, 50, -38, 46, -10, 30, 16, -24, 20, -40, 4], a.body, 4.5);
      shape(c, [8, -50, 31, -53, 46, -37, 30, -26, 12, -32], a.arm, 3);
      shape(c, [-40, -21, -28, -35, -14, -28, -22, -14], a.arm, 3);
      shape(c, [-22, -4, 2, -12, 18, 4, -8, 14], a.arm, 3);
      const cracks = [[-30, -22, -18, -10, -24, 4], [-4, -34, 2, -22, -8, -14, -2, -2], [34, -22, 22, -12, 28, 4], [8, 2, 14, 10, 6, 18]];
      const dim = slump ? 0.45 : 1;
      c.save(); c.globalAlpha *= dim; for (const k of cracks) { line(c, k, 5, '#5a3e06'); line(c, k, 2.2, '#e6b431'); } c.restore();
      shape(c, [-2, -44, 4, -54, 17, -53, 20, -43, 10, -37], '#5d5952', 3.5);
      line(c, [6, -46, 17, -46], 3, '#0b0906');
      a.slit(9, -46, 3, 1.8); a.slit(16, -46, 3, 1.8);
      if (!slump) for (const k of cracks.slice(0, 3)) a.lamp(k[2], k[3] - bob, 1.6, '#e6b431');
      arm(0);
      c.restore();
      a.head(9, -48 - bob, 13);
    }

    const DESIGNS = Object.assign({ tackle, stein, spidey, polly, shout, blink, tracker, trapMaster, speedDemon, titan }, EnemySystem.designs);
    function wallSide(h) {
      if (!World.level || Math.abs(h.vy) < 70) return 0;
      for (const side of [-1, 1]) {
        const x = h.x + side * (h.radius + 14);
        if (World.level.rects.some(r => x >= r.x && x <= r.x + r.w && h.y >= r.y && h.y <= r.y + r.h)) return side;
      }
      return 0;
    }
    // 透明化(ハンぺ)中の見え方。1=普通、0=見えない。見る人の立場で変わる
    function cloakOf(h) {
      if (!(h.invisTimer > 0) || World.over) return 1;
      const a = World.actors.find(q => q.body === h);
      let v = GameState.netMode === 'local2p' ? 0.1 : a && a.id === myId ? 0.42 : 0;
      if (h.slashActiveTimer > 0) v = Math.max(v, 0.6); // 斬る瞬間は姿が浮かぶ
      const P = h.type.params || {}, full = (Number(P.duration) || 5) + (World.frenzyOn ? Number(P.frenzyBonus) || 0 : 0);
      return clamp(Math.max(v, 1 - (full - h.invisTimer) / 0.35, 1 - h.invisTimer / 0.45), 0, 1);
    }
    let cloakCanvas = null;
    function draw(c, h) {
      const s = anim(h), k = h.type.behavior, R = h.radius, p = s.pose, f = p.sx < 0 ? -1 : 1;
      const glow = [], eye = h.col('eye');
      const angry = h.state === 'WINDUP' || h.slashActiveTimer > 0 || h.enrageTimer > 0 || h.spWindup > 0 || h.slashWindup > 0;
      const acting = h.slashActiveTimer > 0 || h.state === 'WINDUP' || h.slashWindup > 0 || (h.spWindup > 0 && (k === 'stein' || k === 'titan'));
      const frenzy = !!World.frenzyOn && World.actors.some(q => q.body === h);
      const color = frenzy ? '#ff1f38' : (h.state === 'CHASE' || angry) && k !== 'polly' && k !== 'blink' && k !== 'speedDemon' && k !== 'numimesunoru' && k !== 'thinking' ? '#ff1f38' : eye;
      let head = [0, -30, 14];
      const a = {
        path, shape, line, oval, limb, jointed, fingers,
        h, s, f, R, t: GameState.time, body: h.col('body'), arm: h.col('arm'), angry, anchor: s.head,
        spd: clamp(Math.abs(h.vx) / 520, 0, 1),
        cast: h.fxCastAt === undefined ? 99 : Math.max(0, GameState.time - h.fxCastAt),
        hand(i, rx, ry) {
          const g = h.rig && h.rig.arms[i === 0 ? 'right' : 'left'].gripping;
          if (!acting && !g) return [rx, ry];
          // 手が実際の位置に届くように、見た目の姿勢変形を打ち消す
          const z = h.type.appearance.scale, dx = h.arms[i].hx - h.x - p.drift, dy = h.arms[i].hy - h.y - R - p.bob;
          return [(dx + p.lean * dy) / (p.sx * z), dy / (p.sy * z) + R];
        },
        lamp(x, y, r, col) { glow.push({ x, y, r, c: col || color }); },
        slit(x, y, w, ht, col) { glow.push({ x, y, w, h: ht, r: Math.max(w, ht) * 0.45, c: col || color }); },
        head(x, y, r) { head = [x, y, r]; }
      };
      const side = k === 'spidey' ? wallSide(h) : 0, rot = side ? -side * f * 1.15 : 0;
      const shopAcc = h.skin && h.skin.shopAcc && window.ShopSystem ? window.ShopSystem.getAccessory(h.skin.shopAcc) : null;
      const alpha = k === 'tackle' && h.lungeTimer > 0 ? 0.55 : k === 'polly' ? 0.93 : 1;
      const body = (c, detailed) => {
        c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
        place(c, h, p); c.rotate(rot);
        motion(c, h, a, k, R);
        c.globalAlpha *= alpha;
        a.body = FX.bodyFill(c, h.col('body'), k, R); a.arm = FX.bodyFill(c, h.col('arm'), k, R);
        if (shopAcc && shopAcc.slot === 'back') drawShopAccessory(c, shopAcc.id, -4, -10, 15, 1, GameState.time);
        FX.parts('under', c, a, k);
        c.save(); DESIGNS[h.type.appearance.design](c, a); c.restore();
        s.head = a.anchor = head;
        FX.parts('over', c, a, k, head);
        if (detailed) FX.surface(c, k, R);
        drawAccessory(c, h.skin.acc, h.skin.accColor, head[0], head[1], head[2], 1);
        if (shopAcc && shopAcc.slot !== 'back') {
          const yOff = shopAcc.slot === 'overhead' ? head[1] - head[2] * 1.1 : shopAcc.slot === 'eyes' ? head[1] - 2 : shopAcc.slot === 'face' ? head[1] + 4 : head[1] - head[2] * 0.35;
          drawShopAccessory(c, shopAcc.id, head[0] + (shopAcc.slot === 'eyes' || shopAcc.slot === 'face' ? 3 : 0), yOff, head[2] * 1.05, 1, GameState.time);
        }
        c.restore();
      };
      if (frenzy && cloakOf(h) >= 1) {
        const rad = h.radius * (4.2 + Math.sin(GameState.time * 11) * 0.5) * h.type.appearance.scale;
        const g = c.createRadialGradient(h.x, h.y, 4, h.x, h.y, rad);
        g.addColorStop(0, 'rgba(255,20,40,0.55)'); g.addColorStop(0.55, 'rgba(255,20,40,0.22)'); g.addColorStop(1, 'rgba(255,20,40,0)');
        c.fillStyle = g; c.beginPath(); c.arc(h.x, h.y, rad, 0, TAU); c.fill();
      }
      s.frenzy = frenzy;
      const cloak = cloakOf(h);
      s.cloak = cloak;
      if (cloak < 1) {
        // 半透明のときは一度別のキャンバスに描いてから、まとめて薄く重ねる
        s.glow = glow; s.rot = rot; s.mo = { h, a, k, R };
        if (cloak <= 0.01) return;
        const w = 520, ht = 420, x = h.x - w / 2, y = h.y - 250, m = c.getTransform(), q = Math.min(2, Math.hypot(m.a, m.b)) || 1;
        cloakCanvas = cloakCanvas || document.createElement('canvas');
        cloakCanvas.width = Math.round(w * q); cloakCanvas.height = Math.round(ht * q);
        const g = cloakCanvas.getContext('2d'); g.setTransform(q, 0, 0, q, -x * q, -y * q);
        body(g, false);
        c.save(); c.globalAlpha *= cloak; c.drawImage(cloakCanvas, x, y, w, ht); c.restore();
        return;
      }
      if (lowFx) body(c, false);
      else {
        // 描画範囲：体の周囲＋実際の手の位置
        const z = h.type.appearance.scale, fy = h.y + R;
        const wide = k === 'titan' ? 150 : 125;
        const box = [h.x - wide * z, fy - (k === 'titan' ? 165 : 145) * z, h.x + wide * z, fy + 30 * z];
        for (const arm of h.arms) { box[0] = Math.min(box[0], arm.hx - 50); box[1] = Math.min(box[1], arm.hy - 50); box[2] = Math.max(box[2], arm.hx + 50); box[3] = Math.max(box[3], arm.hy + 50); }
        for (const i of [0, 1]) { box[i] = Math.max(box[i], (i ? h.y : h.x) - 420); box[i + 2] = Math.min(box[i + 2], (i ? h.y : h.x) + 420); }
        const th = FX.theme(k);
        const ghost = Settings.fxLevel !== 'low' && (Math.abs(h.vx) > th.trail || h.boostTimer > 0 || h.lungeTimer > 0 || p.turn > 0.1);
        FX.compose(c, s.layers, box, k, { dt: s.dt, ghost, alpha, color: frenzy ? '#ff1428' : null }, b => body(b, true));
      }
      s.glow = glow; s.rot = rot; s.mo = { h, a, k, R };
    }
    function drawGlow(c, h) {
      const s = states.get(h); if (!s || s.cloak <= 0.01) return;
      if (s.cloak < 1) { s.frenzy = false; }
      if (!lowFx && !(s.cloak < 1)) FX.outline(c, s.layers, s.frenzy ? 0.85 : 0.2);
      if (s.frenzy) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5 + Math.sin(GameState.time * 11) * 0.15; const q = h.radius * 7; c.drawImage(glowSprite('#ff1428'), h.x - q / 2, h.y - q / 2, q, q); c.restore(); }
      c.save(); place(c, h, s.pose); c.rotate(s.rot || 0);
      if (s.mo) motion(c, h, s.mo.a, s.mo.k, s.mo.R);
      c.globalCompositeOperation = 'lighter';
      if (s.cloak < 1) c.globalAlpha *= s.cloak;
      const boost = 1 + clamp(Math.abs(s.pose.ax) / 2500, 0, 0.5) + (h.boostTimer > 0 || h.enrageTimer > 0 ? 0.4 : 0);
      for (const g of s.glow) c.drawImage(glowSprite(g.c), g.x - g.r * 2.6 * boost, g.y - g.r * 2.6 * boost, g.r * 5.2 * boost, g.r * 5.2 * boost);
      for (const g of s.glow) {
        c.fillStyle = g.c; c.beginPath();
        if (g.w) c.ellipse(g.x, g.y, g.w / 2, g.h / 2, 0, 0, TAU); else c.arc(g.x, g.y, g.r, 0, TAU);
        c.fill();
      }
      c.restore();
    }
    function motion(c, h, a, k, R) {
      const w = h.spWindup > 0 ? clamp(1 - h.spWindup / h.type.prep, 0, 1) : 0;
      const go = a.cast < 0.45 ? 1 - a.cast / 0.45 : 0, t = GameState.time;
      const air = k === 'titan' && !h.grounded && a.cast < 1.4 && h.vy !== 0;
      if (!w && !go && !air) return;
      let sx = 1, sy = 1, rot = 0, dx = 0;
      if (k === 'tackle') { sy = 1 - w * 0.3; sx = 1 + w * 0.2 + go * 0.25; rot = go * 0.18; dx = -w * 10; }
      else if (k === 'stein') { sy = 1 + w * 0.18 - go * 0.28; sx = 1 - w * 0.08 + go * 0.24; rot = -w * 0.16 + go * 0.2; }
      else if (k === 'spidey') { rot = -w * 0.4 + go * 0.22; dx = -w * 8 + go * 6; }
      else if (k === 'polly') { sx = 1 - w * 0.75 + go * 0.2; sy = 1 + w * 0.35; if (go) sx *= Math.max(0.25, Math.abs(Math.cos(a.cast * 22))); }
      else if (k === 'shout') { const p = w * 0.22 + go * 0.18; sx = sy = 1 + p; dx = Math.sin(t * 60) * (w + go) * 3; rot = -w * 0.18; }
      else if (k === 'blink') { sy = 1 + w * 0.4 - go * 0.1; sx = 1 - w * 0.25 + go * 0.3; dx = Math.sin(t * 90) * w * 4; }
      else if (k === 'tracker') { rot = -w * 0.28 + go * 0.25; sy = 1 + w * 0.12; dx = go * 8; }
      else if (k === 'trapMaster') { sy = 1 - w * 0.24; rot = w * 0.3 - go * 0.34; }
      else if (k === 'speedDemon') { rot = w * 0.3 + go * 0.2; dx = Math.sin(t * 80) * w * 2.5 - w * 7; sy = 1 - w * 0.12; }
      else if (k === 'titan') { if (air) { sy = 1.14; sx = 0.92; rot = h.vy > 0 ? 0.26 : -0.14; } else { sy = 1 - w * 0.28; sx = 1 + w * 0.2; } }
      c.translate(dx, R); c.rotate(rot); c.scale(sx, sy); c.translate(0, -R);
    }
    function portrait(cv, kind) {
      const h = new Hunter(0, 0, false, DEFAULT_SKIN.hunter, kind);
      h.facing = 1; h.vx = 0; h.vy = 0;
      // 大きめのキャンバスに描いてから、絵の範囲に合わせて枠へ収める（追加パーツが切れないように）
      const tmp = document.createElement('canvas'); tmp.width = 640; tmp.height = 520;
      const t = tmp.getContext('2d', { willReadFrequently: true });
      t.translate(320, 360); draw(t, h); drawGlow(t, h);
      const d = t.getImageData(0, 0, 640, 520).data;
      let x0 = 640, y0 = 520, x1 = 0, y1 = 0;
      for (let y = 0; y < 520; y += 2) for (let x = 0; x < 640; x += 2) if (d[(y * 640 + x) * 4 + 3] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const c = cv.getContext('2d');
      c.clearRect(0, 0, cv.width, cv.height);
      if (x1 <= x0 || y1 <= y0) return;
      const bw = x1 - x0 + 4, bh = y1 - y0 + 4;
      const z = Math.min((cv.width - 8) / bw, (cv.height - 8) / bh, Math.max(1, cv.height / 160) * 1.15);
      c.drawImage(tmp, x0 - 1, y0 - 1, bw, bh, (cv.width - bw * z) / 2, cv.height - 4 - bh * z, bw * z, bh * z);
    }
    const height = h => (h.type.appearance.height + h.radius) * h.type.appearance.scale - h.radius;
    return { draw, drawGlow, portrait, height };
  })();

  class Hunter {
    constructor(x, y, waitInitially, skin, kind = 0, climb = false) {
      this.skin = skin || DEFAULT_SKIN.hunter;
      this.mods = { max_hp: 0, hp_regen: 0, arm_reach: 0, arm_power: 0, grip_stability: 0, stamina_recovery: 0, fall_resist: 0, jump_boost: 0, move_speed: 0, escape_resist: 0 };
      this.arms = [{}, {}];
      this.setKind(kind);
      this.rig = null;
      if (climb) {
        this.rig = new Runner(x, y);
        this.rig.radius = this.radius;
        for (const [side, off] of [['left', -14], ['right', 14]]) Object.assign(this.rig.arms[side], { shoulderOffX: off, shoulderOffY: -6, maxLen: 170, l1: 85, l2: 85 });
      }
      this.reset(x, y, waitInitially);
    }
    applyMedals(mods) {
      if (!mods) return;
      this.mods = Object.assign({}, this.mods, mods);
      if (this.rig) {
        this.rig.mods = Object.assign({}, this.mods);
        const len = Math.round(170 * (1 + (this.mods.arm_reach || 0) * 0.65));
        for (const side of ['left', 'right']) { this.rig.arms[side].maxLen = len; this.rig.arms[side].l1 = len / 2; this.rig.arms[side].l2 = len / 2; }
      }
    }
    setKind(k) {
      this.kind = validKind(k) ? k : 0;
      this.type = KINDS[this.kind];
      this.beh = this.type.behavior;
      this.radius = this.type.appearance.radius || 28;
      if (this.rig) this.rig.radius = this.radius;
    }
    col(part) { const v = this.skin[part]; return v === DEFAULT_SKIN.hunter[part] ? this.type[part] : v; }
    release() { if (this.rig) this.rig.release(); }
    reset(x, y, waitInitially = false) {
      this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.facing = -1; this.lastFacing = -1; this.grounded = false;
      this.state = waitInitially ? 'WAIT' : 'PATROL'; this.stateTimer = 0; this.patrolIndex = 0; this.stepPhase = 0; this.headTwitch = 0;
      this.screechCooldown = 0; this.attackCooldown = 0; this.lungeCooldown = 0; this.lungeTimer = 0; this.slashActiveTimer = 0; this.slashAngle = 0;
      this.spWindup = 0; this.spAngle = 0; this.spWx = x; this.spWy = y; this.spPending = null;
      this.slashWindup = 0; this.slashPending = null;
      this.boostTimer = 0; this.fatigueTimer = 0; this.enrageTimer = 0; this.senseTimer = 0; this.recoverTimer = 0; this.mouthOpenTimer = 0;
      this.fzChain = 0; this.fzWait = null; this.fzTrail = 0; this.invisTimer = 0;
      MarionetteTwin.reset(this);
      this.tackleHitAt = new Map(); this.fxCastAt = undefined; this.slam = 0; this.boom = false; this.dashDir = 0;
      this.lastKnownX = x; this.lastKnownY = y;
      for (const a of this.arms) { a.hx = x; a.hy = y; a.tx = x; a.ty = y; }
      if (this.rig) this.rig.resetAt(x, y);
    }
    speedMul() {
      let m = this.type.speed * (1 + (!this.isAi ? (this.mods.move_speed || 0) * 0.75 : 0));
      if (this.lungeTimer > 0) m *= 1.42;
      if (this.boostTimer > 0) m *= 1.52;
      if (this.fatigueTimer > 0) m *= 0.68;
      if (this.enrageTimer > 0) m *= 1.18;
      if (this.senseTimer > 0) m *= 1.16;
      if (Frenzy.on()) m *= Frenzy.SPEED;
      if (MarionetteTwin.merged(this)) m *= 1.12;
      if (this.spWindup > 0 || this.recoverTimer > 0 || this.slashWindup > 0) m *= 0.45;
      return m;
    }
    tickTimers(dt) {
      this.stateTimer -= dt;
      if (this.facing !== this.lastFacing) {
        this.lastFacing = this.facing;
        if (this.beh === 'shout') this.mouthOpenTimer = 0.45;
      }
      if (this.boostTimer > 0) {
        this.boostTimer -= dt;
        if (this.boostTimer <= 0) { this.boostTimer = 0; this.fatigueTimer = 1.1; }
      }
      if (this.enrageTimer > 0) {
        this.enrageTimer -= dt;
        if (this.enrageTimer <= 0) { this.enrageTimer = 0; this.recoverTimer = 0.5; }
      }
      for (const k of ['attackCooldown', 'lungeCooldown', 'lungeTimer', 'slashActiveTimer', 'screechCooldown', 'fatigueTimer', 'senseTimer', 'recoverTimer', 'mouthOpenTimer', 'invisTimer']) {
        if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
      }
      if (this.spWindup > 0) {
        this.spWindup -= dt;
        if (this.spWindup <= 0) {
          this.spWindup = 0;
          if (this.spPending) { const p = this.spPending; this.spPending = null; this.finishSpecial(p); }
        }
      }
      if (this.slashWindup > 0) {
        this.slashWindup -= dt;
        if (this.slashWindup <= 0) {
          this.slashWindup = 0;
          if (this.slashPending) { const p = this.slashPending; this.slashPending = null; this.executeSlash(p.angle, p.runners, p.fx, p.posAt); }
        }
      }
      this.headTwitch = Math.sin(GameState.time * 25) * (this.state === 'CHASE' || this.slashActiveTimer > 0 || this.enrageTimer > 0 ? 0.22 : 0.06);
    }
    slash(angle, runners, fx, posAt = r => r) {
      if (this.attackCooldown > 0 || this.slashWindup > 0 || this.spWindup > 0) return;
      const T = this.type, df = this.isAi ? (AI_DIFFS[this.aiDiff] || AI_DIFFS.normal) : AI_DIFFS.normal;
      const cdMul = (this.enrageTimer > 0 ? 0.8 : 1) * df.atkCdMul / (1 + (!this.isAi ? (this.mods.stamina_recovery || 0) * 0.5 : 0));
      this.attackCooldown = T.atkCd * cdMul;
      if (this.beh === 'titan' && !this.isAi) {
        this.slashWindup = 0.20; this.slashAngle = angle;
        this.facing = Math.cos(angle) >= 0 ? 1 : -1;
        this.slashPending = { angle, runners, fx, posAt };
        fx({ e: 'sp_prep', kind: 99, x: this.x, y: this.y, wx: this.x + Math.cos(angle) * T.range * 0.5, wy: this.y + Math.sin(angle) * T.range * 0.5, dur: 0.20 });
        return;
      }
      this.executeSlash(angle, runners, fx, posAt);
    }
    executeSlash(angle, runners, fx, posAt = r => r) {
      const T = this.type, df = this.isAi ? (AI_DIFFS[this.aiDiff] || AI_DIFFS.normal) : AI_DIFFS.normal;
      this.slashActiveTimer = 0.22; this.slashAngle = angle;
      this.facing = Math.cos(angle) >= 0 ? 1 : -1;
      // 飛び道具の鬼は、近接斬りの代わりに弾を撃つ
      const shooter = EnemySystem.behaviors[this.beh];
      if (shooter && shooter.attack) {
        this.arms[0].hx = this.x + Math.cos(angle) * 70; this.arms[0].hy = this.y - 8 + Math.sin(angle) * 70;
        const list = shooter.attack(this, angle);
        if (GameState.netMode !== 'guest') fx({ e: 'hz', list });
        return;
      }
      this.vx += Math.cos(angle) * (this.beh === 'titan' ? 170 : 230); this.vy += Math.sin(angle) * 140;
      const own = EnemySystem.behaviors[this.beh], stats = own && own.slashStats && own.slashStats(this);
      const reach = stats ? stats.range : T.range, power = stats ? stats.dmg : T.dmg;
      const tx = this.x + Math.cos(angle) * reach, ty = this.y + Math.sin(angle) * reach;
      this.arms[0].hx = tx; this.arms[0].hy = ty;
      let hit = 0; const near = [];
      for (const r of runners) {
        const p = posAt(r);
        const d = pointToSegmentDist(p.x, p.y, this.x, this.y, tx, ty).d;
        if (d <= r.radius + (this.beh === 'titan' ? 42 : 36) && r.invuln <= 0) { hit++; near.push([r, true]); }
        else if (d <= r.radius + 115) near.push([r, false]);
      }
      fx({ e: 'slash', x: this.x, y: this.y, a: angle, hit, reach });
      const behavior = EnemySystem.behaviors[this.beh];
      if (behavior && behavior.onSlash && GameState.netMode !== 'guest') { const list = behavior.onSlash(this, angle); if (list.length) fx({ e: 'hz', list }); }
      // 透明中の斬撃は威力が上がる
      const ambush = this.invisTimer > 0 ? Number(T.params && T.params.ambush) || 1.5 : 1;
      const dmg = Math.round(power * df.dmgMul * ambush);
      for (const [r, isHit] of near) {
        if (isHit) this.damage(r, dmg, Math.cos(angle) * (this.beh === 'stein' || this.beh === 'titan' ? 520 : 430), Math.sin(angle) * 260 - 180, fx);
        else fx({ e: 'dodge', x: r.x, y: r.y - 40 }, r);
      }
    }
    damage(r, dmg, kx, ky, fx, k = this.kind) {
      const resist = r.mods ? (r.mods.fall_resist || 0) : 0;
      const finalDmg = Math.max(1, Math.round(dmg * (1 - resist)));
      const kbScale = 1 - resist * 0.35;
      r.health = Math.max(0, r.health - finalDmg);
      r.vx += kx * kbScale; r.vy += ky * kbScale;
      r.hitFlash = 0.25; r.invuln = 0.35; r.combo = 0; r.release();
      r.blast = 1.2;
      fx({ e: 'hurt', x: r.x, y: r.y, kx: kx * kbScale, ky: ky * kbScale, dmg: finalDmg, k }, r);
    }
    power(base) { return Math.round(base * (this.isAi ? (AI_DIFFS[this.aiDiff] || AI_DIFFS.normal).dmgMul : 1)); }
    floorAt(level, x, y) {
      let best = null;
      for (const q of level.rects) if (x >= q.x && x <= q.x + q.w && q.y >= y - 24 && q.y <= y + 170 && (best === null || q.y < best)) best = q.y;
      return best;
    }
    findSafeWarp(ox, oy, angle, maxD, level) {
      const c = Math.cos(angle), s = Math.sin(angle);
      for (let d = maxD; d >= 45; d -= 15) {
        const nx = ox + c * d, ny = oy + s * d;
        if (nx < this.radius + 6 || ny < this.radius + 6 || nx > level.width - this.radius - 6 || ny > level.height - this.radius - 6) continue;
        if (level.rects.some(r => { const p = closestPointOnRect(nx, ny, r); return Math.hypot(nx - p.x, ny - p.y) < this.radius - 1; })) continue;
        return { x: nx, y: ny };
      }
      return { x: ox, y: oy };
    }
    findTrapSpot(ox, oy, level) {
      let bestY = null;
      for (const r of level.rects) {
        if (ox >= r.x + 14 && ox <= r.x + r.w - 14 && r.y >= oy - 12 && r.y <= oy + 140) {
          if (bestY === null || r.y < bestY) bestY = r.y;
        }
      }
      const tx = clamp(ox, 40, level.width - 40), ty = bestY !== null ? bestY - 6 : clamp(oy + this.radius - 4, 40, level.height - 40);
      if (level.rects.some(r => tx >= r.x && tx <= r.x + r.w && ty >= r.y && ty <= r.y + r.h)) return null;
      return { x: tx, y: ty };
    }
    special(angle, level, runners, fx, cooldownScale = 1, posAt = r => r) {
      if (this.lungeCooldown > 0 || this.spWindup > 0) return;
      const recScale = 1 / (1 + (!this.isAi ? (this.mods.stamina_recovery || 0) * 0.45 : 0));
      this.lungeCooldown = this.type.spCd * cooldownScale * recScale * (Frenzy.on() ? Frenzy.COOLDOWN : 1);
      const ox = this.x, oy = this.y;
      this.facing = Math.cos(angle) >= 0 ? 1 : -1;
      const dur = this.type.prep;
      let wx = ox, wy = oy;
      if (this.beh === 'polly') {
        const w = this.findSafeWarp(ox, oy, angle, 280, level);
        wx = w.x; wy = w.y;
      }
      const p = { angle, level, runners, fx, posAt, wx, wy };
      if (this.beh === 'trapMaster') p.pts = [70, 160, 250].map(d => this.findTrapSpot(ox + this.facing * d, oy, level)).filter(Boolean);
      if (dur > 0) {
        this.spWindup = dur; this.spAngle = angle; this.spWx = wx; this.spWy = wy; this.spPending = p;
        fx({ e: 'sp_prep', kind: this.kind, x: ox, y: oy, wx, wy, dur, a: angle, pts: p.pts });
        return;
      }
      this.finishSpecial(p);
    }
    finishSpecial(p) {
      const { angle, level, runners, fx, posAt, wx, wy } = p;
      const c = Math.cos(angle), s = Math.sin(angle), ox = this.x, oy = this.y;
      let x2 = ox, y2 = oy;
      const auth = GameState.netMode !== 'guest';
      const spawn = list => { if (auth && list.length) fx({ e: 'hz', list }); };
      const slow = (r, t) => { const esc = r.mods ? (r.mods.escape_resist || 0) : 0; const d = t / (1 + esc * 0.8); r.slow = Math.max(r.slow, d); r.release(); fx({ e: 'slow', x: r.x, y: r.y, dur: d }, r); };
      const within = (x, y, rad) => runners.filter(r => { const rp = posAt(r); return dist(x, y, rp.x, rp.y) < rad; });
      if (this.beh === 'tackle') {
        const P = this.type.params || {};
        this.lungeTimer = P.dashTime || 0.95; this.release(); this.dashDir = Math.sign(c) || this.facing;
        this.dashSpeed = Math.abs(c) * (P.dashSpeed || 640);
        this.vx = c * (P.dashSpeed || 640); this.vy = s * 320 - 60;
      } else if (this.beh === 'stein') {
        for (const r of within(ox, oy, 225)) if (r.invuln <= 0) this.damage(r, 34, Math.sign(r.x - ox || 1) * 500, -540, fx);
        const fy = this.floorAt(level, ox, oy + this.radius);
        if (fy !== null) spawn([-1, 1].map(d => ({ h: 'wave', k: this.kind, x: Math.round(ox + d * 50), y: fy, vx: d * 540, life: 0.75, dmg: this.power(18) })));
        this.recoverTimer = 0.45;
      } else if (this.beh === 'spidey') {
        x2 = ox + c * 480; y2 = oy + s * 480;
        let best = null, t = 2;
        for (const r of runners) {
          const rp = posAt(r), seg = pointToSegmentDist(rp.x, rp.y, ox, oy, x2, y2);
          if (seg.d < r.radius + 26 && seg.t < t && hasLineOfSight(ox, oy, rp.x, rp.y, level.rects)) { best = r; t = seg.t; }
        }
        if (best) {
          const bp = posAt(best); x2 = bp.x; y2 = bp.y;
          if (best.invuln <= 0) this.damage(best, this.power(8), Math.sign(ox - best.x || 1) * clamp((Math.abs(ox - best.x) - 130) * 2.2, 0, 460), -240, fx);
          slow(best, 2.8);
        }
        if (auth) for (const q of [0.5, 1]) {
          const spot = this.findTrapSpot(lerp(ox, best ? x2 : ox + c * 260, q), lerp(oy, best ? y2 : oy + s * 260, q), level);
          if (spot) addTrap('web', spot.x, spot.y, this);
        }
      } else if (this.beh === 'polly') {
        const dest = this.findSafeWarp(ox, oy, angle, 280, level);
        this.x = dest.x; this.y = dest.y; this.vx = c * 110; this.vy = 0; this.release();
        x2 = this.x; y2 = this.y;
        for (const r of within(x2, y2, 150)) slow(r, 1.2);
        spawn([{ h: 'spin', k: this.kind, x: Math.round(x2), y: Math.round(y2), r: 155, delay: 0.32, life: 0.3, dmg: this.power(16) }]);
      } else if (this.beh === 'shout') {
        this.enrageTimer = 5.0; this.mouthOpenTimer = 0.8;
        spawn([{ h: 'ring', k: this.kind, x: Math.round(ox), y: Math.round(oy), r: 420, life: 0.55, dmg: this.power(10) }]);
      } else if (this.beh === 'blink') {
        this.recoverTimer = 0.22;
        const hands = [];
        for (const r of within(ox, oy, 520)) {
          r.blindUntil = GameState.time + 3.2; fx({ e: 'blind', x: r.x, y: r.y, dur: 3.2 }, r);
          hands.push({ h: 'hand', k: this.kind, x: Math.round(r.x), y: Math.round(r.y), r: 46, delay: 0.9, life: 0.4, dmg: this.power(16) });
        }
        spawn(hands);
      } else if (this.beh === 'tracker') {
        this.senseTimer = 5.0;
        spawn([-0.19, 0, 0.19].map(o => ({ h: 'dart', k: this.kind, x: Math.round(ox + c * 30), y: Math.round(oy - 8 + s * 30), vx: Math.round(Math.cos(angle + o) * 660), vy: Math.round(Math.sin(angle + o) * 660), life: 0.9, dmg: this.power(10) })));
      } else if (this.beh === 'trapMaster') {
        const pts = p.pts || [];
        if (pts.length) { x2 = pts[0].x; y2 = pts[0].y; }
        spawn(pts.map((q, i) => ({ h: 'toss', k: this.kind, x: Math.round(ox), y: Math.round(oy - 20), tx: q.x, ty: q.y, delay: i * 0.07, life: 0.34 })));
      } else if (this.beh === 'speedDemon') {
        this.boostTimer = 3.0; this.fatigueTimer = 0; this.boom = true; this.tackleHitAt.clear();
      } else if (this.beh === 'titan') {
        this.slam = 0.001; this.release(); this.grounded = false;
        this.vy = -720; this.vx = c * 330;
        for (const r of runners) { const dx = posAt(r).x - ox; if (Math.sign(dx) === this.facing && Math.abs(dx) < 420) { this.vx = dx / 1.3; break; } }
        if (this.rig) { this.rig.grounded = false; this.rig.coyoteTimer = 0; }
      }
      const custom = EnemySystem.behaviors[this.beh];
      const made = custom && custom.cast ? custom.cast(this, p) || [] : null;
      Frenzy.evolve(this, p, { spawn, ox, oy, addTrap, auth, custom: made });
      if (made) spawn(made);
      fx({ e: 'special', kind: this.kind, x: ox, y: oy, x2, y2 });
    }
    skillTick(dt, level, runners, fx) {
      const auth = GameState.netMode !== 'guest', now = GameState.time;
      const spawn = list => { if (auth) fx({ e: 'hz', list }); };
      const ticker = EnemySystem.behaviors[this.beh];
      if (ticker && ticker.tick) ticker.tick(this, { dt, level, runners, fx, auth, spawn });
      Frenzy.tick(this, { dt, level, runners, fx, auth, spawn });
      const touch = (pad, cd, dmg, ky) => {
        for (const r of runners) {
          if (r.invuln > 0 || now - (this.tackleHitAt.get(r) || -9) < cd) continue;
          if (dist(this.x, this.y, r.x, r.y) < this.radius + r.radius + pad) {
            this.tackleHitAt.set(r, now);
            this.damage(r, dmg, Math.sign(this.vx || this.facing) * 480, ky, fx);
          }
        }
      };
      if (this.beh === 'tackle' && this.lungeTimer > 0.15) {
        const P = this.type.params || {}, burstR = P.burstRadius || 125;
        // 突進中は速度を保つ（真上・真下を狙ったときは加速しない）
        if (this.dashSpeed > 200) this.vx = this.dashDir * this.dashSpeed;
        touch(P.hitPad || 10, 0.7, 24, -280);
        const px = this.x + this.dashDir * (this.radius + 16);
        if (this.lungeTimer < (P.dashTime || 0.95) - 0.07 && level.rects.some(q => px >= q.x && px <= q.x + q.w && this.y >= q.y && this.y <= q.y + q.h)) {
          this.lungeTimer = 0; this.recoverTimer = 0.5; this.vx = -this.dashDir * 170; this.vy = -200;
          fx({ e: 'impact', k: this.kind, x: px, y: this.y, r: burstR });
          spawn([{ h: 'burst', k: this.kind, x: Math.round(px), y: Math.round(this.y), r: burstR, life: 0.25, dmg: this.power(14) }]);
        }
      }
      if (this.beh === 'speedDemon') {
        if (this.boostTimer > 0) {
          for (const r of runners) if (r.invuln <= 0 && now - (this.tackleHitAt.get(r) || -9) > 0.9 && dist(this.x, this.y, r.x, r.y) < this.radius + r.radius + 34) fx({ e: 'impact', k: this.kind, x: r.x, y: r.y, r: 46 });
          touch(34, 0.9, this.power(14), -300);
        } else if (this.boom) {
          this.boom = false;
          fx({ e: 'impact', k: this.kind, x: this.x, y: this.y, r: 150 });
          spawn([{ h: 'burst', k: this.kind, x: Math.round(this.x), y: Math.round(this.y), r: 150, delay: 0.3, life: 0.25, dmg: this.power(12) }]);
        }
      }
      if (this.slam > 0) {
        this.slam += dt;
        if (this.vy > 0) this.vy += 1300 * dt;
        if ((this.slam > 0.2 && this.grounded) || this.slam > 2) {
          this.slam = 0; this.recoverTimer = 0.55;
          for (const r of runners) if (r.invuln <= 0 && dist(this.x, this.y, r.x, r.y) < 260) {
            this.damage(r, 30, Math.sign(r.x - this.x || 1) * 540, -520, fx);
            r.slow = Math.max(r.slow, 1.2); fx({ e: 'slow', x: r.x, y: r.y, dur: 1.2 }, r);
          }
          fx({ e: 'impact', k: this.kind, x: this.x, y: this.y + this.radius, r: 260 });
          const rocks = [];
          [-330, -180, 180, 330].forEach((d, i) => {
            const x = this.x + d, fy = this.floorAt(level, x, this.y);
            if (fy !== null) rocks.push({ h: 'rock', k: this.kind, x: Math.round(x), y: fy, r: 48, delay: 0.25 + (i % 2) * 0.18, life: 0.5, dmg: this.power(16) });
          });
          if (rocks.length) spawn(rocks);
          Frenzy.slam(this, { level, spawn });
        }
      }
    }
    climbStep(dt, ctrl, level, fx) {
      const g = this.rig;
      let k = this.type.move * (this.lungeTimer > 0 ? 1.45 : 1) * (1 + (!this.isAi ? (this.mods.move_speed || 0) * 0.75 : 0));
      if (this.boostTimer > 0) k *= 1.48;
      if (this.fatigueTimer > 0) k *= 0.68;
      if (this.enrageTimer > 0) k *= 1.18;
      if (this.senseTimer > 0) k *= 1.16;
      if (Frenzy.on()) k *= Frenzy.SPEED;
      if (MarionetteTwin.merged(this)) k *= 1.12;
      if (this.spWindup > 0 || this.recoverTimer > 0 || this.slashWindup > 0) k *= 0.45;
      g.x = this.x; g.y = this.y; g.vx = this.vx; g.vy = this.vy;
      if (this.beh === 'polly' && !g.grounded && g.vy > 0) g.vy -= 260 * dt;
      let leanX = ctrl.leanX * k;
      if (this.boostTimer > 0 || this.beh === 'titan') leanX *= 0.85;
      g.step(dt, Object.assign({}, ctrl, { leanX }), level, fx);
      const custom = EnemySystem.behaviors[this.beh];
      if (custom && custom.autoHop) custom.autoHop(this, g, ctrl);
      this.x = g.x; this.y = g.y; this.vx = g.vx; this.vy = g.vy; this.grounded = g.grounded;
      if (Math.abs(ctrl.leanX) > 0.1) this.facing = Math.sign(ctrl.leanX);
      else if (Math.abs(this.vx) > 35) this.facing = Math.sign(this.vx);
      this.stepPhase += Math.hypot(this.vx, this.vy) * dt * 0.04;
    }
    humanStep(dt, ctrl, level, runners, fx, posAt = r => r) {
      this.tickTimers(dt);
      this.state = (this.lungeTimer > 0 || this.boostTimer > 0 || this.enrageTimer > 0) ? 'CHASE' : (this.spWindup > 0 || this.slashWindup > 0) ? 'WINDUP' : 'PATROL';
      const atk = () => Math.atan2((ctrl.atkY ?? ctrl.aimY) - this.y, (ctrl.atkX ?? ctrl.aimX) - this.x);
      if (this.rig) {
        this.climbStep(dt, ctrl, level, fx);
        if (ctrl.lunge) this.special(atk(), level, runners, fx, 1, posAt);
        if (ctrl.slash) this.slash(atk(), runners, fx, posAt);
        this.skillTick(dt, level, runners, fx);
        this.animateArms(dt);
        if (this.slashActiveTimer <= 0) {
          if (ctrl.rightHold) { this.arms[0].hx = this.rig.arms.right.hx; this.arms[0].hy = this.rig.arms.right.hy; }
          if (ctrl.leftHold) { this.arms[1].hx = this.rig.arms.left.hx; this.arms[1].hy = this.rig.arms.left.hy; }
        }
        return;
      }
      const top = 395 * this.speedMul();
      const turnAccel = this.beh === 'titan' ? 4.5 : this.boostTimer > 0 ? 5.2 : 10;
      if (this.slam > 0) { }
      else if (Math.abs(ctrl.leanX) > 0.1) { this.facing = Math.sign(ctrl.leanX); this.vx = lerp(this.vx, ctrl.leanX * top, Math.min(1, turnAccel * dt)); }
      else this.vx *= Math.pow(this.boostTimer > 0 ? 0.35 : 0.08, dt);
      if (this.slam <= 0 && (ctrl.jump || ctrl.leanY < -0.35)) {
        if (this.wallAhead(level, 20)) this.vy = lerp(this.vy, -390, Math.min(1, 10 * dt));
        else if (this.grounded) { this.vy = -660 * (1 + (!this.isAi ? (this.mods.jump_boost || 0) * 0.65 : 0)); this.grounded = false; fx({ e: 'jump', x: this.x, y: this.y + 30 }); }
      }
      const custom = EnemySystem.behaviors[this.beh];
      if (custom && custom.autoHop) custom.autoHop(this, this, ctrl);
      if (ctrl.leanY > 0.35) this.vy += 450 * dt;
      this.vy += (this.beh === 'polly' ? 680 : 880) * dt;
      this.collide(dt, level);
      if (ctrl.lunge) this.special(atk(), level, runners, fx, 1, posAt);
      if (ctrl.slash) this.slash(atk(), runners, fx, posAt);
      this.skillTick(dt, level, runners, fx);
      this.animateArms(dt);
    }
    aiStep(dt, level, runners, fx) {
      this.tickTimers(dt);
      const df = AI_DIFFS[this.aiDiff] || AI_DIFFS.normal;
      const personality = botPersonality(this.aiPersonality);
      let target = null, best = Infinity, canSee = false, heard = null;
      for (const r of runners) {
        const d = dist(this.x, this.y, r.x, r.y);
        const see = d < df.vision && hasLineOfSight(this.x, this.y - 14, r.x, r.y, level.rects);
        let score = see ? d : d + 5000;
        if (see && personality) {
          if (personality.id === 'scout') score -= r.noiseLevel * 150;
          else if (personality.id === 'guardian') {
            const nearby = runners.filter(other => other !== r && dist(r.x, r.y, other.x, other.y) < 210).length;
            score += nearby * 125;
          } else if (personality.id === 'cautious') score -= (1 - r.health / (r.maxHealth || 100)) * 120;
          else if (personality.id === 'daredevil') score -= Math.min(120, Math.hypot(r.vx, r.vy) * 0.12);
          else if (personality.id === 'trickster') score += Math.abs(Math.sin(GameState.time * 1.8 + r.x / 170)) * 85;
        }
        if (score < best) { best = score; target = r; canSee = see; }
        if (d < df.hear && r.noiseLevel > (this.aiDiff === 'extra' ? 0.16 : 0.3)) heard = r;
      }
      const d = target ? dist(this.x, this.y, target.x, target.y) : 9999;
      if (canSee) {
        this.lastKnownX = target.x + (this.aiDiff === 'extra' ? clamp(target.vx * 0.18, -90, 90) : 0);
        this.lastKnownY = target.y;
      }
      if (this.beh === 'tracker' && !canSee && World.crumbs.length) {
        const latest = World.crumbs[World.crumbs.length - 1];
        if (latest && dist(this.x, this.y, latest.x, latest.y) < 520) {
          this.lastKnownX = latest.x + clamp(latest.vx * 0.3, -120, 120);
          this.lastKnownY = latest.y;
        }
      }
      const chase = () => { this.state = 'CHASE'; if (this.screechCooldown <= 0) { this.screechCooldown = 4.5; fx({ e: 'spotted', x: this.x, y: this.y }, target); } };
      const investigate = t => { this.lastKnownX = heard.x; this.lastKnownY = heard.y; this.state = 'INVESTIGATE'; this.stateTimer = t; };
      if (this.state === 'RECOVER') { if (this.stateTimer <= 0) { this.state = canSee ? 'CHASE' : 'SEARCH'; this.stateTimer = df.searchTime; } }
      else if (this.state === 'WINDUP') {
        if (this.stateTimer <= 0) {
          if (target) {
            const leadT = (this.aiDiff === 'hard' || this.aiDiff === 'extra') ? 0.08 : 0;
            this.slash(Math.atan2(target.y + target.vy * leadT - this.y, target.x + target.vx * leadT - this.x), runners, fx);
          }
          this.state = 'RECOVER'; this.stateTimer = this.beh === 'titan' ? df.recover * 1.4 : df.recover;
        }
      } else if (this.state === 'WAIT') { if (canSee || heard || d < df.wake) chase(); }
      else if (this.state === 'PATROL') {
        if (canSee) chase(); else if (heard) investigate(df.searchTime);
        if (this.beh === 'trapMaster' && this.lungeCooldown <= 0 && this.grounded && Math.random() < 0.015) this.special(this.facing < 0 ? Math.PI : 0, level, runners, fx, df.spCdScale);
      }
      else if (this.state === 'INVESTIGATE') {
        if (canSee) chase();
        else if (dist(this.x, this.y, this.lastKnownX, this.lastKnownY) < 60 || this.stateTimer <= 0) { this.state = 'SEARCH'; this.stateTimer = df.searchTime; }
      } else if (this.state === 'SEARCH') {
        if (canSee) chase(); else if (heard) investigate(df.searchTime * 0.85); else if (this.stateTimer <= 0) this.state = 'PATROL';
        if (this.beh === 'tracker' && this.lungeCooldown <= 0) this.special(Math.atan2(this.lastKnownY - this.y, this.lastKnownX - this.x), level, runners, fx, df.spCdScale);
      }
      else if (this.state === 'CHASE') {
        if (!canSee && dist(this.x, this.y, this.lastKnownX, this.lastKnownY) < 55) { this.state = 'SEARCH'; this.stateTimer = df.searchTime; }
        else if (d < (MarionetteTwin.merged(this) ? 190 : this.type.range) - 10 && this.attackCooldown <= 0 && canSee && this.spWindup <= 0) {
          this.state = 'WINDUP'; this.stateTimer = (this.beh === 'gunman' ? 0.42 : this.beh === 'stein' || this.beh === 'titan' ? 0.38 : 0.24) * df.windup * (personality ? personality.hunterWindup : 1);
        }
        if (this.state === 'CHASE' && canSee && this.lungeCooldown <= 0 && this.spWindup <= 0) {
          const ai = this.type.ai;
          // マリオネ・ツインは合体後だけ技（糸裂き）を狙って使う。分離中のサインは索敵で自動的に出る
          const use = MarionetteTwin.merged(this) ? d > 120 && d < 520
            : d > (Number.isFinite(ai.useMin) ? ai.useMin : -1) && d < (Number.isFinite(ai.useMax) ? ai.useMax : 420) && (!ai.needsGround || this.grounded);
          if (use) this.special(Math.atan2(target.y - this.y, target.x - this.x), level, runners, fx, df.spCdScale);
        }
      }
      this.skillTick(dt, level, runners, fx);
      let tx = this.x, ty = this.y, sp = 0;
      if (this.state === 'PATROL') {
        const wp = level.waypoints[this.patrolIndex % level.waypoints.length];
        tx = wp.x; ty = wp.y; sp = df.patrolSp;
        if (dist(this.x, this.y, wp.x, wp.y) < 75) this.patrolIndex = (this.patrolIndex + 1) % level.waypoints.length;
      } else if (this.state === 'INVESTIGATE') { tx = this.lastKnownX; ty = this.lastKnownY; sp = df.investSp; }
      else if (this.state === 'SEARCH') { tx = this.lastKnownX + Math.sin(GameState.time * 2.2) * (this.aiDiff === 'extra' ? 210 : 140) * (personality && personality.id === 'trickster' ? 1.6 : 1); ty = this.lastKnownY; sp = df.searchSp; }
      else if (this.state === 'CHASE') {
        if (canSee) { tx = target.x + clamp(target.vx * df.lead, -190, 190); ty = target.y + clamp(target.vy * (df.lead * 0.67), -120, 120); }
        else { const wp = this.bestWaypoint(level.waypoints, this.lastKnownX, this.lastKnownY); tx = wp.x; ty = wp.y; }
        sp = df.chaseSp * (this.speedMul() / this.type.speed) * this.type.speed * (1 + 0.04 * Math.max(0, runners.length - 1)) * (personality ? personality.hunterSpeed : 1);
      } else if (this.state === 'WINDUP' && target) { tx = target.x; ty = target.y; sp = this.aiDiff === 'extra' ? 180 : 110; }
      if (this.spWindup > 0 || this.recoverTimer > 0) sp *= 0.4;
      const mover = EnemySystem.behaviors[this.beh];
      if (mover && mover.move) {
        mover.move(this, { dt, tx, ty, sp, df, level, target }, EnemySystem.env);
        this.collide(dt, level);
        this.animateArms(dt, target, d);
        return;
      }
      if (MarionetteTwin.split(this)) {
        // 索敵担当: 見つけた相手には近づきすぎず、跳ねながら追う
        if (this.state === 'CHASE' && target && canSee && d < 260) { tx = this.x - (Math.sign(target.x - this.x) || 1) * 160; sp *= 0.8; }
        if (this.grounded && sp > 250 && Math.random() < dt * 1.4) { this.vy = -390; this.grounded = false; }
      }
      // ガンマン: 射程に入ったら突っ込まず、少し離れた所で足を止めて撃つ
      if (this.beh === 'gunman' && canSee && target && (this.state === 'CHASE' || this.state === 'WINDUP') && d < 170 && Math.abs(target.y - this.y) < 130) {
        tx = this.x; ty = this.y; sp = 0; this.facing = Math.sign(target.x - this.x) || this.facing; this.vx *= Math.pow(0.004, dt); // 車輪のブレーキ
      }
      const dx = tx - this.x, dy = ty - this.y;
      if (Math.abs(dx) > 12) this.facing = Math.sign(dx);
      const accel = this.beh === 'titan' ? 4.5 : this.boostTimer > 0 ? 5.2 : 7.5;
      if (this.slam > 0) { }
      else if (sp > 0) this.vx = lerp(this.vx, Math.sign(dx) * Math.min(sp, Math.abs(dx) * 4), Math.min(1, accel * dt));
      else this.vx *= Math.pow(0.15, dt);
      const climbBoost = this.beh === 'spidey' ? 1.25 : 1;
      if (this.slam > 0) this.vy += 880 * dt;
      // トリ: 突進中でなければ、行く手をふさぐ低い柵は跳び越える
      else if (this.beh === 'tori' && this.grounded && this.lungeTimer <= 0 && sp > 0 && this.wallAhead(level, 18)) { this.vy = df.leapSp; this.grounded = false; }
      else if ((this.wallAhead(level, 18) || Math.abs(dy) > 75) && dy < -30 && sp > 0) this.vy = lerp(this.vy, df.climbSp * climbBoost, Math.min(1, 8 * dt));
      else if (this.grounded && dy < -95 && sp > 0) { this.vy = df.leapSp; this.grounded = false; }
      else this.vy += (this.beh === 'polly' ? 680 : 880) * dt;
      this.collide(dt, level);
      this.animateArms(dt, target, d);
    }
    wallAhead(level, pad) {
      const px = this.x + this.facing * (this.radius + pad);
      return level.rects.some(r => px >= r.x && px <= r.x + r.w && this.y >= r.y && this.y <= r.y + r.h);
    }
    bestWaypoint(wps, tx, ty) {
      let best = wps[0], score = Infinity;
      for (const wp of wps) {
        const a = dist(wp.x, wp.y, tx, ty), b = dist(this.x, this.y, wp.x, wp.y);
        if (a + b * 0.45 < score && b > 40) { score = a + b * 0.45; best = wp; }
      }
      return best;
    }
    collide(dt, level) {
      this.x += this.vx * dt; this.y += this.vy * dt; this.grounded = false;
      for (const r of level.rects) {
        const cp = closestPointOnRect(this.x, this.y, r), cx = this.x - cp.x, cy = this.y - cp.y, d = Math.hypot(cx, cy);
        if (d < this.radius && d > 0.0001) {
          const nx = cx / d, ny = cy / d;
          this.x += nx * (this.radius - d); this.y += ny * (this.radius - d);
          const vn = this.vx * nx + this.vy * ny;
          if (vn < 0) { this.vx -= vn * nx; this.vy -= vn * ny; }
          if (ny < -0.5) this.grounded = true;
        }
      }
      this.x = clamp(this.x, this.radius, level.width - this.radius);
      this.y = clamp(this.y, this.radius, level.height - this.radius);
      this.stepPhase += Math.hypot(this.vx, this.vy) * dt * 0.04;
    }
    animateArms(dt, target = null, d = 999) {
      const a0 = this.arms[0], a1 = this.arms[1], k = n => Math.min(1, n * dt);
      if (this.slashActiveTimer > 0) {
        const reach = MarionetteTwin.merged(this) ? 215 : this.beh === 'gunman' ? 70 : this.type.range;
        a0.hx = lerp(a0.hx, this.x + Math.cos(this.slashAngle) * reach, k(28)); a0.hy = lerp(a0.hy, this.y + Math.sin(this.slashAngle) * reach, k(28));
        a1.hx = lerp(a1.hx, this.x - this.facing * 50, k(12)); a1.hy = lerp(a1.hy, this.y + 30, k(12)); return;
      }
      if ((this.state === 'WINDUP' || this.slashWindup > 0) && target) {
        const a = Math.atan2(target.y - this.y, target.x - this.x);
        a0.hx = lerp(a0.hx, this.x - Math.cos(a) * 75, k(18)); a0.hy = lerp(a0.hy, this.y - Math.sin(a) * 75 - 30, k(18)); return;
      }
      if (this.spWindup > 0 && (this.beh === 'stein' || this.beh === 'titan')) {
        a0.hx = lerp(a0.hx, this.x + this.facing * 45, k(16)); a0.hy = lerp(a0.hy, this.y - 110, k(16));
        a1.hx = lerp(a1.hx, this.x - this.facing * 45, k(16)); a1.hy = lerp(a1.hy, this.y - 110, k(16)); return;
      }
      const reach = (this.state === 'CHASE' && d < 290) ? 130 : 85;
      a0.hx = lerp(a0.hx, this.x + this.facing * reach, k(8)); a0.hy = lerp(a0.hy, this.y + 26 + Math.sin(GameState.time * 3.3) * 24, k(8));
      a1.hx = lerp(a1.hx, this.x - this.facing * 65, k(8)); a1.hy = lerp(a1.hy, this.y + 38 + Math.cos(GameState.time * 2.8) * 24, k(8));
    }
    draw(c) { HunterArt.draw(c, this); }
    drawEyes(c) { HunterArt.drawGlow(c, this); }
  }

  const glowCache = new Map();
  function glowSprite(color) {
    let s = glowCache.get(color);
    if (!s) {
      s = document.createElement('canvas'); s.width = s.height = 64;
      const g = s.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, color + 'aa'); gr.addColorStop(1, color + '00');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); glowCache.set(color, s);
    }
    return s;
  }
  function holeSprite(stops) {
    const s = document.createElement('canvas'); s.width = s.height = 128;
    const g = s.getContext('2d'), gr = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    for (const [o, a] of stops) gr.addColorStop(o, `rgba(0,0,0,${a})`);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return s;
  }
  const actorHole = holeSprite([[0, 1], [0.55, 0.72], [1, 0]]);
  const lampHole = holeSprite([[0, 0.92], [1, 0]]);

  // =========================================================================
  // WORLD, TRAPS & SCENT CRUMBS
  // =========================================================================
  const MAX_PLAYERS = 6, MAX_HUNTERS = 1, STEP = 1 / 120;
  const World = { level: null, actors: [], keys: 0, door: false, cp: { x: 0, y: 0 }, round: 0, over: null, hist: [], histTimer: 0, traps: [], trapSeq: 1, crumbs: [], crumbTimer: 0, hz: [] };
  let myId = 'me';
  const me = () => World.actors.find(a => a.id === myId) || null;
  const runnersOf = () => World.actors.filter(a => a.role === 'runner');
  const huntersOf = () => World.actors.filter(a => a.role === 'hunter');
  const aliveBodies = () => World.actors.filter(a => a.role === 'runner' && a.status === 'alive').map(a => a.body);
  const isOnline = () => GameState.netMode === 'host' || GameState.netMode === 'guest';

  function addTrap(kind, x, y, owner) {
    const max = kind === 'web' ? 3 : 5;
    const owned = World.traps.filter(t => t.kind === kind);
    while (owned.length >= max) {
      const oldest = owned.shift();
      World.traps = World.traps.filter(t => t !== oldest);
    }
    World.traps.push({ id: World.trapSeq++, kind, x: Math.round(x), y: Math.round(y), ttl: kind === 'web' ? 14 : 35, owner });
  }

  function makeActor(info, index) {
    const lv = World.level, role = info.role;
    const skin = cleanSkin(role, info.skins && info.skins[role]);
    if (role === 'runner' && lv.tutorial) skin.tribe = 'arm';
    const spawn = role === 'runner' ? lv.spawn : lv.hunterSpawn;
    const x = info.x !== undefined ? info.x : spawn.x + (index % 4) * (role === 'runner' ? 34 : 60);
    const y = info.y !== undefined ? info.y : spawn.y;
    const kind = validKind(info.kind) ? info.kind : stageKind(GameState.stageIndex);
    const wait = !!info.ai && GameState.netMode === 'solo' && GameState.soloRole === 'runner' && lv.hunterStartWait;
    const playerHunterClimb = role === 'hunter' && !info.ai && (isOnline() || GameState.netMode === 'solo');
    const body = role === 'runner' ? new Runner(x, y, skin) : new Hunter(x, y, wait, skin, kind, playerHunterClimb);
    body.isAi = !!info.ai;
    body.aiDiff = validDiff(info.diff) ? info.diff : (GameState.aiDiff || 'normal');
    const personality = botPersonality(info.personality);
    body.aiPersonality = personality ? personality.id : null;
    if (!info.ai && window.ShopSystem && window.ShopSystem.ready) {
      const mods = window.ShopSystem.computeStatMods(info.medals, isOnline());
      body.applyMedals(mods);
    }
    return { id: info.id, name: info.name || '', role, ai: !!info.ai, personality: personality ? personality.id : null, personalityName: personality ? personality.trait : '', skins: info.skins, medals: Array.isArray(info.medals) ? info.medals.slice(0, 3) : [], body, status: 'alive', revive: 0,
      input: null, seq: 0, inAt: 0, jc: 0, sc: 0, lc: 0, pj: false, ps: false, pl: false, atkVt: undefined,
      buf: [], trailT: 0, visOffX: 0, visOffY: 0, poseReady: false };
  }

  function addRoutes(lv) {
    const bars = [], keep = [lv.spawn, lv.hunterSpawn, { x: lv.exitDoor.x + 35, y: lv.exitDoor.y + 75 }, ...lv.keys, ...lv.checkpoints, ...(lv.waypoints || [])];
    const clear = (x, y, w) => !lv.rects.some(r => x < r.x + r.w + 70 && x + w > r.x - 70 && y < r.y + r.h + 105 && y + 24 > r.y - 105)
      && !keep.some(p => p.x > x - 90 && p.x < x + w + 90 && p.y > y - 110 && p.y < y + 130);
    for (let x = 420, last = -999; x < lv.width - 420 && bars.length < 6; x += 40) {
      if (x - last < 520) continue;
      for (let y = 240; y < lv.height - 300; y += 30) {
        if (!clear(x, y, 160)) continue;
        if (!lv.rects.some(r => r.y > y + 130 && r.y < y + 330 && r.x < x + 300 && r.x + r.w > x - 140)) continue;
        bars.push({ x, y, w: 160, h: 24, style: 'pipe', route: true }); last = x; break;
      }
    }
    lv.rects.push(...bars);
    return lv;
  }

  MarionetteTwin.install({
    World, audio, particles,
    frenzy: () => Frenzy.on(),
    lineOfSight: hasLineOfSight,
    time: () => GameState.time,
    focus: () => { const f = focusActor(); return f && f.body; },
    ownerOf: body => { const a = World.actors.find(q => q.body === body); return a && a.id; },
    hurt(ownerId, r, dmg, kx, ky, k) { const a = World.actors.find(q => q.id === ownerId) || huntersOf()[0]; if (a) a.body.damage(r, dmg, kx, ky, fxFor(a), k); },
    shake: v => addCameraShake(v),
    flash: v => { GameState.scareFlash = Math.max(GameState.scareFlash, v); GameState.glitchTimer = 0.3; },
    announce: (text, sec) => showToast(text, sec)
  });
  Frenzy.install({
    World, GameState,
    inTutorial: () => !!Feat.tut.active,
    debris: (x, y, w) => particles.debris(x, y, Math.min(24, Math.round(w / 12)), '#8a7a8a', 280),
    announce() {
      showToast('発狂モード！ 鬼が凶暴化し、足場が崩れ始めた', 3.2);
      audio.playFrenzy(); addCameraShake(20); buzz(120);
      GameState.scareFlash = 0.35; GameState.glitchTimer = 0.35;
      for (const a of huntersOf()) { particles.ring(a.body.x, a.body.y, '#ff1428', 320, 0.7); particles.text(a.body.x, a.body.y - 110, '発狂!!', '#ff1428', 44); }
    }
  });
  function loadStage(index, roster) {
    GameState.stageIndex = clamp(index, 0, StageSystem.count - 1);
    World.level = Feat.tut.takeLevel() || addRoutes(StageSystem.build(GameState.stageIndex));
    let ri = 0, hi = 0;
    World.actors = roster.map(p => makeActor(p, p.role === 'runner' ? ri++ : hi++));
    World.keys = 0; World.door = false; World.over = null;
    World.cp = { x: World.level.spawn.x, y: World.level.spawn.y };
    World.hist = []; World.histTimer = 0; World.traps = []; World.trapSeq = 1; World.crumbs = []; World.crumbTimer = 0; World.hz = []; VisualFx.reset(); World.frenzyOn = false; World.frenzyT = 0; World.seal = 0; World.sealUsed = false; World.sealShown = false; World.twinSlash = 0;
    particles.clear(); acc = 0;
    GameState.scareFlash = 0; GameState.glitchTimer = 0; GameState.hitstop = 0; GameState.slowmo = 0;
    const f = focusActor().body;
    Camera.x = clampCamAxis(f.x - VIEW_W * 0.5, World.level.width, VIEW_W);
    Camera.y = clampCamAxis(f.y - VIEW_H * 0.5, World.level.height, VIEW_H);
    Camera.zoom = 1; Camera.shake = 0;
    GuestSync.reset();
    const boss = huntersOf()[0];
    const diffTag = boss && boss.ai ? ` [${(AI_DIFFS[boss.body.aiDiff] || AI_DIFFS.normal).label}]` : '';
    showToast(boss ? `${World.level.name}  ／  鬼: ${boss.body.type.name}${diffTag}` : World.level.name, 2.8);
    if (boss && boss.body.type.roleTag.includes('最強')) {
      GameState.scareFlash = 0.3; addCameraShake(12); particles.text(boss.body.x, boss.body.y - 120, '★ 最強の鬼 ★', '#ffd34a', 30);
      audio.tone('sawtooth', 98, 49, 0.9, 0.22); audio.tone('sawtooth', 147, 73, 0.9, 0.18, 0.12);
    }
    updateTouchVisibility(); updateHUD(true); Feat.onLoad(); setTimeout(updateTouchVisibility, 120);
  }

  function soloRoster() {
    const role = GameState.soloRole, diff = GameState.aiDiff || 'normal', kind = GameState.soloHunterKind;
    const eqMedals = window.ShopSystem ? window.ShopSystem.getEquippedMedals() : [];
    const mine = { id: 'me', name: '', role, kind: role === 'hunter' ? kind : undefined, skins: Profile.skins, medals: eqMedals };
    return role === 'runner'
      ? [mine, { id: 'ai', role: 'hunter', kind, ai: true, diff, skins: cleanSkins(null) }]
      : [{ id: 'ai', role: 'runner', ai: true, diff, skins: cleanSkins(null) }, mine];
  }
  const versusRoster = () => [
    { id: 'me', name: '1P', role: 'runner', skins: Profile.skins, medals: window.ShopSystem ? window.ShopSystem.getEquippedMedals() : [] },
    { id: 'p2', name: '2P', role: 'hunter', kind: GameState.soloHunterKind, skins: Profile.skins, medals: [] }
  ];

  function focusActor() {
    const m = me();
    if (m && (m.role === 'hunter' || m.status === 'alive')) return m;
    return World.actors.find(a => a.role === 'runner' && a.status === 'alive') || m || World.actors[0];
  }

  // =========================================================================
  // HAZARDS
  // =========================================================================
  function updateHazards(dt, auth) {
    const lv = World.level, src = huntersOf()[0];
    if (!lv || !src) return;
    Frenzy.step(dt);
    MarionetteTwin.step(dt, auth);
    const solid = (x, y) => lv.rects.some(q => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h);
    const runners = runnersOf().filter(a => a.status === 'alive');
    for (let i = World.hz.length - 1; i >= 0; i--) {
      const z = World.hz[i];
      const custom = EnemySystem.hazards[z.h];
      if (custom) { if (custom.update(z, dt, auth, EnemySystem.env)) World.hz.splice(i, 1); continue; }
      if (z.h === 'aim') {
        const by = World.actors.find(a => a.id === z.o); if (by) { z.x = by.body.x; z.y = by.body.y; }
      }
      if (z.delay > 0) { z.delay -= dt; continue; }
      z.t += dt;
      let dead = z.t >= z.life;
      if (z.h === 'wave') { z.x += z.vx * dt; if (solid(z.x, z.y - 14) || !solid(z.x, z.y + 3)) dead = true; }
      else if (z.h === 'dart') { z.x += z.vx * dt; z.y += z.vy * dt; if (solid(z.x, z.y)) { dead = true; particles.burst(z.x, z.y, 6, '#ff5068', 120, 2.5, 0.25); } }
      if (z.h === 'toss' && dead && auth) addTrap('trap', z.tx, z.ty, src.body);
      if (z.h === 'rock' && !z.landed && z.t > 0.02) { z.landed = 1; particles.debris(z.x, z.y, 14, '#8d877c', 320); particles.ring(z.x, z.y, '#e6b431', 60, 0.25); audio.playHeavyThud(); addCameraShake(5); }
      if (z.h === 'hand' && !z.landed) { z.landed = 1; audio.skill('blink', 'impact'); particles.burst(z.x, z.y + 14, 14, '#3f5872', 220, 4, 0.4); }
      if (z.dmg) for (const a of runners) {
        const r = a.body;
        if (z.hit.has(r)) continue;
        const d = dist(z.x, z.y, r.x, r.y);
        let hit = false, close = false, kx = 0, ky = 0;
        if (z.h === 'wave') {
          const dx = Math.abs(r.x - z.x), low = r.y + r.radius > z.y - 34 && r.y - r.radius < z.y + 6;
          hit = dx < r.radius + 16 && low; close = dx < 30; kx = Math.sign(z.vx) * 420; ky = -460;
        } else if (z.h === 'ring') {
          const R = z.r * Math.min(1, z.t / z.life);
          hit = Math.abs(d - R) < r.radius + 14 && hasLineOfSight(z.x, z.y, r.x, r.y, lv.rects); close = d < z.r + 100;
          kx = (r.x - z.x) / (d || 1) * 620; ky = (r.y - z.y) / (d || 1) * 320 - 260;
        } else if (z.h === 'dart') {
          hit = d < r.radius + 9; close = d < r.radius + 55; kx = Math.sign(z.vx) * 260; ky = -180;
        } else if (z.h === 'spin') {
          hit = d < z.r; close = d < z.r + 90; kx = Math.sign(r.x - z.x || 1) * 520; ky = -380;
        } else {
          hit = z.t < 0.16 && d < z.r + r.radius * 0.5; close = d < z.r + 80;
          kx = z.h === 'hand' ? 0 : Math.sign(r.x - z.x || 1) * 440; ky = z.h === 'hand' ? -220 : -420;
        }
        if (hit && r.invuln <= 0) {
          z.hit.add(r); z.near.delete(r);
          if (auth) {
            const fx = fxFor(src);
            src.body.damage(r, z.dmg, kx, ky, fx, z.k);
            const esc = r.mods ? (r.mods.escape_resist || 0) : 0;
            const t = { shout: 1.4, blink: 1.6, polly: 1.2, tracker: 1.0 }[KINDS[z.k].behavior] || 0;
            if (t) { const dtSlow = t / (1 + esc * 0.8); r.slow = Math.max(r.slow, dtSlow); fx({ e: 'slow', x: r.x, y: r.y, dur: dtSlow }, r); }
          }
          if (z.h === 'dart') dead = true;
        } else if (close && !hit) z.near.set(r, 1);
      }
      if (dead) {
        if (auth && z.dmg) for (const r of z.near.keys()) if (!z.hit.has(r) && r.invuln <= 0) fxFor(src)({ e: 'dodge', x: r.x, y: r.y - 40 }, r);
        World.hz.splice(i, 1);
      }
    }
  }
  function chainTraps(x, y, owner) {
    const linked = World.traps.filter(t => t.kind === 'trap' && dist(x, y, t.x, t.y) < 170);
    if (!linked.length) return;
    World.traps = World.traps.filter(t => !linked.includes(t));
    emit(owner, { e: 'hz', list: linked.map((t, i) => ({ h: 'burst', k: 7, x: t.x, y: t.y - 8, r: 62, delay: 0.22 + i * 0.1, life: 0.25, dmg: owner.body.power(10) })) });
  }
  function drawHazards(c) {
    const TAU = Math.PI * 2;
    for (const z of World.hz) {
      const k = clamp(z.t / z.life, 0, 1), col = KINDS[z.k].eye;
      const custom = EnemySystem.hazards[z.h];
      if (custom) { c.save(); custom.draw(c, z, EnemySystem.env); c.restore(); continue; }
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
      const line = (pts, w, color) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let n = 2; n < pts.length; n += 2) c.lineTo(pts[n], pts[n + 1]); c.strokeStyle = color; c.lineWidth = w; c.stroke(); };
      const circle = (x, y, r, color, w) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.strokeStyle = color; c.lineWidth = w; c.stroke(); };
      if (z.h === 'aim') {
        c.globalAlpha = 0.35 + 0.45 * k; c.setLineDash([12, 9]);
        for (const o of KINDS[z.k].behavior === 'tracker' ? [-0.19, 0, 0.19] : [0]) line([z.x, z.y, z.x + Math.cos(z.a + o) * z.len, z.y + Math.sin(z.a + o) * z.len], ['tackle', 'tori'].includes(KINDS[z.k].behavior) ? 8 : 3, ['tackle', 'tori'].includes(KINDS[z.k].behavior) ? '#ff2a40' : col);
      } else if (z.delay > 0) {
        if (z.h === 'hand' || z.h === 'rock') {
          c.globalAlpha = 0.85; c.setLineDash([7, 6]); circle(z.x, z.y, z.r, z.h === 'hand' ? '#d838ff' : '#e6b431', 3); c.setLineDash([]);
          c.globalAlpha = 0.22; c.fillStyle = z.h === 'hand' ? '#d838ff' : '#e6b431'; c.beginPath(); c.arc(z.x, z.y, z.r * clamp(1 - z.delay, 0.15, 1), 0, TAU); c.fill();
        } else if (z.h === 'ring') { c.globalAlpha = 0.75; c.setLineDash([10, 8]); circle(z.x, z.y, 46 + Math.sin(GameState.time * 14) * 6, '#ff7a22', 4); c.setLineDash([]);
        } else if (z.h === 'wave') { c.globalAlpha = 0.8; line([z.x - 16, z.y - 3, z.x + 16, z.y - 3], 5, '#ff7a22'); line([z.x, z.y - 22, z.x, z.y - 10], 4, '#ff2a40');
        } else if (z.h === 'dart') { c.globalAlpha = 0.4; c.setLineDash([10, 9]); line([z.x, z.y, z.x + z.vx * 0.6, z.y + z.vy * 0.6], 2.5, '#d8f25a'); c.setLineDash([]);
        } else if (z.h === 'thread') { c.globalAlpha = 0.45; c.setLineDash([8, 8]); line([z.x, z.y, z.tx, z.ty], 2, '#ff4fd8'); c.setLineDash([]);
        } else if (z.h === 'spin' || z.h === 'burst') { c.globalAlpha = 0.7; c.setLineDash([7, 6]); circle(z.x, z.y, z.r, col, 3); }
      } else if (z.h === 'thread') {
        c.globalAlpha = 1 - k; line([z.x, z.y, z.tx, z.ty], 4, '#eef0ff'); line([z.x, z.y, z.tx, z.ty], 1.5, '#ff4fd8');
      } else if (z.h === 'wave') {
        const d = Math.sign(z.vx);
        c.fillStyle = '#c9bfa8'; c.strokeStyle = '#000'; c.lineWidth = 2.5;
        for (let n = 0; n < 3; n++) { const x = z.x - d * n * 18, h = 38 - n * 9; c.globalAlpha = (1 - k * 0.5) * (1 - n * 0.25); c.beginPath(); c.moveTo(x - 11, z.y); c.lineTo(x + d * 5, z.y - h); c.lineTo(x + 11, z.y); c.closePath(); c.fill(); c.stroke(); }
        line([z.x, z.y, z.x - d * 60, z.y], 4, '#c6e04a');
      } else if (z.h === 'ring') {
        const R = z.r * k;
        c.globalAlpha = 1 - k * 0.6; circle(z.x, z.y, R, '#ff7a22', 10); circle(z.x, z.y, Math.max(1, R - 18), '#ff2a40', 4);
        if (!lowFx) for (let n = 0; n < 14; n++) { const a = n * TAU / 14 + z.t * 3; line([z.x + Math.cos(a) * (R - 36), z.y + Math.sin(a) * (R - 36), z.x + Math.cos(a) * (R - 8), z.y + Math.sin(a) * (R - 8)], 3, '#ffdd88'); }
      } else if (z.h === 'spin') {
        c.globalAlpha = 1 - k * 0.5;
        for (let n = 0; n < 3; n++) { const a = k * 11 + n * TAU / 3; c.beginPath(); c.arc(z.x, z.y, z.r * (0.62 + n * 0.16), a, a + 1.7); c.strokeStyle = n === 1 ? '#7fd8ff' : '#e4ebf1'; c.lineWidth = 15 - n * 3; c.stroke(); }
      } else if (z.h === 'dart') {
        const g = Math.atan2(z.vy, z.vx);
        c.translate(z.x, z.y); c.rotate(g); line([-44, 0, 0, 0], 5, 'rgba(255,42,64,0.45)'); line([-18, 0, 4, 0], 4, '#d8f25a');
        c.fillStyle = '#ff2a40'; c.beginPath(); c.moveTo(14, 0); c.lineTo(0, -6); c.lineTo(3, 0); c.lineTo(0, 6); c.closePath(); c.fill();
      } else if (z.h === 'toss') {
        const x = lerp(z.x, z.tx, k), y = lerp(z.y, z.ty, k) - Math.sin(k * Math.PI) * 90;
        c.translate(x, y); c.rotate(z.t * 18); line([-13, 0, 13, 0], 7, '#000'); line([-13, 0, 13, 0], 4, '#ffaa33'); line([-9, 0, -6, -8, -3, 0, 3, 0, 6, -8, 9, 0], 2.5, '#e8e2d8');
      } else if (z.h === 'hand') {
        const up = Math.sin(Math.min(1, k * 1.6) * Math.PI / 2) * 74;
        c.globalAlpha = 1 - Math.max(0, k - 0.6) * 2;
        for (const i of [-1, 0, 1]) { const x = z.x + i * 22, y = z.y + 26; line([x, y, x - i * 8, y - up * 0.55, x - i * 16, y - up], 11, '#000'); line([x, y, x - i * 8, y - up * 0.55, x - i * 16, y - up], 6, '#3f5872'); for (const o of [-9, 0, 9]) line([x - i * 16, y - up, x - i * 16 + o, y - up - 13], 3, '#a8dcff'); }
      } else if (z.h === 'rock') {
        const y = z.y - Math.max(0, 1 - z.t * 9) * 220;
        c.globalAlpha = 1 - Math.max(0, k - 0.5) * 2; c.fillStyle = '#77726a'; c.strokeStyle = '#000'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(z.x - 32, y); c.lineTo(z.x - 22, y - 40); c.lineTo(z.x - 2, y - 52); c.lineTo(z.x + 26, y - 34); c.lineTo(z.x + 34, y); c.closePath(); c.fill(); c.stroke(); line([z.x - 6, y - 46, z.x + 4, y - 24, z.x - 4, y - 6], 2, '#e6b431');
      } else if (z.h === 'burst') {
        c.globalAlpha = 1 - k; circle(z.x, z.y, z.r * (0.35 + k * 0.65), col, 9 * (1 - k) + 2);
        for (let n = 0; n < 9; n++) { const a = n * TAU / 9; line([z.x + Math.cos(a) * z.r * 0.25, z.y + Math.sin(a) * z.r * 0.25, z.x + Math.cos(a) * z.r * (0.45 + k * 0.5), z.y + Math.sin(a) * z.r * (0.45 + k * 0.5)], 4, col); }
      }
      c.restore();
    }
  }

  // =========================================================================
  // EFFECTS
  // =========================================================================
  function buzz(ms) { if (Settings.vibrate && isTouchDevice && navigator.vibrate) { try { navigator.vibrate(ms); } catch (_) {} } }
  function playFx(ev) {
    Feat.onFx(ev);
    const who = World.actors.find(a => a.id === ev.id);
    const f = focusActor(); if (!f) return;
    const mine = ev.by === myId || ev.id === myId;
    if (ev.e === 'special') { const by = World.actors.find(a => a.id === ev.by); if (by) { by.body.fxCastAt = GameState.time; if (by.role === 'hunter') VisualFx.ability(by.body.x, by.body.y, by.body.beh); } }
    if (ev.e === 'hurt' || ev.e === 'down') {
      // 一番近い鬼のテーマで命中／捕獲の演出を出す（表示のみ）
      let src = null, best = Infinity;
      for (const a of huntersOf()) { const q = dist(a.body.x, a.body.y, ev.x, ev.y); if (q < best) { best = q; src = a.body; } }
      const focus = focusActor();
      const local = !!focus && (focus.id === ev.id || focus.body === src);
      if (src) VisualFx.strike(ev.x, ev.y, src.beh, ev.e === 'down', local);
    }
    if (ev.e === 'hz') {
      for (const z of ev.list) {
        const custom = EnemySystem.behaviors[KINDS[z.k] && KINDS[z.k].behavior];
        if (custom && custom.onSpawn) World.hz = World.hz.filter(old => custom.onSpawn({ h: old.h, o: old.o }, { h: z.h, o: ev.by }));
        World.hz.push(Object.assign({}, z, { o: ev.by, t: 0, hit: new Set(), near: new Map() }));
      }
      return;
    }
    if (who && ev.e === 'hurt') { who.body.hurtAt = GameState.time; who.body.hurtKx = ev.kx; }
    if (who && ev.e === 'spotted') who.body.surprisedAt = GameState.time;
    const d = dist(f.body.x, f.body.y, ev.x || f.body.x, ev.y || f.body.y);
    const near = mine || d < 750, offline = !isOnline();
    switch (ev.e) {
      case 'jump': particles.burst(ev.x, ev.y, 16, '#ede6f2', 210, 4.5, 0.38); particles.ring(ev.x, ev.y, '#ede6f2', 46, 0.25);
        if (near) audio.playJump(); if (mine) { addCameraShake(4.5); buzz(12); }
        if (ev.frog) {
          if (near) audio.tone('sine', 170 + ev.p * 60, 520 + ev.p * 420, 0.16 + ev.p * 0.12, 0.2);
          if (ev.p > 0.25) {
            particles.ring(ev.x, ev.y, '#8dff7a', 50 + ev.p * 80, 0.35); particles.burst(ev.x, ev.y, Math.round(10 + ev.p * 22), '#b9ff9a', 200 + ev.p * 240, 4, 0.45);
            if (near) audio.noise('bandpass', 500, 2600, 0.22, 0.16 * ev.p, 0, 3);
            if (mine) { addCameraShake(ev.p * 7); buzz(Math.round(14 + ev.p * 20)); }
          }
        }
        break;
      case 'chargemax': particles.ring(ev.x, ev.y, '#fff27a', 58, 0.3); particles.burst(ev.x, ev.y, 14, '#fff27a', 190, 3, 0.35);
        if (near) { audio.tone('triangle', 880, 1320, 0.09, 0.16); audio.tone('triangle', 1320, 1760, 0.12, 0.12, 0.07); } if (mine) buzz(18); break;
      case 'frogland': {
        const q = clamp((ev.h - 90) / 450, 0, 1);
        particles.burst(ev.x, ev.y, Math.round(6 + q * 26), '#c9b89a', 120 + q * 260, 3 + q * 2, 0.3 + q * 0.3);
        if (q > 0.2) particles.ring(ev.x, ev.y, '#d9ffd0', 40 + q * 100, 0.3 + q * 0.15);
        if (q > 0.65) particles.debris(ev.x, ev.y - 4, 10, '#8a7a8a', 240);
        if (near) { audio.tone('sine', 150 - q * 60, 40, 0.14 + q * 0.18, 0.18 + q * 0.3); audio.noise('lowpass', 900, 90, 0.14 + q * 0.2, 0.12 + q * 0.26); }
        if (mine && q > 0.25) { addCameraShake(q * 11); buzz(Math.round(q * 36)); }
        break;
      }
      case 'grip': particles.burst(ev.x, ev.y, 8, '#cfc3da', 130, 2.8, 0.26); particles.ring(ev.x, ev.y, '#4ee47a', 24, 0.2);
        if (near) audio.playGrip(!!ev.metal); if (mine) { addCameraShake(2); buzz(8); } break;
      case 'release': if (near) audio.playRelease(); if (ev.fast) particles.burst(ev.x, ev.y, 10, '#4ee47a', 220, 3, 0.3); break;
      case 'land': particles.burst(ev.x, ev.y, ev.hard ? 18 : 8, '#a89bb8', ev.hard ? 220 : 120, 3, 0.3);
        if (ev.hard) { particles.ring(ev.x, ev.y, '#a89bb8', 70, 0.3); if (mine) { addCameraShake(9); buzz(25); } } break;
      case 'combo': if (near) { particles.text(ev.x, ev.y, `SWING x${ev.n}!`, ev.n >= 5 ? '#ff2a40' : '#f5b942', 20 + Math.min(ev.n, 8) * 2); audio.playCombo(ev.n); }
        particles.ring(ev.x, ev.y + 40, '#f5b942', 40 + ev.n * 8, 0.3); break;
      case 'slash': {
        const biter = World.actors.find(a => a.id === ev.by);
        if (biter && biter.body.beh === 'tori') { const bx = ev.x + Math.cos(ev.a) * ev.reach * 0.7, by = ev.y + Math.sin(ev.a) * ev.reach * 0.7; particles.text(bx, by - 30, 'ガブッ!', '#ffd34a', 24); particles.burst(bx, by, 10, '#e8d27a', 200, 3, 0.25); }
        else particles.addSlashArc(ev.x, ev.y, ev.a, (ev.reach || 215) * 0.55);
      }
        if (near) audio.playSlash(!!ev.hit); if (ev.by === myId) addCameraShake(ev.hit ? 14 : 5); break;
      case 'hurt': {
        particles.burst(ev.x, ev.y, 26, '#ff2a40', 340, 4.5, 0.5); particles.ring(ev.x, ev.y, '#fff', 90, 0.22);
        particles.text(ev.x, ev.y - 34, ev.by === myId ? 'HIT!' : `-${ev.dmg || 38}`, '#ff2a40', 30);
        if (ev.id === myId) { GameState.scareFlash = 0.26; GameState.glitchTimer = 0.18; addCameraShake(16); buzz(60); }
        else if (ev.by === myId) { addCameraShake(12); buzz(35); }
        const dir = Math.sign(ev.kx || 0), col = KINDS[ev.k] ? KINDS[ev.k].eye : '#ff2a40';
        particles.debris(ev.x, ev.y, 18, col, 420, dir); particles.debris(ev.x, ev.y + 10, 8, '#a89bb8', 260, dir);
        particles.ring(ev.x, ev.y, col, 60, 0.3);
        for (let i = 1; i <= (lowFx ? 4 : 9); i++) particles.emit(ev.x + dir * i * 11, ev.y - i * 3, (ev.kx || 0) * 0.5, -60, '#fff', 4.5 - i * 0.35, 0.16 + i * 0.012, 0);
        if (Settings.hitstop && offline && mine) GameState.hitstop = (ev.dmg || 0) >= 30 ? 0.1 : 0.07;
        break;
      }
      case 'recover': particles.ring(ev.x, ev.y, '#45c8ff', 56, 0.3); if (mine) { particles.text(ev.x, ev.y - 34, 'RECOVER!', '#4ee47a', 24); audio.playCombo(4); addCameraShake(4); } break;
      case 'dodge': if (ev.id === myId) { particles.ring(ev.x, ev.y + 40, '#45c8ff', 74, 0.3); particles.burst(ev.x, ev.y + 40, 14, '#9fe8ff', 260, 3, 0.35); particles.text(ev.x, ev.y, 'DODGE!', '#45c8ff', 28); audio.playCombo(7); if (offline && GameState.netMode === 'solo') GameState.slowmo = 0.3; } break;
      case 'impact': {
        const col = KINDS[ev.k].eye;
        particles.ring(ev.x, ev.y, col, ev.r, 0.4); particles.ring(ev.x, ev.y, '#ede6f2', ev.r * 0.6, 0.25);
        particles.debris(ev.x, ev.y, ev.r > 100 ? 34 : 10, KINDS[ev.k].behavior === 'titan' ? '#8d877c' : '#a89bb8', ev.r > 100 ? 440 : 240);
        if (near) { audio.skill(KINDS[ev.k].behavior, 'impact'); addCameraShake(KINDS[ev.k].behavior === 'titan' ? 22 : ev.r > 100 ? 14 : 6); }
        break;
      }
      case 'sp_prep': {
        if (near) { if (ev.kind === 99) audio.playTelegraph(); else audio.skill(KINDS[ev.kind].behavior, 'prep'); }
        if (ev.kind === 99) { particles.prep(ev.wx, ev.wy, '#ff2a40', 80, ev.dur); break; }
        const col = KINDS[ev.kind] ? KINDS[ev.kind].eye : '#f5b942';
        const kd = KINDS[ev.kind], rad = kd.ai.prepRadius || (kd.params && kd.params.radius) || 60;
        particles.prep(ev.x, ev.y, col, rad, ev.dur);
        if (kd.behavior === 'polly') particles.prep(ev.wx, ev.wy, col, 155, ev.dur);
        if (ev.pts) for (const q of ev.pts) particles.prep(q.x, q.y, col, 30, ev.dur + 0.4);
        if (['tackle', 'spidey', 'tracker', 'tori', 'gunman'].includes(kd.behavior)) World.hz.push({ h: 'aim', k: ev.kind, o: ev.by, x: ev.x, y: ev.y, a: ev.a, len: (kd.params && kd.params.aimLength) || (kd.behavior === 'spidey' ? 480 : 540), t: 0, life: ev.dur, hit: new Set(), near: new Map() });
        break;
      }
      case 'special': {
        const k = ev.kind, col = KINDS[k] ? KINDS[k].eye : '#fff';
        const beh = KINDS[k] && KINDS[k].behavior;
        if (near) audio.skill(beh, 'cast');
        if (ev.by === myId) { addCameraShake(beh === 'stein' || beh === 'titan' ? 16 : 8); buzz(20); }
        if (Frenzy.on() && Frenzy.SKILLS[beh]) particles.text(ev.x, ev.y - 70, Frenzy.SKILLS[beh] + '!!', '#ff2a40', 34);
        else particles.text(ev.x, ev.y - 70, KINDS[k].sp + '!', col, 26);
        if (beh === 'tackle') { particles.ring(ev.x, ev.y, '#ff2a40', 120, 0.38); particles.debris(ev.x, ev.y + 30, 16, '#2a1d33', 300); }
        else if (beh === 'stein') { particles.ring(ev.x, ev.y, '#b6ff3b', 225, 0.42); particles.burst(ev.x, ev.y + 30, 30, '#a89bb8', 400, 5, 0.6); particles.debris(ev.x, ev.y + 30, 34, '#6e6a58', 520); if (near) addCameraShake(20); }
        else if (beh === 'spidey') { const n = 34; for (let i = 0; i <= n; i++) particles.emit(lerp(ev.x, ev.x2, i / n), lerp(ev.y, ev.y2, i / n), 0, 0, '#eef0ff', 2.6, 0.35, 0); particles.ring(ev.x2, ev.y2, '#eef0ff', 50, 0.3); }
        else if (beh === 'blink') { particles.ring(ev.x, ev.y, col, 520, 0.6); particles.burst(ev.x, ev.y - 10, 40, '#07090f', 300, 6, 0.6); }
        else if (beh === 'polly') { particles.burst(ev.x, ev.y, 26, col, 200, 4, 0.45); particles.burst(ev.x2, ev.y2, 32, col, 220, 4, 0.5); particles.ring(ev.x2, ev.y2, col, 90, 0.32); }
        else if (beh === 'shout') { particles.ring(ev.x, ev.y, '#ffdd33', 400, 0.55); particles.ring(ev.x, ev.y, '#ff2a40', 300, 0.45); if (near) addCameraShake(18); }
        else if (beh === 'tracker') { particles.ring(ev.x, ev.y, '#4ee47a', 140, 0.4); }
        else if (beh === 'trapMaster') { particles.ring(ev.x2, ev.y2, '#ffaa33', 48, 0.3); }
        else if (beh === 'speedDemon') { particles.ring(ev.x, ev.y, '#45e6ff', 130, 0.35); particles.burst(ev.x, ev.y, 24, '#45e6ff', 260, 3.5, 0.4); }
        else if (beh === 'titan') { particles.ring(ev.x, ev.y + 30, '#e6b431', 90, 0.3); particles.debris(ev.x, ev.y + 34, 24, '#8d877c', 360); }
        else if (EnemySystem.behaviors[beh] && EnemySystem.behaviors[beh].onCastFx) EnemySystem.behaviors[beh].onCastFx(ev, EnemySystem.env);
        break;
      }
      case 'trap_hit': particles.burst(ev.x, ev.y, 22, ev.kind === 'web' ? '#eef0ff' : '#ffaa33', 220, 4, 0.45);
        particles.text(ev.x, ev.y - 30, ev.kind === 'web' ? 'WEB!' : 'TRAPPED!', '#ff2a40', 26);
        if (near) audio.skill(ev.kind === 'web' ? 'spidey' : 'trapMaster', 'impact'); break;
      case 'reverse': particles.burst(ev.x, ev.y - 10, 18, '#ff5ac8', 160, 3.5, 0.5);
        if (ev.id === myId) { particles.text(ev.x, ev.y - 44, 'REVERSE!', '#ff5ac8', 30); GameState.glitchTimer = 0.3; addCameraShake(10); buzz(80); if (near) audio.skill('numimesunoru', 'impact'); } break;
      case 'smoked': if (ev.id === myId) { particles.text(ev.x, ev.y - 40, 'PULL!', '#c9b6ff', 24); buzz(30); audio.skill('thinking', 'impact'); } break;
      case 'blind': if (ev.id === myId) { particles.text(ev.x, ev.y - 34, 'BLACKOUT!', '#a8dcff', 28); buzz(40); } break;
      case 'slow': particles.burst(ev.x, ev.y, 14, '#eef0ff', 120, 3, 0.4); if (ev.id === myId) { particles.text(ev.x, ev.y - 34, 'SLOW!', '#eef0ff', 26); buzz(40); } break;
      case 'spotted': audio.playHunterScreech(); if (ev.id === myId) { GameState.scareFlash = 0.28; GameState.glitchTimer = 0.22; addCameraShake(9); buzz(40); } break;
      case 'key': particles.burst(ev.x, ev.y, 30, '#f5b942', 280, 4, 0.6); particles.ring(ev.x, ev.y, '#f5b942', 130, 0.5);
        particles.text(ev.x, ev.y - 30, 'KEY GET!', '#f5b942', 28); audio.playKey(); addCameraShake(5);
        showToast(ev.open ? 'ALL KEYS COLLECTED! EXIT DOOR UNLOCKED!' : `KEY ACQUIRED (${ev.n}/${World.level.keys.length})`, 2.2);
        if (ev.open) audio.playDoorOpen(); break;
      case 'cp': particles.burst(ev.x, ev.y - 20, 16, '#4ee47a', 180, 3.5, 0.45); audio.playKey(); showToast('CHECKPOINT SAVED', 1.6); break;
      case 'down': particles.burst(ev.x, ev.y, 40, '#c9182b', 300, 5, 0.8); if (who && isOnline()) showToast(`${who.name} DOWN! 近くにいると蘇生できる`, 2.6); audio.playSlash(true); break;
      case 'revive': particles.ring(ev.x, ev.y, '#4ee47a', 110, 0.5); particles.text(ev.x, ev.y - 40, 'REVIVED!', '#4ee47a', 26); audio.playKey(); break;
      case 'escape': particles.burst(ev.x, ev.y, 34, '#4ee47a', 260, 4.5, 0.7); if (who && isOnline()) showToast(`${who.name} ESCAPED!`, 2.2); audio.playDoorOpen(); break;
    }
  }
  const COSMETIC_FX = new Set(['jump', 'grip', 'release', 'land', 'combo', 'recover', 'chargemax', 'frogland']);
  function emit(actor, ev, targetBody) {
    ev.by = actor.id;
    if (targetBody) { const t = World.actors.find(a => a.body === targetBody); if (t) ev.id = t.id; }
    playFx(ev);
    if (GameState.netMode === 'host') {
      if (COSMETIC_FX.has(ev.e)) Net.rtEvents.push(ev);
      else Net.relEvents.push(ev);
    }
  }
  const fxFor = actor => (ev, target) => emit(actor, ev, target);

  // =========================================================================
  // SIMULATION (authoritative)
  // =========================================================================
  const IDLE = { leftHold: false, rightHold: false, aimX: 0, aimY: 0, leanX: 0, leanY: 0, jump: false, slash: false, lunge: false };
  const idleFor = b => Object.assign({}, IDLE, { aimX: b.x, aimY: b.y + 60 });

  function controlFor(a, local, p2, dt) {
    const b = a.body;
    if (a.ai) return a.role === 'runner' ? b.computeAIControl(World.level, huntersOf()[0].body, World.door, dt) : null;
    if (a.id === myId) return local;
    if (a.id === 'p2') return p2;
    const i = a.input; if (!i) return idleFor(b);
    const stale = a.inAt > 0 && (nowS() - a.inAt > 0.85);
    const c = {
      leftHold: stale ? false : !!i.l, rightHold: stale ? false : !!i.r,
      aimX: b.x + i.dx, aimY: b.y + i.dy, atkX: b.x + i.tx, atkY: b.y + i.ty,
      leanX: stale ? 0 : i.mx, leanY: stale ? 0 : i.my,
      jump: a.pj, jumpHeld: !stale && !!i.jh, jumpCancel: stale, slash: a.ps, lunge: a.pl
    };
    a.pj = a.ps = a.pl = false;
    return c;
  }

  function buildRewoundPosMap(vt) {
    const list = World.hist;
    if (!list.length || !Number.isFinite(vt)) return null;
    const targetT = clamp(vt, nowS() - 0.24, nowS());
    let p = list[0], q = list[list.length - 1];
    for (let i = 0; i < list.length - 1; i++) {
      if (list[i + 1].t >= targetT) { p = list[i]; q = list[i + 1]; break; }
      p = list[i];
    }
    const span = q.t - p.t, k = span > 0.0001 ? clamp((targetT - p.t) / span, 0, 1) : 1;
    const map = new Map();
    for (const [body, x1, y1] of p.pos) {
      const m2 = q.pos.find(e => e[0] === body);
      map.set(body, m2 ? { x: lerp(x1, m2[1], k), y: lerp(y1, m2[2], k) } : { x: x1, y: y1 });
    }
    return map;
  }

  function updateCrumbs(dt) {
    for (let i = World.crumbs.length - 1; i >= 0; i--) {
      World.crumbs[i].ttl -= dt;
      if (World.crumbs[i].ttl <= 0) World.crumbs.splice(i, 1);
    }
    World.crumbTimer += dt;
    if (World.crumbTimer >= 0.35) {
      World.crumbTimer = 0;
      for (const a of runnersOf()) {
        if (a.status === 'alive' && Math.hypot(a.body.vx, a.body.vy) > 65) {
          World.crumbs.push({ x: a.body.x, y: a.body.y + 12, vx: a.body.vx, vy: a.body.vy, ttl: 6.5 });
          if (World.crumbs.length > 70) World.crumbs.shift();
        }
      }
    }
  }

  function solvePlayerInteractions(dt, level) {
    const actors = runnersOf().filter(a => a.status === 'alive');
    for (let i = 0; i < actors.length; i++) for (let j = i + 1; j < actors.length; j++) {
      const a = actors[i].body, b = actors[j].body, dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001, overlap = a.radius + b.radius - d;
      if (overlap > 0) {
        const nx = dx / d, ny = dy / d, push = Math.min(overlap, 12) * 0.5;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (closing > 0) { const impulse = Math.min(closing * 0.4, 240); a.vx -= nx * impulse; a.vy -= ny * impulse; b.vx += nx * impulse; b.vy += ny * impulse; }
      }
    }
    for (const actor of actors) {
      const a = actor.body;
      a.grabResistance = Math.max(0, (a.grabResistance || 0) - dt * 0.12);
      for (const arm of Object.values(a.arms)) {
        if (!arm.gripping || !arm.playerTarget) continue;
        const target = arm.playerTarget;
        if (target.status !== 'alive' || !actors.includes(target)) { arm.playerTarget = null; arm.gripping = false; continue; }
        const b = target.body, sx = a.x + arm.shoulderOffX, sy = a.y + arm.shoulderOffY;
        const dx = b.x - sx, dy = b.y - sy, d = Math.hypot(dx, dy) || 1;
        const desired = Math.min(86, arm.maxLen * 0.65), stretch = Math.max(0, d - desired);
        const nx = dx / d, ny = dy / d, rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        const holdingCount = actors.reduce((n, other) => n + Object.values(other.body.arms).filter(q => q.gripping && q.playerTarget === target).length, 0);
        const impulse = clamp((stretch * 22 + rel * 2.5) * dt / Math.sqrt(Math.max(1, holdingCount)), -18, 18);
        a.vx += nx * impulse * 0.8; a.vy += ny * impulse * 0.8;
        b.vx -= nx * impulse; b.vy -= ny * impulse;
        arm.holdAge = (arm.holdAge || 0) + dt;
        const anchored = Object.values(b.arms).some(q => q.gripping && !q.playerTarget);
        const escMul = 1 + (b.mods ? (b.mods.escape_resist || 0) : 0);
        b.grabResistance = Math.max(0, (b.grabResistance || 0) + ((anchored ? 1.7 : 0.24) * dt + Math.max(0, stretch - 80) * dt * 0.003) * escMul);
        if (arm.holdAge > 3.5 || b.grabResistance > 1.5 || d > arm.maxLen + 85) {
          arm.gripping = false; arm.playerTarget = null; arm.holdAge = 0; b.grabResistance = 0;
        }
      }
      const wasGrounded = a.grounded;
      a.collide(level.rects, () => {});
      if (wasGrounded) a.grounded = true;
    }
  }
  function simStep(dt) {
    if (World.over) return;
    const lv = World.level, local = localControl(), p2 = GameState.netMode === 'local2p' ? p2Control() : null;
    for (const a of runnersOf()) {
      if (a.status === 'escaped') continue;
      const ctrl = a.status === 'alive' ? controlFor(a, local, p2, dt) : idleFor(a.body);
      a.body.step(dt, ctrl, lv, fxFor(a));
    }
    if (GameState.netMode !== 'guest') solvePlayerInteractions(dt, lv);
    updateCrumbs(dt);
    if (GameState.netMode === 'host') {
      World.histTimer += dt;
      if (World.histTimer >= 1 / 60) {
        World.histTimer = 0;
        World.hist.push({ t: nowS(), pos: runnersOf().filter(a => a.status === 'alive').map(a => [a.body, a.body.x, a.body.y]) });
        if (World.hist.length > 32) World.hist.shift();
      }
    }
    const targets = aliveBodies();
    for (const h of huntersOf()) {
      if (h.ai) { if (!Feat.tut.freeze()) h.body.aiStep(dt, lv, targets, fxFor(h)); }
      else {
        const ctrl = controlFor(h, local, p2, dt);
        let posAt = r => r;
        if (h.id !== myId && (ctrl.slash || ctrl.lunge) && h.atkVt !== undefined) {
          const map = buildRewoundPosMap(h.atkVt);
          if (map) posAt = r => map.get(r) || r;
        }
        h.body.humanStep(dt, ctrl, lv, targets, fxFor(h), posAt);
        h.atkVt = undefined;
      }
    }
    for (let i = World.traps.length - 1; i >= 0; i--) {
      const tr = World.traps[i];
      tr.ttl -= dt;
      if (tr.ttl <= 0) { World.traps.splice(i, 1); continue; }
      const hitRad = tr.kind === 'web' ? 30 : 25;
      for (const a of runnersOf()) {
        if (a.status !== 'alive' || a.body.invuln > 0) continue;
        if (dist(a.body.x, a.body.y + 8, tr.x, tr.y) < hitRad) {
          const r = a.body;
          const esc = r.mods ? (r.mods.escape_resist || 0) : 0;
          const slowDur = (tr.kind === 'web' ? 2.0 : 2.2) / (1 + esc * 0.85);
          r.slow = Math.max(r.slow, slowDur);
          r.release();
          if (tr.kind === 'trap') {
            const dmg = Math.max(1, Math.round(18 * (1 - (r.mods ? (r.mods.fall_resist || 0) : 0))));
            r.health = Math.max(0, r.health - dmg);
            r.hitFlash = 0.25; r.invuln = 0.35; r.vx *= 0.2;
          }
          const src = huntersOf()[0] || a;
          emit(src, { e: 'trap_hit', kind: tr.kind, x: tr.x, y: tr.y }, r);
          World.traps.splice(i, 1);
          if (tr.kind === 'trap' && huntersOf()[0]) { chainTraps(tr.x, tr.y, huntersOf()[0]); i = Math.min(i, World.traps.length); }
          break;
        }
      }
    }
    updateHazards(dt, true);
    Feat.authStep(dt); Feat.tut.keepAlive();

    for (const a of runnersOf()) {
      const r = a.body;
      if (a.status === 'down') {
        const helper = runnersOf().find(o => o.status === 'alive' && dist(o.body.x, o.body.y, r.x, r.y) < 70);
        const hRec = helper && helper.body.mods ? (helper.body.mods.stamina_recovery || 0) : 0;
        a.revive = helper ? a.revive + dt * (1 + hRec * 0.5) : Math.max(0, a.revive - dt);
        if (a.revive >= 2) { a.status = 'alive'; a.revive = 0; r.health = Math.round(r.maxHealth * 0.5); r.invuln = 2; emit(a, { e: 'revive', x: r.x, y: r.y }, r); }
        continue;
      }
      if (a.status !== 'alive') continue;
      let touched = false;
      for (const h of huntersOf()) {
        if (r.invuln <= 0 && dist(h.body.x, h.body.y, r.x, r.y) < h.body.radius + r.radius + 6) {
          const mul = h.ai ? (AI_DIFFS[h.body.aiDiff] || AI_DIFFS.normal).dmgMul : 1;
          const resist = r.mods ? (r.mods.fall_resist || 0) : 0;
          const weak = MarionetteTwin.split(h.body) ? 0.25 : 1;
          touched = true; r.health = Math.max(0, r.health - 62 * weak * mul * (1 - resist * 0.7) * dt); r.vx *= Math.pow(0.3, dt);
          if (a.id === myId) { addCameraShake(1.5); GameState.glitchTimer = 0.08; }
        }
      }
      if (!touched && r.health > 0) {
        const regenRate = 4.5 + (r.mods ? (r.mods.hp_regen || 0) : 0);
        r.health = Math.min(r.maxHealth, r.health + regenRate * dt);
      }

      for (const k of lv.keys) if (!k.collected && dist(r.x, r.y, k.x, k.y) < 42) {
        k.collected = true; World.keys++;
        if (World.keys >= lv.keys.length) World.door = true;
        emit(a, { e: 'key', x: k.x, y: k.y, n: World.keys, open: World.door ? 1 : 0 });
      }
      for (const cp of lv.checkpoints) if (!cp.activated && dist(r.x, r.y, cp.x, cp.y) < 55) {
        cp.activated = true; World.cp = { x: cp.x, y: cp.y }; emit(a, { e: 'cp', x: cp.x, y: cp.y });
      }
      const ed = lv.exitDoor;
      if (World.door && !(World.seal > 0) && r.x > ed.x && r.x < ed.x + ed.w && r.y > ed.y && r.y < ed.y + ed.h) { a.status = 'escaped'; emit(a, { e: 'escape', x: r.x, y: r.y }, r); }
      else if (r.health <= 0) { a.status = 'down'; a.revive = 0; r.release(); emit(a, { e: 'down', x: r.x, y: r.y }, r); }
    }
    const rs = runnersOf();
    if (GameState.netMode === 'host' && Net.lobby && Net.lobby.botFill) {
      const humanRunners = rs.filter(a => !a.ai);
      const activeBot = rs.some(a => a.ai && a.status === 'alive');
      if (humanRunners.length && activeBot && !humanRunners.some(a => a.status === 'alive')) {
        finishRound(humanRunners.some(a => a.status === 'escaped') ? 'CLEAR' : 'CAUGHT');
        return;
      }
    }
    if (rs.length && !rs.some(a => a.status === 'alive')) {
      finishRound(rs.some(a => a.status === 'escaped') ? 'CLEAR' : 'CAUGHT');
    }
  }

  function finishRound(result) {
    World.over = result;
    let hostRewards = null;
    if (GameState.netMode === 'host') {
      hostRewards = window.ShopSystem ? window.ShopSystem.computeOnlineRoundRewards(result) : null;
      Net.endRound(result, hostRewards);
      if (hostRewards && hostRewards[myId] && window.ShopSystem) {
        window.ShopSystem.applyAuthorizedRoundReward(World.round, hostRewards[myId]);
      }
    } else if (GameState.netMode === 'solo' && window.ShopSystem) {
      window.ShopSystem.grantSoloRoundReward(result);
    }
    showRoundEnd(result);
  }

  // =========================================================================
  // NETWORK
  // =========================================================================
  const SIGNAL_BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };
  const nowS = () => performance.now() / 1000;
  const rid = p => p + Math.random().toString(36).slice(2, 10);

  const Net = {
    friendOnly: false, pending: new Map(),
    myNetId: rid('p_'), links: new Map(), host: null, mqtt: null, bc: null, peers: new Map(),
    lobby: null, roomCode: null, quick: false, events: [], relEvents: [], rtEvents: [],
    timers: [], countdown: 0, lastSnap: 0, snapSeq: 0, ping: 0, manual: null, token: 0,

    every(ms, fn) { const t = setInterval(fn, ms); this.timers.push(t); return t; },

    leave() {
      this.token++;
      if (this.host) this.host.rel({ t: 'bye' });
      for (const l of this.links.values()) l.rel({ t: 'bye' });
      const links = [...this.links.values()], host = this.host, bc = this.bc, peers = [...this.peers.values()];
      setTimeout(() => { links.forEach(l => l.close()); if (host) host.close(); peers.forEach(p => { try { p.pc.close(); } catch (_) {} }); if (bc) bc.close(); }, 60);
      const waiting = [...this.pending.values()]; this.pending = new Map(); this.friendOnly = false;
      waiting.forEach(l => l.close());
      this.links = new Map(); this.peers = new Map(); this.host = null; this.bc = null; this.manual = null;
      this.timers.forEach(clearInterval); this.timers = [];
      if (this.mqtt) { this.mqtt.close(); this.mqtt = null; }
      this.lobby = null; this.roomCode = null; this.quick = false;
      this.events = []; this.relEvents = []; this.rtEvents = [];
      this.countdown = 0; this.snapSeq = 0; this.ping = 0;
      myId = 'me'; GameState.netMode = 'solo';
    },

    rtcLink(id, pc, rel, rt) {
      let dead = false;
      const link = {
        id, seen: nowS(), ping: 0, disconnectedAt: 0, snapSkip: 0,
        relRaw(s) { if (!dead && rel.readyState === 'open') { try { rel.send(s); } catch (_) {} } },
        rtRaw(s) { if (!dead && rt.readyState === 'open' && rt.bufferedAmount < 24000) { try { rt.send(s); } catch (_) {} } },
        rel(m) { link.relRaw(JSON.stringify(m)); },
        rt(m) { link.rtRaw(JSON.stringify(m)); },
        rtBuf() { return rt.readyState === 'open' ? rt.bufferedAmount : 0; },
        close() { dead = true; try { pc.close(); } catch (_) {} }
      };
      const recv = ev => { link.seen = nowS(); try { this.receive(link, JSON.parse(ev.data)); } catch (e) { console.warn(e); } };
      rel.onmessage = recv; rt.onmessage = recv;
      const lost = () => { if (!dead) { dead = true; this.lost(link); } };
      rel.onclose = lost; rt.onclose = lost;
      rel.onerror = () => {}; rt.onerror = () => {};
      pc.addEventListener('connectionstatechange', () => {
        const s = pc.connectionState;
        if (s === 'failed' || s === 'closed') lost();
        else if (s === 'disconnected') { if (!link.disconnectedAt) link.disconnectedAt = nowS(); }
        else if (s === 'connected') link.disconnectedAt = 0;
      });
      pc.addEventListener('iceconnectionstatechange', () => {
        const s = pc.iceConnectionState;
        if (s === 'failed') lost();
        else if (s === 'disconnected') { if (!link.disconnectedAt) link.disconnectedAt = nowS(); }
        else if (s === 'connected' || s === 'completed') link.disconnectedAt = 0;
      });
      return link;
    },
    watchChannels(id, pc, rel, rt, onReady) {
      let done = false;
      const check = () => {
        if (!done && rel.readyState === 'open' && rt.readyState === 'open') { done = true; onReady(this.rtcLink(id, pc, rel, rt)); }
      };
      rel.onopen = check; rt.onopen = check; check();
    },
    makeChannels(id, pc) {
      const rel = pc.createDataChannel('rel'), rt = pc.createDataChannel('rt', { ordered: false, maxRetransmits: 0 });
      this.watchChannels(id, pc, rel, rt, link => this.addGuest(link));
    },
    awaitChannels(pc, id) {
      const got = {};
      pc.ondatachannel = ev => { got[ev.channel.label] = ev.channel; if (got.rel && got.rt) this.watchChannels(id, pc, got.rel, got.rt, link => this.hostLinked(link)); };
    },

    openLobby(kind) {
      this.leave();
      GameState.netMode = 'host'; myId = 'host';
      ext('ensureIdentity');
      const pref = prefRole === 'hunter' ? 'hunter' : 'runner';
      const eqMedals = window.ShopSystem ? window.ShopSystem.getEquippedMedals() : [];
      this.lobby = { stage: GameState.stageIndex, aiKind: GameState.soloHunterKind, aiDiff: GameState.aiDiff || 'normal', botFill: false, players: [{ id: 'host', name: Profile.name, role: pref, kind: GameState.soloHunterKind, skins: Profile.skins, medals: eqMedals, ping: 0, fid: ext('fid') || null }], playing: false };
      this.kind = kind;
      this.every(1000, () => this.hostHeartbeat());
      setOverlayState('LOBBY');
    },
    syncMyLoadout() {
      const eqMedals = window.ShopSystem ? window.ShopSystem.getEquippedMedals() : [];
      if (GameState.netMode === 'host' && this.lobby && this.lobby.players[0]) {
        this.lobby.players[0].skins = Profile.skins;
        this.lobby.players[0].medals = window.ShopSystem ? window.ShopSystem.sanitizeMedalList(eqMedals) : [];
        this.broadcastLobby();
      } else if (GameState.netMode === 'guest' && this.host) {
        this.host.rel({ t: 'me', skins: Profile.skins, medals: eqMedals });
      }
    },
    addGuest(link) {
      if (GameState.netMode !== 'host') return link.close();
      if (this.friendOnly) {
        this.pending.set(link.id, link);
        if (!Ext.challenge) return this.deny(link);
        setTimeout(() => { if (this.pending.get(link.id) === link) this.deny(link); }, 10000);
        return;
      }
      this.links.set(link.id, link);
    },
    deny(link) {
      this.pending.delete(link.id); this.peers.delete(link.id);
      link.rel({ t: 'denied' }); setTimeout(() => link.close(), 300);
    },
    admit(link) {
      if (this.pending.get(link.id) !== link) return;
      this.pending.delete(link.id); link.seen = nowS(); this.links.set(link.id, link); link.rel({ t: 'authok' });
    },
    hostHeartbeat() {
      const t = nowS();
      for (const l of [...this.links.values()]) {
        if (t - l.seen > 12 || (l.disconnectedAt && t - l.disconnectedAt > 6.5)) { this.lost(l); l.close(); }
      }
      this.broadcastLobby();
    },
    broadcast(m) {
      if (!this.links.size) return;
      const raw = JSON.stringify(m);
      for (const l of this.links.values()) l.relRaw(raw);
    },
    broadcastLobby() {
      if (GameState.netMode !== 'host' || !this.lobby) return;
      const cd = this.countdown ? Math.max(0, Math.ceil(this.countdown - nowS())) : 0;
      ext('recordRecent', this.lobby.players);
      this.broadcast({ t: 'lobby', lobby: this.lobby, cd });
      renderLobby(cd);
    },
    resetCountdown() {
      this.countdown = this.quick && !this.lobby.playing && this.lobby.players.length > 1 ? nowS() + 10 : 0;
    },
    startMatch(stage) {
      if (GameState.netMode !== 'host') return;
      const L = this.lobby;
      if (L.players.length >= MAX_PLAYERS && !L.players.some(p => p.role === 'hunter')) {
        showToast('6人で遊ぶには、誰かが鬼役を選んでください', 3);
        return;
      }
      L.stage = stage === undefined ? L.stage : stage; L.playing = true; this.countdown = 0;
      let hunters = 0;
      const roster = L.players.map(p => {
        let role = p.role === 'hunter' && hunters < MAX_HUNTERS ? 'hunter' : 'runner';
        if (role === 'hunter') hunters++;
        const validatedMedals = window.ShopSystem ? window.ShopSystem.sanitizeMedalList(p.medals) : [];
        return { id: p.id, name: p.name, role, kind: role === 'hunter' ? p.kind : undefined, skins: p.skins, medals: validatedMedals };
      });
      if (L.botFill) {
        const botCount = Math.max(0, MAX_PLAYERS - roster.length);
        for (let i = 0; i < botCount; i++) {
          const role = hunters < MAX_HUNTERS ? 'hunter' : 'runner';
          if (role === 'hunter') hunters++;
          const personality = botPersonalityAt(i);
          roster.push({
            id: `bot-${i + 1}`, name: personality.name, personality: personality.id, role,
            kind: role === 'hunter' ? L.aiKind : undefined,
            diff: L.aiDiff || 'normal', ai: true, skins: cleanSkins(null), medals: []
          });
        }
      }
      if (!roster.some(p => p.role === 'runner')) { roster[roster.length - 1].role = 'runner'; hunters--; }
      if (!hunters) roster.push({ id: 'ai', name: 'AI', role: 'hunter', kind: L.aiKind, diff: L.aiDiff || 'normal', ai: true, skins: cleanSkins(null), medals: [] });
      World.round++; this.roster = roster; this.events = []; this.relEvents = []; this.rtEvents = []; this.snapSeq = 0;
      loadStage(L.stage, roster);
      for (const l of this.links.values()) l.rel({ t: 'start', stage: L.stage, roster, round: World.round, you: l.id });
      setOverlayState('PLAYING');
    },
    endRound(result, rewards) {
      this.sendSnapshot(true);
      this.lobby.playing = false;
      this.broadcast({ t: 'end', result, round: World.round, a: snapshotActors(), rewards });
    },
    backToLobby() {
      if (GameState.netMode !== 'host') return;
      this.lobby.playing = false; this.resetCountdown();
      this.broadcast({ t: 'tolobby' }); setOverlayState('LOBBY'); this.broadcastLobby();
    },
sendSnapshot(force) {
      const t = nowS();
      if (this.relEvents.length) {
        this.broadcast({ t: 'ev', list: this.relEvents, round: World.round });
        this.relEvents = [];
      }
      if (this.rtEvents.length) {
        const fxRaw = JSON.stringify({ t: 'ev', list: this.rtEvents, round: World.round });
        for (const l of this.links.values()) if (l.rtBuf() < 10000) l.rtRaw(fxRaw);
        this.rtEvents = [];
      }
      const interval = this.links.size >= 3 ? 1 / 30 : 1 / 36;
      if (!force && t - this.lastSnap < interval) return;
      this.lastSnap = t;
      if (!this.links.size) return;
      const m = {
        t: 's', st: t, sn: ++this.snapSeq, round: World.round,
        k: World.level.keys.map(k => k.collected ? 1 : 0),
        d: World.door ? 1 : 0,
        sl: Math.round((World.seal || 0) * 10) / 10,
        fz: Math.round((World.frenzyT || 0) * 100) / 100,
        c: World.level.checkpoints.map(c => c.activated ? 1 : 0),
        tr: World.traps.map(tr => [tr.id, tr.kind === 'web' ? 1 : 2, tr.x, tr.y]),
        a: snapshotActors()
      };
      const raw = JSON.stringify(m);
      for (const l of this.links.values()) {
        const rtBuf = l.rtBuf();
        if (force) { l.rtRaw(raw); continue; }
        if (rtBuf >= 16000) continue;
        if (rtBuf >= 6000 && (l.snapSkip++ % 2) !== 0) continue;
        l.rtRaw(raw);
      }
    },
    sendFriendReq(targetRoomId) {
      if (GameState.netMode === 'host') {
        const l = this.links.get(targetRoomId);
        const fid = ext('fid');
        if (l && fid) l.rel({ t: 'freq', fid, name: Profile.name });
      } else if (GameState.netMode === 'guest' && this.host) {
        this.host.rel({ t: 'freq', to: targetRoomId });
      }
    },

    hostLinked(link) {
      this.host = link;
      ext('ensureIdentity');
      if (this.mqtt) { this.mqtt.close(); this.mqtt = null; }
      const eqMedals = window.ShopSystem ? window.ShopSystem.getEquippedMedals() : [];
      link.rel({ t: 'hello', name: Profile.name, skins: Profile.skins, medals: eqMedals, role: prefRole, fid: ext('fid') || null });
      let pingTick = 0;
      this.every(500, () => {
        pingTick++;
        if (myId === 'me' && (pingTick % 2 === 0)) link.rel({ t: 'hello', name: Profile.name, skins: Profile.skins, medals: window.ShopSystem ? window.ShopSystem.getEquippedMedals() : [], role: prefRole, fid: ext('fid') || null });
        if (GameState.mode === 'PLAYING' || (pingTick % 2 === 0)) link.rt({ t: 'ping', c: nowS(), p: this.ping });
        if (nowS() - link.seen > 12 || (link.disconnectedAt && nowS() - link.disconnectedAt > 6.5)) this.lost(link);
      });
      setNetStatus('CONNECTED! ロビーに入っています...');
    },

    lost(link) {
      if (GameState.netMode === 'host') {
        this.pending.delete(link.id);
        if (!this.links.delete(link.id)) return;
        const p = this.lobby.players.find(q => q.id === link.id);
        this.lobby.players = this.lobby.players.filter(q => q.id !== link.id);
        const peer = this.peers.get(link.id);
        if (peer && peer.pc) { try { peer.pc.close(); } catch (_) {} }
        this.peers.delete(link.id);
        if (this.lobby.playing) {
          World.actors = World.actors.filter(a => a.id !== link.id);
          if (this.roster) this.roster = this.roster.filter(a => a.id !== link.id);
          this.broadcast({ t: 'gone', id: link.id });
          if (!huntersOf().length) { const info = { id: 'ai', name: 'AI', role: 'hunter', kind: this.lobby.aiKind, diff: this.lobby.aiDiff || 'normal', ai: true, skins: cleanSkins(null), medals: [] }; World.actors.push(makeActor(info, 0)); this.roster.push(info); this.broadcast({ t: 'roster', roster: this.roster }); }
          if (!runnersOf().length) this.backToLobby();
        }
        this.resetCountdown(); this.broadcastLobby();
        if (p) showToast(`${p.name} が退出しました`, 2.2);
      } else if (this.host === link) {
        this.leave(); setOverlayState('ONLINE');
        setNetStatus('<b style="color:#ff2a40;">ホストとの接続が切れました。</b>');
        ext('netFailed');
      }
    },

    receive(link, m) {
      if (!m || typeof m.t !== 'string') return;
      if (GameState.netMode === 'host') {
        if (this.pending.get(link.id) === link) { if (m.t === 'hello') ext('challenge', link); else if (m.t === 'auth') ext('auth', link, m); return; }
        if (!this.links.has(link.id)) return;
        const L = this.lobby;
        if (m.t === 'hello') {
          if ((L.playing ? this.roster.length : L.players.length) >= MAX_PLAYERS) { link.rel({ t: 'full' }); this.links.delete(link.id); setTimeout(() => link.close(), 200); return; }
          if (L.players.some(p => p.id === link.id)) return;
          let role = m.role === 'hunter' || m.role === 'runner' ? m.role : (L.players.some(p => p.role === 'hunter') ? 'runner' : 'hunter');
          if (L.playing || (role === 'hunter' && L.players.some(p => p.role === 'hunter'))) role = 'runner';
          let name = cleanName(m.name) || 'P?';
          for (let n = 2; name === 'AI' || L.players.some(q => q.name === name); n++) name = (cleanName(m.name) || 'P?').slice(0, 8) + n;
          const fid = ext('validFid', m.fid) ? m.fid : null;
          const medals = window.ShopSystem ? window.ShopSystem.sanitizeMedalList(m.medals) : [];
          const p = { id: link.id, name, role, kind: -1, skins: cleanSkins(m.skins), medals, ping: 0, fid };
          L.players.push(p);
          link.rel({ t: 'welcome', you: link.id });
          if (L.playing) {
            const info = { id: p.id, name: p.name, role: 'runner', skins: p.skins, medals: p.medals, x: World.cp.x, y: World.cp.y - 10 };
            this.roster.push(info);
            const a = makeActor(info, runnersOf().length); a.body.invuln = 3; World.actors.push(a);
            link.rel({ t: 'start', stage: L.stage, roster: this.roster, round: World.round, you: link.id });
            for (const l of this.links.values()) if (l !== link) l.rel({ t: 'roster', roster: this.roster });
          }
          if (!L.playing && GameState.mode === 'ONLINE') setOverlayState('LOBBY');
          this.resetCountdown(); this.broadcastLobby();
          showToast(`${p.name} が参加しました`, 2.2);
          return;
        }
        const p = L.players.find(q => q.id === link.id); if (!p) return;
        if (m.t === 'me') {
          if (m.role === 'runner' || (m.role === 'hunter' && !L.players.some(q => q !== p && q.role === 'hunter'))) p.role = m.role;
          if (validKind(m.kind) || m.kind === -1) p.kind = m.kind;
          if (m.skins) p.skins = cleanSkins(m.skins);
          if (Array.isArray(m.medals) && window.ShopSystem) p.medals = window.ShopSystem.sanitizeMedalList(m.medals);
          if (m.fid && ext('validFid', m.fid)) p.fid = m.fid;
          this.broadcastLobby();
        }
        else if (m.t === 'freq') {
          if (!p.fid) return;
          if (m.to === 'host') ext('onRoomFriendReq', p.fid, p.name);
          else { const tl = this.links.get(m.to); if (tl) tl.rel({ t: 'freq', fid: p.fid, name: p.name }); }
        }
        else if (m.t === 'ping') { p.ping = link.ping = Math.round(Number(m.p) || 0); link.rt({ t: 'pong', c: m.c }); }
        else if (m.t === 'bye') { this.lost(link); link.close(); }
        else if (m.t === 'stamp') ext('stampFrom', p.id, m.i);
        else if (m.t === 'in') {
          const a = World.actors.find(q => q.id === link.id);
          if (!a || m.round !== World.round || !(m.seq > a.seq)) return;
          a.seq = m.seq; a.inAt = nowS();
          const n = v => Number.isFinite(v) ? v : 0;
          a.input = { l: m.l, r: m.r, dx: clamp(n(m.dx), -2000, 2000), dy: clamp(n(m.dy), -2000, 2000), jh: m.jh ? 1 : 0, mx: clamp(n(m.mx), -1, 1), my: clamp(n(m.my), -1, 1), tx: clamp(n(m.tx), -2000, 2000), ty: clamp(n(m.ty), -2000, 2000) };
          if (m.jc > a.jc) { a.jc = m.jc; a.pj = true; }
          if (m.sc > a.sc) { a.sc = m.sc; a.ps = true; if (Number.isFinite(m.vt)) a.atkVt = m.vt; }
          if (m.lc > a.lc) { a.lc = m.lc; a.pl = true; if (Number.isFinite(m.vt)) a.atkVt = m.vt; }
        }
        return;
      }
      if (GameState.netMode !== 'guest' || link !== this.host) return;
      if (m.t === 'welcome') myId = m.you;
      else if (m.t === 'challenge') ext('respond', link, m);
      else if (m.t === 'authok') link.rel({ t: 'hello', name: Profile.name, skins: Profile.skins, medals: window.ShopSystem ? window.ShopSystem.getEquippedMedals() : [], role: prefRole, fid: ext('fid') || null });
      else if (m.t === 'denied') { this.leave(); setOverlayState('ONLINE'); setNetStatus('<b style="color:#ff2a40;">フレンド専用ルームです。</b> ホストにあなたのフレンドIDを登録してもらってください。'); ext('netFailed'); }
      else if (m.t === 'stamp') ext('stampShow', m.id, m.i);
      else if (m.t === 'freq') ext('onRoomFriendReq', m.fid, m.name);
      else if (m.t === 'lobby') {
        this.lobby = m.lobby; this.lobby.players.forEach(p => { p.name = cleanName(p.name); p.skins = cleanSkins(p.skins); });
        ext('recordRecent', this.lobby.players);
        renderLobby(m.cd);
        if (!m.lobby.playing && (GameState.mode === 'ONLINE')) setOverlayState('LOBBY');
      } else if (m.t === 'start') {
        myId = m.you; World.round = m.round; loadStage(m.stage, m.roster); setOverlayState('PLAYING');
        const a = me(); if (a) showToast(`MATCH START! YOU ARE: ${a.role.toUpperCase()}`, 3);
      } else if (m.t === 's') { if (World.level && m.round === World.round) GuestSync.push(m); }
      else if (m.t === 'ev') {
        if (!World.level || m.round !== World.round) return;
        for (const ev of m.list) GuestSync.event(ev);
      } else if (m.t === 'end') {
        if (m.round !== World.round) return;
        GuestSync.applyFinal(m.a); World.over = m.result;
        if (window.ShopSystem && m.rewards && m.rewards[myId]) {
          window.ShopSystem.applyAuthorizedRoundReward(m.round, m.rewards[myId]);
        }
        showRoundEnd(m.result);
      } else if (m.t === 'roster') {
        for (const info of m.roster) if (!World.actors.some(a => a.id === info.id)) World.actors.push(makeActor(info, 0));
      } else if (m.t === 'gone') World.actors = World.actors.filter(a => a.id !== m.id);
      else if (m.t === 'tolobby') { World.over = null; setOverlayState('LOBBY'); }
      else if (m.t === 'pong') { const rtt = Math.max(0, (nowS() - m.c) * 1000); this.ping = Math.round(this.ping ? this.ping * 0.7 + rtt * 0.3 : rtt); }
      else if (m.t === 'full') { this.leave(); setOverlayState('ONLINE'); setNetStatus('<b style="color:#ff2a40;">部屋が満員です。</b>'); }
      else if (m.t === 'bye') this.lost(link);
    },

    async connectBroker() {
      const token = this.token, mq = new MqttLite();
      await mq.connect(SIGNAL_BROKERS);
      if (token !== this.token) { mq.close(); throw new Error('Cancelled'); }
      this.mqtt = mq; return mq;
    },
    hostSignal(msg) {
      const topic = `grip4/r/${this.roomCode}`, from = msg.from;
      if (msg.type === 'join') {
        if (this.peers.has(from)) return;
        if (this.links.size + this.pending.size >= MAX_PLAYERS - 1) { if (this.mqtt) this.mqtt.publish(topic, { type: 'full', from: 'host', to: from }); return; }
        const pc = new RTCPeerConnection(ICE), peer = { pc, pending: [] };
        this.peers.set(from, peer);
        this.makeChannels(from, pc);
        pc.onicecandidate = ev => { if (ev.candidate && this.mqtt) this.mqtt.publish(topic, { type: 'ice', from: 'host', to: from, cand: ev.candidate }); };
        pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => this.mqtt && this.mqtt.publish(topic, { type: 'offer', from: 'host', to: from, sdp: pc.localDescription })).catch(e => console.warn(e));
        setTimeout(() => { if (this.peers.get(from) === peer && !this.links.has(from) && !this.pending.has(from)) { try { pc.close(); } catch (_) {} this.peers.delete(from); } }, 15000);
        return;
      }
      const peer = this.peers.get(from); if (!peer || msg.to !== 'host') return;
      if (msg.type === 'answer' && !peer.pc.remoteDescription) {
        peer.pc.setRemoteDescription(msg.sdp).then(() => peer.pending.splice(0).forEach(c => peer.pc.addIceCandidate(c).catch(() => {}))).catch(() => {});
      } else if (msg.type === 'ice') {
        if (peer.pc.remoteDescription) peer.pc.addIceCandidate(msg.cand).catch(() => {}); else peer.pending.push(msg.cand);
      }
    },
    async serveRoom(code) {
      const token = this.token, mq = this.mqtt || await this.connectBroker();
      this.roomCode = code;
      mq.onMessage = (topic, payload) => {
        let msg; try { msg = JSON.parse(payload); } catch (_) { return; }
        if (!msg) return;
        if (topic === `grip4/r/${code}` && msg.from !== 'host') this.hostSignal(msg);
        else if (topic === 'grip4/lobby' && this.quick && msg.type === 'open' && msg.host !== this.myNetId && (msg.n > 1 || msg.host < this.myNetId) && !this.links.size && !this.peers.size && !this.lobby.playing) {
          this.joinRoom(msg.code, true);
        }
      };
      mq.onClose = () => { if (token === this.token) { this.mqtt = null; setTimeout(() => { if (token === this.token) this.serveRoom(code).catch(() => {}); }, 2000); } };
      mq.subscribe(`grip4/r/${code}`);
      if (this.quick) mq.subscribe('grip4/lobby');
    },
    async createRoom() {
      audio.init();
      try {
        this.openLobby('rtc');
        const code = String(Math.floor(1000 + Math.random() * 9000));
        lobbyNote('4桁ルームを作成中...');
        await this.serveRoom(code);
        lobbyNote(`友達に番号「${code}」を伝えてください（最大${MAX_PLAYERS}人）`);
      } catch (e) { this.fail('ルーム作成失敗', e); }
    },
    async joinRoom(code, quick) {
      code = String(code || '').trim();
      if (!/^(\d{4,6}|q[a-z0-9_]{4,20})$/.test(code)) { setNetStatus('<b style="color:#ff2a40;">4桁の番号を入力してください！</b>'); return; }
      audio.init();
      try {
        this.leave();
        GameState.netMode = 'guest'; this.quick = !!quick;
        setOverlayState('ONLINE'); setNetStatus('<b>部屋に接続中...</b>'); $('btn-cancel-match').classList.remove('hidden');
        const mq = await this.connectBroker();
        this.roomCode = code;
        const topic = `grip4/r/${code}`, id = this.myNetId = rid('p_');
        let peer = null;
        mq.onMessage = (t, payload) => {
          let msg; try { msg = JSON.parse(payload); } catch (_) { return; }
          if (t !== topic || !msg || msg.from !== 'host' || msg.to !== id) return;
          if (msg.type === 'full' && !peer) { this.leave(); setOverlayState('ONLINE'); setNetStatus('<b style="color:#ff2a40;">部屋が満員です（最大6人）。</b>'); ext('netFailed'); return; }
          if (msg.type === 'offer' && !peer) {
            const pc = new RTCPeerConnection(ICE); peer = { pc, pending: [] };
            this.peers.set('host', peer);
            this.awaitChannels(pc, 'host');
            pc.onicecandidate = ev => { if (ev.candidate) mq.publish(topic, { type: 'ice', from: id, to: 'host', cand: ev.candidate }); };
            pc.setRemoteDescription(msg.sdp)
              .then(() => peer.pending.splice(0).forEach(c => pc.addIceCandidate(c).catch(() => {})))
              .then(() => pc.createAnswer()).then(a => pc.setLocalDescription(a))
              .then(() => mq.publish(topic, { type: 'answer', from: id, to: 'host', sdp: pc.localDescription }))
              .catch(e => this.fail('接続失敗', e));
          } else if (msg.type === 'ice' && peer) {
            if (peer.pc.remoteDescription) peer.pc.addIceCandidate(msg.cand).catch(() => {}); else peer.pending.push(msg.cand);
          }
        };
        mq.subscribe(topic);
        const join = () => { if (!peer) mq.publish(topic, { type: 'join', from: id }); };
        setTimeout(join, 200); this.every(1500, join);
        const token = this.token;
        setTimeout(() => { if (token === this.token && !this.host) quick ? this.quickMatch() : this.fail('接続できませんでした', new Error('番号の間違いか、回線の制限の可能性があります')); }, quick ? 6000 : 20000);
      } catch (e) { this.fail('参加失敗', e); }
    },
    async quickMatch() {
      audio.init();
      try {
        this.leave();
        setOverlayState('ONLINE');
        $('btn-cancel-match').classList.remove('hidden'); $('btn-quick-match').disabled = true;
        setNetStatus('<b style="color:#4ee47a;">募集中の部屋を探しています...</b>');
        const mq = await this.connectBroker(), token = this.token;
        let found = null;
        mq.onMessage = (t, payload) => {
          let m; try { m = JSON.parse(payload); } catch (_) { return; }
          if (t === 'grip4/lobby' && m && m.type === 'open' && (!found || m.n > found.n || (m.n === found.n && m.host < found.host))) found = m;
        };
        mq.subscribe('grip4/lobby');
        await new Promise(r => setTimeout(r, 2200 + Math.random() * 1500));
        if (token !== this.token) return;
        if (found) return this.joinRoom(found.code, true);
        this.openLobby('rtc'); this.quick = true;
        const code = 'q' + this.myNetId.slice(2);
        await this.serveRoom(code);
        lobbyNote('対戦相手を募集中... 2人以上集まると10秒後に開始します');
        this.every(1200, () => {
          if (this.mqtt && this.quick && this.lobby.players.length < MAX_PLAYERS)
            this.mqtt.publish('grip4/lobby', { type: 'open', code, host: this.myNetId, n: this.lobby.players.length });
          if (this.countdown && nowS() >= this.countdown) this.startMatch();
        });
      } catch (e) { this.fail('自動マッチに接続できませんでした', e); }
    },
    fail(title, e) {
      if (e && e.message === 'Cancelled') return;
      this.leave(); setOverlayState('ONLINE');
      setNetStatus(`<b style="color:#ff2a40;">${title}:</b> <span></span>`);
      $('net-status-box').querySelector('span').textContent = (e && e.message) || '';
      ext('netFailed');
    },

    async tabLink() {
      audio.init(); this.leave();
      const bc = new BroadcastChannel('grip_the_hunt_v4'), myTab = rid('t_'), token = this.token;
      this.bc = bc;
      const links = new Map();
      const tabPeer = id => {
        const l = { id, seen: nowS(), ping: 0, relRaw: s => { try { bc.postMessage({ from: myTab, to: id, m: typeof s === 'string' ? JSON.parse(s) : s }); } catch (_) {} }, rel: m => { try { bc.postMessage({ from: myTab, to: id, m: JSON.parse(JSON.stringify(m)) }); } catch (_) {} }, rtBuf: () => 0, close() {} };
        l.rt = l.rel; l.rtRaw = l.relRaw; return l;
      };
      let found = null;
      bc.onmessage = ev => {
        const d = ev.data; if (!d) return;
        if (d.seek && GameState.netMode === 'host') { bc.postMessage({ from: myTab, to: d.from, here: 1 }); return; }
        if (d.to !== myTab) return;
        if (d.here) { found = d.from; return; }
        if (d.join && GameState.netMode === 'host') { const l = tabPeer(d.from); links.set(d.from, l); this.links.set(d.from, l); return; }
        const l = GameState.netMode === 'host' ? this.links.get(d.from) : this.host;
        if (l && d.m) { l.seen = nowS(); this.receive(l, d.m); }
      };
      setNetStatus('同じブラウザの部屋を探しています...');
      bc.postMessage({ from: myTab, seek: 1 });
      await new Promise(r => setTimeout(r, 600));
      if (token !== this.token) return;
      if (found) {
        GameState.netMode = 'guest';
        bc.postMessage({ from: myTab, to: found, join: 1 });
        this.hostLinked(tabPeer(found));
      } else {
        const keep = this.bc; this.bc = null;
        this.openLobby('tab'); this.bc = keep;
        lobbyNote('別タブで同じページを開き「2-TAB LINK」を押すと参加できます');
      }
    }
  };

  const round1 = v => Math.round(v * 10) / 10;
  function snapshotActors() {
    const t = nowS();
    return World.actors.map(a => {
      const b = a.body, age = a.inAt ? Math.round((t - a.inAt) * 1000) : 0;
      if (a.role === 'runner' && a.status === 'escaped') return [a.id, 0, 0, 0, 0, b.facing, a.seq, age, 0, 'escaped'];
      const base = [a.id, round1(b.x), round1(b.y), Math.round(b.vx), Math.round(b.vy), b.facing, a.seq, age];
      if (a.role === 'runner') {
        const L = b.arms.left, R = b.arms.right;
        base.push(Math.round(b.health), a.status, round1(a.revive), Math.round(L.hx), Math.round(L.hy), L.gripping ? 1 : 0, Math.round(R.hx), Math.round(R.hy), R.gripping ? 1 : 0, b.combo, L.playerTarget ? L.playerTarget.id : null, R.playerTarget ? R.playerTarget.id : null, round1(b.grabResistance || 0), Math.round((b.charge || 0) * 100) / 100);
      } else {
        base.push(b.state, round1(b.slashActiveTimer), Math.round(b.slashAngle * 100) / 100, Math.round(b.arms[0].hx), Math.round(b.arms[0].hy), Math.round(b.arms[1].hx), Math.round(b.arms[1].hy), round1(b.stepPhase));
        base.push(b.rig && b.rig.arms.left.gripping ? 1 : 0, b.rig && b.rig.arms.right.gripping ? 1 : 0, round1(b.lungeTimer));
        base.push(round1(b.boostTimer), round1(b.fatigueTimer), round1(b.enrageTimer), round1(b.senseTimer), round1(b.spWindup), round1(b.mouthOpenTimer), round1(b.invisTimer), MarionetteTwin.snapshot(b));
      }
      return base;
    });
  }

  // =========================================================================
  // GUEST SYNC
  // =========================================================================
  const hermite = (p0, v0, p1, v1, t, span) => {
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * v0 * span + (-2 * t3 + 3 * t2) * p1 + (t3 - t2) * v1 * span;
  };

  const GuestSync = {
    seq: 0, jc: 0, sc: 0, lc: 0, tx: 100, ty: 0,
    offset: null, lagSamples: [], avgExcess: 0, jitter: 0, smoothDelay: 0.055, lastRt: 0,
    hist: [], sentAt: new Map(), lastSend: 0, lastKey: '', lastMx: 0, lastMy: 0, lastDx: 0, lastDy: 0,
    activeUntil: 0, lastSt: 0, lastSn: 0, gripMismatch: 0,

    reset() {
      this.offset = null; this.lagSamples = []; this.avgExcess = 0; this.jitter = 0; this.smoothDelay = 0.055; this.lastRt = 0;
      this.hist = []; this.sentAt = new Map(); this.lastSt = 0; this.lastSn = 0;
      this.lastKey = ''; this.lastMx = 0; this.lastMy = 0; this.lastDx = 0; this.lastDy = 0; this.activeUntil = 0;
      this.gripMismatch = 0;
    },

    step(dt) {
      const ctrl = localControl(), a = me();
      const slashOrLunge = !!(ctrl.slash || ctrl.lunge);
      if (ctrl.jump) this.jc++;
      if (ctrl.slash) this.sc++;
      if (ctrl.lunge) this.lc++;
      if (a && !World.over) {
        const b = a.body, local = ev => { ev.by = a.id; playFx(ev); };
        if (slashOrLunge) { this.tx = (ctrl.atkX ?? ctrl.aimX) - b.x; this.ty = (ctrl.atkY ?? ctrl.aimY) - b.y; }
        if (a.role === 'runner') { if (a.status === 'alive') b.step(dt, ctrl, World.level, local); }
        else b.humanStep(dt, ctrl, World.level, [], local);

        const t = nowS();
        const rig = a.role === 'hunter' ? b.rig : b;
        const lg = rig ? !!rig.arms.left.gripping : false;
        const rg = rig ? !!rig.arms.right.gripping : false;
        this.hist.push({ t, x: b.x, y: b.y, vx: b.vx, vy: b.vy, lg, rg });
        while (this.hist.length && t - this.hist[0].t > 2.0) this.hist.shift();

        const key = `${ctrl.leftHold ? 1 : 0}${ctrl.rightHold ? 1 : 0}${ctrl.jumpHeld ? 1 : 0}${this.jc}|${this.sc}|${this.lc}`;
        const mx = round1(ctrl.leanX), my = round1(ctrl.leanY);
        const dx = round1(ctrl.aimX - b.x), dy = round1(ctrl.aimY - b.y);
        const discreteChanged = key !== this.lastKey;
        const leanChanged = Math.abs(mx - this.lastMx) >= 0.08 || Math.abs(my - this.lastMy) >= 0.08;
        const holding = !!(ctrl.leftHold || ctrl.rightHold || a.role === 'hunter');
        const aimChanged = holding && (Math.abs(dx - this.lastDx) > 8 || Math.abs(dy - this.lastDy) > 8) && (t - this.lastSend >= 1 / 55);
        const moving = holding || Math.abs(mx) > 0.05 || Math.abs(my) > 0.05 || Math.hypot(b.vx, b.vy) > 12;
        if (discreteChanged || leanChanged || aimChanged) this.activeUntil = t + 0.25;
        const rate = (moving || t < this.activeUntil) ? 1 / 45 : 0.1;

        if (Net.host && (discreteChanged || leanChanged || aimChanged || t - this.lastSend >= rate)) {
          this.lastKey = key; this.lastMx = mx; this.lastMy = my; this.lastDx = dx; this.lastDy = dy;
          this.lastSend = t; this.seq++;
          this.sentAt.set(this.seq, t);
          if (this.sentAt.size > 180) this.sentAt.delete(this.sentAt.keys().next().value);
          const pkt = {
            t: 'in', round: World.round, seq: this.seq,
            l: ctrl.leftHold ? 1 : 0, r: ctrl.rightHold ? 1 : 0,
            jh: ctrl.jumpHeld ? 1 : 0, dx, dy, mx, my, tx: round1(this.tx), ty: round1(this.ty),
            jc: this.jc, sc: this.sc, lc: this.lc
          };
          if (slashOrLunge && this.offset !== null && this.lastRt > 0) pkt.vt = Math.round(this.lastRt * 1000) / 1000;
          Net.host.rt(pkt);
        }
      }
    },

    push(m) {
      if (m.sn !== undefined) {
        if (m.sn <= this.lastSn) return;
        this.lastSn = m.sn;
      }
      if (m.st <= this.lastSt) return;
      this.lastSt = m.st;

      const lag = nowS() - m.st;
      this.lagSamples.push(lag);
      if (this.lagSamples.length > 45) this.lagSamples.shift();
      let minLag = lag;
      for (let i = 0; i < this.lagSamples.length; i++) if (this.lagSamples[i] < minLag) minLag = this.lagSamples[i];

      if (this.offset === null) this.offset = lag;
      else if (lag < this.offset) this.offset = lerp(this.offset, lag, 0.35);
      else this.offset = lerp(this.offset, minLag, 0.04);

      const excess = Math.max(0, lag - this.offset);
      this.avgExcess = this.avgExcess * 0.9 + excess * 0.1;
      const dev = Math.abs(excess - this.avgExcess);
      this.jitter = dev > this.jitter ? this.jitter * 0.7 + dev * 0.3 : this.jitter * 0.96 + dev * 0.04;
      const targetDelay = clamp(0.042 + this.avgExcess * 0.5 + this.jitter * 2.5, 0.048, 0.18);
      this.smoothDelay = lerp(this.smoothDelay, targetDelay, 0.08);

      World.level.keys.forEach((k, i) => { k.collected = !!m.k[i]; });
      World.level.checkpoints.forEach((c, i) => { c.activated = !!m.c[i]; });
      World.keys = m.k.filter(Boolean).length; World.door = !!m.d; World.seal = m.sl || 0;
      // 足場の崩れるタイミングをホストに合わせる
      if (m.fz > 0 && Math.abs((World.frenzyT || 0) - m.fz) > 0.25) World.frenzyT = m.fz;
      if (Array.isArray(m.tr)) World.traps = m.tr.map(tr => ({ id: tr[0], kind: tr[1] === 1 ? 'web' : 'trap', x: tr[2], y: tr[3], ttl: 1 }));

      for (const s of m.a) {
        const a = World.actors.find(q => q.id === s[0]); if (!a) continue;
        if (a.role === 'runner') {
          const prev = a.status;
          a.status = s[9];
          if (s[9] !== 'escaped') {
            a.body.health = s[8]; a.revive = s[10];
            if (s[0] === myId) a.body.combo = s[17];
          }
          if (s[0] === myId && prev !== a.status) {
            a.body.x = s[1]; a.body.y = s[2]; a.body.vx = s[3]; a.body.vy = s[4];
            a.body.release(); this.hist = []; this.gripMismatch = 0;
          }
        }
        if (s[0] === myId) this.reconcile(a, s);
        else if (!a.buf.length || m.st > a.buf[a.buf.length - 1].st) {
          a.buf.push({ st: m.st, s });
          if (a.buf.length > 24) a.buf.shift();
        }
      }
    },

    reconcile(a, s) {
      const b = a.body, sent = this.sentAt.get(s[6]);
      if (a.role === 'runner' && a.status !== 'alive') return;
      if (a.role === 'hunter' && s.length > 22) {
        b.lungeTimer = s[18] || 0; b.boostTimer = s[19] || 0; b.fatigueTimer = s[20] || 0;
        b.enrageTimer = s[21] || 0; b.senseTimer = s[22] || 0; b.invisTimer = s[25] || 0; MarionetteTwin.apply(b, s[26]);
      }
      if (!sent || !this.hist.length) {
        if (Math.hypot(s[1] - b.x, s[2] - b.y) > 240) { b.x = s[1]; b.y = s[2]; b.vx = s[3]; b.vy = s[4]; b.release(); this.hist = []; }
        return;
      }
      const at = sent + s[7] / 1000;
      let i0 = 0;
      for (let i = 0; i < this.hist.length - 1; i++) {
        if (this.hist[i + 1].t >= at) { i0 = i; break; }
        i0 = i;
      }
      const h0 = this.hist[i0], h1 = this.hist[i0 + 1] || h0;
      const frac = h1.t > h0.t ? clamp((at - h0.t) / (h1.t - h0.t), 0, 1) : 0;
      const hx = lerp(h0.x, h1.x, frac), hy = lerp(h0.y, h1.y, frac);
      const hvx = lerp(h0.vx, h1.vx, frac), hvy = lerp(h0.vy, h1.vy, frac);
      const ex = s[1] - hx, ey = s[2] - hy, d = Math.hypot(ex, ey);

      const rig = a.role === 'hunter' ? b.rig : b;
      if (rig && (a.role === 'runner' || s.length > 17)) {
        const hostLg = a.role === 'runner' ? !!s[13] : !!s[16];
        const hostRg = a.role === 'runner' ? !!s[16] : !!s[17];
        const predH = frac > 0.5 ? h1 : h0;
        if ((hostLg !== predH.lg || hostRg !== predH.rg) && d > 24) {
          this.gripMismatch++;
          if (this.gripMismatch >= 3) {
            b.x = s[1]; b.y = s[2]; b.vx = s[3]; b.vy = s[4];
            if (a.role === 'runner') {
              b.arms.left.gripping = hostLg;
              if (hostLg) { b.arms.left.gripX = b.arms.left.hx = s[11]; b.arms.left.gripY = b.arms.left.hy = s[12]; }
              b.arms.right.gripping = hostRg;
              if (hostRg) { b.arms.right.gripX = b.arms.right.hx = s[14]; b.arms.right.gripY = b.arms.right.hy = s[15]; }
              b.solveArms();
            } else if (b.rig) {
              b.rig.x = b.x; b.rig.y = b.y; b.rig.vx = b.vx; b.rig.vy = b.vy;
              if (!hostLg) b.rig.arms.left.gripping = false;
              if (!hostRg) b.rig.arms.right.gripping = false;
            }
            this.hist = []; this.gripMismatch = 0; return;
          }
        } else this.gripMismatch = 0;
      }

      if (d < 4) return;
      if (d > 220) {
        if (a.role === 'runner' && World.actors.some(q => q.role === 'runner' && q.id !== a.id && q.body.arms && Object.values(q.body.arms).some(arm => arm.remoteTargetId === a.id))) {
          const mag = Math.hypot(ex, ey) || 1; b.x += ex / mag * Math.min(35, d * 0.12); b.y += ey / mag * Math.min(35, d * 0.12);
          b.vx = lerp(b.vx, s[3], 0.2); b.vy = lerp(b.vy, s[4], 0.2); return;
        }
        b.x = s[1]; b.y = s[2]; b.vx = s[3]; b.vy = s[4]; b.release();
        if (a.role === 'hunter' && b.rig) { b.rig.x = b.x; b.rig.y = b.y; b.rig.vx = b.vx; b.rig.vy = b.vy; }
        this.hist = []; return;
      }
      const k = d > 70 ? 0.28 : 0.14;
      const dx = ex * k, dy = ey * k;
      b.x += dx; b.y += dy;
      pushOutOfRects(b, World.level.rects);
      const evx = s[3] - hvx, evy = s[4] - hvy;
      if (Math.hypot(evx, evy) > 30) { b.vx += evx * (k * 0.45); b.vy += evy * (k * 0.45); }
      if (a.role === 'hunter' && b.rig) { b.rig.x = b.x; b.rig.y = b.y; b.rig.vx = b.vx; b.rig.vy = b.vy; }
      for (let i = i0; i < this.hist.length; i++) { this.hist[i].x += dx; this.hist[i].y += dy; }
    },

    interpolate(dt) {
      if (this.offset === null) return;
      const rt = nowS() - this.offset - this.smoothDelay;
      this.lastRt = rt;

      for (const a of World.actors) {
        if (a.id === myId || !a.buf.length) continue;
        const b = a.body;
        if (b.slow > 0) b.slow -= dt;
        const prevX = b.x, prevY = b.y, prevVx = b.vx, prevVy = b.vy;

        while (a.buf.length > 2 && a.buf[1].st <= rt) a.buf.shift();
        const p = a.buf[0], q = a.buf[1] || p;

        if (a.buf.length >= 2 && rt <= q.st) {
          const span = q.st - p.st;
          const t = span > 0.0001 ? clamp((rt - p.st) / span, 0, 1) : 1;
          const L = i => lerp(p.s[i], q.s[i], t);
          const jumpDist = Math.hypot(q.s[1] - p.s[1], q.s[2] - p.s[2]);
          const maxVel = Math.max(Math.hypot(p.s[3], p.s[4]), Math.hypot(q.s[3], q.s[4]));
          const isTeleport = jumpDist > 160 && maxVel * span < jumpDist * 0.4;

          if (isTeleport) this.pose(a, q.s, i => q.s[i], 0);
          else {
            this.pose(a, q.s, L, 0);
            if (span > 0.0001 && span < 0.16 && !(a.role === 'runner' && a.status === 'escaped')) {
              b.x = clamp(hermite(p.s[1], p.s[3], q.s[1], q.s[3], t, span), b.radius, World.level.width - b.radius);
              b.y = clamp(hermite(p.s[2], p.s[4], q.s[2], q.s[4], t, span), b.radius, World.level.height - b.radius);
              if (a.role === 'runner') b.solveArms();
            }
          }
        } else {
          this.pose(a, q.s, i => q.s[i], clamp(rt - q.st, 0, 0.12));
        }

        if (a.role === 'hunter') b.headTwitch = Math.sin(GameState.time * 25) * (b.state === 'CHASE' || b.enrageTimer > 0 ? 0.22 : 0.06);

        if (a.poseReady) {
          const snap = Math.hypot((b.x - prevX) - prevVx * dt, (b.y - prevY) - prevVy * dt);
          if (snap > 16 && snap < 190) {
            a.visOffX = clamp((prevX + a.visOffX) - b.x, -140, 140);
            a.visOffY = clamp((prevY + a.visOffY) - b.y, -140, 140);
          }
          const decay = Math.pow(0.0001, dt);
          a.visOffX *= decay; a.visOffY *= decay;
          if (Math.abs(a.visOffX) < 0.4) a.visOffX = 0;
          if (Math.abs(a.visOffY) < 0.4) a.visOffY = 0;
        } else { a.poseReady = true; a.visOffX = 0; a.visOffY = 0; }
      }
    },

    pose(a, s, L, extra) {
      const b = a.body;
      if (a.role === 'runner' && s[9] === 'escaped') return;
      if (extra > 0) {
        const damp = extra * (1 - extra * 2.2);
        b.x = s[1] + s[3] * damp; b.y = s[2] + s[4] * damp;
        if (a.role === 'runner' && !s[13] && !s[16]) b.y += 490 * extra * extra;
        pushOutOfRects(b, World.level.rects);
        b.x = clamp(b.x, b.radius, World.level.width - b.radius);
        b.y = clamp(b.y, b.radius, World.level.height - b.radius);
      } else { b.x = L(1); b.y = L(2); }
      b.vx = s[3]; b.vy = s[4]; b.facing = s[5];
      if (a.role === 'runner') {
        if (s.length > 11) {
          const l = b.arms.left, r = b.arms.right;
          l.hx = L(11); l.hy = L(12); l.gripping = !!s[13]; r.hx = L(14); r.hy = L(15); r.gripping = !!s[16]; l.playerTarget = null; r.playerTarget = null;
          if (s.length > 19) {
            l.remoteTargetId = s[18]; r.remoteTargetId = s[19];
            b.grabResistance = s[20] || 0;
            b.charge = s[21] || 0;
          }
          b.solveArms();
        }
      } else {
        b.state = s[8]; b.slashActiveTimer = s[9]; b.slashAngle = s[10];
        b.arms[0].hx = L(11); b.arms[0].hy = L(12); b.arms[1].hx = L(13); b.arms[1].hy = L(14); b.stepPhase = L(15);
        if (b.rig && s.length > 17) { b.rig.arms.left.gripping = !!s[16]; b.rig.arms.right.gripping = !!s[17]; }
        if (s.length > 18) b.lungeTimer = s[18] || 0;
        if (s.length > 24) {
          b.boostTimer = s[19] || 0; b.fatigueTimer = s[20] || 0; b.enrageTimer = s[21] || 0;
          b.senseTimer = s[22] || 0; b.spWindup = s[23] || 0; b.mouthOpenTimer = s[24] || 0; b.invisTimer = s[25] || 0; MarionetteTwin.apply(b, s[26]);
        }
      }
    },

    applyFinal(list) {
      for (const s of list || []) {
        const a = World.actors.find(q => q.id === s[0]); if (!a) continue;
        a.visOffX = 0; a.visOffY = 0;
        if (a.role === 'runner') { a.status = s[9]; if (s[9] !== 'escaped') a.body.health = s[8]; }
        this.pose(a, s, i => s[i], 0);
      }
    },

    event(ev) {
      const own = ev.by === myId;
      if (own && ['jump', 'grip', 'release', 'land', 'recover', 'impact', 'chargemax', 'frogland'].includes(ev.e)) return;
      if (own && ev.e === 'sp_prep') return;
      if (own && ev.e === 'special' && !['spidey', 'polly', 'blink', 'trapMaster', 'thinking', 'numimesunoru'].includes(KINDS[ev.kind] && KINDS[ev.kind].behavior)) return;
      if (ev.e === 'slow') { const t = World.actors.find(a => a.id === ev.id); if (t) { t.body.slow = Math.max(t.body.slow, ev.dur); t.body.release(); } }
      if (ev.e === 'reverse') { const t = World.actors.find(a => a.id === ev.id); if (t) t.body.reverse = ev.dur; }
      if (ev.e === 'blind') { const t = World.actors.find(a => a.id === ev.id); if (t) t.body.blindUntil = GameState.time + ev.dur; }
      if (own && ev.e === 'slash') { if (ev.hit) { audio.playSlash(true); addCameraShake(14); } return; }
      if (!own && ev.e === 'slash') {
        const by = World.actors.find(a => a.id === ev.by);
        if (by && dist(by.body.x, by.body.y, ev.x, ev.y) < 250) {
          ev.x = by.body.x + (by.visOffX || 0); ev.y = by.body.y + (by.visOffY || 0);
        }
      }
      if (ev.e === 'hurt' && ev.id === myId) {
        const a = me(); if (a) { a.body.vx += ev.kx; a.body.vy += ev.ky; a.body.hitFlash = 0.25; a.body.blast = 1.2; a.body.release(); }
      }
      if (ev.e === 'whiff' && own) { const a = me(); if (a && ev.dur) a.body.recoverTimer = Math.max(a.body.recoverTimer || 0, ev.dur); }
      playFx(ev);
    }
  };

  try {
    const src = 'setInterval(()=>postMessage(0),16)';
    const ticker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    ticker.onmessage = () => { if (document.hidden && isOnline()) tick(performance.now()); };
  } catch (_) {}

  // =========================================================================
  // INPUT (PC + 2P + TOUCH)
  // =========================================================================
  const Input = {
    mouseScreenX: VIEW_W * 0.5, mouseScreenY: VIEW_H * 0.5, leftMouse: false, rightMouse: false,
    spaceJustPressed: false, touchJumpHeld: false, slashJustPressed: false, lungeJustPressed: false, atk: false, spc: false,
    p2Jump: false, p2Slash: false, p2Lunge: false, keys: Object.create(null),
    touchMoveX: 0, touchMoveY: 0, touchArmHold: false, touchArmSide: 'left',
    touchAimOffX: 0, touchAimOffY: 0, touchAimActive: false,
    canvasTouchId: null, canvasTouchHold: false, canvasTouchScreenX: 0, canvasTouchScreenY: 0,
    get leftArmHold() { return this.leftMouse || !!this.keys.KeyQ || !!this.keys.KeyZ || ((this.touchArmHold || this.canvasTouchHold) && this.touchArmSide === 'left'); },
    get rightArmHold() { return this.rightMouse || !!this.keys.KeyE || !!this.keys.KeyX || ((this.touchArmHold || this.canvasTouchHold) && this.touchArmSide === 'right'); }
  };
  const padResets = [];
  function clearInput() {
    Input.keys = Object.create(null);
    Input.leftMouse = Input.rightMouse = false;
    Input.spaceJustPressed = Input.slashJustPressed = Input.lungeJustPressed = false; Input.touchJumpHeld = false;
    for (const a of World.actors) if (a.id === myId && a.role === 'runner') RunnerTypes.cancel(a.body);
    Input.p2Jump = Input.p2Slash = Input.p2Lunge = Input.atk = Input.spc = false;
    Input.canvasTouchId = null; Input.canvasTouchHold = false;
    padResets.forEach(f => f());
  }
  window.addEventListener('blur', clearInput);

  function toView(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return [clamp(((clientX - r.left) / r.width) * VIEW_W, 0, VIEW_W), clamp(((clientY - r.top) / r.height) * VIEW_H, 0, VIEW_H)];
  }
  const onMouse = e => { [Input.mouseScreenX, Input.mouseScreenY] = toView(e.clientX, e.clientY); };
  window.addEventListener('mousemove', onMouse);
  canvas.addEventListener('mousedown', e => {
    audio.init(); onMouse(e);
    if (e.button === 0) { Input.leftMouse = true; Input.slashJustPressed = true; }
    if (e.button === 1) { e.preventDefault(); Input.atk = true; }
    if (e.button === 2) { Input.rightMouse = true; Input.lungeJustPressed = true; }
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) Input.leftMouse = false; if (e.button === 2) Input.rightMouse = false; });
  document.addEventListener('keydown', e => {
    if ((e.code !== 'Space' && e.key !== ' ') || GameState.mode !== 'PLAYING') return;
    const el = document.activeElement;
    if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'range' && el.type !== 'checkbox') return;
    e.preventDefault();
    if (!e.repeat) Input.spaceJustPressed = true;
  }, true);
  window.addEventListener('keydown', e => {
    const el = document.activeElement;
    if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'range' && el.type !== 'checkbox') return;
    if ((e.code === 'Space' || e.key === ' ') && GameState.mode === 'PLAYING') e.preventDefault();
    audio.init();
    if (!e.repeat) {
      if (e.code === 'KeyF' || e.code === 'KeyQ') Input.slashJustPressed = true;
      if (e.code === 'KeyE') Input.lungeJustPressed = true;
      if (e.code === 'KeyF') Input.atk = true;
      if (e.code === 'KeyR' || e.code === 'ShiftLeft') Input.spc = true;
      if (e.code === 'ArrowUp') Input.p2Jump = true;
      if (e.code === 'Enter' || e.code === 'Slash' || e.code === 'Numpad0') Input.p2Slash = true;
      if (e.code === 'ShiftRight') Input.p2Lunge = true;
    }
    Input.keys[e.code] = true;
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat && (GameState.mode === 'PLAYING' || GameState.mode === 'PAUSED')) togglePause();
  });
  window.addEventListener('keyup', e => { if ((e.code === 'Space' || e.key === ' ') && GameState.mode === 'PLAYING') e.preventDefault(); Input.keys[e.code] = false; });

  canvas.addEventListener('touchstart', e => {
    if (GameState.mode !== 'PLAYING') return;
    e.preventDefault(); audio.init();
    if (Settings.scheme === 'easy') return;
    if (Input.canvasTouchId !== null) return;
    const t = e.changedTouches[0];
    Input.canvasTouchId = t.identifier;
    [Input.canvasTouchScreenX, Input.canvasTouchScreenY] = toView(t.clientX, t.clientY);
    const a = me();
    if (a && a.role === 'hunter' && !a.body.rig) Input.slashJustPressed = true;
    else Input.touchArmSide = Input.touchArmSide === 'left' ? 'right' : 'left';
    Input.canvasTouchHold = true;
  }, { passive: false });
  canvas.addEventListener('touchmove', e => {
    if (Input.canvasTouchId === null) return;
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === Input.canvasTouchId) [Input.canvasTouchScreenX, Input.canvasTouchScreenY] = toView(t.clientX, t.clientY);
  }, { passive: false });
  const endCanvasTouch = e => {
    for (const t of e.changedTouches) if (t.identifier === Input.canvasTouchId) { Input.canvasTouchId = null; Input.canvasTouchHold = false; }
  };
  canvas.addEventListener('touchend', endCanvasTouch);
  canvas.addEventListener('touchcancel', endCanvasTouch);

  function bindPad(padId, knobId, onStart, onMove, onEnd, zoneId) {
    const pad = $(padId), knob = $(knobId), zone = zoneId ? $(zoneId) : null;
    let activeId = null;
    const handle = t => {
      const r = pad.getBoundingClientRect(), maxR = r.width * 0.48;
      let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
      knob.style.left = `${50 + dx / r.width * 100}%`; knob.style.top = `${50 + dy / r.height * 100}%`;
      onMove(dx / maxR, dy / maxR);
    };
    const reset = () => { activeId = null; pad.classList.remove('active-touch'); knob.style.left = knob.style.top = '50%'; if (zone) pad.style.left = pad.style.top = pad.style.bottom = ''; onEnd(); };
    padResets.push(reset);
    pad.addEventListener('touchstart', e => {
      e.preventDefault(); audio.init();
      const t = e.changedTouches[0]; activeId = t.identifier; pad.classList.add('active-touch');
      if (onStart) onStart(); handle(t);
    }, { passive: false });
    if (zone) zone.addEventListener('touchstart', e => {
      e.preventDefault(); audio.init();
      if (activeId !== null) return;
      const t = e.changedTouches[0]; activeId = t.identifier; pad.classList.add('active-touch');
      const half = pad.offsetWidth / 2;
      pad.style.left = clamp(t.clientX - half, 4, innerWidth - half * 2 - 4) + 'px';
      pad.style.top = clamp(t.clientY - half, 4, innerHeight - half * 2 - 4) + 'px';
      pad.style.bottom = 'auto';
      handle(t);
    }, { passive: false });
    window.addEventListener('touchmove', e => { if (activeId !== null) for (const t of e.changedTouches) if (t.identifier === activeId) handle(t); }, { passive: false });
    const end = e => { if (activeId !== null) for (const t of e.changedTouches) if (t.identifier === activeId) { reset(); break; } };
    window.addEventListener('touchend', end); window.addEventListener('touchcancel', end);
  }
  bindPad('touch-move-pad', 'knob-move', null, (x, y) => { Input.touchMoveX = Math.abs(x) < 0.14 ? 0 : x; Input.touchMoveY = Math.abs(y) < 0.18 ? 0 : y; }, () => { Input.touchMoveX = 0; Input.touchMoveY = 0; }, 'touch-move-zone');
  bindPad('touch-arm-pad', 'knob-arm', () => { if (Settings.scheme === 'easy') { Easy.down = true; Easy.press++; buzz(10); } else Input.touchArmSide = Input.touchArmSide === 'left' ? 'right' : 'left'; }, (x, y) => {
    if (Settings.scheme === 'easy') return;
    const m = Math.hypot(x, y);
    if (m > 0.24) { Input.touchArmHold = true; Input.touchAimActive = true; Input.touchAimOffX = x / m * Math.min(1, m) * 135; Input.touchAimOffY = y / m * Math.min(1, m) * 135; }
    else if (Input.touchArmHold) { Input.touchAimOffX = x * 135; Input.touchAimOffY = y * 135; }
  }, () => { Input.touchArmHold = false; Input.touchAimActive = false; Easy.down = false; });
  let slidOnJump = false;
  const resetSlideJump = () => { if (slidOnJump) Input.touchJumpHeld = false; slidOnJump = false; };
  $('touch-arm-pad').addEventListener('touchmove', e => {
    if (Settings.scheme !== 'easy') return;
    const t = e.changedTouches[0], r = $('touch-jump-btn').getBoundingClientRect();
    const inside = t.clientX >= r.left && t.clientX <= r.right && t.clientY >= r.top && t.clientY <= r.bottom;
    if (inside && !slidOnJump) { Input.spaceJustPressed = true; buzz(12); }
    slidOnJump = inside; Input.touchJumpHeld = inside;
  }, { passive: true });
  $('touch-arm-pad').addEventListener('touchend', resetSlideJump);
  $('touch-arm-pad').addEventListener('touchcancel', resetSlideJump);
  padResets.push(resetSlideJump);
  bindPad('touch-slash-pad', 'knob-slash', () => { Input.slashJustPressed = true; Input.atk = true; buzz(10); }, (x, y) => {
    if (Math.hypot(x, y) > 0.16) { Input.touchAimActive = true; Input.touchAimOffX = x * 180; Input.touchAimOffY = y * 180; }
  }, () => { Input.touchAimActive = false; });
  for (const [id, key] of [['touch-jump-btn', 'spaceJustPressed'], ['touch-lunge-btn', 'lungeJustPressed']]) {
    const el = $(id);
    const press = e => { e.preventDefault(); audio.init(); Input[key] = true; if (id === 'touch-lunge-btn') Input.spc = true; else Input.touchJumpHeld = true; el.classList.add('active-touch'); };
    el.addEventListener('touchstart', press, { passive: false });
    el.addEventListener('mousedown', press);
    const up = () => { el.classList.remove('active-touch'); if (id === 'touch-jump-btn') Input.touchJumpHeld = false; };
    el.addEventListener('touchend', up); el.addEventListener('touchcancel', up); el.addEventListener('mouseup', up); el.addEventListener('mouseleave', up);
    padResets.push(up);
  }

  function updateTouchVisibility() {
    const enabled = GameState.netMode !== 'local2p' && (Settings.touchMode === 'on' || (Settings.touchMode === 'auto' && isTouchDevice));
    const show = enabled && GameState.mode === 'PLAYING';
    $('touch-controls').classList.toggle('hidden', !show);
    document.body.classList.toggle('touch-ui', enabled);
    const a = me(), hunter = !!a && a.role === 'hunter';
    const climb = hunter && !!a.body.rig;
    document.body.classList.toggle('climb-hunter', climb);
    if (hunter) { $('touch-lunge-btn').textContent = a.body.type.sp; $('touch-slash-pad').querySelector('span').textContent = a.body.beh === 'gunman' ? 'SHOT' : 'SLASH'; }
    document.querySelectorAll('.runner-only').forEach(el => el.classList.toggle('hidden', hunter && !climb));
    document.querySelectorAll('.hunter-only').forEach(el => el.classList.toggle('hidden', !hunter));
    const easy = Settings.scheme === 'easy';
    document.body.classList.toggle('easy-touch', easy);
    $('arm-label').innerHTML = easy ? 'つかむ<small>長押し</small>' : 'GRAB<br>AIM';
    $('knob-arm').classList.toggle('hidden', easy);
    $('touch-controls').style.setProperty('--scale', Settings.padScale);
    placeEye();
  }

  // 👁ボタンの配置。ほかの操作ボタンやHUDと重ならない場所を選ぶ
  const eyeBlockers = () => ['touch-move-pad', 'touch-arm-pad', 'touch-jump-btn', 'touch-slash-pad', 'touch-lunge-btn', 'hud-left', 'hud-right', 'btn-stamp', 'combo-hud']
    .map(id => $(id)).filter(e => e && e.offsetParent !== null && e.offsetWidth).map(e => e.getBoundingClientRect());
  const overlaps = (x, y, size, rects, gap = 6) => rects.some(r => x < r.right + gap && x + size > r.left - gap && y < r.bottom + gap && y + size > r.top - gap);
  function placeEye() {
    const eye = $('touch-look-btn');
    if (!eye || $('touch-controls').classList.contains('hidden')) return;
    const W = window.innerWidth, H = window.innerHeight;
    const size = Math.round(clamp(Math.min(W, H) * 0.17, 56, 74) * clamp(Settings.eyeScale || 1, 0.8, 1.4));
    eye.style.width = eye.style.height = size + 'px';
    eye.style.fontSize = Math.round(size * 0.44) + 'px';
    const blockers = eyeBlockers(), fit = (x, y) => [clamp(x, 8, W - size - 8), clamp(y, 8, H - size - 8)];
    let pos = null;
    const saved = Settings.eyePos;
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      const [x, y] = fit(saved.x * W, saved.y * H);
      if (!overlaps(x, y, size, blockers)) pos = [x, y];
    }
    if (!pos) {
      // 右手の親指に近い順に空いている場所を探す
      const col = ['touch-jump-btn', 'touch-lunge-btn'].map(id => $(id)).filter(e => e.offsetParent !== null && e.offsetWidth).map(e => e.getBoundingClientRect());
      const anchorX = col.length ? col[0].left + col[0].width / 2 : W - 60, anchorY = col.length ? Math.min(...col.map(r => r.top)) - size / 2 - 14 : H * 0.55;
      let best = Infinity;
      for (let x = 8; x <= W - size - 8; x += 8) for (let y = 8; y <= H - size - 8; y += 8) {
        if (overlaps(x, y, size, blockers, 10)) continue;
        const d = Math.hypot(x + size / 2 - anchorX, y + size / 2 - anchorY);
        if (d < best) { best = d; pos = [x, y]; }
      }
    }
    if (!pos) pos = fit(W - size - 8, H * 0.4);
    eye.style.left = pos[0] + 'px'; eye.style.top = pos[1] + 'px'; eye.style.right = eye.style.bottom = 'auto';
  }
  window.addEventListener('resize', () => setTimeout(placeEye, 150));

  // 設定画面からの配置調整（ドラッグして好きな場所へ）
  function openEyeEditor() {
    const tc = $('touch-controls'), eye = $('touch-look-btn');
    const wasHidden = tc.classList.contains('hidden'), hadTouch = document.body.classList.contains('touch-ui');
    tc.classList.remove('hidden'); document.body.classList.add('touch-ui', 'eye-editing');
    $('eye-editor').classList.remove('hidden');
    const before = Settings.eyePos;
    placeEye();
    let grab = null, good = [parseFloat(eye.style.left), parseFloat(eye.style.top)];
    const move = e => {
      if (!grab) return;
      e.preventDefault();
      const size = eye.offsetWidth;
      const x = clamp(e.clientX - grab.x, 8, window.innerWidth - size - 8), y = clamp(e.clientY - grab.y, 8, window.innerHeight - size - 8);
      eye.style.left = x + 'px'; eye.style.top = y + 'px';
      const bad = overlaps(x, y, size, eyeBlockers().concat($('eye-editor-bar').getBoundingClientRect()));
      eye.classList.toggle('bad-spot', bad);
    };
    const down = e => { e.preventDefault(); const r = eye.getBoundingClientRect(); grab = { x: e.clientX - r.left, y: e.clientY - r.top }; eye.setPointerCapture(e.pointerId); };
    const up = () => {
      if (!grab) return;
      grab = null;
      if (eye.classList.contains('bad-spot')) { eye.style.left = good[0] + 'px'; eye.style.top = good[1] + 'px'; eye.classList.remove('bad-spot'); return; }
      good = [parseFloat(eye.style.left), parseFloat(eye.style.top)];
      Settings.eyePos = { x: good[0] / window.innerWidth, y: good[1] / window.innerHeight };
    };
    eye.addEventListener('pointerdown', down); eye.addEventListener('pointermove', move); eye.addEventListener('pointerup', up); eye.addEventListener('pointercancel', up);
    const close = keep => {
      eye.removeEventListener('pointerdown', down); eye.removeEventListener('pointermove', move); eye.removeEventListener('pointerup', up); eye.removeEventListener('pointercancel', up);
      if (!keep) Settings.eyePos = before;
      store.set('grip_settings', Settings);
      eye.classList.remove('bad-spot'); document.body.classList.remove('eye-editing');
      if (!hadTouch) document.body.classList.remove('touch-ui');
      if (wasHidden) tc.classList.add('hidden');
      $('eye-editor').classList.add('hidden');
      updateTouchVisibility();
    };
    $('btn-eye-done').onclick = () => close(true);
    $('btn-eye-cancel').onclick = () => close(false);
    $('btn-eye-auto').onclick = () => { Settings.eyePos = null; placeEye(); good = [parseFloat(eye.style.left), parseFloat(eye.style.top)]; };
  }
  $('btn-eye-edit').addEventListener('click', openEyeEditor);
  $('set-eyescale').value = Settings.eyeScale || 1;
  $('set-eyescale').addEventListener('input', e => { Settings.eyeScale = +e.target.value; store.set('grip_settings', Settings); placeEye(); });

  // =========================================================================
  // CAMERA / CONTROL
  // =========================================================================
  const Camera = { x: 0, y: 0, zoom: 1, shake: 0 };
  function addCameraShake(n) { if (Settings.shake) Camera.shake = Math.min(28, Camera.shake + n * (Settings.fxLevel === 'low' ? 0.4 : 1)); }
  const clampCamAxis = (v, size, view) => size <= view ? (size - view) * 0.5 : clamp(v, 0, size - view);
  const screenToWorld = (sx, sy) => ({ x: Camera.x + (sx - VIEW_W * 0.5) / Camera.zoom + VIEW_W * 0.5, y: Camera.y + (sy - VIEW_H * 0.5) / Camera.zoom + VIEW_H * 0.5 });

  const Easy = { down: false, press: 0, seen: 0, side: 'left', gripAt: 0, off: null, jumpUntil: 0, target: null };
  function findGrip(body, dx, dy, from) {
    const sx = body.x, sy = body.y - 4, max = body.arms.left.maxLen;
    let best = null, score = Infinity;
    for (const reach of [max * 0.9, max * 0.53]) {
      const px = sx + dx * reach, py = sy + dy * reach;
      for (const r of World.level.rects) {
        const c = closestPointOnRect(px, py, r), d = dist(sx, sy, c.x, c.y);
        if (d > max + 6 || d < body.radius + 2) continue;
        if (((c.x - sx) * dx + (c.y - sy) * dy) / d < 0.15) continue;
        if (from && (c.x - from.x) * dx + (c.y - from.y) * dy < 45) continue;
        const s = dist(px, py, c.x, c.y);
        if (s < score) { score = s; best = c; }
      }
    }
    return best;
  }
  function easyRunner(body, c) {
    const now = GameState.time, sx = body.x, sy = body.y - 4;
    let dx = c.leanX, dy = c.leanY;
    const push = Math.hypot(dx, dy);
    if (push > 0.3) { dx /= push; dy /= push; } else { dx = body.facing * 0.55; dy = -0.83; }
    // フログ族は跳ぶ瞬間（指を離したとき）に手を放す
    if (body.cfg.charge ? body.charge > 0 && !c.jumpHeld : c.jump) Easy.jumpUntil = now + 0.22;
    Easy.target = null; c.leftHold = c.rightHold = false;
    if (!Easy.down) { Easy.off = null; c.aimX = sx + dx * 100; c.aimY = sy + dy * 100; return; }
    if (Easy.seen !== Easy.press) { Easy.seen = Easy.press; Easy.side = Easy.side === 'left' ? 'right' : 'left'; Easy.off = null; }
    if (now < Easy.jumpUntil) { Easy.off = null; c.aimX = sx + dx * 100; c.aimY = sy + dy * 100; return; }
    let arm = body.arms[Easy.side];
    if (arm.gripping) {
      if (!Easy.off) { Easy.off = { x: arm.gripX - (body.x + arm.shoulderOffX), y: arm.gripY - (body.y + arm.shoulderOffY) }; Easy.gripAt = now; }
      const next = push > 0.45 && now - Easy.gripAt > 0.3 ? findGrip(body, dx, dy, { x: arm.gripX, y: arm.gripY }) : null;
      if (next) { Easy.side = Easy.side === 'left' ? 'right' : 'left'; Easy.off = null; arm = body.arms[Easy.side]; Easy.target = next; }
      else {
        const off = push > 0.3 ? { x: -dx * 105, y: -dy * 105 } : Easy.off;
        const k = push > 0.3 ? 0.04 : 0.12;
        c.aimX = body.x + arm.shoulderOffX + off.x + body.vx * k; c.aimY = body.y + arm.shoulderOffY + off.y + body.vy * k;
      }
    } else Easy.off = null;
    if (!arm.gripping) {
      Easy.target = findGrip(body, dx, dy, null) || Easy.target;
      c.aimX = Easy.target ? Easy.target.x : sx + dx * 125; c.aimY = Easy.target ? Easy.target.y : sy + dy * 125;
    }
    c[Easy.side === 'left' ? 'leftHold' : 'rightHold'] = true;
  }
  function autoAim(body, c) {
    let best = null, d = 470;
    for (const r of aliveBodies()) { const n = dist(body.x, body.y, r.x, r.y); if (n < d) { d = n; best = r; } }
    if (best) return { x: best.x, y: best.y };
    return { x: body.x + (c.leanX ? Math.sign(c.leanX) : body.facing) * 120, y: body.y + c.leanY * 90 };
  }
  function easyHunter(body, c) {
    if (Input.touchAimActive) return;
    const t = autoAim(body, c); c.aimX = t.x; c.aimY = t.y;
  }
  function aimPoint(body) {
    if (Input.canvasTouchHold) return screenToWorld(Input.canvasTouchScreenX, Input.canvasTouchScreenY);
    if (Input.touchAimActive) return { x: body.x + Input.touchAimOffX, y: body.y + Input.touchAimOffY };
    if (document.body.classList.contains('touch-ui')) return { x: body.x + (body.facing || 1) * 100, y: body.y };
    return screenToWorld(Input.mouseScreenX, Input.mouseScreenY);
  }
  function localControl() {
    const a = me();
    if (!a || GameState.mode !== 'PLAYING') return Object.assign(a ? idleFor(a.body) : Object.assign({}, IDLE), { jumpCancel: true });
    const aim = aimPoint(a.body), solo = GameState.netMode !== 'local2p', k = Input.keys;
    let leanX = Input.touchMoveX, leanY = Input.touchMoveY;
    if (k.KeyA || (solo && k.ArrowLeft)) leanX = -1;
    if (k.KeyD || (solo && k.ArrowRight)) leanX = 1;
    if (k.KeyW || (solo && k.ArrowUp)) leanY = -1;
    if (k.KeyS || (solo && k.ArrowDown)) leanY = 1;
    // 金切り声: 左右の入力を反転する（キー・スティック・照準）
    const reversed = a.role === 'runner' && a.body.reverse > 0;
    if (reversed) { leanX = -leanX; aim.x = a.body.x * 2 - aim.x; }
    const hunterGroundJump = a.role === 'hunter' && !a.body.rig && Input.keys.Space && a.body.grounded;
    const c = { leftHold: Input.leftArmHold, rightHold: Input.rightArmHold, aimX: aim.x, aimY: aim.y, leanX, leanY,
      jump: Input.spaceJustPressed || hunterGroundJump, jumpHeld: !!Input.keys.Space || Input.touchJumpHeld, slash: Input.slashJustPressed, lunge: Input.lungeJustPressed };
    Input.spaceJustPressed = Input.slashJustPressed = Input.lungeJustPressed = false;
    const rig = a.role === 'hunter' && a.body.rig;
    if (rig) { c.slash = Input.atk; c.lunge = Input.spc; }
    Input.atk = Input.spc = false;
    if (document.body.classList.contains('touch-ui') && Settings.scheme === 'easy') {
      if (a.role === 'runner' || rig) {
        if (rig) { rig.x = a.body.x; rig.y = a.body.y; rig.vx = a.body.vx; rig.vy = a.body.vy; rig.facing = a.body.facing; }
        if (!(c.leftHold || c.rightHold)) easyRunner(rig || a.body, c);
      }
      if (rig && (c.slash || c.lunge)) { const t = autoAim(a.body, c); c.atkX = t.x; c.atkY = t.y; }
      else if (!rig && a.role === 'hunter') easyHunter(a.body, c);
    }
    return Feat.filterControl(c, a);
  }
  function p2Control() {
    const k = Input.keys, r = runnersOf()[0].body;
    const c = { leanX: (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0), leanY: (k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0),
      aimX: r.x, aimY: r.y, jump: Input.p2Jump, slash: Input.p2Slash, lunge: Input.p2Lunge };
    Input.p2Jump = Input.p2Slash = Input.p2Lunge = false;
    return c;
  }

  // =========================================================================
  // SCREENS / HUD / FPS BADGE / HUNTER PICKER / PUBLIC NOTICE
  // =========================================================================
  const screens = {};
  for (const n of ['TITLE', 'STAGES', 'ONLINE', 'LOBBY', 'CUSTOM', 'SETTINGS', 'CONTROLS', 'CREDITS', 'CAUGHT', 'CLEAR', 'FRIENDS', 'HUNTERS', 'NOTICE', 'SHOP']) screens[n] = $('screen-' + n.toLowerCase());
  screens.PAUSE = $('screen-pause');

  function updateFpsVisibility() {
    const show = Settings.showFps && (GameState.mode === 'PLAYING' || GameState.mode === 'PAUSED');
    $('fps-badge').classList.toggle('hidden', !show);
  }
  function setOverlayState(mode) {
    GameState.mode = mode;
    Object.values(screens).forEach(s => s.classList.add('hidden'));
    $('hud').classList.toggle('hidden', !(mode === 'PLAYING' || mode === 'PAUSED'));
    if (mode === 'PAUSED') {
      screens.PAUSE.classList.remove('hidden');
      $('btn-respawn-cp').classList.toggle('hidden', isOnline());
      $('btn-restart-stage').classList.toggle('hidden', GameState.netMode === 'guest');
    } else if (screens[mode]) screens[mode].classList.remove('hidden');
    if (mode !== 'PLAYING') { clearInput(); $('toast-banner').classList.add('hidden'); }
    if (mode === 'ONLINE' && !Net.mqtt) { $('btn-quick-match').disabled = false; $('btn-cancel-match').classList.add('hidden'); }
    updateTouchVisibility(); updateFpsVisibility(); placeToast();
    if (typeof Feat !== 'undefined') Feat.onMode(mode);
    if (window.ShopSystem && mode === 'TITLE') window.ShopSystem.updateBadges();
    ext('mode', mode);
  }
  const togglePause = () => { if (GameState.mode === 'PLAYING') setOverlayState('PAUSED'); else if (GameState.mode === 'PAUSED') setOverlayState('PLAYING'); };

  function placeToast() {
    const el = $('toast-banner'); if (!el || el.classList.contains('hidden')) return;
    let y = 16;
    if (!$('hud').classList.contains('hidden')) for (const id of ['hud-left', 'hud-right']) y = Math.max(y, $(id).getBoundingClientRect().bottom + 8);
    el.style.top = y + 'px';
  }
  function showToast(msg, duration = 2.4) {
    const el = $('toast-banner');
    el.textContent = msg; el.classList.remove('hidden'); GameState.toastTimer = duration; placeToast();
  }
  function setNetStatus(html) { $('net-status-box').innerHTML = html; }
  function lobbyNote(text) { $('lobby-note').textContent = text; renderLobby(); }

  // ステージ選択画面
  function renderStageSelect() {
    const grid = $('stage-grid');
    grid.querySelectorAll('.stage-card').forEach(card => {
      const on = +card.dataset.stage === GameState.stageIndex;
      card.classList.toggle('selected', on);
      card.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const s = StageSystem.info(GameState.stageIndex);
    StageSystem.thumbnail($('stage-hero'), GameState.stageIndex);
    $('stage-detail-name').textContent = `${GameState.stageIndex + 1}. ${s.title}`;
    $('stage-detail-name').style.color = s.accent;
    $('stage-detail-desc').textContent = s.desc;
    const tags = $('stage-detail-tags'); tags.textContent = '';
    for (const f of s.features) { const t = document.createElement('span'); t.textContent = f; tags.appendChild(t); }
    const k = GameState.soloHunterKind, kind = validKind(k) ? k : stageKind(GameState.stageIndex);
    HunterArt.portrait($('stage-hunter-pic'), kind);
    $('stage-hunter-name').textContent = KINDS[kind].name;
    $('stage-hunter-skill').textContent = `能力: ${KINDS[kind].sp}`;
    $('btn-play').textContent = `▶ STAGE ${GameState.stageIndex + 1} をプレイ`;
  }
  function buildStageSelect() {
    const grid = $('stage-grid'); grid.textContent = '';
    for (let i = 0; i < StageSystem.count; i++) {
      const s = StageSystem.info(i), card = document.createElement('button');
      card.type = 'button'; card.className = 'stage-card'; card.dataset.stage = String(i);
      card.style.setProperty('--accent', s.accent);
      const pic = document.createElement('canvas'); pic.width = 240; pic.height = 110;
      StageSystem.thumbnail(pic, i);
      const name = document.createElement('b'); name.textContent = `${i + 1}. ${s.title}`;
      const sub = document.createElement('small'); sub.textContent = `鬼: ${KINDS[stageKind(i)].name}`;
      card.append(pic, name, sub);
      if (i >= 10) { const badge = document.createElement('em'); badge.textContent = 'NEW'; card.appendChild(badge); }
      card.addEventListener('click', () => { GameState.stageIndex = i; renderStageSelect(); });
      grid.appendChild(card);
    }
  }
  const openStages = () => { renderStageSelect(); setOverlayState('STAGES'); };
  function buildStageButtons() {
    const lobbyRow = document.querySelector('#screen-lobby .stage-select-row');
    buildStageSelect();
    if (lobbyRow) {
      lobbyRow.textContent = '';
      STAGE_LABELS.forEach((lbl, i) => {
        const b = document.createElement('button');
        b.className = 'btn secondary stage-btn lobby-stage';
        b.dataset.stage = String(i); b.textContent = lbl;
        b.addEventListener('click', () => { if (GameState.netMode === 'host') { Net.lobby.stage = i; Net.broadcastLobby(); } });
        lobbyRow.appendChild(b);
      });
    }
    const sub = document.querySelector('.title-sub');
    if (sub) sub.textContent = `${KINDS.length} Hunters | ${StageSystem.count}-Stage Horror | Cross-Play & Mobile`;
    document.querySelectorAll('.n-hunters').forEach(el => { el.textContent = KINDS.length; });
    document.querySelectorAll('.n-stages').forEach(el => { el.textContent = StageSystem.count; });
    $('title-version').textContent = APP_VERSION;
    document.querySelectorAll('.notice-ver').forEach(el => { el.textContent = APP_VERSION; });
  }

  let hunterPickerMode = 'TITLE';
  function getPickerKind() {
    if (hunterPickerMode === 'LOBBY' && Net.lobby) {
      const hp = Net.lobby.players.find(p => p.role === 'hunter');
      return hp ? hp.kind : Net.lobby.aiKind;
    }
    return GameState.soloHunterKind;
  }
  function renderHunterPicker() {
    const cur = getPickerKind(), grid = $('hunters-grid'), detail = $('hunter-detail');
    grid.textContent = '';
    const mkBar = (label, val) => {
      const wrap = document.createElement('div'); wrap.className = 'stat-item';
      wrap.textContent = `${label} ${'★'.repeat(val)}${'☆'.repeat(5 - val)}`;
      const tr = document.createElement('div'); tr.className = 'stat-track';
      const fl = document.createElement('div'); fl.className = 'stat-fill'; fl.style.width = `${val * 20}%`;
      tr.appendChild(fl); wrap.appendChild(tr); return wrap;
    };
    const autoCard = document.createElement('button');
    autoCard.className = 'hunter-card' + (cur === -1 ? ' active-opt' : '');
    autoCard.innerHTML = '<div class="hunter-card-head"><b>おまかせ（ステージ標準）</b><span>AUTO</span></div><small>選択したステージに対応する鬼が自動で登場します。</small>';
    autoCard.onclick = () => selectHunterKind(-1);
    grid.appendChild(autoCard);

    KINDS.forEach((k, idx) => {
      const card = document.createElement('button');
      const apex = k.roleTag.includes('最強');
      card.className = 'hunter-card' + (cur === idx ? ' active-opt' : '') + (apex ? ' apex' : '');
      const hd = document.createElement('div'); hd.className = 'hunter-card-head';
      const nm = document.createElement('b'); nm.textContent = `${idx + 1}. ${k.name}`;
      const tg = document.createElement('span'); tg.textContent = k.roleTag; tg.style.color = k.eye;
      if (apex) { const mark = document.createElement('em'); mark.className = 'apex-mark'; mark.textContent = '★ 最強'; nm.appendChild(mark); }
      hd.append(nm, tg);
      const pic = document.createElement('canvas'); pic.width = 240; pic.height = 150; pic.className = 'hunter-portrait';
      HunterArt.portrait(pic, idx);
      const sp = document.createElement('small'); sp.textContent = `能力: ${k.sp} (CD ${k.spCd}s) / 攻撃:${k.dmg} / リーチ:${k.range}`;
      const bars = document.createElement('div'); bars.className = 'stat-bars';
      bars.append(mkBar('速度', k.stats[0]), mkBar('攻撃', k.stats[1]), mkBar('追跡', k.stats[2]));
      const ds = document.createElement('small'); ds.textContent = k.desc;
      const tp = document.createElement('small'); tp.textContent = `回避: ${k.tip}`; tp.style.color = '#8fe3ff';
      card.append(hd, pic, sp, ds, tp, bars);
      card.onclick = () => selectHunterKind(idx);
      grid.appendChild(card);
    });

    detail.textContent = '';
    if (cur < 0) {
      detail.innerHTML = '<b>選択中: おまかせ（ステージ標準）</b><div style="font-size:12px;color:var(--text-dim);">各ステージに対応した鬼が出現します。</div>';
    } else {
      const k = KINDS[cur];
      const title = document.createElement('b'); title.style.color = k.eye;
      title.textContent = `選択中: ${k.name}（${k.roleTag}） — 固有能力: ${k.sp}（CD ${k.spCd}s）`;
      const desc = document.createElement('div'); desc.style.fontSize = '12px'; desc.style.color = 'var(--text-dim)'; desc.textContent = `${k.desc} ／ 回避: ${k.tip}`;
      detail.append(title, desc);
    }
  }
  function selectHunterKind(k) {
    if (hunterPickerMode === 'LOBBY') setKind(k);
    else {
      GameState.soloHunterKind = k;
      store.set('grip_hunter_kind', k);
      updatePickHunterLabel();
    }
    renderHunterPicker();
  }
  function updatePickHunterLabel() {
    const k = GameState.soloHunterKind;
    $('btn-pick-hunter').textContent = k < 0 ? '👹 鬼キャラクター選択：おまかせ（ステージ標準）' : `👹 鬼キャラクター選択：${KINDS[k].name}（${KINDS[k].sp}）`;
  }
  function renderControlsHunters() {
    const box = $('ctrl-hunters-list'); if (!box) return;
    box.textContent = '';
    KINDS.forEach((k, i) => {
      const p = document.createElement('div');
      p.innerHTML = `<b style="color:${k.eye}">${i + 1}. ${k.name}</b> [${k.roleTag} / 能力:${k.sp} / CD:${k.spCd}s] — ${k.desc}（回避: ${k.tip}）`;
      box.appendChild(p);
    });
  }

  function renderLobby(cd) {
    const L = Net.lobby; if (!L) return;
    const isHost = GameState.netMode === 'host';
    const botCount = L.botFill ? Math.max(0, MAX_PLAYERS - L.players.length) : 0;
    const list = $('lobby-list'); list.textContent = '';
    for (const p of L.players) {
      const row = document.createElement('div'); row.className = 'lobby-row';
      const dot = document.createElement('i'); dot.style.background = p.skins[p.role].eye;
      const nm = document.createElement('b');
      const mCount = Array.isArray(p.medals) && p.medals.length ? ` [🎖${p.medals.length}]` : '';
      nm.textContent = p.name + (p.id === myId ? '（あなた）' : '') + (p.id === 'host' ? ' ★' : '') + mCount;
      const role = document.createElement('span'); role.textContent = p.role === 'hunter' ? `鬼: ${validKind(p.kind) ? KINDS[p.kind].name : 'おまかせ'}` : '逃げる'; role.className = 'role-tag ' + p.role;

      let fCell;
      if (p.id !== myId && p.fid && ext('validFid', p.fid)) {
        if (ext('isFriend', p.fid)) {
          fCell = document.createElement('small'); fCell.textContent = 'フレンド'; fCell.style.color = 'var(--toxic)';
        } else {
          fCell = document.createElement('button'); fCell.className = 'btn green lobby-fbtn'; fCell.textContent = '＋フレンド';
          fCell.onclick = () => { ext('addAndRequest', p.fid, p.name, p.id); renderLobby(cd); };
        }
      } else fCell = document.createElement('span');

      const ping = document.createElement('small'); ping.textContent = p.id === 'host' ? 'HOST' : (p.ping ? p.ping + 'ms' : '--');
      row.append(dot, nm, role, fCell, ping); list.appendChild(row);
    }
    let previewHunters = L.players.filter(p => p.role === 'hunter').length;
    for (let i = 0; i < botCount; i++) {
      const personality = botPersonalityAt(i);
      const botRole = previewHunters < MAX_HUNTERS ? 'hunter' : 'runner';
      if (botRole === 'hunter') previewHunters++;
      const row = document.createElement('div'); row.className = 'lobby-row';
      const dot = document.createElement('i'); dot.style.background = cleanSkins(null)[botRole].eye;
      const nm = document.createElement('b'); nm.textContent = `${personality.name}（AI）`;
      const role = document.createElement('span');
      role.textContent = botRole === 'hunter' ? `鬼: ${validKind(L.aiKind) ? KINDS[L.aiKind].name : 'おまかせ'}` : '逃げる';
      role.className = 'role-tag ' + botRole;
      const empty = document.createElement('span'), status = document.createElement('small'); status.textContent = personality.trait;
      row.append(dot, nm, role, empty, status); list.appendChild(row);
    }
    const hunters = L.players.some(p => p.role === 'hunter') || (botCount > 0 && !L.players.some(p => p.role === 'hunter'));
    $('lobby-count').textContent = `PLAYERS ${L.players.length + botCount} / ${MAX_PLAYERS}　` + (hunters ? '' : '鬼はAI（みんなで協力して脱出）');
    const botToggle = $('btn-lobby-bots');
    botToggle.textContent = `ボット補充：${L.botFill ? 'ON' : 'OFF'}${L.botFill ? `（${botCount}人）` : ''}`;
    botToggle.setAttribute('aria-pressed', String(!!L.botFill));
    botToggle.disabled = !isHost || L.playing;
    const code = $('lobby-code'), show = (isHost || GameState.netMode === 'guest') && /^\d+$/.test(Net.roomCode || '');
    code.classList.toggle('hidden', !show); code.textContent = Net.roomCode || '';
    $('btn-share-room').classList.toggle('hidden', !show);
    const mine = L.players.find(p => p.id === myId);
    $('lobby-runner').classList.toggle('active-opt', !!mine && mine.role === 'runner');
    $('lobby-hunter').classList.toggle('active-opt', !!mine && mine.role === 'hunter');
    const hunterP = L.players.find(p => p.role === 'hunter');
    const picked = hunterP ? hunterP.kind : L.aiKind;
    const canPick = hunterP ? hunterP.id === myId : isHost;
    const box = $('lobby-kinds'); box.textContent = '';
    for (let k = -1; k < KINDS.length; k++) {
      const b = document.createElement('button'); b.className = 'btn secondary chip' + (picked === k ? ' active-opt' : '');
      b.textContent = k < 0 ? 'おまかせ' : KINDS[k].name; b.disabled = !canPick;
      b.onclick = () => setKind(k);
      box.appendChild(b);
    }
    const shown = validKind(picked) ? picked : stageKind(L.stage);
    const sk = KINDS[shown];
    $('lobby-kind-desc').textContent = (validKind(picked) ? '' : 'ステージ標準の鬼: ') + `${sk.name} [${sk.roleTag} / CD:${sk.spCd}s] — ${sk.desc}`;
    $('btn-lobby-hunters').disabled = !canPick;

    const showAiDiff = !hunterP || botCount > 0;
    $('lobby-diff-lbl').textContent = botCount > 0 ? 'AI ボットの強さ（ホスト選択）' : 'AI 鬼の強さ（AIの鬼の時・ホスト選択）';
    $('lobby-diff-lbl').classList.toggle('hidden', !showAiDiff);
    const diffBox = $('lobby-diffs');
    diffBox.classList.toggle('hidden', !showAiDiff);
    diffBox.textContent = '';
    if (showAiDiff) {
      const curDiff = validDiff(L.aiDiff) ? L.aiDiff : 'normal';
      for (const dk of ['easy', 'normal', 'hard', 'extra']) {
        const db = document.createElement('button');
        db.className = 'btn secondary chip' + (curDiff === dk ? ' active-opt' : '');
        db.textContent = AI_DIFFS[dk].label; db.disabled = !isHost;
        db.onclick = () => { if (GameState.netMode === 'host') { Net.lobby.aiDiff = dk; Net.broadcastLobby(); } };
        diffBox.appendChild(db);
      }
    }

    $('lobby-hunter').disabled = !!hunterP && hunterP.id !== myId;
    document.querySelectorAll('.lobby-stage').forEach(b => { b.classList.toggle('active-opt', +b.dataset.stage === L.stage); b.disabled = !isHost; });
    const start = $('btn-lobby-start');
    const needsHunter = L.players.length >= MAX_PLAYERS && !L.players.some(p => p.role === 'hunter');
    start.disabled = !isHost || needsHunter;
    start.textContent = isHost ? (needsHunter ? '鬼役を選んでください' : (cd ? `START NOW（あと${cd}秒）` : 'START MATCH')) : (cd ? `まもなく開始... ${cd}` : 'ホストの開始を待っています');
    if (isHost && needsHunter) $('lobby-note').textContent = '6人で遊ぶには、誰かが鬼役を選んでください';
    if (!isHost) $('lobby-note').textContent = '役割を選んで待ってください';
    if (GameState.mode === 'HUNTERS' && hunterPickerMode === 'LOBBY') renderHunterPicker();
  }
  function setKind(k) {
    if (GameState.netMode === 'host') {
      const h = Net.lobby.players.find(p => p.role === 'hunter');
      if (!h) Net.lobby.aiKind = k; else if (h.id === 'host') h.kind = k;
      Net.broadcastLobby();
    } else if (Net.host) Net.host.rel({ t: 'me', kind: k });
  }
  function setMyRole(role) {
    if (GameState.netMode === 'host') {
      if (role === 'hunter' && Net.lobby.players.some(p => p.id !== 'host' && p.role === 'hunter')) return;
      Net.lobby.players[0].role = role; Net.broadcastLobby();
    }
    else if (Net.host) Net.host.rel({ t: 'me', role });
  }

  let hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function updateHUD(force) {
    if (!World.level) return;
    if (force) hudCache = {};
    const lv = World.level, f = focusActor(), mine = me() || f;
    setText('hud-stage-name', lv.name);
    setText('hud-keys-text', `KEYS: ${World.keys} / ${lv.keys.length}  |  EXIT: ${World.seal > 0 ? `SEALED ${Math.ceil(World.seal)}s` : World.door ? 'UNLOCKED' : 'LOCKED'}`);
    const rb = mine.role === 'runner' ? mine : runnersOf()[0];
    const hpPct = rb ? clamp((rb.body.health / (rb.body.maxHealth || 100)) * 100, 0, 100) : 0;
    $('hud-health-fill').style.width = `${hpPct}%`;
    setText('hud-meter-name', mine.role === 'hunter' ? 'PREY VITALITY' : `VITALITY (${rb ? Math.round(rb.body.health) : 0}/${rb ? rb.body.maxHealth : 100})`);
    let danger = 'CLEAR', color = '#4ee47a';
    for (const h of huntersOf()) {
      const hb = h.body;
      if (hb.invisTimer > 0 && mine.role === 'runner') {
        if (danger === 'CLEAR' && dist(f.body.x, f.body.y, hb.x, hb.y) < 700) { danger = 'FOOTSTEPS'; color = '#7fe8ff'; }
        continue;
      }
      const half = hb.twin;
      if (half && half.live && (half.state === 'windup' || half.state === 'reel') && dist(f.body.x, f.body.y, half.x, half.y) < 520) { danger = 'DANGER!'; color = '#ff2a40'; break; }
      if (hb.slashActiveTimer > 0 || hb.state === 'WINDUP' || hb.spWindup > 0) { danger = 'DANGER!'; color = '#ff2a40'; break; }
      if (hb.beh === 'tackle' && hb.lungeTimer > 0 && dist(f.body.x, f.body.y, hb.x, hb.y) < 760) { danger = 'TACKLE!'; color = '#ff2a40'; break; }
      if (hb.beh === 'tori' && hb.lungeTimer > 0 && dist(f.body.x, f.body.y, hb.x, hb.y) < 620) { danger = 'DASH!'; color = '#ff2a40'; break; }
      if (hb.state === 'CHASE' || hb.enrageTimer > 0 || hb.boostTimer > 0) { danger = 'HUNTED'; color = '#ff2a40'; }
      else if (danger === 'CLEAR' && dist(f.body.x, f.body.y, hb.x, hb.y) < 560) { danger = 'NEAR'; color = '#f5b942'; }
    }
    setText('hud-danger-state', danger); $('hud-danger-state').style.color = color;
    let role = mine.role === 'hunter' ? `鬼: ${mine.body.type.name}` : 'RUNNER (逃げる役)';
    if (GameState.netMode === 'local2p') role = '1P RUNNER vs 2P HUNTER';
    else role += isOnline() ? (GameState.netMode === 'guest' ? ` · ${Net.ping}ms` : ' · HOST') : ` · SOLO (${(AI_DIFFS[GameState.aiDiff] || AI_DIFFS.normal).label})`;
    if (mine.role === 'runner' && mine.status !== 'alive') role = mine.status === 'down' ? 'DOWN - 仲間の蘇生待ち' : 'ESCAPED - 観戦中';
    setText('hud-role-pill', role);

    const spPill = $('hud-sp-pill');
    if (mine.role === 'hunter') {
      const hb = mine.body;
      spPill.classList.remove('hidden');
      let st = 'READY', spCol = '#4ee47a';
      if (hb.spWindup > 0) { st = '発動準備...'; spCol = '#f5b942'; }
      else if (hb.enrageTimer > 0) { st = `狂乱 ${hb.enrageTimer.toFixed(1)}s`; spCol = '#ff2a40'; }
      else if (hb.boostTimer > 0) { st = `超高速 ${hb.boostTimer.toFixed(1)}s`; spCol = '#45e6ff'; }
      else if (hb.fatigueTimer > 0) { st = `疲労 ${hb.fatigueTimer.toFixed(1)}s`; spCol = '#9b8fa8'; }
      else if (hb.senseTimer > 0) { st = `追跡中 ${hb.senseTimer.toFixed(1)}s`; spCol = '#4ee47a'; }
      else if (hb.lungeCooldown > 0) { st = `${hb.lungeCooldown.toFixed(1)}s`; spCol = '#f5b942'; }
      const spName = Frenzy.on() ? Frenzy.SKILLS[hb.beh] || hb.type.sp : hb.type.sp;
      setText('hud-sp-pill', `能力: ${spName} [${st}]`);
      spPill.style.color = spCol;
      const tb = $('touch-lunge-btn');
      tb.style.opacity = hb.lungeCooldown > 0 ? 0.48 : 1;
      tb.innerHTML = hb.lungeCooldown > 0 ? `${spName}<br>${hb.lungeCooldown.toFixed(1)}s` : spName;
    } else spPill.classList.add('hidden');

    setText('hud-tip-text', GameState.netMode === 'local2p' ? '1P: WASD + Mouse + Space | 2P: Arrows + Enter/Slash + R-Shift'
      : mine.role === 'hunter' ? (mine.body.rig ? `LMB/Q・RMB/E: 腕つかみ | SPACE: ジャンプ | F/中クリック: 攻撃 | R/L-Shift: ${mine.body.type.sp}` : `A/D: 移動 | W/SPACE: ジャンプ | LMB/F: 攻撃 | RMB/E: ${mine.body.type.sp}`) : mine.body.tribe === 'frog' ? 'LMB/Q: Left Arm | RMB/E: Right Arm | SPACE 長押し: チャージジャンプ' : 'LMB/Q: Left Arm | RMB/E: Right Arm | SPACE: Super Jump');

    const roster = isOnline() ? World.actors.filter(a => a.role === 'runner') : [];
    const sig = roster.map(a => `${a.name}|${a.status}|${Math.round(a.body.health / 10)}`).join();
    if (hudCache.roster !== sig) {
      hudCache.roster = sig;
      const box = $('hud-roster'); box.textContent = ''; box.classList.toggle('hidden', !roster.length);
      for (const a of roster) {
        const row = document.createElement('div');
        const n = document.createElement('span'); n.textContent = a.personalityName ? `${a.name} · ${a.personalityName}` : a.name;
        const s = document.createElement('b');
        s.textContent = a.status === 'alive' ? Math.round(a.body.health) + '%' : a.status === 'down' ? 'DOWN' : 'OUT';
        s.style.color = a.status === 'down' ? '#ff2a40' : '#4ee47a';
        row.append(n, s); box.appendChild(row);
      }
      placeToast();
    }
  }

  function showRoundEnd(result) {
    if (Feat.tut.end(result)) return;
    const mine = me(), hunter = !!mine && mine.role === 'hunter', vs = GameState.netMode === 'local2p', guest = GameState.netMode === 'guest';
    const escaped = runnersOf().filter(a => a.status === 'escaped').map(a => a.name).filter(Boolean);
    const boss = huntersOf()[0], hLabel = boss ? boss.body.type.name : '鬼';
    if (result === 'CAUGHT') {
      audio.playCaught(); addCameraShake(22);
      $('caught-title').textContent = vs ? `2P (${hLabel}) WINS!` : hunter ? 'PREY ELIMINATED!' : `${hLabel} に捕まった`;
      $('caught-title').style.color = hunter && !vs ? '#4ee47a' : '#ff2a40';
      $('caught-desc').textContent = hunter ? '逃げる役をすべて追い詰めました！' : vs ? `${hLabel} が逃げる役を倒しました！` : `${hLabel} の攻撃に倒れた…。`;
      $('btn-retry-cp').textContent = guest ? 'WAIT FOR HOST' : 'RETRY / PLAY AGAIN';
      $('btn-retry-cp').disabled = guest;
    } else {
      audio.playDoorOpen();
      $('clear-title').textContent = vs ? '1P RUNNER ESCAPED!' : hunter ? 'PREY ESCAPED!' : 'STAGE CLEARED';
      $('clear-title').style.color = hunter && !vs ? '#ff2a40' : '#4ee47a';
      $('clear-desc').textContent = isOnline() ? `脱出成功: ${escaped.join('、')}` : hunter ? '逃げる役にゲートを開けられて脱出された！' : `${World.level.name} を生還！（鬼: ${hLabel}）`;
      $('btn-next-stage').textContent = guest ? 'WAIT FOR HOST' : 'NEXT STAGE';
      $('btn-next-stage').disabled = guest;
    }
    $('btn-caught-lobby').classList.toggle('hidden', GameState.netMode !== 'host');
    $('btn-clear-lobby').classList.toggle('hidden', GameState.netMode !== 'host');
    setOverlayState(result);
    Feat.showResult(result);
    if (window.ShopSystem) window.ShopSystem.renderRoundRewardBox(result);
  }

  // =========================================================================
  // CUSTOMIZE
  // =========================================================================
  let customKind = 'runner';
  const preview = $('custom-preview'), pctx = preview.getContext('2d');
  const previewRunner = new Runner(0, 0), previewHunter = new Hunter(0, 0, false);
  let customTab = 'color';
  function showCustomTab() {
    if (customKind !== 'runner' && (customTab === 'face' || customTab === 'tribe')) customTab = 'color';
    $('ctab-tribe').classList.toggle('hidden', customKind !== 'runner');
    $('ctab-face').classList.toggle('hidden', customKind !== 'runner');
    for (const k of ['tribe', 'color', 'face', 'deco', 'medal']) {
      $('ctab-' + k).classList.toggle('on', customTab === k);
      $('pane-' + k).classList.toggle('hidden', customTab !== k);
    }
  }
  const openCustomTab = k => { customTab = k; showCustomTab(); $('custom-scroll').scrollTop = 0; ShopSystem.renderLoadout(true); };
  function renderCustom() {
    showCustomTab();
    ShopSystem.renderLoadout(true);
    const s = Profile.skins[customKind];
    if (customKind === 'runner') renderTribes(s);
    $('tab-runner').classList.toggle('active-opt', customKind === 'runner');
    $('tab-hunter').classList.toggle('active-opt', customKind === 'hunter');
    for (const part of ['body', 'arm', 'eye', 'accColor']) {
      const row = $('sw-' + part); row.textContent = '';
      for (const c of PALETTE[part === 'accColor' ? 'acc' : part]) {
        const b = document.createElement('button'); b.className = 'swatch' + (s[part] === c ? ' on' : ''); b.style.background = c; b.setAttribute('aria-label', c);
        b.onclick = () => { s[part] = c; saveProfile(); renderCustom(); };
        row.appendChild(b);
      }
    }
    $('runner-only').classList.toggle('hidden', customKind !== 'runner');
    $('lbl-eye').textContent = customKind === 'runner' ? '口の中の色' : '光る部分の色（追跡中は赤くなる鬼もいる）';
    for (const [rowId, key, list] of [['opt-acc', 'acc', ACCESSORIES], ['opt-trail', 'trail', TRAILS], ...(customKind === 'runner' ? Object.keys(EXTRA_OPTS).map(k => ['opt-' + k, k, EXTRA_OPTS[k]]) : [])]) {
      const row = $(rowId); row.textContent = '';
      for (const [value, label] of list) {
        const b = document.createElement('button'); b.className = 'btn secondary chip' + (s[key] === value ? ' active-opt' : ''); b.textContent = label;
        b.onclick = () => { s[key] = value; saveProfile(); renderCustom(); };
        row.appendChild(b);
      }
    }
  }
  // 逃げ役の種類（アーム族 / フログ族）のカード
  const tribeModels = {};
  function renderTribes(s) {
    const box = $('tribe-list'); box.textContent = '';
    for (const [key, cfg] of Object.entries(RunnerTypes.TYPES)) {
      const card = document.createElement('button'); card.type = 'button';
      card.className = 'tribe-card' + (RunnerTypes.id(s.tribe) === key ? ' on' : ''); card.dataset.tribe = key;
      const cv = document.createElement('canvas'); cv.width = 200; cv.height = 180;
      const text = document.createElement('span'); text.className = 'tribe-text';
      for (const [tag, cls, value] of [['b', 'tribe-name', cfg.name], ['span', 'tribe-desc', cfg.desc], ['span', 'tribe-good', '◎ ' + cfg.good], ['span', 'tribe-bad', '△ ' + cfg.bad]]) {
        const e = document.createElement(tag); e.className = cls; e.textContent = value; text.appendChild(e);
      }
      card.append(cv, text);
      card.onclick = () => { s.tribe = key; saveProfile(); renderCustom(); };
      box.appendChild(card);
      const model = tribeModels[key] || (tribeModels[key] = new Runner(0, 0, Object.assign({}, DEFAULT_SKIN.runner, { tribe: key })));
      const c = cv.getContext('2d');
      posePreview(model, Object.assign({}, s, { tribe: key }), 0, false);
      c.setTransform(0.98, 0, 0, 0.98, 100, 112); model.draw(c);
    }
  }
  function posePreview(b, skin, t, animate) {
    b.skin = skin; b.tribe = RunnerTypes.id(skin.tribe); b.x = 0; b.y = 13; b.facing = 1; b.vx = 0; b.vy = 0; b.grounded = true; b.charge = 0;
    const len = b.cfg.armLen, k = len / 132, frog = b.tribe === 'frog';
    for (const a of Object.values(b.arms)) { a.maxLen = len; a.l1 = a.l2 = len / 2; }
    if (frog && animate) { // 立つ → ためる → 最大 → 跳ぶ
      const p = t % 3.8;
      if (p > 1.1 && p < 2.7) b.charge = Math.min(1, (p - 1.1) / 0.9);
      else if (p >= 2.7 && p < 3.5) { const u = (p - 2.7) / 0.8; b.y = 13 - Math.sin(u * Math.PI) * 26; b.vy = (u - 0.5) * 1700; b.grounded = false; }
    }
    Object.assign(b.arms.left, { hx: -96 * k, hy: b.y + 1 + Math.sin(t * 3) * 8 * k }); Object.assign(b.arms.right, { hx: 92 * k, hy: b.y - 49 * k + Math.cos(t * 3) * 8 * k });
    b.solveArms();
  }
  function drawPreview() {
    const s = Profile.skins[customKind], t = GameState.time;
    const PW = 320, PH = 180;
    pctx.setTransform(preview.width / PW, 0, 0, preview.height / PH, 0, 0);
    const bg = pctx.createLinearGradient(0, 0, 0, PH); bg.addColorStop(0, '#140c1e'); bg.addColorStop(1, '#2b1c34');
    pctx.fillStyle = bg; pctx.fillRect(0, 0, PW, PH);
    // 舞台の照明と足場
    const beam = pctx.createRadialGradient(PW / 2, 0, 8, PW / 2, 90, 170);
    beam.addColorStop(0, 'rgba(255,224,170,0.30)'); beam.addColorStop(1, 'rgba(255,224,170,0)');
    pctx.fillStyle = beam; pctx.beginPath(); pctx.moveTo(PW / 2 - 24, 0); pctx.lineTo(PW / 2 + 24, 0); pctx.lineTo(PW / 2 + 130, PH); pctx.lineTo(PW / 2 - 130, PH); pctx.closePath(); pctx.fill();
    pctx.fillStyle = 'rgba(0,0,0,0.45)'; pctx.beginPath(); pctx.ellipse(PW / 2, 150, 92, 13, 0, 0, Math.PI * 2); pctx.fill();
    pctx.strokeStyle = 'rgba(245,185,66,0.35)'; pctx.lineWidth = 2; pctx.stroke();
    pctx.save(); pctx.translate(PW / 2, PH / 2);
    if (s.trail !== 'none') {
      const col = { ember: '#ff7a22', ghost: s.body, spark: '#45c8ff', bubble: '#bfe8ff' }[s.trail];
      pctx.fillStyle = col;
      for (let i = 1; i <= 7; i++) { pctx.globalAlpha = 0.8 - i * 0.1; pctx.beginPath(); pctx.arc(-20 - i * 17, Math.sin(t * 8 + i) * 9, s.trail === 'ghost' ? 16 - i : 6 - i * 0.5, 0, Math.PI * 2); pctx.fill(); }
      pctx.globalAlpha = 1;
    }
    if (customKind === 'runner') {
      pctx.scale(1.45, 1.45);
      if (RunnerTypes.id(s.tribe) === 'frog') { pctx.translate(0, 20); pctx.scale(0.76, 0.76); }
      posePreview(previewRunner, s, t, true); previewRunner.draw(pctx);
    } else {
      pctx.scale(0.52, 0.52); pctx.translate(0, 30);
      const h = previewHunter;
      const pk = GameState.soloHunterKind >= 0 ? GameState.soloHunterKind : 0;
      if (h.kind !== pk) h.setKind(pk);
      h.skin = s; h.x = 0; h.y = 14; h.facing = 1; h.state = 'PATROL';
      Object.assign(h.arms[0], { hx: 150, hy: 45 + Math.sin(t * 3) * 10 }); Object.assign(h.arms[1], { hx: -140, hy: 55 + Math.cos(t * 3) * 10 });
      h.draw(pctx); h.drawEyes(pctx);
    }
    pctx.restore();
  }

  // =========================================================================
  // MENU BINDINGS
  // =========================================================================
  const on = (id, fn) => $(id).addEventListener('click', fn);
  let prefRole = 'auto', noticeReturn = 'TITLE';
  const pickGroup = (ids, sel) => ids.forEach(i => $(i).classList.toggle('active-opt', i === sel));
  on('role-runner', () => { GameState.soloRole = 'runner'; pickGroup(['role-runner', 'role-hunter'], 'role-runner'); });
  on('role-hunter', () => { GameState.soloRole = 'hunter'; pickGroup(['role-runner', 'role-hunter'], 'role-hunter'); });

  const syncDiffBtns = () => document.querySelectorAll('.diff-btn').forEach(b => b.classList.toggle('active-opt', b.dataset.diff === GameState.aiDiff));
  syncDiffBtns();
  document.querySelectorAll('.diff-btn').forEach(btn => btn.addEventListener('click', () => {
    if (!validDiff(btn.dataset.diff)) return;
    GameState.aiDiff = btn.dataset.diff; store.set('grip_ai_diff', GameState.aiDiff); syncDiffBtns();
  }));

  for (const [id, r] of [['host-role-auto', 'auto'], ['host-role-runner', 'runner'], ['host-role-hunter', 'hunter']])
    on(id, () => { prefRole = r; pickGroup(['host-role-auto', 'host-role-runner', 'host-role-hunter'], id); });

  on('btn-pick-hunter', () => { hunterPickerMode = 'TITLE'; renderHunterPicker(); setOverlayState('HUNTERS'); });
  on('btn-lobby-hunters', () => { hunterPickerMode = 'LOBBY'; renderHunterPicker(); setOverlayState('HUNTERS'); });
  on('btn-hunters-ok', () => setOverlayState(hunterPickerMode === 'LOBBY' ? 'LOBBY' : 'STAGES'));

  function openNotice(ret) {
    noticeReturn = ret;
    $('notice-scroll').scrollTop = 0;
    setOverlayState('NOTICE');
  }
  on('btn-title-notice', () => openNotice('TITLE'));
  on('btn-settings-notice', () => openNotice('SETTINGS'));
  on('btn-notice-reread', () => { $('notice-scroll').scrollTo({ top: 0, behavior: 'smooth' }); });
  on('btn-notice-agree', () => {
    store.set('grip_notice_ack', APP_VERSION);
    setOverlayState(noticeReturn === 'SETTINGS' ? 'SETTINGS' : 'TITLE');
  });

  function startLocal(netMode) {
    audio.init(); if (Settings.autoFullscreen) enterFullscreen();
    Net.leave(); GameState.netMode = netMode;
    loadStage(GameState.stageIndex, netMode === 'local2p' ? versusRoster() : soloRoster());
    setOverlayState('PLAYING');
    if (netMode === 'local2p') showToast('2P VERSUS: 1P=WASD+Mouse | 2P=Arrows+Enter/R-Shift', 3.5);
  }
  on('btn-play', () => startLocal('solo'));
  on('btn-open-stages', openStages);
  on('btn-stages-back', () => setOverlayState('TITLE'));
  on('btn-local-2p', () => startLocal('local2p'));
  const ua = navigator.userAgent;
  const standalone = !!navigator.standalone || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement;
  const fsSupported = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)
    && (document.fullscreenEnabled || document.webkitFullscreenEnabled || false);
  const inApp = /\bLine\/|Instagram|FBAN|FBAV|Twitter|Discord|MicroMessenger/i.test(ua);
  function showFsHelp() {
    if (GameState.mode === 'PLAYING') setOverlayState('PAUSED');
    const ios = /iPhone|iPod|iPad/.test(ua);
    $('fs-help-steps').textContent = inApp
      ? 'アプリ内ブラウザでは全画面にできません。右上などのメニューから「Safari / Chrome（ブラウザ）で開く」を選んでください。'
      : ios ? '① Safariでこのページを開く\n② 共有ボタン（□と↑。見えないときは「…」の中）を押す\n③「ホーム画面に追加」を選ぶ（「Webアプリとして開く」はオンのまま）\n④ ホーム画面のアイコンから起動すると全画面になります'
        : 'ブラウザのメニュー（︙）から「ホーム画面に追加」または「アプリをインストール」を選び、追加したアイコンから起動してください。';
    $('fs-help').classList.remove('hidden');
  }
  const fsButton = () => fsSupported && !inApp ? toggleFullscreen() : showFsHelp();
  for (const id of ['btn-title-fs', 'btn-hud-fs', 'btn-pause-fs']) { on(id, fsButton); $(id).classList.toggle('hidden', standalone); }
  on('btn-fs-help-close', () => $('fs-help').classList.add('hidden'));
  on('btn-fs-guide', showFsHelp);
  $('btn-fs-guide').classList.toggle('hidden', !(isTouchDevice && !standalone && (!fsSupported || inApp)));
  on('btn-rotate-close', () => $('rotate-hint').classList.add('dismissed'));
  for (const id of ['btn-resume', 'btn-auto-host', 'btn-auto-join', 'btn-quick-match', 'btn-lobby-start', 'lobby-runner', 'lobby-hunter', 'btn-retry-cp', 'btn-next-stage'])
    on(id, () => { if (isTouchDevice && fsSupported && Settings.autoFullscreen) enterFullscreen(); });
  try {
    const ic = document.createElement('canvas'); ic.width = ic.height = 180;
    const g = ic.getContext('2d'); g.fillStyle = '#060408'; g.fillRect(0, 0, 180, 180);
    g.fillStyle = '#ff2a40'; g.beginPath(); g.arc(62, 86, 22, 0, Math.PI * 2); g.arc(122, 90, 16, 0, Math.PI * 2); g.fill();
    const link = document.createElement('link'); link.rel = 'apple-touch-icon'; link.href = ic.toDataURL('image/png'); document.head.appendChild(link);
  } catch (_) {}

  const toTitle = () => { Net.leave(); World.level = null; setOverlayState('TITLE'); };
  on('btn-online-menu', () => { if (Settings.autoFullscreen) enterFullscreen(); ext('ensureIdentity'); setOverlayState('ONLINE'); });
  on('btn-online-back', toTitle);
  for (const id of ['btn-controls-back', 'btn-credits-back']) on(id, () => setOverlayState('TITLE'));
  on('btn-controls', () => { renderControlsHunters(); setOverlayState('CONTROLS'); });
  on('btn-credits', () => setOverlayState('CREDITS'));
  on('btn-settings', () => { GameState.prevMenu = 'TITLE'; setOverlayState('SETTINGS'); });
  on('btn-pause-settings', () => { GameState.prevMenu = 'PAUSED'; setOverlayState('SETTINGS'); });
  on('btn-settings-back', () => setOverlayState(GameState.prevMenu === 'PAUSED' ? 'PAUSED' : 'TITLE'));
  on('btn-custom', () => { $('custom-name').value = Profile.name; renderCustom(); setOverlayState('CUSTOM'); });
  on('btn-custom-back', () => setOverlayState('TITLE'));
  for (const k of ['tribe', 'color', 'face', 'deco', 'medal']) on('ctab-' + k, () => openCustomTab(k));
  // プレビュー下のメダル枠を押すと、メダルのタブが開く
  $('custom-badges').addEventListener('click', () => openCustomTab('medal'));
  on('tab-runner', () => { customKind = 'runner'; renderCustom(); });
  on('tab-hunter', () => { customKind = 'hunter'; renderCustom(); });
  on('btn-custom-random', () => {
    const pick = a => a[Math.floor(Math.random() * a.length)], s = Profile.skins[customKind];
    // 逃げ役の種類は変えない
    Object.assign(s, { body: pick(PALETTE.body), arm: pick(PALETTE.arm), eye: pick(PALETTE.eye), accColor: pick(PALETTE.acc), acc: pick(ACCESSORIES)[0], trail: pick(TRAILS)[0] });
    if (customKind === 'runner') for (const k in EXTRA_OPTS) s[k] = pick(EXTRA_OPTS[k])[0];
    saveProfile(); renderCustom();
  });
  on('btn-custom-reset', () => { Profile.skins[customKind] = cleanSkin(customKind, { tribe: Profile.skins[customKind].tribe }); saveProfile(); renderCustom(); });
  $('custom-name').addEventListener('input', e => { Profile.name = cleanName(e.target.value) || Profile.name; saveProfile(); });

  on('btn-hud-pause', togglePause);
  on('btn-resume', () => setOverlayState('PLAYING'));
  function restart(stage) {
    if (Feat.tut.active) return Feat.tut.start();
    if (GameState.netMode === 'host') Net.startMatch(stage);
    else if (GameState.netMode !== 'guest') { loadStage(stage, GameState.netMode === 'local2p' ? versusRoster() : soloRoster()); setOverlayState('PLAYING'); }
  }
  function respawn() {
    const a = me();
    if (Feat.tut.active) return Feat.tut.start();
    Feat.onRespawn();
    if (GameState.netMode !== 'solo' || !a || a.role !== 'runner') return restart(GameState.stageIndex);
    a.body.resetAt(World.cp.x, World.cp.y); a.body.invuln = 1.5; a.status = 'alive'; World.over = null;
    const h = huntersOf()[0].body, lv = World.level;
    if (dist(h.x, h.y, World.cp.x, World.cp.y) < 560) h.reset(lv.hunterSpawn.x, lv.hunterSpawn.y, false); else h.state = 'PATROL';
    particles.clear(); World.hz = []; setOverlayState('PLAYING'); showToast('RESPAWNED AT CHECKPOINT', 2);
  }
  on('btn-respawn-cp', respawn);
  on('btn-retry-cp', respawn);
  on('btn-restart-stage', () => restart(GameState.stageIndex));
  on('btn-next-stage', () => restart((GameState.stageIndex + 1) % StageSystem.count));
  on('btn-caught-lobby', () => Net.backToLobby());
  on('btn-clear-lobby', () => Net.backToLobby());
  for (const id of ['btn-quit-title', 'btn-caught-title', 'btn-clear-title']) on(id, toTitle);

  const inputRoomCode = $('input-room-code'), sdpLocal = $('sdp-local'), sdpRemote = $('sdp-remote');
  on('btn-quick-match', () => Net.quickMatch());
  on('btn-cancel-match', () => { Net.leave(); setOverlayState('ONLINE'); setNetStatus('中止しました。'); });
  on('btn-auto-host', () => Net.createRoom());
  on('btn-auto-join', () => Net.joinRoom(inputRoomCode.value));
  inputRoomCode.addEventListener('keydown', e => { if (e.key === 'Enter') Net.joinRoom(inputRoomCode.value); });
  on('btn-tab-sync', () => Net.tabLink());
  on('lobby-runner', () => setMyRole('runner'));
  on('lobby-hunter', () => setMyRole('hunter'));
  on('btn-lobby-bots', () => {
    if (GameState.netMode !== 'host' || !Net.lobby || Net.lobby.playing) return;
    Net.lobby.botFill = !Net.lobby.botFill;
    Net.broadcastLobby();
  });
  on('btn-lobby-start', () => Net.startMatch());
  on('btn-lobby-leave', () => { Net.leave(); World.level = null; setOverlayState('ONLINE'); setNetStatus('退出しました。'); });
  async function shareText(text) {
    if (window.gripTr) text = window.gripTr(text);
    if (navigator.share) { try { await navigator.share({ title: 'GRIP: THE HUNT', text }); return true; } catch (_) {} }
    try { await navigator.clipboard.writeText(text); return true; } catch (_) { return false; }
  }
  on('btn-share-room', async () => {
    const code = Net.roomCode; if (!code) return;
    const text = location.protocol.startsWith('http') ? `${location.origin}${location.pathname}#room=${code}` : `GRIP: THE HUNT ルーム番号: ${code}`;
    lobbyNote(await shareText(text) ? '招待を送りました / コピーしました' : `番号 ${code} を友達に伝えてください`);
  });

  const waitIce = pc => new Promise(res => {
    if (pc.iceGatheringState === 'complete') return res();
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') res(); });
    setTimeout(res, 2500);
  });
  const manualNote = text => { if (GameState.mode === 'LOBBY') lobbyNote(text); else { setNetStatus(''); $('net-status-box').textContent = text; } };
  on('btn-host-rtc', async () => {
    try {
      audio.init();
      if (GameState.netMode !== 'host') { Net.openLobby('rtc'); setOverlayState('ONLINE'); }
      const pc = new RTCPeerConnection(ICE), id = rid('m_');
      Net.peers.set(id, { pc, pending: [] }); Net.manual = pc;
      Net.makeChannels(id, pc);
      manualNote('手動コード生成中...');
      await pc.setLocalDescription(await pc.createOffer()); await waitIce(pc);
      sdpLocal.value = await encodeSignal(pc.localDescription);
      try { await navigator.clipboard.writeText(sdpLocal.value); } catch (_) {}
      manualNote('Offer生成完了（コピー済）。相手に送り、返ってきたコードを右の欄に貼って「3」を押してください。');
    } catch (e) { manualNote('WebRTC Error: ' + e.message); }
  });
  async function pasteAndJoin(override) {
    try {
      audio.init();
      let raw = override || sdpRemote.value.trim();
      if (!raw && navigator.clipboard && navigator.clipboard.readText) { try { raw = (await navigator.clipboard.readText()).trim(); sdpRemote.value = raw; } catch (_) {} }
      const offer = await decodeSignal(raw);
      if (offer.type !== 'offer') return manualNote('これはAnswerコードです。ホストなら「3」を押してください。');
      Net.leave(); GameState.netMode = 'guest';
      const pc = new RTCPeerConnection(ICE); Net.peers.set('host', { pc, pending: [] });
      Net.awaitChannels(pc, 'host');
      await pc.setRemoteDescription(offer);
      await pc.setLocalDescription(await pc.createAnswer()); await waitIce(pc);
      sdpLocal.value = await encodeSignal(pc.localDescription);
      try { await navigator.clipboard.writeText(sdpLocal.value); } catch (_) {}
      manualNote('参加コード作成完了（コピー済）。ホストに返送してください。');
    } catch (e) { manualNote('参加失敗: ' + e.message); }
  }
  on('btn-paste-join', () => pasteAndJoin());
  on('btn-paste-accept', async () => {
    try {
      if (!Net.manual) return manualNote('先に「1. CREATE MANUAL OFFER」を押してください。');
      const ans = await decodeSignal(sdpRemote.value.trim());
      if (ans.type !== 'answer') return manualNote('これはOfferコードです。ゲストが「2」を押してください。');
      await Net.manual.setRemoteDescription(ans);
      manualNote('接続中...');
    } catch (e) { manualNote('承認失敗: ' + e.message); }
  });
  on('btn-share-code', async () => {
    const code = sdpLocal.value.trim();
    if (!code) return manualNote('先に「1」または「2」を押してください。');
    manualNote(await shareText(code) ? 'コードを共有 / コピーしました' : 'コードを選択してコピーしてください');
  });
  sdpLocal.addEventListener('click', () => sdpLocal.select());

  const bindSetting = (id, key, type) => {
    const el = $(id);
    if (type === 'check') el.checked = Settings[key]; else el.value = Settings[key];
    el.addEventListener(type === 'range' ? 'input' : 'change', () => {
      Settings[key] = type === 'check' ? el.checked : type === 'range' ? parseFloat(el.value) : el.value;
      store.set('grip_settings', Settings);
      if (key === 'volume') audio.setVolume(Settings.volume);
      if (key === 'quality') { slowTime = 0; resizeViewport(); }
      if (key === 'touchMode' || key === 'scheme' || key === 'padScale') updateTouchVisibility();
      if (key === 'showFps') updateFpsVisibility();
    });
  };
  bindSetting('set-volume', 'volume', 'range'); bindSetting('set-bgm', 'bgmVolume', 'range'); bindSetting('set-darkness', 'darkness', 'range');
  bindSetting('set-shake', 'shake', 'check'); bindSetting('set-vectors', 'showVectors', 'check');
  bindSetting('set-autofs', 'autoFullscreen', 'check'); bindSetting('set-touch', 'touchMode', 'select');
  bindSetting('set-quality', 'quality', 'select'); bindSetting('set-vibrate', 'vibrate', 'check');
  bindSetting('set-hitstop', 'hitstop', 'check');
  bindSetting('set-scheme', 'scheme', 'select'); bindSetting('set-padscale', 'padScale', 'range');
  bindSetting('set-fps', 'showFps', 'check');

  // =========================================================================
  // LOOP
  // =========================================================================
  let acc = 0, lastTime = performance.now(), fpsFrames = 0, fpsLast = performance.now(), fpsShown = -1;
  function matchRunning() {
    if (!World.level || World.over) return false;
    const m = GameState.mode;
    if (m === 'PLAYING') return true;
    return isOnline() && (m === 'PAUSED' || m === 'SETTINGS' || m === 'FRIENDS' || m === 'CONTROLS' || m === 'SHOP');
  }
  function tick(now) {
    const dt = clamp((now - lastTime) / 1000, 0, 0.1);
    lastTime = now;
    GameState.time += dt;
    for (const k of ['scareFlash', 'glitchTimer']) if (GameState[k] > 0) GameState[k] = Math.max(0, GameState[k] - dt);
    if (GameState.toastTimer > 0) { GameState.toastTimer -= dt; if (GameState.toastTimer <= 0) $('toast-banner').classList.add('hidden'); }

    if (matchRunning()) {
      let sdt = dt;
      if (GameState.hitstop > 0) { GameState.hitstop -= dt; sdt = 0; }
      else if (GameState.slowmo > 0) { GameState.slowmo -= dt; sdt = dt * 0.4; }
      acc += sdt;
      let steps = 0;
      while (acc >= STEP && matchRunning() && steps < 8) {
        acc -= STEP; steps++;
        if (GameState.netMode === 'guest') GuestSync.step(STEP); else simStep(STEP);
      }
      if (steps >= 8) acc = 0;
      if (GameState.netMode === 'host' && !World.over) Net.sendSnapshot(false);
      afterStep(sdt, dt);
    } else {
      acc = 0;
      audio.updateAmbience(dt, 0, false);
      particles.update(dt);
    }
    if (Camera.shake > 0) Camera.shake = Math.max(0, Camera.shake - 38 * dt);
  }

  // スマホの JUMP ボタンにもチャージ量を出す
  let shownCharge = -1;
  function showCharge() {
    const a = me(), p = a && a.role === 'runner' && a.body.charge > 0 ? Math.round(Math.min(1, a.body.charge) * 100) : 0;
    if (p === shownCharge) return;
    shownCharge = p;
    const btn = $('touch-jump-btn');
    btn.style.setProperty('--charge', p + '%'); btn.classList.toggle('charging', p > 0); btn.classList.toggle('charged', p >= 100);
  }
  function afterStep(sdt, dt) {
    showCharge();
    if (GameState.netMode === 'guest') {
      GuestSync.interpolate(dt);
      updateCrumbs(dt);
      updateHazards(sdt, false);
    }
    particles.update(sdt);
    for (const a of huntersOf()) {
      const custom = EnemySystem.behaviors[a.body.beh];
      if (custom && custom.ambient && sdt > 0) custom.ambient(a.body, sdt, EnemySystem.env);
    }
    for (const a of World.actors) {
      const b = a.body, trail = b.skin.trail, speed = Math.hypot(b.vx, b.vy);
      a.trailT -= sdt;
      const fast = a.role === 'runner' && speed > 700;
      if (a.status !== 'alive' || b.invisTimer > 0 || a.trailT > 0 || speed < 90 || (trail === 'none' && !fast)) continue;
      a.trailT = 0.035;
      const j = () => (Math.random() - 0.5) * 24;
      if (fast) particles.emit(b.x, b.y, 0, 0, b.combo >= 3 ? '#f5b942' : b.skin.eye, 5, 0.22, 0);
      if (trail === 'ember') particles.emit(b.x + j(), b.y + j(), j(), -40, Math.random() < 0.5 ? '#ff7a22' : '#ffcc44', 3.2, 0.5, -120);
      else if (trail === 'ghost') particles.emit(b.x, b.y, 0, 0, b.skin.arm, 11, 0.3, 0);
      else if (trail === 'spark') particles.emit(b.x + j(), b.y + j(), j() * 8, j() * 8, '#45c8ff', 2.4, 0.25, 0);
      else if (trail === 'bubble') particles.emit(b.x + j(), b.y + j(), j(), -30, '#bfe8ff', 3, 0.7, -60);
    }
    const lv = World.level;
    if (GameState.netMode === 'local2p') {
      const r = runnersOf()[0].body, h = huntersOf()[0].body;
      const zoom = clamp(Math.min((VIEW_W * 0.78) / (Math.abs(r.x - h.x) + 280), (VIEW_H * 0.78) / (Math.abs(r.y - h.y) + 220)), 0.5, 1);
      Camera.zoom = lerp(Camera.zoom, zoom, Math.min(1, 4 * dt));
      Camera.x = lerp(Camera.x, clampCamAxis((r.x + h.x) / 2 - VIEW_W * 0.5, lv.width, VIEW_W), Math.min(1, 6 * dt));
      Camera.y = lerp(Camera.y, clampCamAxis((r.y + h.y) / 2 - VIEW_H * 0.5, lv.height, VIEW_H), Math.min(1, 6 * dt));
    } else {
      const b = focusActor().body, speed = Math.hypot(b.vx, b.vy);
      const touch = document.body.classList.contains('touch-ui');
      const zoom = (1 - clamp((speed - 500) / 5000, 0, 0.12)) * Settings.camZoom;
      Camera.zoom = lerp(Camera.zoom, zoom, Math.min(1, 4 * dt));
      const lift = touch ? VIEW_H * (VIEW_H > VIEW_W ? 0.08 : 0.06) : 0;
      Camera.x = lerp(Camera.x, clampCamAxis(b.x + Feat.peek.x + clamp(b.vx * 0.18, -110, 110) - VIEW_W * 0.5, lv.width, VIEW_W), Math.min(1, 7 * dt));
      Camera.y = lerp(Camera.y, clampCamAxis(b.y + Feat.peek.y + clamp(b.vy * 0.12, -70, 70) - VIEW_H * 0.5 + lift, lv.height + lift, VIEW_H), Math.min(1, 7 * dt));
    }
    const f = focusActor().body;
    let near = 9999;
    for (const h of huntersOf()) for (const r of runnersOf()) if (r.status === 'alive' && (r.body === f || h.body === f)) near = Math.min(near, dist(r.body.x, r.body.y, h.body.x, h.body.y));
    World.near = near;
    audio.updateAmbience(dt, clamp(1 - near / 820, 0, 0.92), true);
    if (near < 620 && huntersOf().some(h => h.body.state === 'SEARCH' || h.body.state === 'PATROL')) {
      GameState.whisperTimer -= dt;
      if (GameState.whisperTimer <= 0) { audio.playWhisperChitter(); GameState.whisperTimer = 2.4 + Math.random() * 3; }
    }
    updateHUD();
    Feat.frame(sdt);
  }

  // =========================================================================
  // RENDER
  // =========================================================================
  function applyCamera(sx, sy) {
    ctx.translate(VIEW_W * 0.5 + sx, VIEW_H * 0.5 + sy);
    ctx.scale(Camera.zoom, Camera.zoom);
    ctx.translate(-VIEW_W * 0.5 - Camera.x, -VIEW_H * 0.5 - Camera.y);
  }
  function drawTraps() {
    for (const tr of World.traps) {
      ctx.save(); ctx.translate(tr.x, tr.y);
      if (tr.kind === 'web') {
        ctx.strokeStyle = 'rgba(235, 240, 255, 0.78)'; ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 26, Math.sin(a) * 16); ctx.stroke(); }
        ctx.beginPath(); ctx.ellipse(0, 0, 22, 12, 0, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = '#4a3c35'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5;
        ctx.fillRect(-18, -3, 36, 6); ctx.strokeRect(-18, -3, 36, 6);
        ctx.fillStyle = '#c8c0b8';
        for (let x = -14; x <= 14; x += 7) { ctx.beginPath(); ctx.moveTo(x - 3, -3); ctx.lineTo(x, -12); ctx.lineTo(x + 3, -3); ctx.fill(); ctx.stroke(); }
      }
      ctx.restore();
    }
  }
  function drawCrumbs() {
    const m = me();
    if (!m || m.role !== 'hunter' || m.body.beh !== 'tracker') return;
    const active = m.body.senseTimer > 0;
    for (const cr of World.crumbs) {
      const a = clamp(cr.ttl / 6.5, 0, 1) * (active ? 0.85 : 0.25);
      const ang = Math.atan2(cr.vy, cr.vx);
      ctx.save(); ctx.translate(cr.x, cr.y); ctx.rotate(ang);
      ctx.globalAlpha = a; ctx.fillStyle = active ? '#4ee47a' : '#ff5068';
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function render() {
    ctx.setTransform(RS, 0, 0, RS, 0, 0);
    if (!World.level) return drawTitleBackdrop();
    const lv = World.level, f = focusActor();
    ctx.fillStyle = lv.bgColor; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawParallax();
    const sx = (Math.random() - 0.5) * Camera.shake, sy = (Math.random() - 0.5) * Camera.shake;
    ctx.save(); applyCamera(sx, sy);
    ctx.font = 'bold 15px "Trebuchet MS", sans-serif'; ctx.textAlign = 'left';
    for (const g of lv.graffiti) { ctx.fillStyle = 'rgba(245, 185, 66, 0.42)'; ctx.fillText(g.text, g.x, g.y); }
    for (const cp of lv.checkpoints) drawCheckpoint(cp);
    drawExitDoor(lv.exitDoor);
    for (const k of lv.keys) if (!k.collected) drawKey(k);
    const hw = VIEW_W / 2 / Camera.zoom + 40, hh = VIEW_H / 2 / Camera.zoom + 40, cx = Camera.x + VIEW_W / 2, cy = Camera.y + VIEW_H / 2;
    for (const r of lv.rects) if (r.x < cx + hw && r.x + r.w > cx - hw && r.y < cy + hh && r.y + r.h > cy - hh && !Frenzy.drawBlock(ctx, r, GameState.time, drawBlock)) drawBlock(r);
    Frenzy.drawGone(ctx);
    drawTraps();
    for (const a of huntersOf()) {
      ctx.save(); if (a.visOffX || a.visOffY) ctx.translate(a.visOffX, a.visOffY);
      a.body.draw(ctx); ctx.restore();
    }
    MarionetteTwin.draw(ctx);
    for (const a of runnersOf()) {
      if (a.status === 'escaped') continue;
      ctx.save(); if (a.visOffX || a.visOffY) ctx.translate(a.visOffX, a.visOffY);
      if (a.status === 'down') { ctx.translate(a.body.x, a.body.y); ctx.rotate(1.5); ctx.translate(-a.body.x, -a.body.y); ctx.globalAlpha = 0.7; a.body.draw(ctx); }
      else a.body.draw(ctx);
      ctx.restore();
    }
    particles.draw(ctx);
    VisualFx.update(GameState.time);
    VisualFx.drawWorld(ctx);
    if (GameState.mode === 'PLAYING') drawReticle();
    ctx.restore();

    drawDarkness(sx, sy);

    ctx.save(); applyCamera(sx, sy);
    for (const tr of World.traps) {
      ctx.fillStyle = tr.kind === 'web' ? 'rgba(220,235,255,0.42)' : 'rgba(255,170,51,0.55)';
      ctx.beginPath(); ctx.arc(tr.x, tr.y - 4, 4, 0, Math.PI * 2); ctx.fill();
    }
    drawCrumbs();
    drawHazards(ctx);
    Feat.drawWorld(ctx);
    for (const a of huntersOf()) {
      ctx.save(); if (a.visOffX || a.visOffY) ctx.translate(a.visOffX, a.visOffY);
      a.body.drawEyes(ctx); ctx.restore();
    }
    MarionetteTwin.drawOver(ctx);
    const m = me();
    if (m && m.role === 'hunter' && GameState.netMode !== 'local2p' && m.body.beh !== 'tracker') {
      const pulse = (GameState.time * 1.6) % 1;
      ctx.strokeStyle = `rgba(255, 42, 64, ${(1 - pulse) * 0.7})`; ctx.lineWidth = 3;
      for (const r of aliveBodies()) { ctx.beginPath(); ctx.arc(r.x, r.y, 18 + pulse * 65, 0, Math.PI * 2); ctx.stroke(); }
    }
    if (isOnline()) for (const a of World.actors) if ((!a.ai || a.personalityName) && a.status !== 'escaped' && !(a.body.invisTimer > 0 && a.id !== myId)) drawTag(a);
    ctx.restore();

    if (isOnline()) drawOffscreen();
    drawSpeedLines(f);
    if (GameState.glitchTimer > 0 && Settings.fxLevel !== 'low') for (let i = 0; i < 7; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255, 30, 55, 0.16)' : 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(0, Math.random() * VIEW_H, VIEW_W, 6 + Math.random() * 20);
    }
    if (GameState.scareFlash > 0) { ctx.fillStyle = `rgba(200, 10, 28, ${GameState.scareFlash * (Settings.fxLevel === 'low' ? 0.25 : 0.65)})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
    if (World.frenzyOn) {
      const beat = Math.pow(Math.max(0, Math.sin(GameState.time * Math.PI * 2.5)), 4);
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.34, VIEW_W / 2, VIEW_H / 2, Math.max(VIEW_W, VIEW_H) * 0.7);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(190, 0, 24, ${0.18 + (Settings.fxLevel === 'low' ? 0 : beat * 0.16)})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    MarionetteTwin.drawScreen(ctx, VIEW_W, VIEW_H, lowFx || Settings.fxLevel === 'low');
    VisualFx.drawScreen(ctx, VIEW_W, VIEW_H, lowFx || Settings.fxLevel === 'low');
    const hp = f.role === 'runner' ? f.body.health : 100, hpMax = f.role === 'runner' ? (f.body.maxHealth || 100) : 100;
    const tackleClose = f.role === 'runner' && huntersOf().some(h => h.body.beh === 'tackle' && (h.body.lungeTimer > 0 || dist(f.body.x, f.body.y, h.body.x, h.body.y) < 420));
    const threat = Math.max(f.role === 'runner' ? clamp((550 - (World.near || 9999)) / 550, 0, 0.25) : 0, clamp((hpMax - hp) / 140, 0, 0.45), tackleClose ? 0.2 : 0);
    if (threat > 0.02) {
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.22, VIEW_W / 2, VIEW_H / 2, Math.max(VIEW_W, VIEW_H) * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(170, 8, 24, ${threat})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }
  function drawTag(a) {
    const b = a.body, bx = b.x + (a.visOffX || 0), by = b.y + (a.visOffY || 0), y = by - (a.role === 'hunter' ? HunterArt.height(b) + 10 : 56);
    ctx.font = 'bold 13px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3.5; ctx.strokeStyle = '#000'; ctx.strokeText(a.name, bx, y);
    ctx.fillStyle = a.id === myId ? '#4ee47a' : a.role === 'hunter' ? '#ff6b7a' : '#ede6f2'; ctx.fillText(a.name, bx, y);
    if (a.personalityName) {
      ctx.font = '9px "Trebuchet MS", sans-serif'; ctx.lineWidth = 2.5;
      ctx.strokeText(a.personalityName, bx, y + 11);
      ctx.fillStyle = '#b9aec8'; ctx.fillText(a.personalityName, bx, y + 11);
    }
    if (a.status === 'down') {
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,42,64,0.6)'; ctx.beginPath(); ctx.arc(bx, by, 34, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#4ee47a'; ctx.beginPath(); ctx.arc(bx, by, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(a.revive / 2, 0, 1)); ctx.stroke();
    }
  }
  function drawOffscreen() {
    const m = me(); if (!m || m.role !== 'runner') return;
    for (const a of runnersOf()) {
      if (a === m || a.status === 'escaped') continue;
      const x = (a.body.x + (a.visOffX || 0) - Camera.x - VIEW_W / 2) * Camera.zoom + VIEW_W / 2, y = (a.body.y + (a.visOffY || 0) - Camera.y - VIEW_H / 2) * Camera.zoom + VIEW_H / 2;
      if (x > 0 && x < VIEW_W && y > 0 && y < VIEW_H) continue;
      const g = Math.atan2(y - VIEW_H / 2, x - VIEW_W / 2);
      ctx.save(); ctx.translate(clamp(x, 40, VIEW_W - 40), clamp(y, VIEW_H * 0.2, VIEW_H * 0.66)); ctx.rotate(g);
      ctx.fillStyle = a.status === 'down' ? '#ff2a40' : '#4ee47a';
      ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -12); ctx.lineTo(-10, 12); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  function drawSpeedLines(f) {
    const b = f.body, speed = Math.hypot(b.vx, b.vy);
    if (lowFx || speed < 650 || GameState.mode !== 'PLAYING') return;
    const g = Math.atan2(b.vy, b.vx), R = Math.hypot(VIEW_W, VIEW_H) / 2;
    ctx.strokeStyle = `rgba(255,255,255,${clamp((speed - 650) / 2400, 0, 0.28)})`; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const off = (Math.random() - 0.5) * VIEW_H * 1.6, along = (0.45 + Math.random() * 0.4) * R * (Math.random() < 0.5 ? -1 : 1), len = 60 + Math.random() * 140;
      const x = VIEW_W / 2 + Math.cos(g) * along - Math.sin(g) * off, y = VIEW_H / 2 + Math.sin(g) * along + Math.cos(g) * off;
      if (Math.abs(off) < 120) continue;
      ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(g) * len, y + Math.sin(g) * len);
    }
    ctx.stroke();
  }
  function drawTitleBackdrop() {
    ctx.fillStyle = '#050308'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#110a17'; ctx.beginPath(); ctx.arc(VIEW_W * 0.78, VIEW_H * 0.55, Math.min(VIEW_W, VIEW_H) * 0.3, 0, Math.PI * 2); ctx.fill();
    const g = glowSprite('#ff2a40');
    for (const [x, y, r] of [[0.74, 0.48, 9], [0.81, 0.49, 6.5]]) {
      ctx.drawImage(g, VIEW_W * x - r * 4, VIEW_H * y - r * 4, r * 8, r * 8);
      ctx.fillStyle = '#ff2a40'; ctx.beginPath(); ctx.arc(VIEW_W * x, VIEW_H * y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  function drawParallax() {
    const theme = World.level.theme;
    ctx.save(); ctx.translate(-Camera.x * 0.22, -Camera.y * 0.15);
    if (theme === 'playground') {
      ctx.strokeStyle = '#191024'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(620, 360, 230, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + GameState.time * 0.03;
        ctx.beginPath(); ctx.moveTo(620, 360); ctx.lineTo(620 + Math.cos(a) * 230, 360 + Math.sin(a) * 230); ctx.stroke();
        ctx.fillStyle = '#21142f'; ctx.fillRect(608 + Math.cos(a) * 230, 360 + Math.sin(a) * 230, 24, 22);
      }
      ctx.fillStyle = '#130b1d';
      for (let x = 200; x < 1600; x += 480) { ctx.beginPath(); ctx.moveTo(x, 760); ctx.lineTo(x + 120, 480); ctx.lineTo(x + 240, 760); ctx.closePath(); ctx.fill(); }
    } else if (theme === 'facility') {
      ctx.fillStyle = '#0b161d'; ctx.strokeStyle = '#142a36'; ctx.lineWidth = 4;
      for (let x = 260; x < 1800; x += 380) { ctx.fillRect(x, 180, 110, 480); ctx.strokeRect(x, 180, 110, 480); }
    } else if (theme === 'sewer') {
      ctx.fillStyle = '#0a1711';
      for (let x = 120; x < 1800; x += 300) { ctx.fillRect(x, 0, 36, 900); ctx.fillRect(x - 40, 160, 120, 28); }
    } else if (theme === 'shrine') {
      ctx.fillStyle = '#170a22';
      for (let x = 240; x < 1900; x += 460) { ctx.fillRect(x, 280, 22, 460); ctx.fillRect(x + 140, 280, 22, 460); ctx.fillRect(x - 24, 270, 210, 22); ctx.fillRect(x - 10, 320, 182, 14); }
    } else if (theme === 'forest') {
      ctx.fillStyle = '#091512';
      for (let x = 120; x < 1900; x += 260) { ctx.fillRect(x, 80, 34, 880); ctx.beginPath(); ctx.moveTo(x - 60, 320); ctx.lineTo(x + 17, 120); ctx.lineTo(x + 94, 320); ctx.fill(); }
    } else if (theme === 'foundry') {
      ctx.strokeStyle = '#241209'; ctx.lineWidth = 10;
      for (let x = 220; x < 1900; x += 420) { ctx.beginPath(); ctx.arc(x, 380, 110, 0, Math.PI * 2); ctx.stroke(); }
    } else if (theme === 'tunnel') {
      ctx.strokeStyle = '#0c192b'; ctx.lineWidth = 8;
      for (let x = 160; x < 2100; x += 320) { ctx.beginPath(); ctx.arc(x, 540, 220, Math.PI, 0); ctx.stroke(); }
    } else if (theme === 'smoke') {
      ctx.fillStyle = '#15131f';
      for (let x = 200; x < 2200; x += 520) { ctx.fillRect(x, 60, 26, 900); ctx.fillRect(x + 170, 60, 26, 900); ctx.fillRect(x - 20, 250, 236, 24); }
      const g = glowSprite('#8d86ad');
      for (let i = 0; i < (lowFx ? 7 : 16); i++) {
        const x = (i * 331 + GameState.time * (8 + i % 5 * 4)) % 2300 - 100, y = 220 + (i * 173) % 640;
        ctx.globalAlpha = 0.22; ctx.drawImage(g, x - 170, y - 90, 340, 180);
      }
      ctx.globalAlpha = 1;
    } else if (theme === 'coop') {
      ctx.fillStyle = '#d9e27a'; ctx.globalAlpha = 0.12; ctx.beginPath(); ctx.arc(1150, 210, 100, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      for (let x = 60; x < 2200; x += 520) {
        ctx.fillStyle = '#1a1d0e'; ctx.fillRect(x, 470, 330, 480);
        ctx.beginPath(); ctx.moveTo(x - 30, 480); ctx.lineTo(x + 165, 320); ctx.lineTo(x + 360, 480); ctx.fill();
        ctx.strokeStyle = 'rgba(198,226,106,0.12)'; ctx.lineWidth = 3;
        for (let i = 0; i <= 6; i++) ctx.strokeRect(x + 30 + i * 40, 540, 40, 90);
        ctx.fillStyle = 'rgba(255,211,74,0.14)'; ctx.fillRect(x + 140, 410, 50, 40);
      }
      ctx.fillStyle = '#232611'; for (let x = 0; x < 2200; x += 90) ctx.fillRect(x, 760, 14, 160); ctx.fillRect(0, 800, 2200, 10);
      ctx.fillStyle = 'rgba(235,230,200,0.22)';
      for (let i = 0; i < 18; i++) { const k = (GameState.time * 0.04 + i * 0.137) % 1; ctx.beginPath(); ctx.ellipse((i * 263) % 2000 + Math.sin(GameState.time + i) * 30, k * 900, 9, 3, Math.sin(GameState.time * 1.5 + i), 0, Math.PI * 2); ctx.fill(); }
    } else if (theme === 'harbor') {
      const t = GameState.time;
      ctx.fillStyle = '#f1e6c0'; ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.arc(1240, 190, 105, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      for (let x = 160; x < 2300; x += 680) { // 沈みかけた帆船
        const rock = Math.sin(t * 0.7 + x) * 0.025;
        ctx.save(); ctx.translate(x + 180, 720); ctx.rotate(rock + (x % 3 ? 0.08 : -0.06));
        ctx.fillStyle = '#0d141c'; ctx.beginPath(); ctx.moveTo(-220, 0); ctx.quadraticCurveTo(0, 30, 240, -40); ctx.lineTo(190, 110); ctx.lineTo(-170, 110); ctx.fill();
        ctx.strokeStyle = '#0d141c'; ctx.lineWidth = 12; for (const [mx, top] of [[-90, -340], [60, -430]]) { ctx.beginPath(); ctx.moveTo(mx, 10); ctx.lineTo(mx, top); ctx.stroke(); ctx.fillStyle = 'rgba(70,84,100,0.38)'; ctx.beginPath(); ctx.moveTo(mx - 86, top + 60); ctx.lineTo(mx + 86, top + 50); ctx.lineTo(mx + 60, top + 130); ctx.lineTo(mx + 74, top + 200); ctx.lineTo(mx + 20, top + 170); ctx.lineTo(mx - 20, top + 215); ctx.lineTo(mx - 70, top + 190); ctx.fill(); }
        ctx.restore();
      }
      for (const [y, col, sp] of [[790, '#0b1a26', 22], [850, '#0a141e', -34]]) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-100, 1000);
        for (let x = -100; x <= 2300; x += 60) ctx.lineTo(x, y + Math.sin((x + t * sp) / 90) * 14);
        ctx.lineTo(2300, 1000); ctx.fill();
      }
    } else if (theme === 'theater') {
      ctx.fillStyle = '#ffd9a0'; ctx.globalAlpha = 0.07; for (const x of [500, 1100, 1700]) { ctx.beginPath(); ctx.moveTo(x - 30, 0); ctx.lineTo(x + 30, 0); ctx.lineTo(x + 260, 940); ctx.lineTo(x - 260, 940); ctx.fill(); } ctx.globalAlpha = 1;
      for (let x = 0; x < 2300; x += 760) {
        ctx.fillStyle = '#2a0916'; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 240, 0); ctx.quadraticCurveTo(x + 190, 380, x + 110, 520); ctx.quadraticCurveTo(x + 200, 700, x + 170, 960); ctx.lineTo(x, 960); ctx.fill();
        ctx.strokeStyle = '#3f0f22'; ctx.lineWidth = 10; for (let i = 40; i < 220; i += 55) { ctx.beginPath(); ctx.moveTo(x + i, 0); ctx.quadraticCurveTo(x + i - 10, 300, x + i * 0.5, 520); ctx.stroke(); }
        // 吊られた人形
        const px = x + 470, sway = Math.sin(GameState.time * 0.9 + x) * 16, py = 360 + Math.sin(x) * 60;
        ctx.strokeStyle = 'rgba(255,190,235,0.22)'; ctx.lineWidth = 2; for (const o of [-34, 0, 34]) { ctx.beginPath(); ctx.moveTo(px + o * 0.4, 0); ctx.lineTo(px + o + sway, py + Math.abs(o)); ctx.stroke(); }
        ctx.fillStyle = '#1d0b17'; ctx.beginPath(); ctx.arc(px + sway, py, 26, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(px + sway - 22, py + 26, 44, 70);
        ctx.strokeStyle = '#1d0b17'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(px + sway - 20, py + 36); ctx.lineTo(px + sway - 38, py + 40); ctx.lineTo(px + sway - 34, py + 110); ctx.moveTo(px + sway + 20, py + 36); ctx.lineTo(px + sway + 38, py + 40); ctx.lineTo(px + sway + 30, py + 110); ctx.moveTo(px + sway - 10, py + 95); ctx.lineTo(px + sway - 18, py + 170); ctx.moveTo(px + sway + 10, py + 95); ctx.lineTo(px + sway + 14, py + 170); ctx.stroke();
      }
      ctx.fillStyle = '#240a14'; for (let x = 0; x < 2300; x += 150) { ctx.beginPath(); ctx.arc(x + 75, -20, 90, 0, Math.PI); ctx.fill(); }
    } else if (theme === 'ruin') {
      ctx.fillStyle = '#cfefff'; ctx.globalAlpha = 0.16; ctx.beginPath(); ctx.arc(520, 210, 120, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      for (let x = 120; x < 2200; x += 620) {
        ctx.fillStyle = '#12131f'; ctx.fillRect(x + 40, 520, 300, 420);
        for (const [y, w] of [[530, 250], [420, 170]]) { ctx.beginPath(); ctx.moveTo(x + 190 - w, y + 20); ctx.quadraticCurveTo(x + 190 - w * 0.5, y, x + 190 - w * 0.35, y - 80); ctx.lineTo(x + 190 + w * 0.35, y - 80); ctx.quadraticCurveTo(x + 190 + w * 0.5, y, x + 190 + w, y + 20); ctx.fill(); ctx.fillRect(x + 190 - w * 0.3, y - 100, w * 0.6, 60); }
        const sway = Math.sin(GameState.time * 1.2 + x) * 10;
        ctx.strokeStyle = '#1e1a24'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x + 430, 900); ctx.lineTo(x + 430, 500); ctx.stroke();
        ctx.fillStyle = 'rgba(142,34,51,0.35)'; ctx.beginPath(); ctx.moveTo(x + 434, 505); ctx.lineTo(x + 500 + sway, 512); ctx.lineTo(x + 488 + sway, 590); ctx.lineTo(x + 506 + sway, 650); ctx.lineTo(x + 478 + sway * 0.6, 632); ctx.lineTo(x + 466, 680); ctx.lineTo(x + 434, 660); ctx.fill();
      }
      ctx.strokeStyle = '#242636'; ctx.lineWidth = 6;
      for (let x = 30; x < 2200; x += 210) { const lean = ((x * 7) % 60) - 30; ctx.beginPath(); ctx.moveTo(x, 900); ctx.lineTo(x + lean, 780); ctx.moveTo(x + lean * 0.8 - 14, 800); ctx.lineTo(x + lean * 0.8 + 16, 796); ctx.stroke(); }
      for (let i = 0; i < 9; i++) { const k = (GameState.time * 0.06 + i * 0.173) % 1, x = (i * 257) % 2000 + Math.sin(GameState.time * 0.9 + i) * 40; ctx.fillStyle = `rgba(127,232,255,${0.3 * Math.sin(k * Math.PI)})`; ctx.beginPath(); ctx.arc(x, 820 - k * 420, 5 + (i % 3) * 2, 0, Math.PI * 2); ctx.fill(); }
    } else if (theme === 'yokai') {
      ctx.fillStyle = '#e9d9b0'; ctx.globalAlpha = 0.14; ctx.beginPath(); ctx.arc(760, 230, 130, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      for (let x = 80; x < 2200; x += 400) {
        ctx.fillStyle = '#1b0e1c'; ctx.fillRect(x, 420, 260, 520);
        ctx.beginPath(); ctx.moveTo(x - 50, 430); ctx.quadraticCurveTo(x + 130, 300, x + 310, 430); ctx.fill();
        ctx.fillStyle = 'rgba(245,185,66,0.09)';
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) ctx.fillRect(x + 30 + i * 54, 480 + j * 80, 40, 60);
        const sway = Math.sin(GameState.time * 1.3 + x) * 8;
        ctx.fillStyle = 'rgba(255,90,70,0.4)'; ctx.beginPath(); ctx.ellipse(x + 330 + sway, 500, 18, 26, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.strokeStyle = '#210910'; ctx.lineWidth = 6;
      for (let x = 140; x < 1900; x += 240) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1000); ctx.stroke(); }
    }
    ctx.restore();
  }
const BLOCKS = { carnival: ['#2b1623', '#612034'], wood: ['#332018', '#5e3d2b'], metal: ['#1b222b', '#354457'], pipe: ['#1e2c26', '#3a594a'], ground: ['#15111c', '#282036'], roof: ['#241424', '#7a2f45'] };
  function drawBlock(r) {
    const [fill, top] = BLOCKS[r.style] || ['#201929', '#352845'];
    ctx.fillStyle = fill; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = top; ctx.fillRect(r.x, r.y, r.w, Math.min(10, r.h));
    if (r.style === 'carnival' && r.w > 120) {
      ctx.fillStyle = 'rgba(217, 38, 56, 0.16)';
      for (let x = r.x + 12; x < r.x + r.w - 20; x += 48) ctx.fillRect(x, r.y + 10, 18, Math.min(40, r.h - 10));
    }
    ctx.strokeStyle = '#000'; ctx.lineWidth = 3.5; ctx.strokeRect(r.x, r.y, r.w, r.h);
  }
  function drawCheckpoint(cp) {
    ctx.fillStyle = '#181d26'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
    ctx.fillRect(cp.x - 16, cp.y - 54, 32, 54); ctx.strokeRect(cp.x - 16, cp.y - 54, 32, 54);
    ctx.fillStyle = cp.activated ? '#4ee47a' : '#f5b942';
    ctx.beginPath(); ctx.arc(cp.x, cp.y - 36, 7, 0, Math.PI * 2); ctx.fill();
  }
  function drawKey(k) {
    ctx.save(); ctx.translate(k.x, k.y + Math.sin(GameState.time * 4 + k.id) * 6);
    ctx.fillStyle = '#f5b942'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(-8, 0, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillRect(0, -3, 20, 6); ctx.strokeRect(0, -3, 20, 6); ctx.fillRect(12, 3, 5, 7); ctx.strokeRect(12, 3, 5, 7);
    ctx.restore();
  }
  function drawExitDoor(ed) {
    const open = World.door && !(World.seal > 0);
    ctx.fillStyle = open ? '#123821' : '#331218'; ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
    ctx.fillRect(ed.x, ed.y, ed.w, ed.h); ctx.strokeRect(ed.x, ed.y, ed.w, ed.h);
    ctx.fillStyle = open ? '#4ee47a' : '#ff2a40'; ctx.font = 'bold 13px Impact, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(open ? 'EXIT OPEN' : World.seal > 0 ? 'SEALED' : 'LOCKED', ed.x + ed.w / 2, ed.y - 10);
    if (!open) {
      ctx.strokeStyle = '#f5b942'; ctx.beginPath();
      ctx.moveTo(ed.x + 10, ed.y + 30); ctx.lineTo(ed.x + ed.w - 10, ed.y + ed.h - 30);
      ctx.moveTo(ed.x + ed.w - 10, ed.y + 30); ctx.lineTo(ed.x + 10, ed.y + ed.h - 30); ctx.stroke();
    }
  }
  function drawReticle() {
    const a = me(); if (!a || a.status !== 'alive') return;
    if (document.body.classList.contains('touch-ui') && Settings.scheme === 'easy') {
      if (a.role === 'runner' && Easy.target) { ctx.strokeStyle = '#4ee47a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(Easy.target.x, Easy.target.y, 13, 0, Math.PI * 2); ctx.stroke(); }
      return;
    }
    if (document.body.classList.contains('touch-ui') && !Input.touchAimActive && !Input.canvasTouchHold) return;
    const p = aimPoint(a.body);
    if (a.role === 'runner' && a.body.reverse > 0) p.x = a.body.x * 2 - p.x;
    ctx.strokeStyle = a.role === 'hunter' ? '#ff2a40' : (Input.leftArmHold || Input.rightArmHold) ? '#4ee47a' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, Math.PI * 2); ctx.stroke();
    if (a.role === 'runner' || a.body.rig) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(a.body.x, a.body.y, (a.body.rig || a.body).arms.left.maxLen, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  function drawDarkness(sx, sy) {
    const f = focusActor(), near = World.near || 9999;
    const dim = f.role === 'runner' ? clamp((450 - near) / 450, 0, 0.08) : 0;
    const blind = f.role === 'runner' ? clamp(((f.body.blindUntil || 0) - GameState.time) / 0.5, 0, 1) : 0;
    lightCtx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.clearRect(0, 0, VIEW_W, VIEW_H);
    lightCtx.fillStyle = `rgba(3, 2, 6, ${lerp(clamp(Settings.darkness + dim + (World.level.darkness || 0), 0.4, 0.96), 0.99, blind)})`;
    lightCtx.fillRect(0, 0, VIEW_W + 2, VIEW_H + 2);
    lightCtx.globalCompositeOperation = 'destination-out';
    const toS = (x, y) => [(x - Camera.x - VIEW_W / 2) * Camera.zoom + VIEW_W / 2 + sx, (y - Camera.y - VIEW_H / 2) * Camera.zoom + VIEW_H / 2 + sy];
    const hole = (img, x, y, r) => { if (x + r > 0 && x - r < VIEW_W && y + r > 0 && y - r < VIEW_H) lightCtx.drawImage(img, x - r, y - r, r * 2, r * 2); };
    const pulse = Math.sin(GameState.time * 4.5) * 14;
    const lit = GameState.netMode === 'local2p' ? World.actors : [f];
    for (const a of lit) hole(actorHole, ...toS(a.body.x + (a.visOffX || 0), a.body.y + (a.visOffY || 0)), lerp((a.role === 'hunter' ? 430 : 320) + pulse, a.role === 'hunter' ? 430 : 95, blind) * Camera.zoom);
    if (isOnline()) for (const a of World.actors) if (a !== f && a.role === f.role && a.status !== 'escaped') hole(actorHole, ...toS(a.body.x + (a.visOffX || 0), a.body.y + (a.visOffY || 0)), 180 * Camera.zoom);
    const flicker = near < 500 && Math.sin(GameState.time * 31) > 0.72 ? 0.35 : 1;
    for (const l of World.level.lights) {
      const k = (1 - (Math.sin(GameState.time * 26 + l.x) * 0.5 + 0.5) * l.flicker) * flicker;
      hole(lampHole, ...toS(l.x, l.y), l.r * k * (1 - blind) * Camera.zoom);
    }
    ctx.drawImage(lightCanvas, 0, 0, lightCanvas.width * 2, lightCanvas.height * 2);
    if (lowFx || blind > 0.5) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22;
    for (const l of World.level.lights) {
      const [x, y] = toS(l.x, l.y), r = l.r * 0.65 * flicker * Camera.zoom;
      if (x + r < 0 || x - r > VIEW_W || y + r < 0 || y - r > VIEW_H) continue;
      ctx.drawImage(glowSprite(l.color), x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  function frame(now) {
    const ms = now - lastTime;
    tick(now);
    fpsFrames++;
    if (now - fpsLast >= 500) {
      const fps = Math.round(fpsFrames * 1000 / (now - fpsLast));
      fpsFrames = 0; fpsLast = now;
      if (Settings.showFps && fps !== fpsShown) {
        fpsShown = fps;
        const badge = $('fps-badge');
        badge.textContent = `${fps} FPS`;
        badge.style.color = fps >= 50 ? '#4ee47a' : fps >= 30 ? '#f5b942' : '#ff2a40';
      }
    }
    if (Settings.quality === 'auto' && slowTime < 2 && GameState.mode === 'PLAYING' && ms < 100) {
      frameAvg = frameAvg * 0.95 + ms * 0.05;
      slowTime = frameAvg > 24 ? slowTime + ms / 1000 : 0;
      if (slowTime >= 2) resizeViewport();
    }
    render();
    if (GameState.mode === 'CUSTOM') drawPreview();
    if (window.ShopSystem && GameState.mode === 'SHOP') window.ShopSystem.drawPreview();
    requestAnimationFrame(frame);
  }

  // =========================================================================
  // BEGINNER ASSIST / ESCAPE COMBO / RESULTS / TUTORIAL
  // =========================================================================
  const Feat = (() => {
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const touchUi = () => document.body.classList.contains('touch-ui');
    const easy = () => touchUi() && Settings.scheme === 'easy';
    const root = canvas.parentElement;

    const comboBox = el('div', 'hidden'); comboBox.id = 'combo-hud';
    const comboNum = el('b'), comboLbl = el('span', '', 'ESCAPE COMBO'), comboScore = el('small'), comboBar = el('i');
    comboBox.append(comboNum, comboLbl, comboScore, comboBar);
    const callout = el('div', 'hidden'); callout.id = 'run-callout';
    const hint = el('div', 'hidden'); hint.id = 'counter-hint';
    const guide = el('div', 'hidden'); guide.id = 'run-guide';
    const lookBtn = el('div', 'touch-pad', '👁'); lookBtn.id = 'touch-look-btn'; lookBtn.setAttribute('aria-label', '見渡す');
    const lookDot = el('i'); lookDot.id = 'look-dot'; lookBtn.appendChild(lookDot);
    $('touch-controls').appendChild(lookBtn);
    root.append(comboBox, callout, hint, guide);

    let calloutT = 0, hintT = 0, guideT = 0;
    function say(text, color = '#f5b942', dur = 1.1) { callout.textContent = text; callout.style.color = color; callout.classList.remove('hidden'); calloutT = dur; }

    const peek = { x: 0, y: 0, tx: 0, ty: 0, touchId: null, sx: 0, sy: 0 };
    lookBtn.addEventListener('touchstart', e => { e.preventDefault(); audio.init(); const t = e.changedTouches[0]; peek.touchId = t.identifier; peek.sx = t.clientX; peek.sy = t.clientY; peek.tx = peek.ty = 0; lookBtn.classList.add('active-touch'); buzz(12); }, { passive: false });
    window.addEventListener('touchmove', e => { if (peek.touchId !== null) for (const t of e.changedTouches) if (t.identifier === peek.touchId) { const mx = t.clientX - peek.sx, my = t.clientY - peek.sy, md = Math.hypot(mx, my), mk = md > 30 ? 30 / md : 1; lookDot.style.transform = `translate(${mx * mk}px, ${my * mk}px)`; peek.tx = clamp((t.clientX - peek.sx) * 4 * Settings.sens, -460, 460); peek.ty = clamp((t.clientY - peek.sy) * 3 * Settings.sens, -280, 280); } }, { passive: true });
    const endPeek = e => { for (const t of e.changedTouches) if (t.identifier === peek.touchId) { peek.touchId = null; peek.tx = peek.ty = 0; lookDot.style.transform = ''; lookBtn.classList.remove('active-touch'); } };
    window.addEventListener('touchend', endPeek); window.addEventListener('touchcancel', endPeek);
    padResets.push(() => { peek.touchId = null; peek.tx = peek.ty = 0; lookDot.style.transform = ''; lookBtn.classList.remove('active-touch'); });
    function updatePeek(dt) {
      if (Input.keys.KeyV && GameState.mode === 'PLAYING') {
        peek.tx = clamp((Input.mouseScreenX - VIEW_W / 2) * 1.1 * Settings.sens, -460, 460);
        peek.ty = clamp((Input.mouseScreenY - VIEW_H / 2) * 1.1 * Settings.sens, -280, 280);
      } else if (peek.touchId === null) peek.tx = peek.ty = 0;
      const k = Math.min(1, 9 * dt); peek.x = lerp(peek.x, peek.tx, k); peek.y = lerp(peek.y, peek.ty, k);
    }

    let jumpWant = 0, guidePoint = null;
    function gripNear(body, aimX, aimY, tol) {
      const sx = body.x, sy = body.y - 4, max = body.arms.left.maxLen;
      let dx = aimX - sx, dy = aimY - sy; const d = Math.hypot(dx, dy) || 1;
      if (d > max) { aimX = sx + dx / d * max; aimY = sy + dy / d * max; }
      let best = null, bd = tol;
      for (const r of World.level.rects) {
        const c = closestPointOnRect(aimX, aimY, r), from = dist(sx, sy, c.x, c.y);
        if (from > max + 4 || from < body.radius + 4) continue;
        const s = dist(aimX, aimY, c.x, c.y);
        if (s < bd) { bd = s; best = c; }
      }
      return best;
    }
    function filterControl(c, a) {
      const body = a.role === 'runner' ? a.body : a.body.rig;
      guidePoint = null;
      if (!body || GameState.netMode === 'local2p') return c;
      if (a.role === 'hunter') { body.x = a.body.x; body.y = a.body.y; body.vx = a.body.vx; body.vy = a.body.vy; }
      const gripping = body.arms.left.gripping || body.arms.right.gripping;
      if (!easy() && !gripping && (!touchUi() || c.leftHold || c.rightHold)) {
        const g = gripNear(body, c.aimX, c.aimY, Settings.assistGrip ? 70 : 30);
        if (g) { guidePoint = g; if (Settings.assistGrip && (c.leftHold || c.rightHold)) { c.aimX = g.x; c.aimY = g.y; } }
      }
      if (Settings.assistJump) {
        const can = body.jumpCooldown <= 0 && (body.grounded || body.coyoteTimer > 0 || gripping);
        if (c.jump && !can) jumpWant = GameState.time + 0.2;
        else if (!c.jump && can && jumpWant > GameState.time) { c.jump = true; jumpWant = 0; }
      }
      return c;
    }

    let run = newRun();
    function newRun() { return { time: 0, combo: 0, best: 0, score: 0, timer: 0, last: '', lastPos: null, lastGrip: null, idle: 0, dodges: 0, close: 0, hits: 0, respawns: 0, maxSpeed: 0, skills: 0, dealt: 0, closeAt: 0, chase: 0, windT: 0, beatT: 0, finished: false }; }
    const myBody = () => { const a = me(); return a && a.role === 'runner' && a.status === 'alive' ? a.body : null; };
    function breakCombo() { run.combo = 0; run.timer = 0; run.last = ''; run.lastPos = null; comboBox.classList.add('hidden'); }
    const TIERS = {};
    function addCombo(type, pts) {
      const b = myBody(); if (!b) return;
      const moved = run.lastPos ? dist(b.x, b.y, run.lastPos.x, run.lastPos.y) : 999;
      if (type !== 'dodge' && type !== 'close' && moved < (run.last === type ? 240 : 110)) return;
      run.combo++; run.best = Math.max(run.best, run.combo); run.last = type; run.lastPos = { x: b.x, y: b.y }; run.timer = 3;
      run.score += Math.round(pts * (1 + run.combo * 0.2));
      comboNum.textContent = 'x' + run.combo; comboScore.textContent = run.score;
      comboBox.classList.add('hidden');
      comboBox.classList.remove('pop'); void comboBox.offsetWidth; comboBox.classList.add('pop');
      const tier = TIERS[run.combo];
      if (tier) { say(tier[0], tier[1]); audio.playCombo(run.combo); particles.ring(b.x, b.y, tier[1], 60 + run.combo * 4, 0.35); if (Settings.fxLevel !== 'low') particles.burst(b.x, b.y, 10 + run.combo, tier[1], 260, 3.5, 0.45); }
    }

    let casts = [];
    function authStep(dt) {
      for (let i = casts.length - 1; i >= 0; i--) {
        const c = casts[i]; c.t += dt;
        if (c.t < KINDS[c.kind].whiff.wait) continue;
        casts.splice(i, 1);
        const h = World.actors.find(a => a.id === c.id);
        if (c.hit || !h || Tut.active) continue;
        const b = h.body;
        if (!aliveBodies().some(r => dist(r.x, r.y, b.x, b.y) < 650)) continue;
        const stun = KINDS[c.kind].whiff.stun, beh = KINDS[c.kind].behavior;
        if (stun) b.recoverTimer = Math.max(b.recoverTimer, stun);
        if (beh === 'shout') b.enrageTimer = Math.max(0.1, b.enrageTimer - 2);
        if (beh === 'speedDemon') b.fatigueTimer = Math.max(b.fatigueTimer, 2);
        emit(h, { e: 'whiff', x: b.x, y: b.y, kind: c.kind, dur: stun });
      }
    }

    function onFx(ev) {
      if (ev.e === 'hz') return;
      const mine = ev.id === myId || (ev.by === myId && ev.e !== 'hurt' && ev.e !== 'dodge');
      const actor = me(), runner = !!actor && actor.role === 'runner';
      if (GameState.netMode !== 'guest') {
        if (ev.e === 'special') casts.push({ id: ev.by, kind: ev.kind, t: 0, hit: false });
        if (['hurt', 'trap_hit', 'reverse', 'smoked'].includes(ev.e)) for (const c of casts) if (c.id === ev.by) c.hit = true;
      }
      if (ev.e === 'sp_prep' && runner && ev.kind !== 99 && Settings.guide) {
        const b = actor.body;
        if (dist(b.x, b.y, ev.x, ev.y) < 750) {
          hint.textContent = ''; hint.append(el('b', '', KINDS[ev.kind].sp), el('span', '', KINDS[ev.kind].counter));
          hint.style.borderColor = KINDS[ev.kind].eye; hint.classList.remove('hidden'); hintT = 1.8;
        }
      }
      if (ev.e === 'whiff') {
        particles.text(ev.x, ev.y - 96, 'CHANCE!', '#4ee47a', 30); particles.burst(ev.x, ev.y - 60, 14, '#ffe066', 150, 3.5, 0.6);
        const f = focusActor().body;
        if (dist(f.x, f.y, ev.x, ev.y) < 800) { say(KINDS[ev.kind].whiff.text, '#4ee47a', 1.2); audio.tone('triangle', 520, 130, 0.45, 0.14); }
      }
      if (actor && actor.role === 'hunter') { if (ev.by === myId && ev.e === 'hurt') run.dealt++; if (ev.by === myId && ev.e === 'special') run.skills++; }
      if (!runner || !mine) return;
      switch (ev.e) {
        case 'jump': addCombo('jump', 10); break;
        case 'grip': {
          const fresh = !run.lastGrip || dist(run.lastGrip.x, run.lastGrip.y, ev.x, ev.y) > 90;
          run.lastGrip = { x: ev.x, y: ev.y };
          if (fresh) addCombo(actor.body.grounded ? 'grip' : 'air', actor.body.grounded ? 10 : 25);
          break;
        }
        case 'release': if (ev.fast) addCombo('launch', 20); break;
        case 'combo': addCombo('swing', 30); break;
        case 'dodge': {
          run.dodges++; addCombo('dodge', 80); say('ギリギリ回避！', '#45c8ff');
          if (Settings.fxLevel !== 'low') { particles.ring(actor.body.x, actor.body.y, '#eef0ff', 120, 0.4); audio.noise('highpass', 900, 3200, 0.3, 0.1); }
          break;
        }
        case 'hurt': run.hits++; run.closeAt = 0; breakCombo(); break;
        case 'land': if (ev.hard && Settings.fxLevel !== 'low') audio.tone('sine', 110, 45, 0.18, 0.18); break;
      }
    }

    function frame(dt) {
      if (!World.level) return;
      run.time += dt;
      const b = myBody();
      if (b) {
        const speed = Math.hypot(b.vx, b.vy);
        run.maxSpeed = Math.max(run.maxSpeed, speed);
        if (run.timer > 0) {
          run.timer -= dt;
          run.idle = b.grounded && Math.abs(b.vx) < 60 ? run.idle + dt :0;
          if (run.timer <= 0 || run.idle > 0.8) breakCombo(); else comboBar.style.width = `${clamp(run.timer / 3, 0, 1) * 100}%`;
        }
        if (speed > 720) {
          run.windT -= dt;
          if (run.windT <= 0) { run.windT = 0.2; audio.noise('bandpass', 500 + speed * 0.7, 300, 0.24, Math.min(0.09, speed / 16000)); }
          if (Settings.fxLevel !== 'low' && !lowFx) particles.emit(b.x - b.vx * 0.02, b.y - b.vy * 0.02 + (Math.random() - 0.5) * 30, -b.vx * 0.25, -b.vy * 0.25, '#dfe6ff', 2, 0.2, 0);
        }
        if (run.combo >= 6 && Settings.fxLevel !== 'low' && speed > 120) particles.emit(b.x, b.y, 0, 0, run.combo >= 10 ? '#f5b942' : '#45c8ff', run.combo >= 15 ? 9 : 6, 0.26, 0);
        let near = 9999, chased = false;
        for (const h of huntersOf()) { near = Math.min(near, dist(b.x, b.y, h.body.x, h.body.y)); if (h.body.state === 'CHASE' || h.body.enrageTimer > 0 || h.body.boostTimer > 0) chased = true; }
        if (near < 95) run.closeAt = run.closeAt || GameState.time;
        else if (run.closeAt && near > 250) {
          if (GameState.time - run.closeAt < 2.5) { run.close++; addCombo('close', 60); say('ギリギリで振り切った！', '#f5b942'); }
          run.closeAt = 0;
        }
        if (chased && near < 800) {
          run.chase += dt;
          if (near < 460) { run.beatT -= dt; if (run.beatT <= 0) { run.beatT = 0.35 + near / 900; audio.tone('sine', 78, 42, 0.13, 0.2); audio.tone('sine', 66, 38, 0.13, 0.14, 0.14); } }
        } else if (run.chase > 2.5 && near > 850) { run.chase = 0; say('逃げ切った！', '#4ee47a', 1.4); audio.playCombo(9); }
        else if (!chased) run.chase = 0;
        document.body.classList.toggle('chased', chased && near < 620);
      } else { document.body.classList.remove('chased'); if (run.timer > 0) breakCombo(); }
      if (calloutT > 0 && (calloutT -= dt) <= 0) callout.classList.add('hidden');
      if (hintT > 0 && (hintT -= dt) <= 0) hint.classList.add('hidden');
      updatePeek(dt);
      updateGuide(dt);
      EnemySystem.statusFrame(dt, b, GameState.mode === 'PLAYING');
      Tut.frame(dt);
    }
    function updateGuide(dt) {
      guideT -= dt; if (guideT > 0) return; guideT = 0.4;
      const b = myBody();
      let text = '';
      if (b && Settings.guide && !Tut.active) {
        const t = touchUi();
        if (b.health < b.maxHealth * 0.45) text = '体力が減っている。鬼から離れると回復する';
        else if (b.blast > 0) text = '吹き飛び中に壁をつかむと立て直せる';
        else if (World.seal > 0) text = '出口は糸で封鎖中！ 逃げて時間を稼げ';
        else if (World.door) text = '出口が開いた！EXITの扉へ';
        else if (run.time < 25) text = t ? '「つかむ」を長押し → 離すと勢いよく飛ぶ' : '左クリック長押しで壁をつかむ → 引いて離すと飛ぶ';
        else if (run.best < 2 && run.time < 60) text = '空中で次の壁をつかむとコンボがつながる';
        else if (run.time < 80) text = t ? '👁 を押しながら指を動かすと先を見渡せる' : 'V を押しながらマウスで先を見渡せる';
      }
      guide.textContent = text; guide.classList.toggle('hidden', !text);
    }

    function drawWorld(c) {
      if (GameState.mode !== 'PLAYING') return;
      if (Settings.aimGuide && guidePoint) {
        const { x, y } = guidePoint; c.strokeStyle = 'rgba(78,228,122,0.9)'; c.lineWidth = 2.5;
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + GameState.time * 2; c.beginPath(); c.arc(x, y, 12, a, a + 0.8); c.stroke(); }
      }
      Tut.draw(c);
    }

    const fmtTime = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
    function parTime(lv) {
      let x = lv.spawn.x, y = lv.spawn.y, len = 0;
      for (const p of [...lv.keys, { x: lv.exitDoor.x, y: lv.exitDoor.y + 75 }]) { len += dist(x, y, p.x, p.y); x = p.x; y = p.y; }
      return len / 190 + 8;
    }
    function judge(success, r) {
      let p = success ? 50 : 10;
      p += Math.min(18, r.best * 1.8) + Math.min(10, r.dodges * 2.5) + Math.min(6, r.close * 2);
      p -= r.hits * 3 + r.respawns * 8;
      if (success) p += clamp(16 * (2.2 - r.time / parTime(World.level)), 0, 16);
      if (!success) p = Math.min(p, 45);
      return { points: Math.round(clamp(p, 0, 100)), rank: p >= 85 ? 'S' : p >= 70 ? 'A' : p >= 54 ? 'B' : p >= 36 ? 'C' : 'D' };
    }
    function row(box, label, value, isNew) {
      const d = el('div', 'res-row'); d.append(el('span', '', label), el('b', '', value));
      if (isNew) d.appendChild(el('em', '', 'NEW BEST'));
      box.appendChild(d);
    }
    function showResult(result) {
      const panel = $(result === 'CAUGHT' ? 'caught-desc' : 'clear-desc');
      document.querySelectorAll('.res-box').forEach(n => n.remove());
      const box = el('div', 'res-box'); panel.after(box);
      const mine = me(); if (!mine) return;
      document.body.classList.remove('chased'); callout.classList.add('hidden'); hint.classList.add('hidden'); guide.classList.add('hidden'); comboBox.classList.add('hidden');
      if (mine.role === 'hunter') {
        row(box, 'ラウンド時間', fmtTime(run.time)); row(box, '攻撃を当てた回数', run.dealt); row(box, '固有技の使用回数', run.skills);
        return;
      }
      const success = mine.status === 'escaped';
      const j = judge(success, run);
      const head = el('div', 'res-head'); head.append(el('strong', 'rank-' + j.rank, j.rank), el('span', '', success ? '逃走成功' : '逃走失敗')); box.appendChild(head);
      let best = null, isNew = {};
      if (GameState.netMode === 'solo') {
        const key = `${GameState.stageIndex}:${GameState.aiDiff}`, all = store.get('grip_best') || {};
        best = all[key] || {};
        if (success && (!best.time || run.time < best.time)) { best.time = run.time; isNew.time = 1; }
        if (run.best > (best.combo || 0)) { best.combo = run.best; isNew.combo = 1; }
        if (success && j.points > (best.points || 0)) { best.points = j.points; best.rank = j.rank; isNew.points = 1; }
        all[key] = best; store.set('grip_best', all);
      }
      row(box, success ? 'クリアタイム' : 'プレイ時間', fmtTime(run.time), isNew.time);
      row(box, '逃走コンボ最高', 'x' + run.best, isNew.combo);
      row(box, 'コンボスコア', run.score);
      row(box, 'ギリギリ回避', run.dodges);
      row(box, '間一髪の振り切り', run.close);
      row(box, '被弾回数', run.hits);
      if (GameState.netMode === 'solo') row(box, 'チェックポイント復帰', run.respawns);
      row(box, '最高速度', Math.round(run.maxSpeed / 40) + ' m/s');
      row(box, '評価ポイント', j.points + ' / 100', isNew.points);
      if (best) {
        const d = el('div', 'res-best'); d.append(el('span', '', '自己ベスト（このステージ・難易度）'),
          el('b', '', `${best.time ? fmtTime(best.time) : '--'} ・ x${best.combo || 0} ・ ${best.rank || '--'}`));
        box.appendChild(d);
      }
      if (success && Settings.fxLevel !== 'low') {
        const confetti = el('div', 'confetti');
        for (let i = 0; i < 36; i++) { const s = el('i'); s.style.left = Math.random() * 100 + '%'; s.style.background = ['#4ee47a', '#f5b942', '#45c8ff', '#ff2a40'][i % 4]; s.style.animationDelay = Math.random() * 0.6 + 's'; confetti.appendChild(s); }
        root.appendChild(confetti); setTimeout(() => confetti.remove(), 3200);
        audio.playCombo(8); setTimeout(() => audio.playCombo(11), 130); setTimeout(() => audio.playCombo(14), 260);
      }
    }

    const Tut = (() => {
      const state = { active: false, step: 0, wait: 0, data: {}, level: null };
      const level = () => ({
        name: 'TUTORIAL: TRAINING YARD', theme: 'playground', width: 2600, height: 900, bgColor: '#09050e', tutorial: true,
        spawn: { x: 180, y: 730 }, hunterSpawn: { x: 2490, y: 720 }, hunterStartWait: true, exitDoor: { x: -900, y: 0, w: 70, h: 160 },
        keys: [], checkpoints: [], graffiti: [{ x: 120, y: 620, text: 'TRAINING YARD' }],
        lights: [{ x: 260, y: 640, r: 380, color: '#f5b942', flicker: 0.05 }, { x: 900, y: 450, r: 420, color: '#4ee47a', flicker: 0.05 }, { x: 1500, y: 400, r: 440, color: '#45c8ff', flicker: 0.05 }, { x: 2100, y: 520, r: 420, color: '#f5b942', flicker: 0.05 }, { x: 2460, y: 640, r: 300, color: '#ff4433', flicker: 0.2 }],
        rects: [{ x: 0, y: 0, w: 2600, h: 50, style: 'metal' }, { x: 0, y: 0, w: 50, h: 900, style: 'wall' }, { x: 2550, y: 0, w: 50, h: 900, style: 'wall' }, { x: 50, y: 760, w: 2500, h: 140, style: 'ground' },
          { x: 560, y: 580, w: 180, h: 28, style: 'wood' }, { x: 860, y: 520, w: 150, h: 240, style: 'wall' }, { x: 1120, y: 340, w: 150, h: 26, style: 'pipe' }, { x: 1420, y: 310, w: 150, h: 26, style: 'pipe' }, { x: 1700, y: 340, w: 150, h: 26, style: 'pipe' }, { x: 1860, y: 640, w: 220, h: 30, style: 'metal' }],
        waypoints: [{ x: 400, y: 720 }, { x: 900, y: 480 }, { x: 1500, y: 720 }, { x: 1960, y: 600 }, { x: 2300, y: 720 }]
      });
      const STEPS = [
        { t: '移動する', pc: 'A / D キーで右の目印まで歩こう', sp: '画面左側を触ってスティックを右へ倒し、目印まで歩こう', hi: ['touch-move-pad'], mark: () => [420, 700],
          done: b => Math.abs(b.x - 420) < 60 },
        { t: '先を見渡す', pc: 'V キーを押しながらマウスを動かして、先の様子を見よう（視点は普段は自動で追います）', sp: '👁 を押しながら指を動かして、先の様子を見よう（視点は普段は自動で追います）', hi: ['touch-look-btn'],
          done: (b, d, dt) => { if (Math.hypot(peek.x, peek.y) > 170) d.t = (d.t || 0) + dt; return d.t > 0.6; } },
        { t: '腕を伸ばしてつかむ', pc: '目印の板にマウスを合わせ、左クリック（または右クリック）を長押し', sp: '目印の板の近くで「つかむ」を長押し', hi: ['touch-arm-pad'], mark: () => [650, 594],
          done: (b, d) => !!d.grip },
        { t: '腕で体を引き上げる', pc: '箱のふちをつかんだままマウスを下へ引く（Space ジャンプも併用）。箱の上に乗ろう', sp: '箱の近くで「つかむ」長押し＋スティックを上へ。JUMP も使って箱の上に乗ろう', hi: ['touch-arm-pad', 'touch-move-pad'], mark: () => [935, 500],
          done: b => b.x > 850 && b.x < 1020 && b.y < 515 },
        { t: '壁から壁へ振り子移動', pc: '空中で次の棒をつかむ → 反対の手で次へ。空中で2回つかもう', sp: '「つかむ」を押したままスティックを右へ。離してまたつかむ。空中で2回つかもう', hi: ['touch-arm-pad', 'touch-move-pad'], mark: () => [1495, 350], tol: 1,
          done: (b, d) => (d.air || 0) >= 2 },
        { t: 'ジャンプと着地', pc: 'Space でジャンプして、金属の台に着地しよう', sp: 'JUMP で金属の台に着地しよう', hi: ['touch-jump-btn'], mark: () => [1970, 620],
          done: (b, d) => { if (!b.grounded) d.air2 = true; return d.air2 && b.grounded && b.x > 1850 && b.x < 2090 && b.y < 660; } },
        { t: '鬼から逃げる', pc: '鬼が歩いてくる。左の目印まで逃げよう', sp: '鬼が歩いてくる。左の目印まで逃げよう', hi: ['touch-move-pad'], mark: () => [1450, 700],
          enter: h => { h.x = Math.min(2490, myBody().x + 420); h.y = 720; },
          done: b => b.x < 1510 },
        { t: '攻撃をかわす', pc: '足元に円が出たら、光る前に円の外へ。2回かわそう', sp: '足元に円が出たら、光る前に円の外へ。2回かわそう', hi: ['touch-move-pad', 'touch-jump-btn'],
          enter: (h, d) => { d.next = 1.2; d.ok = 0; d.side = myBody().x > 2050 ? -1 : 1; },
          done: (b, d, dt) => {
            const h = huntersOf()[0].body;
            h.x = lerp(h.x, clamp(b.x + d.side * 430, 100, 2500), Math.min(1, 3 * dt)); h.y = 720; h.facing = Math.sign(b.x - h.x) || 1;
            if (d.atk !== undefined) {
              d.atk -= dt;
              if (d.atk <= 0) { if (d.hits === run.hits) { d.ok++; say('回避成功！', '#45c8ff'); audio.playCombo(5 + d.ok * 2); } else say('当たった！もう一度', '#ff2a40'); d.atk = undefined; d.next = 1.4; }
            } else if ((d.next -= dt) <= 0) {
              d.atk = 1.7; d.hits = run.hits; h.mouthOpenTimer = 1.2;
              particles.prep(b.x, b.y, '#ff2a40', 95, 1.2); audio.playTelegraph();
              emit(huntersOf()[0], { e: 'hz', list: [{ h: 'burst', k: 1, x: b.x, y: b.y, r: 95, delay: 1.2, life: 0.25, dmg: 8 }] });
            }
            return d.ok >= 2;
          } },
        { t: 'チェックポイント', pc: '緑の目印に触れると記録される。倒されても、ここから再開できる', sp: '緑の目印に触れると記録される。倒されても、ここから再開できる', hi: ['touch-move-pad'], mark: () => [1500, 700],
          enter: () => { World.level.checkpoints.push({ x: 1500, y: 720, activated: false }); },
          done: () => World.level.checkpoints.some(c => c.activated) },
        { t: '脱出と勝利条件（逃走練習）', pc: 'カギを取ると出口が開く。鬼から逃げながら、右奥の扉へ入れば勝ち！', sp: 'カギを取ると出口が開く。鬼から逃げながら、右奥の扉へ入れば勝ち！', hi: ['touch-move-pad', 'touch-arm-pad', 'touch-jump-btn'],
          enter: h => {
            const lv = World.level;
            lv.keys.push({ id: 0, x: 1495, y: 270, collected: false }); Object.assign(lv.exitDoor, { x: 2380, y: 600 });
            h.reset(myBody().x > 1100 ? 250 : 2250, 720, false);
          },
          mark: () => World.door ? [2415, 640] : [1495, 270],
          done: () => false }
      ];

      const panel = el('div', 'hidden'); panel.id = 'tut-panel';
      const tHead = el('div', 'tut-head'), tCount = el('span'), tTitle = el('b'), tText = el('p'), tBtns = el('div', 'tut-btns');
      const bReset = el('button', 'hud-btn', '位置を戻す'), bSkip = el('button', 'hud-btn', 'チュートリアルをスキップ');
      tHead.append(el('span', '', '🔰 チュートリアル'), tCount); tBtns.append(bReset, bSkip); panel.append(tHead, tTitle, tText, tBtns); root.appendChild(panel);

      const overlay = (id, title, text, buttons) => {
        const o = el('div', 'overlay hidden'); o.id = id; o.style.zIndex = 46;
        const inner = el('div', 'overlay-inner'), p = el('div', 'menu-panel'); p.style.textAlign = 'center';
        p.append(el('h2', 'panel-title', title), el('p', '', text));
        for (const [label, cls, fn] of buttons) { const b = el('button', 'btn ' + cls, label); b.type = 'button'; b.addEventListener('click', () => { o.classList.add('hidden'); fn(); }); p.appendChild(b); }
        inner.appendChild(p); o.appendChild(inner); root.appendChild(o); return o;
      };
      const firstRun = overlay('screen-firstrun', 'はじめての方へ', '実際に動かしながら、3〜5分で操作を覚えられます。あとからメニューでいつでも遊べます。', [
        ['🔰 チュートリアルを始める', 'primary', () => start()], ['スキップしてメニューへ', 'secondary', () => store.set('grip_tutorial_seen', 1)]]);
      const doneScreen = overlay('screen-tutdone', 'チュートリアル完了！', '基本はこれで全部です。最初は難易度 EASY と初心者アシストがおすすめです。', [
        ['アシストONで本編を始める', 'primary', () => play(true)], ['そのまま本編を始める', 'green', () => play(false)], ['メニューへ戻る', 'secondary', () => toTitle()]]);

      function play(assist) {
        if (assist) {
          Settings.assistGrip = Settings.assistJump = Settings.aimGuide = true; store.set('grip_settings', Settings);
          $('set-assistgrip').checked = $('set-assistjump').checked = $('set-aimguide').checked = true;
          GameState.aiDiff = 'easy'; store.set('grip_ai_diff', 'easy'); syncDiffBtns();
        }
        GameState.stageIndex = 0; GameState.soloRole = 'runner'; pickGroup(['role-runner', 'role-hunter'], 'role-runner');
        startLocal('solo');
      }
      function glow(ids) { document.querySelectorAll('.tut-glow').forEach(n => n.classList.remove('tut-glow')); for (const id of ids) $(id).classList.add('tut-glow'); }
      function show() {
        const s = STEPS[state.step];
        tCount.textContent = `${state.step + 1} / ${STEPS.length}`; tTitle.textContent = s.t; tText.textContent = touchUi() ? s.sp : s.pc;
        panel.classList.remove('done'); glow(s.hi);
      }
      function enter() {
        const s = STEPS[state.step]; state.data = {}; World.hz = [];
        const b = myBody(); state.data.start = { x: b.x, y: b.y };
        if (s.enter) s.enter(huntersOf()[0].body, state.data);
        show();
      }
      function start() {
        audio.init(); if (Settings.autoFullscreen) enterFullscreen();
        Net.leave(); GameState.netMode = 'solo'; store.set('grip_tutorial_seen', 1);
        firstRun.classList.add('hidden'); doneScreen.classList.add('hidden');
        state.level = level(); state.active = true; state.step = 0; state.wait = 0;
        loadStage(0, [{ id: 'me', name: '', role: 'runner', skins: Profile.skins }, { id: 'ai', role: 'hunter', kind: 0, ai: true, diff: 'easy', skins: cleanSkins(null) }]);
        panel.classList.remove('hidden'); document.body.classList.add('in-tutorial');
        setOverlayState('PLAYING'); enter();
      }
      function stop() { state.active = false; state.level = null; panel.classList.add('hidden'); document.body.classList.remove('in-tutorial'); glow([]); }
      bSkip.addEventListener('click', () => { stop(); toTitle(); });
      bReset.addEventListener('click', () => {
        const a = me(), p = state.data.start; if (!a || !p) return;
        a.body.resetAt(p.x, p.y); a.body.invuln = 1; World.hz = [];
        if (state.step === 9) huntersOf()[0].body.reset(p.x > 1100 ? 250 : 2250, 720, false);
        if (state.step === 6) { const h = huntersOf()[0].body; h.x = Math.min(2490, p.x + 420); }
      });

      return {
        state, start, stop, firstRun,
        get active() { return state.active; },
        takeLevel() { return state.active && state.level; },
        freeze() { return state.active && state.step !== 9; },
        keepAlive() { if (state.active) for (const a of runnersOf()) a.body.health = Math.max(a.body.health, 35); },
        onFx(ev) {
          if (!state.active || !myBody()) return;
          if (ev.e === 'grip' && ev.by === myId) { state.data.grip = true; if (!myBody().grounded && (!state.data.at || dist(state.data.at.x, state.data.at.y, ev.x, ev.y) > 120)) { state.data.air = (state.data.air || 0) + 1; state.data.at = { x: ev.x, y: ev.y }; } }
        },
        frame(dt) {
          if (!state.active || GameState.mode !== 'PLAYING') return;
          const b = myBody(); if (!b) return;
          const s = STEPS[state.step];
          if (state.wait > 0) {
            state.wait -= dt;
            if (state.wait <= 0) { state.step++; enter(); }
            return;
          }
          if (state.step === 6) {
            const h = huntersOf()[0].body, dir = Math.sign(b.x - h.x) || -1;
            h.x += dir * 105 * dt; h.y = 720; h.facing = dir; h.vx = dir * 105; h.stepPhase += dt * 5;
            if (Math.abs(h.x - b.x) < 60 && b.y > 600) { h.x = clamp(b.x + 420, 100, 2500); say('つかまった！もう一度', '#ff2a40'); }
          }
          if (s.done(b, state.data, dt)) {
            state.wait = 1.3; panel.classList.add('done'); glow([]); say('CLEAR!', '#4ee47a', 1); World.hz = [];
            audio.playCombo(6); setTimeout(() => audio.playCombo(10), 110);
            particles.burst(b.x, b.y, 30, '#4ee47a', 300, 4, 0.7); particles.ring(b.x, b.y, '#4ee47a', 110, 0.45);
          }
        },
        draw(c) {
          if (!state.active || state.wait > 0) return;
          const s = STEPS[state.step]; if (!s.mark) return;
          const [x, y] = s.mark(), bounce = Math.sin(GameState.time * 6) * 8;
          c.save(); c.strokeStyle = '#ffe066'; c.fillStyle = '#ffe066'; c.lineWidth = 3;
          c.beginPath(); c.arc(x, y, 34 + Math.sin(GameState.time * 5) * 6, 0, Math.PI * 2); c.stroke();
          c.beginPath(); c.moveTo(x, y - 46 + bounce); c.lineTo(x - 16, y - 76 + bounce); c.lineTo(x + 16, y - 76 + bounce); c.closePath(); c.fill(); c.restore();
        },
        end(result) {
          if (!state.active) return false;
          if (result !== 'CLEAR') { start(); return true; }
          stop(); setOverlayState('CLEAR'); $('screen-clear').classList.add('hidden'); doneScreen.classList.remove('hidden'); audio.playDoorOpen(); audio.playCombo(12);
          return true;
        }
      };
    })();

    let controlsFromPause = false;
    const titleBtn = el('button', 'btn amber-btn', '🔰 チュートリアル（はじめての方はこちら）'); titleBtn.id = 'btn-tutorial'; titleBtn.type = 'button';
    document.querySelector('#screen-title .menu-panel').prepend(titleBtn);
    titleBtn.addEventListener('click', () => Tut.start());
    const pauseHelp = el('button', 'btn', '❓ 操作方法を確認'); pauseHelp.id = 'btn-pause-help'; pauseHelp.type = 'button';
    const pauseTut = el('button', 'btn', '🔰 チュートリアルを最初から'); pauseTut.id = 'btn-pause-tutorial'; pauseTut.type = 'button';
    $('btn-quit-title').before(pauseHelp, pauseTut);
    pauseHelp.addEventListener('click', () => { controlsFromPause = true; renderControlsHunters(); setOverlayState('CONTROLS'); });
    pauseTut.addEventListener('click', () => { if (!isOnline()) Tut.start(); });
    $('btn-controls-back').addEventListener('click', () => { if (controlsFromPause) { controlsFromPause = false; setOverlayState('PAUSED'); } });
    $('btn-notice-agree').addEventListener('click', () => { if (noticeReturn !== 'SETTINGS' && !store.get('grip_tutorial_seen') && !location.hash) Tut.firstRun.classList.remove('hidden'); });
    const applyPadAlpha = () => { $('touch-controls').style.opacity = Settings.padAlpha; };
    for (const [id, key, type] of [['set-assistgrip', 'assistGrip', 'check'], ['set-assistjump', 'assistJump', 'check'], ['set-aimguide', 'aimGuide', 'check'], ['set-guide', 'guide', 'check'],
      ['set-sens', 'sens', 'range'], ['set-camzoom', 'camZoom', 'range'], ['set-padalpha', 'padAlpha', 'range'], ['set-fxlevel', 'fxLevel', 'select']]) bindSetting(id, key, type);
    $('set-padalpha').addEventListener('input', applyPadAlpha); applyPadAlpha();

    return {
      peek, filterControl, onFx(ev) { Tut.onFx(ev); onFx(ev); }, authStep, frame, drawWorld, tut: Tut,
      get run() { return run; },
      onLoad() { run = newRun(); casts = []; breakCombo(); peek.x = peek.y = peek.tx = peek.ty = 0; callout.classList.add('hidden'); hint.classList.add('hidden'); guide.classList.add('hidden'); if (!World.level.tutorial) Tut.stop(); },
      onRespawn() { run.respawns++; casts = []; breakCombo(); run.closeAt = 0; },
      onMode(mode) { if (mode === 'PAUSED') pauseTut.classList.toggle('hidden', isOnline()); const playing = mode === 'PLAYING'; for (const n of [comboBox, callout, hint, guide]) n.style.visibility = playing ? '' : 'hidden'; const tp = $('tut-panel'); if (tp) tp.style.visibility = playing ? '' : 'hidden'; if (mode === 'TITLE') { Tut.stop(); document.body.classList.remove('chased'); } },
      showResult
    };
  })();

  // =========================================================================
  // SHOP / MEDALS / ACCESSORIES / STAGE REWARDS / SAVE MIGRATION
  // =========================================================================
  const ShopSystem = (() => {
    const SAVE_KEY = 'grip_shop_save_v1';
    const previewRunner = new Runner(0, 0);
    const SLOT_LABELS = { head: '頭', eyes: '目元', face: '顔・マスク', back: '背中', overhead: '頭上エフェクト' };

    let config = null;
    let medals = [];
    let accessories = [];
    let stageRewards = [];
    const medalMap = new Map();
    const accMap = new Map();
    const stageRewardMap = new Map();

    let ready = false;
    let loadError = null;
    let returnMode = 'TITLE';
    let currentTab = 'medals';
    let invFilter = 'all';
    let previewAccId = null;
    let pendingConfirm = null;
    let lastRoundReward = null;
    let lastClaimedRound = -1;
    let feedbackMsg = { text: '', kind: '' };
    let loadoutMsg = { text: '', kind: '' };

    function defaultSave(initCoins = 150) {
      return {
        version: 1,
        coins: initCoins,
        ownedMedals: [],
        equippedMedals: [],
        ownedAccessories: [],
        equippedAccessory: null,
        stageClearedRewards: {},
        shopRotation: {
          medalHourKey: null,
          medalIds: [],
          nextMedalRefreshAt: 0,
          accCycleKey: null,
          accIds: [],
          nextAccRefreshAt: 0
        },
        purchaseHistory: [],
        claimedRounds: {}
      };
    }

    function loadAndMigrateSave() {
      const raw = store.get(SAVE_KEY);
      const base = defaultSave(config ? config.rewards.initialCoins : 150);
      // 旧バージョン（grip_shop_save / Profile.skins.shopAcc）からの移行確認
      const legacy = store.get('grip_shop_save');
      const src = raw && typeof raw === 'object' ? raw : (legacy && typeof legacy === 'object' ? legacy : null);
      if (src) {
        base.coins = Number.isFinite(src.coins) && src.coins >= 0 ? Math.floor(src.coins) : base.coins;
        if (Array.isArray(src.ownedMedals)) base.ownedMedals = [...new Set(src.ownedMedals.filter(id => typeof id === 'string'))];
        if (Array.isArray(src.equippedMedals)) base.equippedMedals = [...new Set(src.equippedMedals.filter(id => base.ownedMedals.includes(id)))].slice(0, config ? config.maxEquipMedals : 3);
        if (Array.isArray(src.ownedAccessories)) base.ownedAccessories = [...new Set(src.ownedAccessories.filter(id => typeof id === 'string'))];
        if (typeof src.equippedAccessory === 'string' && base.ownedAccessories.includes(src.equippedAccessory)) base.equippedAccessory = src.equippedAccessory;
        if (src.stageClearedRewards && typeof src.stageClearedRewards === 'object') {
          for (const [k, v] of Object.entries(src.stageClearedRewards)) {
            if (/^\d+$/.test(k) && v && typeof v.medalId === 'string') {
              base.stageClearedRewards[k] = { medalId: v.medalId, claimedAt: Number(v.claimedAt) || Date.now() };
              if (!base.ownedMedals.includes(v.medalId)) base.ownedMedals.push(v.medalId);
            }
          }
        }
        if (src.shopRotation && typeof src.shopRotation === 'object') {
          base.shopRotation = Object.assign(base.shopRotation, src.shopRotation);
        }
        if (Array.isArray(src.purchaseHistory)) {
          base.purchaseHistory = src.purchaseHistory.filter(h => h && typeof h.id === 'string').slice(0, 100);
        }
      }
      store.set(SAVE_KEY, base);
      return base;
    }

    let save = loadAndMigrateSave();
    const persist = () => store.set(SAVE_KEY, save);

    function syncProfileAccessory() {
      const id = ready && save.equippedAccessory && accMap.has(save.equippedAccessory) ? save.equippedAccessory : null;
      Profile.skins.runner.shopAcc = id;
      Profile.skins.hunter.shopAcc = id;
      saveProfile();
      if (isOnline()) Net.syncMyLoadout();
    }

    function validateExternalData(cfg, mdlJson, accJson, stgJson) {
      if (!cfg || !cfg.medalShop || !cfg.accessoryShop || !cfg.pvpStatCaps || !cfg.rewards) throw new Error('shop_config.json の形式が不正です。');
      if (!mdlJson || !Array.isArray(mdlJson.medals)) throw new Error('medals.json に medals 配列がありません。');
      if (!accJson || !Array.isArray(accJson.accessories)) throw new Error('accessories.json に accessories 配列がありません。');
      if (!stgJson || !Array.isArray(stgJson.rewards)) throw new Error('stage_rewards.json に rewards 配列がありません。');

      const shopMedals = mdlJson.medals.filter(m => m && m.shopEligible);
      const rewardMedals = mdlJson.medals.filter(m => m && m.isStageReward);
      if (shopMedals.length < 50) throw new Error(`medals.json のショップ販売メダルが不足しています（${shopMedals.length} / 50）。`);
      if (rewardMedals.length < 10) throw new Error(`medals.json のステージ報酬メダルが不足しています（${rewardMedals.length} / 10）。`);
      if (accJson.accessories.length < 30) throw new Error(`accessories.json のアクセサリー数が不足しています（${accJson.accessories.length} / 30）。`);
      if (stgJson.rewards.length < 10) throw new Error(`stage_rewards.json のステージ報酬定義が不足しています（${stgJson.rewards.length} / 10）。`);

      for (const m of mdlJson.medals) {
        if (!m.id || !m.name || !m.statType || !Number.isFinite(m.effectAmount)) throw new Error(`メダルデータに必須項目が不足しています: ${m && m.id}`);
      }
      for (const a of accJson.accessories) {
        if (!a.id || !a.name || !a.slot || !a.visual || !a.visual.type) throw new Error(`アクセサリーデータに必須項目が不足しています: ${a && a.id}`);
      }
    }

    async function fetchJsonStrict(path) {
      let res;
      try {
        res = await fetch(path, { cache: 'no-store' });
      } catch (err) {
        const isFile = location.protocol === 'file:';
        throw new Error(`${path} の通信に失敗しました（${err.message}）。` + (isFile ? ' file:// 直開きではブラウザのセキュリティ制限(CORS)により外部JSONを読み込めません。ローカルWebサーバー経由で開いてください。' : ''));
      }
      if (!res.ok) throw new Error(`${path} の取得に失敗しました（HTTP ${res.status} ${res.statusText}）。`);
      try {
        return await res.json();
      } catch (err) {
        throw new Error(`${path} のJSON解析に失敗しました（${err.message}）。`);
      }
    }

    async function initData() {
      loadError = null;
      ready = false;
      try {
        const [cfg, mdlJson, accJson, stgJson] = await Promise.all([
          fetchJsonStrict('./items/shop_config.json'),
          fetchJsonStrict('./items/medals.json'),
          fetchJsonStrict('./items/accessories.json'),
          fetchJsonStrict('./items/stage_rewards.json')
        ]);
        validateExternalData(cfg, mdlJson, accJson, stgJson);

        config = cfg;
        medals = mdlJson.medals;
        accessories = accJson.accessories;
        stageRewards = stgJson.rewards;
        medalMap.clear(); accMap.clear(); stageRewardMap.clear();
        for (const m of medals) medalMap.set(m.id, m);
        for (const a of accessories) accMap.set(a.id, a);
        for (const r of stageRewards) {
          if (!medalMap.has(r.medalId)) throw new Error(`stage_rewards.json が存在しないメダル ${r.medalId} を参照しています。`);
          stageRewardMap.set(r.stageIndex, r);
        }

        // セーブ再検証（ロードしたカタログに対して無効IDを掃除、初回コイン付与）
        const hadSave = !!store.get(SAVE_KEY);
        save = loadAndMigrateSave();
        if (!hadSave) {
          save.coins = Number.isFinite(cfg.rewards.initialCoins) ? cfg.rewards.initialCoins : 150;
        }
        save.ownedMedals = save.ownedMedals.filter(id => medalMap.has(id));
        save.equippedMedals = save.equippedMedals.filter(id => save.ownedMedals.includes(id) && medalMap.has(id)).slice(0, cfg.maxEquipMedals || 3);
        save.ownedAccessories = save.ownedAccessories.filter(id => accMap.has(id));
        if (!accMap.has(save.equippedAccessory) || !save.ownedAccessories.includes(save.equippedAccessory)) save.equippedAccessory = null;
        persist();

        ready = true;
        refreshLineupsIfNeeded(true);
        syncProfileAccessory();
        updateBadges();
        if (GameState.mode === 'SHOP') renderShop();
      } catch (err) {
        ready = false;
        loadError = err.message || '外部アイテムデータの読み込みに失敗しました。';
        updateBadges();
        if (GameState.mode === 'SHOP') renderShop();
      }
    }

    function weightedSampleUnique(pool, count, weights) {
      const available = pool.slice();
      const picked = [];
      while (picked.length < count && available.length > 0) {
        let totalW = 0;
        for (const item of available) totalW += Math.max(0.1, Number(weights[item.rarity] || 10));
        let roll = Math.random() * totalW;
        let idx = 0;
        for (let i = 0; i < available.length; i++) {
          roll -= Math.max(0.1, Number(weights[available[i].rarity] || 10));
          if (roll <= 0) { idx = i; break; }
        }
        picked.push(available[idx]);
        available.splice(idx, 1);
      }
      return picked.map(x => x.id);
    }

    function getHourlyKeyAndNext(nowMs) {
      const interval = (config && config.medalShop && config.medalShop.refreshIntervalMs) || 3600000;
      const bucket = Math.floor(nowMs / interval);
      return { key: String(bucket), nextAt: (bucket + 1) * interval };
    }

    function getDaily2AmCycle(nowMs) {
      const resetHour = (config && config.accessoryShop && Number.isFinite(config.accessoryShop.dailyResetHourLocal)) ? config.accessoryShop.dailyResetHourLocal : 2;
      const d = new Date(nowMs);
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), resetHour, 0, 0, 0);
      if (d.getTime() < start.getTime()) start.setDate(start.getDate() - 1);
      const next = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1, resetHour, 0, 0, 0);
      return { key: `${start.getFullYear()}-${start.getMonth() + 1}-${start.getDate()}`, nextAt: next.getTime() };
    }

    function refreshLineupsIfNeeded(forceRender = false) {
      if (!ready) return false;
      const now = Date.now();
      let changed = false;
      const rot = save.shopRotation;

      const hr = getHourlyKeyAndNext(now);
      const validMdlIds = Array.isArray(rot.medalIds) && rot.medalIds.length === config.medalShop.slotCount && rot.medalIds.every(id => medalMap.has(id) && medalMap.get(id).shopEligible);
      if (rot.medalHourKey !== hr.key || !validMdlIds || now >= (rot.nextMedalRefreshAt || 0)) {
        const pool = medals.filter(m => m.shopEligible);
        rot.medalIds = weightedSampleUnique(pool, config.medalShop.slotCount, config.medalShop.rarityWeights);
        rot.medalHourKey = hr.key;
        rot.nextMedalRefreshAt = hr.nextAt;
        changed = true;
      }

      const day = getDaily2AmCycle(now);
      const validAccIds = Array.isArray(rot.accIds) && rot.accIds.length === config.accessoryShop.slotCount && rot.accIds.every(id => accMap.has(id));
      if (rot.accCycleKey !== day.key || !validAccIds || now >= (rot.nextAccRefreshAt || 0)) {
        rot.accIds = weightedSampleUnique(accessories, config.accessoryShop.slotCount, config.accessoryShop.rarityWeights);
        rot.accCycleKey = day.key;
        rot.nextAccRefreshAt = day.nextAt;
        changed = true;
      }

      if (changed) {
        persist();
        if (!forceRender && GameState.mode === 'SHOP') {
          setFeedback('ショップの商品ラインナップが更新されました！', 'ok');
          renderShop();
        }
      }
      return changed;
    }

    function formatCountdown(ms) {
      const s = Math.max(0, Math.floor(ms / 1000));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const sec = s % 60;
      return h > 0
        ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
        : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    }

    function updateBadges() {
      const cName = config ? config.currencyName : 'コイン';
      const titleCoins = $('title-coins-pill');
      if (titleCoins) {
        titleCoins.textContent = loadError ? '⚠ データ読込エラー' : `🪙 ${save.coins} ${cName}`;
        titleCoins.style.color = loadError ? '#ff6b7a' : '#ffe066';
      }
      const btnShop = $('btn-shop');
      if (btnShop) {
        btnShop.textContent = loadError ? '⚠ SHOP (外部データエラー)' : `🪙 SHOP & EQUIP (${save.coins} ${cName})`;
      }
      if ($('shop-coins')) {
        $('shop-coins').textContent = `🪙 ${save.coins} ${cName}`;
        $('shop-medal-count').textContent = `🎖 メダル ${save.ownedMedals.length} / ${medals.length || 60}`;
        $('shop-equip-count').textContent = `装備中 ${save.equippedMedals.length} / ${(config && config.maxEquipMedals) || 3}`;
        const acc = save.equippedAccessory ? accMap.get(save.equippedAccessory) : null;
        $('shop-acc-status').textContent = `🎭 装飾: ${acc ? acc.name : 'なし'}`;
      }
    }

    function setFeedback(text, kind = 'ok') {
      feedbackMsg = { text, kind };
      if (GameState.mode === 'CUSTOM') loadoutMsg = { text, kind };
      const el = $('shop-feedback');
      if (!el) return;
      el.textContent = text;
      el.className = 'shop-msg' + (kind === 'err' ? ' err' : kind === 'ok' ? ' ok' : '');
      el.classList.toggle('hidden', !text);
    }

    function formatEffect(m) {
      if (m.unit === '%') return `${m.statLabel} +${Math.round(m.effectAmount * 1000) / 10}%`;
      return `${m.statLabel} +${m.effectAmount}${m.unit}`;
    }

    function sanitizeMedalList(list) {
      if (!ready || !Array.isArray(list)) return [];
      const max = (config && config.maxEquipMedals) || 3;
      const out = [];
      for (const id of list) {
        if (typeof id === 'string' && medalMap.has(id) && !out.includes(id)) out.push(id);
        if (out.length >= max) break;
      }
      return out;
    }

    function computeStatMods(medalIds, enforcePvpCap = true) {
      const totals = {
        max_hp: 0, hp_regen: 0, arm_reach: 0, arm_power: 0,
        grip_stability: 0, stamina_recovery: 0, fall_resist: 0,
        jump_boost: 0, move_speed: 0, escape_resist: 0
      };
      if (!ready || !Array.isArray(medalIds)) return totals;
      const clean = sanitizeMedalList(medalIds);
      for (const id of clean) {
        const m = medalMap.get(id);
        if (m && Object.prototype.hasOwnProperty.call(totals, m.statType)) {
          totals[m.statType] += Number(m.effectAmount) || 0;
        }
      }
      const caps = (config && config.pvpStatCaps) || {};
      for (const k of Object.keys(totals)) {
        const cap = caps[k];
        if (Number.isFinite(cap)) {
          totals[k] = Math.min(totals[k], enforcePvpCap ? cap : cap * 1.15);
        }
      }
      return totals;
    }

    function grantCoinsAndStageReward(stageIdx, isVictory, rewardInfo) {
      if (!ready || !config) return null;
      const { coinsEarned, reason, grantStageMedal } = rewardInfo;
      let grantedMedal = null;
      const key = String(stageIdx);

      if (coinsEarned > 0) save.coins += coinsEarned;

      if (grantStageMedal && !save.stageClearedRewards[key]) {
        const sr = stageRewardMap.get(stageIdx);
        if (sr && medalMap.has(sr.medalId)) {
          save.stageClearedRewards[key] = { medalId: sr.medalId, claimedAt: Date.now() };
          if (!save.ownedMedals.includes(sr.medalId)) save.ownedMedals.push(sr.medalId);
          grantedMedal = medalMap.get(sr.medalId);
          if (sr.firstClearBonusCoins > 0) {
            save.coins += sr.firstClearBonusCoins;
          }
        }
      }

      persist();
      updateBadges();
      const firstBonus = grantedMedal && stageRewardMap.get(stageIdx) ? (stageRewardMap.get(stageIdx).firstClearBonusCoins || 0) : 0;
      return {
        coins: coinsEarned + firstBonus,
        baseCoins: coinsEarned,
        firstBonusCoins: firstBonus,
        reason,
        medal: grantedMedal,
        alreadyClearedBefore: !grantedMedal && stageRewardMap.has(stageIdx) && !!save.stageClearedRewards[key]
      };
    }

    function grantSoloRoundReward(result) {
      if (!ready || !config || !World.level || World.level.tutorial) { lastRoundReward = null; return; }
      const mine = me(); if (!mine) return;
      const diffMul = (config.rewards.difficultyMultiplier && config.rewards.difficultyMultiplier[GameState.aiDiff]) || 1;
      const clearedAsRunner = result === 'CLEAR' && mine.role === 'runner' && mine.status === 'escaped';
      const wonAsHunter = result === 'CAUGHT' && mine.role === 'hunter';
      let coins = 0, reason = '';
      if (clearedAsRunner) {
        coins = Math.round(config.rewards.stageClearRunnerCoins * diffMul);
        reason = 'ステージクリア報酬';
      } else if (wonAsHunter) {
        coins = Math.round(config.rewards.hunterWinCoins * diffMul);
        reason = '鬼勝利報酬';
      } else {
        coins = Math.round(config.rewards.runnerFailConsolationCoins * diffMul);
        reason = 'プレイ報酬';
      }
      lastRoundReward = grantCoinsAndStageReward(GameState.stageIndex, clearedAsRunner, {
        coinsEarned: coins,
        reason,
        grantStageMedal: clearedAsRunner
      });
    }

    function computeOnlineRoundRewards(result) {
      if (!ready || !config || !World.level || World.level.tutorial) return {};
      const out = {};
      const stageIdx = GameState.stageIndex;
      for (const a of World.actors) {
        if (a.ai) continue;
        const escaped = a.role === 'runner' && a.status === 'escaped';
        const hunterWin = a.role === 'hunter' && result === 'CAUGHT';
        let coins = config.rewards.runnerFailConsolationCoins;
        let reason = 'オンライン参加報酬';
        if (escaped) {
          coins = Math.round(config.rewards.stageClearRunnerCoins * 1.15);
          reason = 'オンライン脱出成功報酬';
        } else if (hunterWin) {
          coins = Math.round(config.rewards.hunterWinCoins * 1.15);
          reason = 'オンライン鬼勝利報酬';
        }
        out[a.id] = { stageIndex: stageIdx, coins, reason, stageClearEligible: escaped };
      }
      return out;
    }

    function applyAuthorizedRoundReward(roundNum, grant) {
      if (!ready || !grant || lastClaimedRound === roundNum) return;
      lastClaimedRound = roundNum;
      lastRoundReward = grantCoinsAndStageReward(grant.stageIndex, !!grant.stageClearEligible, {
        coinsEarned: Math.max(0, Math.min(2000, Math.floor(Number(grant.coins) || 0))),
        reason: String(grant.reason || '試合報酬'),
        grantStageMedal: !!grant.stageClearEligible
      });
    }

    function renderRoundRewardBox(result) {
      const targetId = result === 'CLEAR' ? 'clear-reward-box' : 'caught-reward-box';
      const box = $(targetId);
      if (!box) return;
      box.textContent = '';
      if (!ready || !lastRoundReward || GameState.netMode === 'local2p') return;

      const r = lastRoundReward;
      const cName = config ? config.currencyName : 'コイン';
      const wrap = document.createElement('div');
      wrap.className = 'clear-reward-card pop';

      const coinLine = document.createElement('div');
      coinLine.style.cssText = 'font-weight:900;font-size:14px;color:#ffe066;';
      coinLine.textContent = `🪙 ${r.reason}: +${r.coins} ${cName}` + (r.firstBonusCoins ? `（初回ボーナス +${r.firstBonusCoins} 含む）` : '');
      wrap.appendChild(coinLine);

      if (r.medal) {
        const m = r.medal;
        const rm = config.rarityMeta[m.rarity] || { label: m.rarity, color: '#fff' };
        const mHead = document.createElement('div');
        mHead.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.15);display:flex;align-items:center;gap:10px;';
        const badge = makeMedalIcon(m);
        const txt = document.createElement('div');
        txt.innerHTML = `<div style="font-size:11px;font-weight:900;color:#4ee47a;">🎉 初回クリア報酬メダル獲得！</div>
          <div style="font-size:14px;font-weight:900;color:#fff;">${m.name} <span style="font-size:10px;color:${rm.color}">[${rm.label}]</span></div>
          <div style="font-size:11.5px;color:#d6cde2;">${formatEffect(m)} — ${m.description}</div>`;
        mHead.append(badge, txt);
        wrap.appendChild(mHead);
        audio.playShopBuy();
      } else if (result === 'CLEAR' && me() && me().role === 'runner' && me().status === 'escaped') {
        const note = document.createElement('div');
        note.style.cssText = 'margin-top:5px;font-size:11px;color:var(--text-dim);';
        note.textContent = '※ このステージの初回クリア報酬メダルは取得済みです。';
        wrap.appendChild(note);
      }

      box.appendChild(wrap);
      lastRoundReward = null;
    }

    function makeMedalIcon(m) {
      const d = document.createElement('div');
      d.className = 'medal-icon-badge shape-' + (m.icon && m.icon.shape ? m.icon.shape : 'circle');
      d.style.background = (m.icon && m.icon.bg) || '#2a1d36';
      d.style.color = (m.icon && m.icon.fg) || '#ffe066';
      const sp = document.createElement('span');
      sp.textContent = (m.icon && m.icon.glyph) || '🎖';
      d.appendChild(sp);
      return d;
    }

    function askConfirmBuy(kind, id) {
      if (!ready) return;
      const item = kind === 'medal' ? medalMap.get(id) : accMap.get(id);
      if (!item) return;
      const already = kind === 'medal' ? save.ownedMedals.includes(id) : save.ownedAccessories.includes(id);
      if (already) {
        audio.playShopError();
        setFeedback(`「${item.name}」は既に所持しています。`, 'err');
        return;
      }
      if (save.coins < item.price) {
        audio.playShopError();
        setFeedback(`コインが足りません（必要: ${item.price} / 所持: ${save.coins}）。ステージをプレイして稼ごう！`, 'err');
        return;
      }
      pendingConfirm = { kind, id };
      const cName = config.currencyName;
      const eff = kind === 'medal' ? `<div style="color:var(--toxic);font-weight:800;">効果: ${formatEffect(item)}</div>` : `<div style="color:#8fe3ff;font-weight:800;">装着位置: ${SLOT_LABELS[item.slot] || item.slot}（見た目専用）</div>`;
      $('shop-confirm-body').innerHTML = `
        <div style="font-size:16px;font-weight:900;color:#fff;margin-bottom:4px;">${item.name}</div>
        ${eff}
        <div style="font-size:12px;color:var(--text-dim);margin:4px 0;">${item.description}</div>
        <div style="margin-top:8px;font-size:14px;color:#ffe066;font-weight:900;">価格: 🪙 ${item.price} ${cName}</div>
        <div style="font-size:11px;color:var(--text-dim);">購入後の残高: ${save.coins - item.price} ${cName}</div>
      `;
      $('shop-confirm-modal').classList.remove('hidden');
    }

    function executeBuy() {
      if (!pendingConfirm || !ready) return;
      const { kind, id } = pendingConfirm;
      pendingConfirm = null;
      $('shop-confirm-modal').classList.add('hidden');
      const item = kind === 'medal' ? medalMap.get(id) : accMap.get(id);
      if (!item) return;

      if (kind === 'medal') {
        if (save.ownedMedals.includes(id)) return setFeedback('既に所持しています。', 'err');
        if (save.coins < item.price) { audio.playShopError(); return setFeedback('コインが不足しています。', 'err'); }
        save.coins -= item.price;
        save.ownedMedals.push(id);
      } else {
        if (save.ownedAccessories.includes(id)) return setFeedback('既に所持しています。', 'err');
        if (save.coins < item.price) { audio.playShopError(); return setFeedback('コインが不足しています。', 'err'); }
        save.coins -= item.price;
        save.ownedAccessories.push(id);
        previewAccId = id;
      }
      save.purchaseHistory.unshift({ id, kind, name: item.name, price: item.price, at: Date.now() });
      if (save.purchaseHistory.length > 100) save.purchaseHistory.length = 100;
      persist();
      audio.playShopBuy();
      updateBadges();
      setFeedback(`「${item.name}」を購入しました！`, 'ok');
      renderShop();
    }

    function toggleEquipMedal(id) {
      if (!ready || !save.ownedMedals.includes(id)) return;
      const max = (config && config.maxEquipMedals) || 3;
      const idx = save.equippedMedals.indexOf(id);
      if (idx >= 0) {
        save.equippedMedals.splice(idx, 1);
        setFeedback(`「${medalMap.get(id).name}」を外しました。`, 'ok');
      } else {
        if (save.equippedMedals.length >= max) {
          audio.playShopError();
          setFeedback(`装備枠がいっぱいです（最大${max}個）。先に他のメダルを外してください。`, 'err');
          return renderLoadout();
        }
        save.equippedMedals.push(id);
        setFeedback(`「${medalMap.get(id).name}」を装備しました！`, 'ok');
      }
      persist();
      audio.playShopEquip();
      if (isOnline()) Net.syncMyLoadout();
      updateBadges();
      renderShop();
      renderLoadout();
    }

    function toggleEquipAccessory(id) {
      if (!ready || !save.ownedAccessories.includes(id)) return;
      if (save.equippedAccessory === id) {
        save.equippedAccessory = null;
        setFeedback(`「${accMap.get(id).name}」を外しました。`, 'ok');
      } else {
        save.equippedAccessory = id;
        previewAccId = id;
        setFeedback(`「${accMap.get(id).name}」を装着しました！`, 'ok');
      }
      persist();
      audio.playShopEquip();
      syncProfileAccessory();
      updateBadges();
      renderShop();
    }

    function renderMedalCard(m, isShopCard) {
      const rm = config.rarityMeta[m.rarity] || { label: m.rarity, color: '#fff' };
      const owned = save.ownedMedals.includes(m.id);
      const equipped = save.equippedMedals.includes(m.id);
      const card = document.createElement('div');
      card.className = 'shop-card' + (equipped ? ' equipped' : owned ? ' owned' : '');
      card.style.setProperty('--rc', rm.color);

      const head = document.createElement('div'); head.className = 'shop-card-head';
      const icon = makeMedalIcon(m);
      const title = document.createElement('div'); title.className = 'shop-card-title';
      const b = document.createElement('b'); b.textContent = m.name;
      const rTag = document.createElement('span'); rTag.className = 'rarity-tag'; rTag.textContent = rm.label; rTag.style.color = rm.color; rTag.style.borderColor = rm.color;
      title.append(b, rTag);
      if (owned) {
        const oTag = document.createElement('span'); oTag.className = 'owned-tag'; oTag.textContent = equipped ? '装備中' : '所持済み';
        title.appendChild(oTag);
      }
      head.append(icon, title);

      const eff = document.createElement('div'); eff.className = 'shop-effect-pill'; eff.textContent = formatEffect(m);
      const desc = document.createElement('div'); desc.className = 'shop-desc'; desc.textContent = m.description;
      const src = document.createElement('div'); src.style.cssText = 'font-size:10px;color:var(--text-dim);'; src.textContent = `入手: ${m.obtainMethod}`;

      const foot = document.createElement('div'); foot.className = 'shop-card-foot';
      if (isShopCard) {
        const price = document.createElement('span'); price.className = 'shop-price'; price.textContent = `🪙 ${m.price}`;
        const act = document.createElement('button');
        if (owned) {
          act.className = equipped ? 'btn secondary' : 'btn green';
          act.textContent = equipped ? '装備解除' : '装備する';
          act.onclick = () => toggleEquipMedal(m.id);
        } else {
          act.className = 'btn amber-btn';
          act.textContent = '購入';
          act.disabled = save.coins < m.price;
          act.onclick = () => askConfirmBuy('medal', m.id);
        }
        foot.append(price, act);
      } else {
        const st = document.createElement('span'); st.style.cssText = 'font-size:11px;font-weight:800;color:' + (equipped ? 'var(--toxic)' : 'var(--text-dim)');
        st.textContent = equipped ? '● 有効中' : owned ? '所持済み' : '未所持';
        const act = document.createElement('button');
        if (owned) {
          act.className = equipped ? 'btn secondary' : 'btn green';
          act.textContent = equipped ? '外す' : '装備する';
          act.onclick = () => toggleEquipMedal(m.id);
        } else {
          act.className = 'btn secondary'; act.disabled = true; act.textContent = '未入手';
        }
        foot.append(st, act);
      }

      card.append(head, eff, desc, src, foot);
      return card;
    }

    function renderAccCard(a, isShopCard) {
      const rm = config.rarityMeta[a.rarity] || { label: a.rarity, color: '#fff' };
      const owned = save.ownedAccessories.includes(a.id);
      const equipped = save.equippedAccessory === a.id;
      const card = document.createElement('div');
      card.className = 'shop-card' + (equipped ? ' equipped' : owned ? ' owned' : '');
      card.style.setProperty('--rc', rm.color);

      const head = document.createElement('div'); head.className = 'shop-card-head';
      const icon = document.createElement('div'); icon.className = 'medal-icon-badge shape-circle'; icon.style.background = '#20182d'; icon.textContent = a.icon || '🎭';
      const title = document.createElement('div'); title.className = 'shop-card-title';
      const b = document.createElement('b'); b.textContent = a.name;
      const rTag = document.createElement('span'); rTag.className = 'rarity-tag'; rTag.textContent = rm.label; rTag.style.color = rm.color; rTag.style.borderColor = rm.color;
      title.append(b, rTag);
      if (owned) {
        const oTag = document.createElement('span'); oTag.className = 'owned-tag'; oTag.textContent = equipped ? '装着中' : '所持済み';
        title.appendChild(oTag);
      }
      head.append(icon, title);

      const slot = document.createElement('div'); slot.className = 'shop-effect-pill';
      slot.style.cssText = 'background:rgba(69,200,255,0.12);border-color:rgba(69,200,255,0.4);color:#8fe3ff;';
      slot.textContent = `見た目専用 / 位置: ${SLOT_LABELS[a.slot] || a.slot}`;
      const desc = document.createElement('div'); desc.className = 'shop-desc'; desc.textContent = a.description;

      const foot = document.createElement('div'); foot.className = 'shop-card-foot';
      const prevBtn = document.createElement('button'); prevBtn.className = 'btn secondary'; prevBtn.textContent = '👁 試着';
      prevBtn.onclick = () => { previewAccId = a.id; renderShop(); };

      if (isShopCard) {
        const price = document.createElement('span'); price.className = 'shop-price'; price.textContent = `🪙 ${a.price}`;
        const act = document.createElement('button');
        if (owned) {
          act.className = equipped ? 'btn secondary' : 'btn green';
          act.textContent = equipped ? '外す' : '装着する';
          act.onclick = () => toggleEquipAccessory(a.id);
        } else {
          act.className = 'btn amber-btn';
          act.textContent = '購入';
          act.disabled = save.coins < a.price;
          act.onclick = () => askConfirmBuy('acc', a.id);
        }
        foot.append(price, prevBtn, act);
      } else {
        const act = document.createElement('button');
        act.className = equipped ? 'btn secondary' : 'btn green';
        act.textContent = equipped ? '装着解除' : '装着する';
        act.onclick = () => toggleEquipAccessory(a.id);
        foot.append(prevBtn, act);
      }

      card.append(head, slot, desc, foot);
      return card;
    }

    function updateTimerDisplay() {
      if (!ready || GameState.mode !== 'SHOP') return;
      const now = Date.now();
      const lbl = $('shop-timer-label'), note = $('shop-timer-note');
      if (!lbl || !note) return;
      lbl.dataset.coins = `🪙 ${save.coins}`;
      if (currentTab === 'medals') {
        lbl.textContent = `⏳ メダル更新まであと: ${formatCountdown((save.shopRotation.nextMedalRefreshAt || now) - now)}`;
        note.textContent = '毎時0分に5種類が更新されます（全50種から抽選）';
      } else if (currentTab === 'accs') {
        lbl.textContent = `⏳ アクセサリー更新まであと: ${formatCountdown((save.shopRotation.nextAccRefreshAt || now) - now)}`;
        note.textContent = '毎日 午前2:00 に3種類が更新されます（全30種から抽選）';
      } else if (currentTab === 'inv') {
        lbl.textContent = `🎖 メダル装備: ${save.equippedMedals.length} / ${config.maxEquipMedals}  |  🎭 装飾: ${save.equippedAccessory ? accMap.get(save.equippedAccessory).name : 'なし'}`;
        note.textContent = 'オンライン対戦ではバランス維持のため能力上限が自動適用されます';
      } else {
        lbl.textContent = `🧾 購入履歴（直近 ${save.purchaseHistory.length} 件）`;
        note.textContent = '購入・装備データは自動保存されます';
      }
    }

    function renderShop() {
      updateBadges();
      const errBox = $('shop-error-box'), mainUi = $('shop-main-ui');
      if (loadError || !ready) {
        mainUi.classList.add('hidden');
        errBox.classList.remove('hidden');
        errBox.innerHTML = `<b>⚠ 外部アイテムデータの読み込みエラー</b><br>
          <span>${loadError || 'データ未読み込みです。'}</span><br><br>
          <b>確認事項:</b><br>
          • <code>items/medals.json</code>, <code>items/accessories.json</code>, <code>items/stage_rewards.json</code>, <code>items/shop_config.json</code> が同じフォルダ階層に存在するか確認してください。<br>
          • HTMLファイルを直接（<code>file://</code>）開くと読み込めないため、<code>python3 -m http.server 8000</code> 等のローカルサーバーから開いてください。`;
        return;
      }
      errBox.classList.add('hidden');
      mainUi.classList.remove('hidden');

      for (const [id, tab] of [['shop-tab-medals', 'medals'], ['shop-tab-accs', 'accs'], ['shop-tab-inv', 'inv'], ['shop-tab-hist', 'hist']]) {
        $(id).classList.toggle('active-opt', currentTab === tab);
      }
      updateTimerDisplay();

      const body = $('shop-body');
      body.textContent = '';

      if (currentTab === 'medals') {
        const grid = document.createElement('div'); grid.className = 'shop-grid';
        for (const id of save.shopRotation.medalIds) {
          const m = medalMap.get(id);
          if (m) grid.appendChild(renderMedalCard(m, true));
        }
        body.appendChild(grid);
      } else if (currentTab === 'accs') {
        const shownAcc = accMap.get(previewAccId || save.equippedAccessory || save.shopRotation.accIds[0]);
        const prevWrap = document.createElement('div'); prevWrap.className = 'acc-preview-wrap';
        const cv = document.createElement('canvas'); cv.id = 'shop-acc-preview'; cv.width = 140; cv.height = 96;
        const pInfo = document.createElement('div'); pInfo.style.fontSize = '12px';
        pInfo.innerHTML = `<b style="color:#fff;">試着プレビュー: ${shownAcc ? shownAcc.name : 'なし'}</b>
          <div style="color:var(--text-dim);margin-top:3px;">${shownAcc ? shownAcc.description : ''}</div>
          <div style="color:#8fe3ff;font-size:11px;margin-top:2px;">※ アクセサリーは見た目専用（能力変化なし）</div>`;
        prevWrap.append(cv, pInfo);
        body.appendChild(prevWrap);

        const grid = document.createElement('div'); grid.className = 'shop-grid';
        for (const id of save.shopRotation.accIds) {
          const a = accMap.get(id);
          if (a) grid.appendChild(renderAccCard(a, true));
        }
        body.appendChild(grid);
      } else if (currentTab === 'inv') {
        // 装備スロット3枠＋合計ステータス
        const slotLbl = document.createElement('div'); slotLbl.className = 'section-lbl'; slotLbl.textContent = `装備中メダルスロット（最大 ${config.maxEquipMedals} 枠）`;
        const slotsRow = document.createElement('div'); slotsRow.className = 'equip-slots-row';
        for (let i = 0; i < config.maxEquipMedals; i++) {
          const id = save.equippedMedals[i];
          const m = id ? medalMap.get(id) : null;
          const sl = document.createElement('div'); sl.className = 'equip-slot' + (m ? ' filled' : '');
          if (m) {
            const info = document.createElement('div');
            info.innerHTML = `<b style="color:#fff;">${m.icon.glyph} ${m.name}</b><div style="color:var(--toxic);font-size:10px;">${formatEffect(m)}</div>`;
            const rem = document.createElement('button'); rem.className = 'btn secondary'; rem.style.cssText = 'padding:4px 7px;font-size:10px;'; rem.textContent = '外す';
            rem.onclick = () => toggleEquipMedal(m.id);
            sl.append(info, rem);
          } else {
            sl.innerHTML = `<span style="color:var(--text-dim);">スロット ${i + 1}（空き）</span>`;
          }
          slotsRow.appendChild(sl);
        }
        const modParts = bonusParts();
        const sumBox = document.createElement('div'); sumBox.className = 'shop-summary-box';
        sumBox.innerHTML = `<b style="color:var(--amber);">現在の合計ボーナス:</b> ${modParts.length ? modParts.join(' ／ ') : 'なし（メダルを装備すると発動します）'}`;
        body.append(slotLbl, slotsRow, sumBox);

        // フィルタ
        const fRow = document.createElement('div'); fRow.className = 'filter-row';
        for (const [fk, fl] of [['all', '所持メダル'], ['stage', `ステージ報酬進捗 (${stageRewards.length})`], ['acc', `所持アクセサリー (${save.ownedAccessories.length}/30)`]]) {
          const b = document.createElement('button'); b.className = 'btn secondary chip' + (invFilter === fk ? ' active-opt' : ''); b.textContent = fl;
          b.onclick = () => { invFilter = fk; renderShop(); };
          fRow.appendChild(b);
        }
        body.appendChild(fRow);

        if (invFilter === 'all') {
          const grid = document.createElement('div'); grid.className = 'shop-grid';
          if (!save.ownedMedals.length) {
            body.appendChild(document.createTextNode('まだメダルを持っていません。ショップで購入するか、ステージをクリアして獲得しよう！'));
          } else {
            for (const id of save.ownedMedals) {
              const m = medalMap.get(id);
              if (m) grid.appendChild(renderMedalCard(m, false));
            }
            body.appendChild(grid);
          }
        } else if (invFilter === 'stage') {
          const grid = document.createElement('div'); grid.className = 'shop-grid';
          for (const sr of stageRewards) {
            const m = medalMap.get(sr.medalId);
            if (m) grid.appendChild(renderMedalCard(m, false));
          }
          body.appendChild(grid);
        } else {
          const shownAcc = accMap.get(previewAccId || save.equippedAccessory);
          const prevWrap = document.createElement('div'); prevWrap.className = 'acc-preview-wrap';
          const cv = document.createElement('canvas'); cv.id = 'shop-acc-preview'; cv.width = 140; cv.height = 96;
          const pInfo = document.createElement('div'); pInfo.style.fontSize = '12px';
          pInfo.innerHTML = `<b style="color:#fff;">装着中/試着: ${shownAcc ? shownAcc.name : 'なし'}</b>
            <div style="margin-top:6px;"></div>`;
          if (save.equippedAccessory) {
            const un = document.createElement('button'); un.className = 'btn secondary'; un.style.cssText = 'padding:5px 9px;font-size:11px;'; un.textContent = '装着解除する';
            un.onclick = () => toggleEquipAccessory(save.equippedAccessory);
            pInfo.appendChild(un);
          }
          prevWrap.append(cv, pInfo);
          body.appendChild(prevWrap);

          if (!save.ownedAccessories.length) {
            const p = document.createElement('div'); p.style.cssText = 'font-size:12px;color:var(--text-dim);padding:8px 0;';
            p.textContent = 'まだアクセサリーを持っていません。アクセサリーショップで購入できます。';
            body.appendChild(p);
          } else {
            const grid = document.createElement('div'); grid.className = 'shop-grid';
            for (const id of save.ownedAccessories) {
              const a = accMap.get(id);
              if (a) grid.appendChild(renderAccCard(a, false));
            }
            body.appendChild(grid);
          }
        }
      } else {
        if (!save.purchaseHistory.length) {
          const p = document.createElement('div'); p.style.cssText = 'font-size:12.5px;color:var(--text-dim);padding:10px;';
          p.textContent = 'まだ購入履歴はありません。';
          body.appendChild(p);
        } else {
          for (const h of save.purchaseHistory) {
            const row = document.createElement('div'); row.className = 'history-row';
            const dtStr = new Date(h.at).toLocaleString();
            row.innerHTML = `<span><b>${h.name}</b> <small style="color:var(--text-dim);">(${h.kind === 'medal' ? 'メダル' : 'アクセサリー'})</small></span>
              <span style="color:#ffe066;font-weight:800;">-🪙 ${h.price} <small style="color:var(--text-dim);font-weight:400;">${dtStr}</small></span>`;
            body.appendChild(row);
          }
        }
      }
    }

    function bonusParts() {
      const mods = computeStatMods(save.equippedMedals, true);
      const modParts = [];
      if (mods.max_hp) modParts.push(`最大HP +${Math.round(mods.max_hp)}`);
      if (mods.hp_regen) modParts.push(`自動回復 +${mods.hp_regen.toFixed(1)}/s`);
      if (mods.arm_reach) modParts.push(`腕リーチ +${Math.round(mods.arm_reach * 100)}%`);
      if (mods.arm_power) modParts.push(`腕の力 +${Math.round(mods.arm_power * 100)}%`);
      if (mods.grip_stability) modParts.push(`つかみ安定 +${Math.round(mods.grip_stability * 100)}%`);
      if (mods.stamina_recovery) modParts.push(`回復速度 +${Math.round(mods.stamina_recovery * 100)}%`);
      if (mods.fall_resist) modParts.push(`衝撃軽減 +${Math.round(mods.fall_resist * 100)}%`);
      if (mods.jump_boost) modParts.push(`跳躍力 +${Math.round(mods.jump_boost * 100)}%`);
      if (mods.move_speed) modParts.push(`移動性能 +${Math.round(mods.move_speed * 100)}%`);
      if (mods.escape_resist) modParts.push(`拘束脱出 +${Math.round(mods.escape_resist * 100)}%`);
      return modParts;
    }

    // カスタム画面のメダル装備（所持・装備の状態はショップと共通）
    function renderLoadout(clearMessage) {
      const box = $('custom-medals'), badges = $('custom-badges');
      if (!box || !badges) return;
      if (clearMessage) loadoutMsg = { text: '', kind: '' };
      box.textContent = ''; badges.textContent = '';
      const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
      if (loadError || !ready) { box.appendChild(el('div', 'loadout-empty', loadError ? 'メダルのデータを読み込めませんでした。ショップの「データ再読込」を押してください。' : 'メダルのデータを読み込み中です。')); return; }
      const max = config.maxEquipMedals || 3;
      const slots = el('div', 'loadout-slots');
      for (let i = 0; i < max; i++) {
        const md = medalMap.get(save.equippedMedals[i]);
        const badge = el('button', 'badge-slot' + (md ? ' filled' : ''));
        badge.type = 'button'; badge.setAttribute('aria-label', md ? md.name : 'メダル枠（空き）');
        badge.appendChild(md ? makeMedalIcon(md) : el('span', 'badge-empty', '+'));
        badges.appendChild(badge);
        const slot = el('button', 'loadout-slot' + (md ? ' filled' : ''));
        slot.type = 'button'; slot.disabled = !md;
        if (md) {
          slot.style.setProperty('--rc', rarityColor(md));
          slot.append(makeMedalIcon(md), el('b', '', md.name), el('small', '', formatEffect(md)), el('i', '', '外す'));
          slot.onclick = () => toggleEquipMedal(md.id);
        } else slot.append(el('span', 'badge-empty', '+'), el('small', '', '空き枠'));
        slots.appendChild(slot);
      }
      const parts = bonusParts();
      const sum = el('div', 'loadout-bonus');
      sum.appendChild(el('b', '', '合計ボーナス'));
      if (parts.length) for (const part of parts) sum.appendChild(el('span', '', part));
      else sum.appendChild(el('em', '', 'メダルを装備すると効果が出ます'));
      const msg = el('div', 'loadout-msg' + (loadoutMsg.kind === 'err' ? ' err' : ''), loadoutMsg.text);
      box.append(slots, sum, msg, el('div', 'loadout-note', '逃げる役・鬼役の両方に効きます。タップで装備／解除（最大3個）。'));
      const list = el('div', 'loadout-list');
      const owned = save.ownedMedals.map(id => medalMap.get(id)).filter(Boolean);
      for (const md of owned) {
        const on = save.equippedMedals.includes(md.id);
        const row = el('button', 'loadout-item' + (on ? ' on' : ''));
        row.type = 'button'; row.dataset.medal = md.id; row.setAttribute('aria-pressed', on);
        row.style.setProperty('--rc', rarityColor(md));
        const txt = el('span', 'loadout-text'); txt.append(el('b', '', md.name), el('small', '', formatEffect(md)));
        row.append(makeMedalIcon(md), txt, el('i', '', on ? '装備中' : '装備する'));
        row.onclick = () => toggleEquipMedal(md.id);
        list.appendChild(row);
      }
      if (!owned.length) list.appendChild(el('div', 'loadout-empty', 'まだメダルを持っていません。ショップで購入するか、ステージをクリアして獲得しよう！'));
      box.appendChild(list);
    }
    const rarityColor = md => (config.rarityMeta[md.rarity] || {}).color || '#fff';

    function drawPreview() {
      const cv = $('shop-acc-preview');
      if (!cv) return;
      const c = cv.getContext('2d'), t = GameState.time;
      c.clearRect(0, 0, cv.width, cv.height);
      c.save();
      c.translate(cv.width / 2, cv.height * 0.62);
      c.scale(1.18, 1.18);
      const b = previewRunner;
      const previewId = previewAccId || save.equippedAccessory || (save.shopRotation.accIds && save.shopRotation.accIds[0]) || null;
      b.skin = Object.assign({}, Profile.skins.runner, { shopAcc: previewId });
      b.x = 0; b.y = 8; b.facing = 1; b.grounded = true;
      Object.assign(b.arms.left, { hx: -42, hy: 14 + Math.sin(t * 3) * 4 });
      Object.assign(b.arms.right, { hx: 42, hy: -18 + Math.cos(t * 3) * 4 });
      b.solveArms();
      b.draw(c);
      c.restore();
    }

    function open(fromMode) {
      returnMode = fromMode || GameState.mode;
      setFeedback('', '');
      if (ready) refreshLineupsIfNeeded(true);
      renderShop();
      setOverlayState('SHOP');
    }

    // UI イベント登録
    on('btn-shop', () => open('TITLE'));
    on('btn-lobby-shop', () => open('LOBBY'));
    on('btn-pause-shop', () => open('PAUSED'));
    on('btn-shop-back', () => setOverlayState(returnMode));
    on('btn-shop-reload', () => { setFeedback('再読み込み中...', ''); initData(); });
    on('btn-confirm-cancel', () => { pendingConfirm = null; $('shop-confirm-modal').classList.add('hidden'); });
    on('btn-confirm-buy', executeBuy);
    for (const [id, tab] of [['shop-tab-medals', 'medals'], ['shop-tab-accs', 'accs'], ['shop-tab-inv', 'inv'], ['shop-tab-hist', 'hist']]) {
      on(id, () => { currentTab = tab; previewAccId = null; setFeedback('', ''); renderShop(); });
    }

    setInterval(() => {
      if (ready) {
        refreshLineupsIfNeeded(false);
        updateTimerDisplay();
      }
    }, 1000);

    initData();

    return {
      get ready() { return ready; },
      getEquippedMedals: () => ready ? sanitizeMedalList(save.equippedMedals) : [],
      getEquippedAccessory: () => (ready && save.equippedAccessory && accMap.has(save.equippedAccessory)) ? save.equippedAccessory : null,
      getAccessory: id => accMap.get(id) || null,
      sanitizeMedalList,
      computeStatMods,
      grantSoloRoundReward,
      computeOnlineRoundRewards,
      applyAuthorizedRoundReward,
      renderRoundRewardBox,
      updateBadges,
      drawPreview,
      renderLoadout,
      open
    };
  })();
  window.ShopSystem = ShopSystem;

  window.__grip = { Bgm, Feat, World, Net, GameState, Settings, GuestSync, AI_DIFFS, KINDS, APP_VERSION, ShopSystem };
  window.GripCore = {
    Ext, RunnerArt, Net, GameState, World, Profile, MqttLite, SIGNAL_BROKERS, MAX_PLAYERS, store, cleanName, cleanSkin,
    setOverlayState, setNetStatus, showToast, lobbyNote, renderLobby, myId: () => myId,
    screenPos(id) {
      if (!World.level || (GameState.mode !== 'PLAYING' && GameState.mode !== 'PAUSED')) return null;
      const a = World.actors.find(q => q.id === id); if (!a || a.status === 'escaped') return null;
      const k = canvas.clientWidth / VIEW_W, j = canvas.clientHeight / VIEW_H;
      const x = ((a.body.x + (a.visOffX || 0) - Camera.x - VIEW_W / 2) * Camera.zoom + VIEW_W / 2) * k;
      const y = ((a.body.y + (a.visOffY || 0) - (a.role === 'hunter' ? HunterArt.height(a.body) + 4 : 52) - Camera.y - VIEW_H / 2) * Camera.zoom + VIEW_H / 2) * j;
      return x < 0 || x > canvas.clientWidth || y < 0 || y > canvas.clientHeight ? null : { x, y };
    }
  };

  Gunman.install({
    audio, particles,
    focus: () => { const f = focusActor(); return f && f.body; },
    frenzy: () => Frenzy.on(),
    now: () => GameState.time,
    runnersAlive: () => runnersOf().filter(a => a.status === 'alive'),
    bodyOf: id => { const a = World.actors.find(q => q.id === id) || huntersOf()[0]; return a && a.body; },
    solid: (x, y) => !!World.level && World.level.rects.some(q => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h),
    shake: v => addCameraShake(v),
    hurt(ownerId, r, dmg, kx, ky, k) { const a = World.actors.find(q => q.id === ownerId) || huntersOf()[0]; if (a) a.body.damage(r, dmg, kx, ky, fxFor(a), k); },
    emitAs(id, ev, target) { const a = World.actors.find(q => q.id === id) || huntersOf()[0]; if (a) emit(a, ev, target); }
  });
  // BGM: 対戦中は鬼の曲、それ以外は今いる画面の曲
  Bgm.install({ audio: () => audio, initAudio: () => audio.init(), volume: () => Settings.bgmVolume });
  let bgmScene = 'title';
  const bgmKey = () => {
    const mode = GameState.mode;
    if (mode === 'PLAYING' || mode === 'PAUSED' || mode === 'CAUGHT' || mode === 'CLEAR') bgmScene = 'game';
    else if (mode === 'TITLE' || mode === 'STAGES' || mode === 'NOTICE') bgmScene = 'title';
    else if (mode === 'ONLINE' || mode === 'LOBBY') bgmScene = 'lobby';
    else if (mode === 'SHOP') return 'shop';
    // 設定・操作説明・鬼の選択などは、開く前の画面の曲を続ける
    if (bgmScene !== 'game') return bgmScene;
    const boss = World.level && huntersOf()[0];
    return boss ? boss.body.type.id : 'title';
  };
  setInterval(() => Bgm.update(bgmKey()), 100);
  EnemySystem.install({
    audio, particles, lowFx: () => lowFx,
    focus: () => { const f = focusActor(); return f && f.body; },
    frenzy: () => Frenzy.on(),
    runnersAlive: () => runnersOf().filter(a => a.status === 'alive'),
    hasLineOfSight: (x1, y1, x2, y2) => hasLineOfSight(x1, y1, x2, y2, World.level.rects),
    lineOfSight: hasLineOfSight,
    now: () => GameState.time,
    ownerOf: body => { const a = World.actors.find(q => q.body === body); return a && a.id; },
    hurt(ownerId, r, dmg, kx, ky, k) { const a = World.actors.find(q => q.id === ownerId) || huntersOf()[0]; if (a) a.body.damage(r, dmg, kx, ky, fxFor(a), k); },
    emitAs(id, ev, target) { const a = World.actors.find(q => q.id === id) || huntersOf()[0]; if (a) emit(a, ev, target); }
  });
  buildStageButtons();
  updatePickHunterLabel();
  renderControlsHunters();
  ShopSystem.updateBadges();
  setOverlayState(store.get('grip_notice_ack') ? 'TITLE' : 'NOTICE');

  if (location.hash) {
    const hash = location.hash;
    history.replaceState(null, '', location.pathname + location.search);
    if (hash.startsWith('#room=')) {
      const code = hash.slice(6).replace(/\D/g, '').slice(0, 6);
      if (code) { setOverlayState('ONLINE'); inputRoomCode.value = code; Net.joinRoom(code); }
    } else if (hash.startsWith('#offer=')) {
      setOverlayState('ONLINE'); sdpRemote.value = decodeURIComponent(hash.slice(7)); pasteAndJoin(sdpRemote.value);
    } else if (hash.startsWith('#friend=')) {
      const params = new URLSearchParams(hash.slice(1));
      setTimeout(() => ext('openInvite', params.get('friend'), params.get('name')), 50);
    }
  }
  requestAnimationFrame(frame);

})();
