(() => {
  'use strict';
  const G = window.GripCore, label = document.getElementById('online-count');
  if (!G || !label) return;
  const TOPIC = 'grip4/presence/v1', BEAT = 25000, EXPIRE = 75000;
  let id = G.store.get('grip_presence_id');
  if (typeof id !== 'string' || !/^p[a-z0-9]{10}$/.test(id)) {
    id = 'p' + Array.from(crypto.getRandomValues(new Uint8Array(10)), n => (n % 36).toString(36)).join('');
    G.store.set('grip_presence_id', id);
  }
  const others = new Map();
  const links = G.SIGNAL_BROKERS.map(url => ({ url, mq: null, busy: false, wait: 2000, timer: 0 }));
  let replyTimer = 0, settled = false, leaving = false;

  const send = (t, only) => { for (const l of only ? [only] : links) if (l.mq && l.mq.connected) l.mq.publish(TOPIC, { t, id }); };
  function show() {
    const now = Date.now();
    for (const [k, at] of others) if (now - at > EXPIRE) others.delete(k);
    const up = links.some(l => l.mq && l.mq.connected);
    const text = !settled ? '● オンライン 確認中…' : up ? `● オンライン ${others.size + 1}人` : '○ オンライン数を取得できません';
    if (label.textContent !== text) { label.textContent = text; label.style.color = up || !settled ? '#4ee47a' : '#9a8fa8'; }
  }
  function receive(topic, raw) {
    let m; try { m = JSON.parse(raw); } catch (_) { return; }
    if (topic !== TOPIC || !m || typeof m.id !== 'string' || !/^p[a-z0-9]{10}$/.test(m.id)) return;
    if (m.id === id) { if (m.t === 'bye' && !leaving) send('here'); return; }
    if (m.t === 'bye') others.delete(m.id);
    else if (m.t === 'hi' || m.t === 'here') {
      if (others.size < 5000 || others.has(m.id)) others.set(m.id, Date.now());
      if (m.t === 'hi' && !replyTimer) replyTimer = setTimeout(() => { replyTimer = 0; send('here'); }, 200 + Math.random() * 1500);
    }
    show();
  }
  async function connect(l) {
    clearTimeout(l.timer); l.timer = 0;
    if (leaving || l.busy || (l.mq && l.mq.connected) || !G.store.get('grip_notice_ack')) return;
    l.busy = true;
    const mq = new G.MqttLite();
    const retry = () => { if (!leaving && !l.timer) { l.timer = setTimeout(() => connect(l), l.wait); l.wait = Math.min(l.wait * 2, 60000); } };
    try {
      await mq.connect([l.url]);
      if (leaving) { mq.close(); return; }
      l.mq = mq; l.wait = 2000;
      mq.onMessage = receive;
      mq.onClose = () => { show(); retry(); };
      mq.subscribe(TOPIC); send('hi', l);
      setTimeout(() => { settled = true; show(); }, 2200);
    } catch (_) { retry(); setTimeout(() => { settled = true; show(); }, 4000); }
    finally { l.busy = false; }
  }
  function refresh() { for (const l of links) { l.wait = 2000; connect(l); } send('hi'); }
  setInterval(() => { send('here'); show(); }, BEAT);
  setInterval(show, 5000);
  window.addEventListener('pagehide', () => { leaving = true; send('bye'); for (const l of links) { clearTimeout(l.timer); l.timer = 0; if (l.mq) l.mq.close(); l.mq = null; } });
  window.addEventListener('pageshow', e => { if (e.persisted) { leaving = false; refresh(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !leaving) refresh(); });
  window.addEventListener('online', refresh);
  document.getElementById('btn-notice-agree').addEventListener('click', () => setTimeout(refresh, 0));
  refresh();
})();
