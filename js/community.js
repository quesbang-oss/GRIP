// Community features (stamps, easy friends + recent players, friend-only rooms).
(() => {
  'use strict';
  const G = window.GripCore;
  if (!G) return;
  const { Ext, Net, GameState, World, Profile, store, cleanName } = G;
  const $ = id => document.getElementById(id);
  const on = (id, type, fn) => { const el = $(id); if (el) el.addEventListener(type, fn); };
  const noTr = e => { e.dataset.noi18n = ''; return e; };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const wrapper = $('game-wrapper');
  const isOnline = () => GameState.netMode === 'host' || GameState.netMode === 'guest';
  const safe = (label, fn) => { try { fn(); } catch (e) { console.warn(label, e); } };
  async function copyText(text, input) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
    if (input) { input.focus(); input.select(); try { return document.execCommand('copy'); } catch (_) {} }
    return false;
  }

  safe('stamps', () => {
    const STAMPS = [
      ['NICE!', 'happy', 'grin', 'thumb', 'spark', 'bounce'], ['GG!', 'closed', 'smile', 'clap', 'sweat', ''],
      ['LOL', 'closed', 'laugh', 'belly', 'tears', 'shake'], ['HELP!', 'wide', 'open', 'upboth', 'bang', 'shake'],
      ['RUN!', 'wide', 'open', 'run', 'speed', 'run'], ['HIDE!', 'side', 'flat', 'hide', 'box', ''],
      ['WATCH OUT!', 'wide', 'flat', 'point', 'warn', 'bounce'], ['NOOO!', 'x', 'scream', 'cheeks', 'gloom', 'shake'],
      ['YES!', 'happy', 'laugh', 'upboth', 'spark', 'bounce'], ['WHAT!?', 'uneven', 'o', 'shrug', 'question', ''],
      ['SORRY', 'sad', 'frown', 'pray', 'sweat', ''], ['THANKS!', 'happy', 'smile', 'pray', 'heart', 'bounce'],
      ['BRUH', 'half', 'flat', 'down', 'dots', ''], ['PANIC!', 'spiral', 'wavy', 'flail', 'sweat', 'shake'],
      ['COME HERE!', 'happy', 'open', 'beckon', 'arrow', 'bounce'], ['WAIT!', 'wide', 'o', 'stop', 'bang', ''],
      ['GOOD LUCK!', 'happy', 'grin', 'fist', 'flag', 'bounce'], ['BOO!', 'angry', 'scream', 'claws', 'dark', 'shake'],
      ["I'M WATCHING", 'glow', 'none', 'peek', 'night', ''], ['GG EZ?', 'half', 'tongue', 'shrug', 'note', 'bounce']
    ];
    const TAU = Math.PI * 2;
    function drawStamp(cv, i, skin) {
      const c = cv.getContext('2d'), [, , mouth, pose, extra] = STAMPS[i];
      const arm = skin.arm;
      c.clearRect(0, 0, 96, 96); c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
      const line = (pts, w, col) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let n = 2; n < pts.length; n += 2) c.lineTo(pts[n], pts[n + 1]); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
      const dot = (x, y, r, col) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = col; c.fill(); };
      const txt = (t, x, y, size, col) => { c.font = `900 ${size}px Impact, sans-serif`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = '#000'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
      if (extra === 'night' || extra === 'dark') { c.fillStyle = extra === 'night' ? '#120a18' : '#3a0b18'; c.beginPath(); c.arc(48, 48, 46, 0, TAU); c.fill(); }
      if (extra === 'speed') for (const y of [32, 50, 68]) line([2, y, 18, y], 3, '#7b6d8c');
      const feet = pose === 'run' ? [[34, 86], [66, 80]] : [[38, 86], [58, 86]];
      for (const [x, y] of feet) { c.beginPath(); c.ellipse(x, y, 8, 5.5, 0, 0, TAU); c.fillStyle = '#14101b'; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 3; c.stroke(); }
      const M = [
        { w: 12, h: 10, curve: 4 }, { w: 11, h: 6, curve: 4 }, { w: 14, h: 15, curve: 3 }, { w: 9, h: 14, curve: -1 },
        { w: 11, h: 13, curve: 0, tilt: 0.4 }, { w: 9, h: 3, curve: 0 }, { w: 12, h: 5, curve: 0, zig: 1 }, { w: 10, h: 18, curve: -4, wave: 1.5 },
        { w: 14, h: 13, curve: 5, cat: 1 }, { w: 6, h: 9, curve: 0, tilt: 1 }, { w: 10, h: 4, curve: -5 }, { w: 9, h: 5, curve: 2, cat: 1 },
        { w: 11, h: 3, curve: -1, tilt: -0.8 }, { w: 13, h: 8, curve: -2, wave: 3 }, { w: 11, h: 10, curve: 2, tilt: -0.5 }, { w: 7, h: 11, curve: 0 },
        { w: 14, h: 9, curve: 5 }, { w: 14, h: 16, curve: -2, zig: 1 }, { w: 15, h: 7, curve: 6, glow: '#ff1f38' }, { w: 12, h: 7, curve: 2, tilt: 1.2 }
      ][i];
      c.save(); c.translate(48, 50); c.scale(1.65, 1.65);
      G.RunnerArt.body(c, skin, 0, false);
      G.RunnerArt.mouth(c, 0, -1 - Math.max(0, M.h - 10) * 0.35, M, skin.teeth, skin.eye, 0);
      if (mouth === 'tongue') { c.beginPath(); c.ellipse(6, 7, 3.6, 4.8, -0.3, 0, TAU); c.fillStyle = skin.eye; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 1.4; c.stroke(); }
      c.restore();
      const A = (pts) => { line(pts, 10, '#000'); line(pts, 5.5, arm); dot(pts[pts.length - 2], pts[pts.length - 1], 5.5, '#000'); dot(pts[pts.length - 2], pts[pts.length - 1], 3.5, '#d6c8dc'); };
      const poses = {
        thumb: () => { A([34, 70, 20, 80]); A([62, 70, 78, 66, 82, 56]); line([82, 56, 82, 45], 7, '#000'); line([82, 56, 82, 46], 3.5, '#d6c8dc'); },
        clap: () => { A([33, 70, 34, 84, 45, 74]); A([63, 70, 62, 84, 51, 74]); },
        belly: () => { A([33, 68, 24, 80, 42, 78]); A([63, 68, 72, 80, 54, 78]); },
        upboth: () => { A([32, 68, 12, 52, 12, 30]); A([64, 68, 84, 52, 84, 30]); },
        run: () => { A([34, 68, 18, 66, 16, 52]); A([62, 70, 78, 80, 88, 70]); },
        hide: () => { A([34, 70, 24, 60, 30, 60]); A([62, 70, 72, 60, 66, 60]); },
        point: () => { A([34, 70, 24, 82]); A([62, 68, 76, 58, 90, 44]); },
        cheeks: () => { A([33, 70, 12, 66, 22, 46]); A([63, 70, 84, 66, 74, 46]); },
        shrug: () => { A([33, 68, 18, 74, 10, 58]); A([63, 68, 78, 74, 86, 58]); },
        pray: () => { A([34, 70, 30, 84, 46, 66]); A([62, 70, 66, 84, 50, 66]); },
        down: () => { A([34, 68, 24, 80, 24, 90]); A([62, 68, 72, 80, 72, 90]); },
        flail: () => { A([32, 68, 12, 56, 8, 70]); A([64, 68, 82, 60, 78, 30]); },
        beckon: () => { A([34, 70, 22, 80]); A([62, 68, 80, 62, 84, 44]); },
        stop: () => { A([34, 70, 24, 82]); A([62, 68, 76, 70, 76, 56]); dot(76, 54, 11, '#000'); dot(76, 54, 8, '#d6c8dc'); },
        fist: () => { A([34, 70, 22, 80]); A([62, 68, 80, 58, 80, 38]); },
        claws: () => { A([32, 68, 12, 60, 10, 38]); A([64, 68, 84, 60, 86, 38]); for (const x of [10, 86]) for (const d of [-7, 0, 7]) line([x, 36, x + d, 24], 3, '#fff'); },
        peek: () => { A([34, 72, 20, 62, 24, 56]); A([62, 72, 76, 62, 72, 56]); }
      };
      poses[pose]();
      if (extra === 'spark') { txt('✦', 14, 20, 20, '#f5b942'); txt('✦', 84, 16, 15, '#f5b942'); }
      else if (extra === 'sweat') { dot(76, 26, 5, '#45c8ff'); line([76, 26, 73, 17], 3, '#45c8ff'); }
      else if (extra === 'tears') { dot(22, 42, 5, '#45c8ff'); dot(74, 42, 5, '#45c8ff'); }
      else if (extra === 'bang') txt('!', 84, 24, 28, '#ff2a40');
      else if (extra === 'question') txt('?!', 80, 22, 22, '#f5b942');
      else if (extra === 'box') { c.fillStyle = '#7a5436'; c.strokeStyle = '#000'; c.lineWidth = 3; c.fillRect(14, 60, 68, 34); c.strokeRect(14, 60, 68, 34); line([14, 60, 82, 94], 3, '#4a321f'); }
      else if (extra === 'warn') { c.beginPath(); c.moveTo(15, 6); c.lineTo(28, 28); c.lineTo(2, 28); c.closePath(); c.fillStyle = '#f5b942'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#000'; c.stroke(); txt('!', 15, 26, 15, '#1a1020'); }
      else if (extra === 'gloom') for (const x of [30, 40, 50]) line([x, 4, x, 16], 2.5, '#5a4a8a');
      else if (extra === 'heart') txt('♥', 82, 24, 26, '#ff5c8a');
      else if (extra === 'dots') txt('...', 79, 18, 22, '#8c7f99');
      else if (extra === 'arrow') { line([6, 24, 28, 24], 5, '#4ee47a'); line([16, 14, 6, 24, 16, 34], 5, '#4ee47a'); }
      else if (extra === 'flag') { line([14, 8, 14, 44], 3, '#000'); c.fillStyle = '#4ee47a'; c.fillRect(15, 8, 22, 15); }
      else if (extra === 'note') txt('♪', 82, 24, 24, '#d838ff');
      c.restore();
    }

    const layer = el('div'); layer.id = 'stamp-layer';
    const panel = el('div', 'hidden'); panel.id = 'stamp-panel';
    const fab = el('button', 'hud-btn hidden', '😀 スタンプ'); fab.id = 'stamp-fab';
    const hudBtn = el('button', 'hud-btn hidden', '😀'); hudBtn.id = 'btn-hud-stamp'; hudBtn.setAttribute('aria-label', 'stamps');
    wrapper.append(layer, panel, fab);
    const actions = document.querySelector('#hud .hud-actions'); if (actions) actions.appendChild(hudBtn);

    const counts = {};
    const savedCounts = store.get('grip_stamp_use');
    for (let i = 0; i < STAMPS.length; i++) counts[i] = savedCounts && Number.isFinite(savedCounts[i]) && savedCounts[i] > 0 ? savedCounts[i] : 0;
    const favourites = () => STAMPS.map((_, i) => i).sort((a, b) => counts[b] - counts[a] || a - b).slice(0, 4);

    const inRoom = () => isOnline() && !!Net.lobby && ['PLAYING', 'PAUSED', 'LOBBY', 'CAUGHT', 'CLEAR'].includes(GameState.mode);
    const COOL = 1500, WINDOW = 10000, BURST = 5;
    const allow = (times, now) => {
      while (times.length && now - times[0] > WINDOW) times.shift();
      if (times.length >= BURST || (times.length && now - times[times.length - 1] < COOL)) return false;
      times.push(now); return true;
    };
    const mine = [], byPlayer = new Map();

    function send(i) {
      if (!inRoom()) return;
      if (!allow(mine, performance.now())) { G.showToast('スタンプの連続送信はできません。少し待ってね', 1.6); return; }
      counts[i]++; store.set('grip_stamp_use', counts);
      if (GameState.netMode === 'host') relay(G.myId(), i);
      else if (Net.host) Net.host.rel({ t: 'stamp', i });
      close();
    }
    const valid = i => Number.isInteger(i) && i >= 0 && i < STAMPS.length;
    function relay(id, i) { if (!valid(i)) return; Net.broadcast({ t: 'stamp', id, i }); show(id, i); }
    Ext.stampFrom = (id, i) => {
      if (!valid(i)) return;
      if (!byPlayer.has(id)) byPlayer.set(id, []);
      const times = byPlayer.get(id), now = performance.now();
      while (times.length && now - times[0] > WINDOW) times.shift();
      if (times.length >= BURST + 1 || (times.length && now - times[times.length - 1] < COOL - 500)) return;
      times.push(now); relay(id, i);
    };

    const live = new Map();
    let raf = 0;
    function remove(id) { const b = live.get(id); if (!b) return; clearTimeout(b.timer); b.node.remove(); live.delete(id); }
    function show(id, i) {
      const p = Net.lobby && Net.lobby.players.find(q => q.id === id);
      if (!p || !valid(i)) return;
      remove(id);
      while (live.size >= G.MAX_PLAYERS) remove(live.keys().next().value);
      const a = World.actors.find(q => q.id === id), role = a ? a.role : p.role;
      const node = el('div', 'stamp-bubble'), card = el('div', 'stamp-card' + (STAMPS[i][5] ? ' anim-' + STAMPS[i][5] : ''));
      const cv = el('canvas'); cv.width = cv.height = 96;
      drawStamp(cv, i, G.cleanSkin(role === 'hunter' ? 'hunter' : 'runner', p.skins && p.skins[role === 'hunter' ? 'hunter' : 'runner']));
      const who = el('small', '', cleanName(p.name)); who.dataset.noi18n = ''; card.append(cv, el('b', '', STAMPS[i][0]), who);
      node.appendChild(card); layer.appendChild(node);
      live.set(id, { node, timer: setTimeout(() => remove(id), 3000) });
      place(); if (!raf) raf = requestAnimationFrame(follow);
    }
    Ext.stampShow = show;
    function place() {
      const W = layer.clientWidth, H = layer.clientHeight, taken = [];
      let column = 0;
      for (const [id, b] of live) {
        const w = b.node.offsetWidth, h = b.node.offsetHeight, pos = G.screenPos(id);
        let x, y;
        if (pos) { x = pos.x - w / 2; y = pos.y - h - 4; }
        else { const rows = Math.max(1, Math.floor((H - 130) / (h + 6))); x = 8 + Math.floor(column / rows) * (w + 6); y = 110 + (column % rows) * (h + 6); column++; }
        x = Math.max(4, Math.min(W - w - 4, x)); y = Math.max(4, Math.min(H - h - 4, y));
        const free = (px, py) => px >= 4 && px <= W - w - 4 && py >= 4 && py <= H - h - 4 && !taken.some(t => Math.abs(t.x - px) < w + 2 && Math.abs(t.y - py) < h + 2);
        if (!free(x, y)) {
          search: for (const dy of [0, -1, 1, -2, 2]) for (const dx of [1, -1, 2, -2, 3, -3, 0]) {
            const nx = x + dx * (w + 4), ny = y + dy * (h + 4);
            if (free(nx, ny)) { x = nx; y = ny; break search; }
          }
        }
        taken.push({ x, y });
        b.node.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }
    }
    function follow() { raf = 0; if (!live.size) return; place(); raf = requestAnimationFrame(follow); }

    function button(i, skin) {
      const b = el('button', 'stamp-btn'); b.type = 'button'; b.title = STAMPS[i][0]; b.dataset.stamp = i;
      const cv = el('canvas'); cv.width = cv.height = 96; drawStamp(cv, i, skin);
      b.append(cv, el('span', '', STAMPS[i][0]));
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', () => send(i));
      return b;
    }
    function open() {
      if (!inRoom()) return;
      const p = Net.lobby.players.find(q => q.id === G.myId()), role = p && p.role === 'hunter' ? 'hunter' : 'runner';
      const skin = G.cleanSkin(role, Profile.skins[role]);
      panel.textContent = '';
      const head = el('div', 'stamp-head'), x = el('button', 'hud-btn', '✕ とじる');
      x.addEventListener('mousedown', e => e.preventDefault()); x.addEventListener('click', close);
      head.append(el('span', '', 'よく使う（PCは 1〜4 キー）'), x);
      const fav = el('div', 'stamp-grid fav'), all = el('div', 'stamp-grid');
      for (const i of favourites()) fav.appendChild(button(i, skin));
      for (let i = 0; i < STAMPS.length; i++) all.appendChild(button(i, skin));
      panel.append(head, fav, all); panel.classList.remove('hidden');
    }
    function close() { panel.classList.add('hidden'); }
    const toggle = () => panel.classList.contains('hidden') ? open() : close();
    for (const b of [fab, hudBtn]) { b.addEventListener('mousedown', e => e.preventDefault()); b.addEventListener('click', toggle); }
    window.addEventListener('keydown', e => {
      const t = document.activeElement;
      if (e.repeat || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) || !inRoom()) return;
      if (e.code === 'KeyT') toggle();
      else if (/^Digit[1-4]$/.test(e.code)) send(favourites()[+e.code.slice(5) - 1]);
      else if (e.code === 'Escape' && !panel.classList.contains('hidden')) { close(); e.stopImmediatePropagation(); }
    }, true);

    function refresh() {
      const room = inRoom(), playing = GameState.mode === 'PLAYING' || GameState.mode === 'PAUSED';
      hudBtn.classList.toggle('hidden', !(room && playing));
      fab.classList.toggle('hidden', !(room && !playing));
      if (!room) close();
      if (!isOnline() || !Net.lobby) { for (const id of [...live.keys()]) remove(id); byPlayer.clear(); }
    }
    Ext.refreshStamps = refresh;
  });

  safe('friends', () => {
    const MAX_FRIENDS = 50, MAX_RECENT = 20, MAX_REQS = 15, enc = new TextEncoder(), dec = new TextDecoder();
    const subtle = window.crypto && window.crypto.subtle;
    const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const unb64 = str => { const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(bin, c => c.charCodeAt(0)); };

    const P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
    const B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;
    const toBig = a => a.reduce((n, v) => (n << 8n) | BigInt(v), 0n);
    const toBytes = n => { const a = new Uint8Array(32); for (let i = 31; i >= 0; i--) { a[i] = Number(n & 255n); n >>= 8n; } return a; };
    function expand(id) {
      if (typeof id !== 'string' || !/^GF[A-Za-z0-9_-]{44}$/.test(id)) return null;
      const k = unb64(id.slice(2)); if (k.length !== 33 || (k[0] !== 2 && k[0] !== 3)) return null;
      const x = toBig(k.slice(1)); if (x >= P) return null;
      const rhs = (((x * x * x - 3n * x + B) % P) + P) % P;
      let y = 1n, base = rhs, e = (P + 1n) / 4n;
      while (e) { if (e & 1n) y = y * base % P; base = base * base % P; e >>= 1n; }
      if (y * y % P !== rhs) return null;
      if (Number(y & 1n) !== (k[0] & 1)) y = P - y;
      const raw = new Uint8Array(65); raw[0] = 4; raw.set(k.slice(1), 1); raw.set(toBytes(y), 33); return raw;
    }

    let friends = [], recent = [], requests = [], loadWarning = '';
    safe('friend load', () => {
      let raw = null; try { raw = localStorage.getItem('grip_friends'); } catch (_) {}
      if (raw) {
        let data = null; try { data = JSON.parse(raw); } catch (_) {}
        const seen = new Set();
        if (Array.isArray(data)) for (const f of data) {
          if (friends.length < MAX_FRIENDS && f && expand(f.id) && !seen.has(f.id)) { seen.add(f.id); friends.push({ id: f.id, name: cleanName(f.name) || 'フレンド', added: Number(f.added) || 0 }); }
        }
        if (!Array.isArray(data) || friends.length !== data.length) {
          loadWarning = '保存データの一部が壊れていたため、読めた分だけ復元しました。';
          try { localStorage.setItem('grip_friends_backup', raw); } catch (_) {}
          store.set('grip_friends', friends);
        }
      }
      const rData = store.get('grip_recent_players');
      if (Array.isArray(rData)) recent = rData.filter(r => r && expand(r.id)).slice(0, MAX_RECENT).map(r => ({ id: r.id, name: cleanName(r.name) || 'プレイヤー', at: Number(r.at) || 0 }));
      const qData = store.get('grip_friend_reqs');
      if (Array.isArray(qData)) requests = qData.filter(r => r && expand(r.id)).slice(0, MAX_REQS).map(r => ({ id: r.id, name: cleanName(r.name) || 'プレイヤー', at: Number(r.at) || 0 }));
    });
    const saveFriends = () => store.set('grip_friends', friends);
    const saveRecent = () => store.set('grip_recent_players', recent);
    const saveReqs = () => store.set('grip_friend_reqs', requests);
    let share = store.get('grip_friend_share') !== false;

    let me = null, identityPromise = null;
    function identity() {
      if (identityPromise) return identityPromise;
      identityPromise = (async () => {
        if (!subtle) throw new Error('この開き方ではフレンド機能が使えません（https:// で公開したページか、ファイルを直接開いてください）');
        const algo = { name: 'ECDH', namedCurve: 'P-256' };
        let jwk = store.get('grip_identity'), key = null;
        if (jwk) try { key = await subtle.importKey('jwk', jwk, algo, false, ['deriveBits']); } catch (_) { jwk = null; loadWarning = '保存されたIDが壊れていたため、新しいIDを作りました。フレンドに登録し直してもらってください。'; }
        if (!key) {
          const pair = await subtle.generateKey(algo, true, ['deriveBits']);
          jwk = await subtle.exportKey('jwk', pair.privateKey);
          store.set('grip_identity', jwk); key = pair.privateKey;
        }
        const x = unb64(jwk.x), y = unb64(jwk.y), pub = new Uint8Array(33);
        pub[0] = 2 | (y[31] & 1); pub.set(x, 1);
        me = { id: 'GF' + b64(pub), key };
        if (Net.lobby) {
          if (GameState.netMode === 'host') { Net.lobby.players[0].fid = me.id; Net.broadcastLobby(); }
          else if (Net.host) Net.host.rel({ t: 'me', fid: me.id });
        }
        return me;
      })();
      identityPromise.catch(() => { identityPromise = null; });
      return identityPromise;
    }
    const keyCache = new Map();
    async function pairKeys(id) {
      if (keyCache.has(id)) return keyCache.get(id);
      const raw = expand(id); if (!raw) throw new Error('bad id');
      const pub = await subtle.importKey('raw', raw, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const bits = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: pub }, (await identity()).key, 256));
      const derive = async label => subtle.digest('SHA-256', new Uint8Array([...bits, ...enc.encode(label)]));
      const keys = {
        aes: await subtle.importKey('raw', await derive('grip-presence'), 'AES-GCM', false, ['encrypt', 'decrypt']),
        mac: await subtle.importKey('raw', await derive('grip-room'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
      };
      keyCache.set(id, keys); return keys;
    }
    const topicOf = async id => 'grip4/f/' + b64(new Uint8Array(await subtle.digest('SHA-256', enc.encode(id))).slice(0, 15));

    Ext.fid = () => me ? me.id : null;
    Ext.ensureIdentity = () => identity().catch(() => null);
    Ext.validFid = id => !!expand(id);
    Ext.isFriend = id => friends.some(f => f.id === id);

    Ext.recordRecent = players => {
      if (!Array.isArray(players)) return;
      const myPeerId = G.myId(), now = Date.now();
      let changed = false;
      for (const p of players) {
        if (!p || p.id === myPeerId || !expand(p.fid) || (me && p.fid === me.id)) continue;
        const nm = cleanName(p.name) || 'プレイヤー';
        recent = recent.filter(r => r.id !== p.fid);
        recent.unshift({ id: p.fid, name: nm, at: now });
        changed = true;
      }
      if (changed) {
        if (recent.length > MAX_RECENT) recent.length = MAX_RECENT;
        saveRecent();
        if (screenOpen) renderRecent();
      }
    };

    const nonces = new Map();
    Ext.challenge = async link => {
      try {
        const self = await identity(), n = nonces.get(link) || b64(crypto.getRandomValues(new Uint8Array(18)));
        nonces.set(link, n);
        link.rel({ t: 'challenge', host: self.id, n });
      } catch (e) { console.warn(e); Net.deny(link); }
    };
    Ext.respond = async (link, m) => {
      try {
        const self = await identity();
        if (!expand(m.host) || typeof m.n !== 'string') throw new Error('bad challenge');
        const sig = await subtle.sign('HMAC', (await pairKeys(m.host)).mac, enc.encode(`${m.n}|${self.id}`));
        link.rel({ t: 'auth', id: self.id, sig: b64(new Uint8Array(sig)) });
      } catch (e) { console.warn(e); Net.leave(); G.setOverlayState('ONLINE'); G.setNetStatus('<b style="color:#ff2a40;">フレンド認証に失敗しました。</b>'); }
    };
    Ext.auth = async (link, m) => {
      try {
        const n = nonces.get(link); if (!n) return;
        nonces.delete(link);
        if (typeof m.id !== 'string' || typeof m.sig !== 'string' || m.sig.length > 64 || !friends.some(f => f.id === m.id)) return Net.deny(link);
        const ok = await subtle.verify('HMAC', (await pairKeys(m.id)).mac, unb64(m.sig), enc.encode(`${n}|${m.id}`));
        if (ok) Net.admit(link); else Net.deny(link);
      } catch (e) { console.warn(e); Net.deny(link); }
    };

    const brokers = new Map(), status = new Map(), asked = new Map(), answeredAt = new Map(), reqCooldown = new Map();
    let screenOpen = false, pollTimer = 0, presenceState = 'idle';
    const wanted = () => !!subtle && (screenOpen || (share && (friends.length > 0 || isOnline())));
    async function connectPresence() {
      if (!wanted()) return;
      let self; try { self = await identity(); } catch (e) { presenceState = 'error'; return renderStatus(e.message); }
      const topic = await topicOf(self.id);
      for (const url of G.SIGNAL_BROKERS) {
        if (brokers.has(url)) continue;
        const mq = new G.MqttLite(); brokers.set(url, mq);
        mq.onMessage = (t, payload) => { if (t === topic) receive(payload).catch(() => {}); };
        mq.onClose = () => { if (brokers.get(url) === mq) { brokers.delete(url); renderStatus(); setTimeout(connectPresence, 5000); } };
        mq.connect([url]).then(() => {
          if (brokers.get(url) !== mq) return mq.close();
          mq.subscribe(topic); presenceState = 'ok'; renderStatus(); setTimeout(poll, 300);
        }).catch(() => {
          if (brokers.get(url) === mq) brokers.delete(url);
          renderStatus(); if (screenOpen) setTimeout(connectPresence, 8000);
        });
      }
    }
    function disconnectPresence() { for (const mq of brokers.values()) mq.close(); brokers.clear(); status.clear(); }
    const connected = () => [...brokers.values()].filter(m => m.connected);
    async function sendTo(id, data) {
      const self = await identity(), iv = crypto.getRandomValues(new Uint8Array(12));
      const c = await subtle.encrypt({ name: 'AES-GCM', iv }, (await pairKeys(id)).aes, enc.encode(JSON.stringify(Object.assign({ from: self.id }, data))));
      const topic = await topicOf(id), msg = { f: self.id, iv: b64(iv), c: b64(new Uint8Array(c)) };
      for (const mq of connected()) mq.publish(topic, msg);
    }
    function myRoom() {
      const L = Net.lobby;
      if (!L || (GameState.netMode !== 'host' && GameState.netMode !== 'guest')) return { state: GameState.mode === 'PLAYING' ? 'solo' : 'menu' };
      const code = /^(\d{4,6}|q[a-z0-9_]{4,20})$/.test(Net.roomCode || '') ? Net.roomCode : null;
      return { state: 'room', code, friendOnly: GameState.netMode === 'host' ? Net.friendOnly : !!L.friendOnly, n: L.players.length };
    }
    function pushRequest(fid, name) {
      if (!expand(fid) || (me && fid === me.id) || friends.some(f => f.id === fid)) return;
      const nm = cleanName(name) || 'プレイヤー';
      requests = requests.filter(r => r.id !== fid);
      requests.unshift({ id: fid, name: nm, at: Date.now() });
      if (requests.length > MAX_REQS) requests.length = MAX_REQS;
      saveReqs();
      if (screenOpen) renderRequests();
      G.showToast(`${nm} さんからフレンド申請！FRIENDSから承認できます`, 3.2);
    }
    Ext.onRoomFriendReq = (fid, name) => pushRequest(fid, name);

    async function receive(payload) {
      if (typeof payload !== 'string' || payload.length > 1500) return;
      const env = JSON.parse(payload);
      if (!env || !expand(env.f) || (me && env.f === me.id)) return;
      const friend = friends.find(f => f.id === env.f);
      const plain = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, (await pairKeys(env.f)).aes, unb64(env.c));
      const m = JSON.parse(dec.decode(plain));
      if (!m || m.from !== env.f || typeof m.n !== 'string') return;
      const now = Date.now();
      if (!friend) {
        if (m.k === 'req' && now - (reqCooldown.get(env.f) || 0) > 60000) {
          reqCooldown.set(env.f, now);
          pushRequest(env.f, m.name);
        }
        return;
      }
      if (m.k === 'q') {
        if (!share || now - (answeredAt.get(friend.id) || 0) < 2000) return;
        answeredAt.set(friend.id, now);
        await sendTo(friend.id, { k: 'r', n: m.n, name: Profile.name, room: myRoom() });
      } else if (m.k === 'r') {
        const q = asked.get(m.n); if (!q || q.id !== friend.id || now - q.at > 9000) return;
        const r = m.room || {};
        status.set(friend.id, { at: now, name: cleanName(m.name), state: ['room', 'solo', 'menu'].includes(r.state) ? r.state : 'menu',
          code: /^(\d{4,6}|q[a-z0-9_]{4,20})$/.test(r.code || '') ? r.code : null, friendOnly: !!r.friendOnly, n: Math.max(1, Math.min(6, r.n | 0)) });
        renderList();
      } else if (m.k === 'req') {
        if (!share || now - (answeredAt.get(friend.id) || 0) < 1000) return;
        answeredAt.set(friend.id, now);
        await sendTo(friend.id, { k: 'r', n: m.n, name: Profile.name, room: myRoom() });
      }
    }
    function poll() {
      if (!screenOpen || !connected().length) return;
      const now = Date.now();
      for (const [n, q] of asked) if (now - q.at > 10000) asked.delete(n);
      for (const f of friends) {
        const n = b64(crypto.getRandomValues(new Uint8Array(9)));
        asked.set(n, { id: f.id, at: now });
        sendTo(f.id, { k: 'q', n }).catch(() => {});
      }
    }
    const online = id => { const s = status.get(id); return s && Date.now() - s.at < 14000 ? s : null; };

    let returnTo = 'TITLE', confirmDelete = null;
    const msg = t => { const m = $('fr-msg'); if (m) m.textContent = t; };
    const relTime = ts => {
      if (!ts) return '';
      const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
      if (s < 60) return 'たった今';
      if (s < 3600) return `${Math.floor(s / 60)}分前`;
      if (s < 86400) return `${Math.floor(s / 3600)}時間前`;
      return `${Math.floor(s / 86400)}日前`;
    };

    function addFriendCore(id, name, roomPlayerId) {
      if (!expand(id)) { msg('フレンドIDが正しくありません。'); return false; }
      if (me && id === me.id) { msg('自分のIDは登録できません。'); return false; }
      if (friends.length >= MAX_FRIENDS) { msg(`フレンドは${MAX_FRIENDS}人までです。`); return false; }
      const nm = cleanName(name) || 'フレンド';
      if (!friends.some(f => f.id === id)) { friends.push({ id, name: nm, added: Date.now() }); saveFriends(); }
      requests = requests.filter(r => r.id !== id); saveReqs();
      connectPresence();
      const n = b64(crypto.getRandomValues(new Uint8Array(9)));
      sendTo(id, { k: 'req', name: Profile.name, n }).catch(() => {});
      if (Net.lobby) {
        const target = roomPlayerId ? Net.lobby.players.find(p => p.id === roomPlayerId) : Net.lobby.players.find(p => p.fid === id);
        if (target && target.id !== G.myId()) Net.sendFriendReq(target.id);
      }
      if (screenOpen) { renderRequests(); renderRecent(); renderList(); }
      return true;
    }
    Ext.addAndRequest = (fid, name, roomPlayerId) => {
      if (addFriendCore(fid, name, roomPlayerId)) G.showToast(`${cleanName(name) || 'フレンド'} を追加＆フレンド申請を送りました！`, 2.4);
    };

    function renderRequests() {
      const wrap = $('fr-req-wrap'), list = $('fr-req-list');
      if (!wrap || !list) return;
      wrap.classList.toggle('hidden', !requests.length);
      list.textContent = '';
      for (const r of requests) {
        const row = el('div', 'fr-item req'), info = el('div');
        info.append(noTr(el('b', '', r.name)), el('small', '', `申請 · ${relTime(r.at)}`));
        const ok = el('button', 'btn green', '承認');
        ok.addEventListener('click', () => { if (addFriendCore(r.id, r.name)) { msg(`${r.name} さんを承認しました！`); poll(); } });
        const no = el('button', 'btn secondary', '無視');
        no.addEventListener('click', () => { requests = requests.filter(x => x.id !== r.id); saveReqs(); renderRequests(); });
        row.append(el('i'), info, ok, no); list.appendChild(row);
      }
    }
    function renderRecent() {
      const list = $('fr-recent-list'); if (!list) return;
      list.textContent = '';
      if (!recent.length) {
        list.appendChild(el('div', 'fr-note', 'まだオンライン対戦の履歴がありません。ロビーや試合で一緒になった人がここに並びます。'));
        return;
      }
      for (const r of recent.slice(0, 10)) {
        const row = el('div', 'fr-item'), info = el('div');
        info.append(noTr(el('b', '', r.name)), el('small', '', relTime(r.at)));
        row.append(el('i'), info);
        if (friends.some(f => f.id === r.id)) row.appendChild(el('small', '', '✓ 追加済み'));
        else {
          const add = el('button', 'btn green', '＋ 追加');
          add.addEventListener('click', () => { if (addFriendCore(r.id, r.name)) msg(`${r.name} さんを追加し、フレンド申請を送りました！`); });
          row.appendChild(add);
        }
        list.appendChild(row);
      }
    }

    function renderStatus(error) {
      const box = $('fr-status'); if (!box) return;
      const n = connected().length;
      box.textContent = error || (presenceState === 'error' ? 'フレンド機能を開始できません。' : n ? '状態確認サーバーに接続中。お互いに登録すると緑のオンライン状態と参加ボタンが表示されます。' : '状態確認サーバーに接続中...（ルーム番号・招待リンクでも追加できます）');
    }
    function renderList() {
      const list = $('fr-list'); if (!list || !screenOpen) return;
      const q = ($('fr-search').value || '').trim().toLowerCase(), sort = $('fr-sort').value;
      $('fr-count').textContent = `フレンド ${friends.length} / ${MAX_FRIENDS}`;
      const items = friends.filter(f => f.name.toLowerCase().includes(q));
      if (sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
      else if (sort === 'online') items.sort((a, b) => !!online(b.id) - !!online(a.id) || a.name.localeCompare(b.name, 'ja'));
      list.textContent = '';
      if (!items.length) list.appendChild(el('div', 'fr-note', friends.length ? '該当するフレンドはいません。' : 'まだ登録がありません。上の「最近遊んだ人」や招待リンクから簡単に追加できます。'));
      for (const f of items) {
        const s = online(f.id), row = el('div', 'fr-item' + (s ? ' on' : '')), info = el('div');
        let text = 'オフライン / 未応答';
        if (s) text = s.state === 'room' ? `${s.friendOnly ? 'フレンド専用' : '公開'}ルーム ${s.n}/${G.MAX_PLAYERS}人` : s.state === 'solo' ? 'オンライン（ソロプレイ中）' : 'オンライン';
        if (s && s.name && s.name !== f.name) text += `（名前: ${s.name}）`;
        info.append(noTr(el('b', '', f.name)), el('small', '', text)); row.append(el('i'), info);
        const inSame = s && s.code && s.code === Net.roomCode;
        if (s && s.state === 'room' && s.code && !inSame) {
          const join = el('button', 'btn green', s.n >= G.MAX_PLAYERS ? '満員' : '参加'); join.disabled = s.n >= G.MAX_PLAYERS;
          join.addEventListener('click', () => { World.level = null; Net.joinRoom(s.code); });
          row.appendChild(join);
        }
        const del = el('button', 'btn secondary', confirmDelete === f.id ? '本当に削除' : '削除');
        del.addEventListener('click', () => {
          if (confirmDelete !== f.id) { confirmDelete = f.id; return renderList(); }
          confirmDelete = null; friends = friends.filter(x => x.id !== f.id); status.delete(f.id); saveFriends(); renderRecent(); renderList(); msg(`${f.name} を削除しました。`);
        });
        row.appendChild(del); list.appendChild(row);
      }
    }
    async function openScreen() {
      returnTo = GameState.mode; screenOpen = true; confirmDelete = null;
      G.setOverlayState('FRIENDS'); msg(loadWarning); $('fr-share').checked = share;
      renderStatus(); renderRequests(); renderRecent(); renderList();
      try { $('fr-my-id').value = (await identity()).id; msg(loadWarning); } catch (e) { $('fr-my-id').value = ''; presenceState = 'error'; renderStatus(e.message); return; }
      connectPresence(); poll();
      clearInterval(pollTimer); pollTimer = setInterval(() => { poll(); renderList(); }, 5000);
    }
    function closedScreen() {
      screenOpen = false; clearInterval(pollTimer); pollTimer = 0;
      if (!wanted()) disconnectPresence();
    }
    function back() {
      let to = returnTo;
      if (to === 'PAUSED' && (!World.level || World.over)) to = World.over || 'TITLE';
      if (Net.lobby && !Net.lobby.playing && to !== 'CAUGHT' && to !== 'CLEAR') to = 'LOBBY';
      if (to === 'LOBBY' && !Net.lobby) to = 'TITLE';
      G.setOverlayState(to);
      if (to === 'LOBBY') G.lobbyNote($('lobby-note').textContent);
    }
    function extractFid(raw) { const m = String(raw || '').match(/GF[A-Za-z0-9_-]{44}/); return m ? m[0] : String(raw || '').trim(); }
    function addFriend() {
      const id = extractFid($('fr-add-id').value), name = cleanName($('fr-add-name').value) || 'フレンド';
      if (addFriendCore(id, name)) { $('fr-add-id').value = ''; $('fr-add-name').value = ''; msg(`${name} を登録し、相手にも通知しました。`); }
    }
    Ext.openInvite = async (fid, name) => {
      await openScreen();
      const id = extractFid(fid);
      if (expand(id)) {
        $('fr-add-id').value = id;
        if (name) $('fr-add-name').value = cleanName(name);
        if (addFriendCore(id, name)) msg(`${cleanName(name) || 'フレンド'} さんを招待リンクから追加しました！`);
      }
    };
    async function createFriendRoom() {
      try { await identity(); } catch (e) { G.setOverlayState('ONLINE'); G.setNetStatus('フレンド専用ルームを作れません: この開き方では暗号機能が使えません。'); return; }
      World.level = null; G.setOverlayState('ONLINE'); G.setNetStatus('フレンド専用ルームを作成中...');
      try {
        Net.openLobby('rtc'); Net.friendOnly = true; Net.lobby.friendOnly = true;
        const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
        G.lobbyNote('フレンド専用ルームを作成中...');
        await Net.serveRoom(code);
        G.lobbyNote(`番号「${code}」。あなたがフレンド登録した人だけ入れます（最大${G.MAX_PLAYERS}人）`);
      } catch (e) { Net.fail('ルーム作成失敗', e); }
    }

    on('btn-friends', 'click', openScreen);
    on('btn-pause-friends', 'click', openScreen);
    on('btn-lobby-friends', 'click', openScreen);
    on('fr-back', 'click', back);
    on('fr-add', 'click', addFriend);
    on('fr-add-id', 'keydown', e => { if (e.key === 'Enter') addFriend(); });
    on('fr-paste', 'click', async () => {
      if (!navigator.clipboard || !navigator.clipboard.readText) { $('fr-add-id').focus(); return msg('ID欄を長押しして貼り付けてください。'); }
      try {
        const txt = (await navigator.clipboard.readText()).trim();
        const id = extractFid(txt);
        if (!expand(id)) return msg('クリップボードに正しいフレンドIDが見つかりませんでした。');
        $('fr-add-id').value = id;
        const nm = txt.match(/name=([^&#\s]+)/);
        if (nm && !$('fr-add-name').value) $('fr-add-name').value = cleanName(decodeURIComponent(nm[1]));
        addFriend();
      } catch (_) { $('fr-add-id').focus(); msg('貼り付けが許可されませんでした。入力欄に長押しで貼り付けてください。'); }
    });
    on('fr-invite', async () => {
      if (!me) return;
      const url = location.protocol.startsWith('http')
        ? `${location.origin}${location.pathname}#friend=${me.id}&name=${encodeURIComponent(Profile.name)}`
        : me.id;
      if (navigator.share) {
        try { const gt = window.gripTr || (x => x); await navigator.share({ title: gt('GRIP: THE HUNT フレンド招待'), text: gt(`${Profile.name}からフレンド招待`), url: location.protocol.startsWith('http') ? url : undefined }); msg('招待リンクを共有しました！'); return; } catch (_) {}
      }
      msg(await copyText(url) ? '招待リンクをコピーしました！友達に送ってください。' : 'リンクのコピーに失敗しました。');
    });
    on('fr-search', 'input', renderList);
    on('fr-sort', 'change', renderList);
    on('fr-copy', 'click', async () => { if (me) msg(await copyText(me.id, $('fr-my-id')) ? 'IDをコピーしました。' : 'IDを長押しして選択し、コピーしてください。'); });
    on('fr-host', 'click', createFriendRoom);
    on('btn-friend-host', 'click', createFriendRoom);
    on('fr-share', 'change', e => { share = e.target.checked; store.set('grip_friend_share', share); });
    window.addEventListener('keydown', e => { if (e.code === 'Escape' && GameState.mode === 'FRIENDS') back(); });
    Ext.friendsMode = mode => { if (screenOpen && mode !== 'FRIENDS') closedScreen(); };
    if (share && friends.length) connectPresence();
  });

  safe('rooms', () => {
    let lastTry = null;
    for (const name of ['joinRoom', 'createRoom', 'quickMatch']) {
      const original = Net[name].bind(Net);
      Net[name] = (...args) => {
        lastTry = name === 'joinRoom' && args[1] ? () => Net.quickMatch() : () => Net[name](...args);
        const b = $('btn-net-retry'); if (b) b.classList.add('hidden');
        return original(...args);
      };
    }
    Ext.netFailed = () => { const b = $('btn-net-retry'); if (b && lastTry) b.classList.remove('hidden'); };
    on('btn-net-retry', 'click', () => { if (lastTry) lastTry(); });
    on('btn-copy-code', 'click', async () => { if (Net.roomCode) G.lobbyNote(await copyText(Net.roomCode) ? 'ルームコードをコピーしました' : `ルームコード: ${Net.roomCode}`); });
  });

  Ext.mode = mode => {
    safe('mode', () => {
      if (Ext.friendsMode) Ext.friendsMode(mode);
      if (Ext.refreshStamps) Ext.refreshStamps();
      if (mode !== 'ONLINE') { const b = $('btn-net-retry'); if (b) b.classList.add('hidden'); }
      if (mode === 'LOBBY') {
        const friendOnly = GameState.netMode === 'host' ? Net.friendOnly : !!(Net.lobby && Net.lobby.friendOnly);
        $('lobby-room-type').textContent = friendOnly ? '👥 フレンド専用ルーム' : '🌐 公開ルーム（番号を知っていれば誰でも参加可）';
        $('btn-copy-code').classList.toggle('hidden', !/^\d+$/.test(Net.roomCode || ''));
      }
    });
  };
  const lobbyList = $('lobby-list');
  if (lobbyList) new MutationObserver(() => { if (GameState.mode === 'LOBBY') Ext.mode('LOBBY'); }).observe(lobbyList, { childList: true });
})();
