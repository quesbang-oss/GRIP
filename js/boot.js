// 起動処理: 敵とステージのデータを読み込み、検証してからゲーム本体を順に読み込む。
(() => {
  'use strict';
  const VERSION = '2.6.1';
  const SCRIPTS = ['js/main.js', 'js/community.js', 'js/presence.js', 'js/i18n.js'];
  const screen = document.getElementById('boot-screen');

  function fail(title, lines) {
    screen.textContent = '';
    screen.classList.add('boot-error');
    const box = document.createElement('div');
    const h = document.createElement('h2'); h.textContent = title; box.appendChild(h);
    for (const line of lines.slice(0, 12)) { const p = document.createElement('p'); p.textContent = line; box.appendChild(p); }
    if (location.protocol === 'file:') {
      const p = document.createElement('p'); p.className = 'boot-hint';
      p.textContent = 'index.html を直接開くとデータを読み込めません。フォルダで「python3 -m http.server 8000」を実行し、http://localhost:8000/ を開いてください（詳しくは README.md）。';
      box.appendChild(p);
    }
    const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = '再読み込み'; b.onclick = () => location.reload(); box.appendChild(b);
    screen.appendChild(box);
  }

  async function loadJson(path) {
    let res;
    try { res = await fetch(path, { cache: 'no-cache' }); }
    catch (e) { throw new Error(`${path} を読み込めませんでした（${e.message}）。`); }
    if (!res.ok) throw new Error(`${path} の取得に失敗しました（HTTP ${res.status}）。`);
    try { return await res.json(); }
    catch (e) { throw new Error(`${path} のJSONの書き方に誤りがあります: ${e.message}`); }
  }

  const loadScript = src => new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${src}?v=${VERSION}`; s.async = false;
    s.onload = resolve; s.onerror = () => reject(new Error(`${src} を読み込めませんでした。`));
    document.body.appendChild(s);
  });

  (async () => {
    try {
      if (!window.EnemySystem || !window.StageSystem) throw new Error('js/enemySystem.js または js/stageSystem.js を読み込めませんでした。');
      const [enemies, stages] = await Promise.all([loadJson('data/enemies.json'), loadJson('data/stages.json')]);
      const errors = window.EnemySystem.validate(enemies);
      if (!errors.length) errors.push(...window.StageSystem.validate(stages, enemies.enemies.map(e => e.id)));
      if (errors.length) return fail('データの内容に誤りがあります', errors);
      window.GRIP_DATA = { enemies: enemies.enemies, stages: stages.stages };
      window.StageSystem.init(stages);
      let crashed = null;
      const onError = e => { crashed = crashed || e.message; };
      window.addEventListener('error', onError);
      for (const src of SCRIPTS) await loadScript(src);
      window.removeEventListener('error', onError);
      if (!window.__grip) return fail('ゲームを開始できませんでした', [crashed || '原因不明のエラーです。']);
      screen.remove();
    } catch (e) {
      console.error(e);
      fail('読み込みに失敗しました', [e.message]);
    }
  })();
})();
