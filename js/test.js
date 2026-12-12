// test.js：測試模式（2026-12-12 使用者要求，方便測試屬性與組合，不用從頭玩）
// 網址加上 ?test 才會啟用，例如 index.html?test 或 https://…vercel.app/?test
// 啟用後：一開局就解鎖全部屬性與主箭、9999 金幣、城堡無敵，左下角有測試面板。
window.Game = window.Game || {};

(function () {
  const G = window.Game;
  if (!/[?&]test\b/.test(location.search)) return;
  const T = G.TEST = { invincible: true, noSpawn: false };

  // 每次開新局（含重新開始）都套用
  G.onNewState = function (s) {
    s.level = 16;
    s.gold = 9999;
    for (const id of G.DIAL_ORDER) if (id && G.modImplemented(G.ARROW_MODS[id])) G.unlockMod(s, id);
    for (const id of G.TYPE_ORDER) G.unlockType(s, id);
    s.castleGlow = 0;
  };

  const st = () => G.debug.state();
  const near = (s, side) => s.castle.x + side * (230 + Math.random() * 260);
  const eraOf = s => G.ERAS[s.eraIdx || 0];
  const types = f => Object.keys(G.ENEMY_TYPES).filter(id => { const t = G.ENEMY_TYPES[id]; return !t.boss && !t.reward && f(t); });

  function spawnSome(ids, n) {
    const s = st();
    if (!ids.length) return;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      G.spawnEnemy(s, ids[Math.floor(Math.random() * ids.length)], side, near(s, side));
    }
  }

  const actions = {
    ground: () => spawnSome(eraOf(st()).spawns.map(([id]) => id).filter(id => !G.ENEMY_TYPES[id].fly), 10),
    fly: () => spawnSome(types(t => t.fly), 6),
    ranged: () => spawnSome(types(t => t.range && !t.fly), 6),
    pack: () => spawnSome([eraOf(st()).pack], 16),
    boss: () => {
      const s = st(), era = eraOf(s);
      const b = G.spawnEnemy(s, era.boss, Math.random() < 0.5 ? -1 : 1);
      s.boss = b;
    },
    reward: () => { const s = st(); G.spawnEnemy(s, eraOf(s).reward); },
    clear: () => { const s = st(); for (const e of s.enemies) e.dead = true; s.boss = null; s.eshots.length = 0; },
    gold: () => { st().gold += 1000; },
  };

  function era(i) {
    const s = st();
    actions.clear();
    s.time = i * G.ERA_LENGTH + 1;
    s.nextBoss = i;
    s.rewardEra = i; s.eraRewards = 2;
    G.advanceTime(s, 0);
  }

  // ---------- 面板 ----------
  function build() {
    const css = document.createElement('style');
    css.textContent = `
      #testPanel { position: fixed; left: 8px; bottom: 8px; z-index: 20; font: 12px sans-serif; color: #eee;
        background: rgba(10,14,22,0.85); border: 1px solid #556; border-radius: 8px; padding: 6px; max-width: 280px; }
      #testPanel.min .body { display: none; }
      #testPanel button, #testPanel select { font: 12px sans-serif; margin: 2px; padding: 3px 6px; border-radius: 5px;
        border: 1px solid #667; background: #2a3242; color: #eee; cursor: pointer; }
      #testPanel button.on { background: #3f7a3a; border-color: #8c8; }
      #testPanel .row { margin: 3px 0; }
      #testPanel .lab { color: #9ab; margin-right: 2px; }`;
    document.head.appendChild(css);
    const p = document.createElement('div');
    p.id = 'testPanel';
    p.innerHTML = `
      <button data-a="toggle">🧪 測試</button>
      <div class="body">
        <div class="row"><span class="lab">組合</span><select id="tpCombo"><option value="">（自己在錶盤選）</option></select></div>
        <div class="row"><span class="lab">敵人</span>
          <button data-a="ground">地面</button><button data-a="pack">一大群</button><button data-a="fly">飛行</button>
          <button data-a="ranged">遠程</button><button data-a="boss">Boss</button><button data-a="reward">獎勵</button></div>
        <div class="row"><span class="lab">時代</span>
          <button data-e="0">古代</button><button data-e="1">中世紀</button><button data-e="2">工業</button><button data-e="3">現代</button><button data-e="4">未來</button></div>
        <div class="row"><button data-a="inv" id="tpInv">城堡無敵</button><button data-a="nospawn" id="tpNoSpawn">停止自然出怪</button></div>
        <div class="row"><button data-a="clear">清除敵人</button><button data-a="gold">+1000 金幣</button></div>
      </div>`;
    document.body.appendChild(p);
    const sel = p.querySelector('#tpCombo');
    for (const c of G.COMBOS) {
      const o = document.createElement('option');
      o.value = c.id;
      o.textContent = `${c.name}（${G.ARROW_MODS[c.mods[0]].name}＋${G.ARROW_MODS[c.mods[1]].name}）`;
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => {
      const c = G.COMBOS.find(x => x.id === sel.value);
      if (c) st().loadout.mods = c.mods.slice();
      sel.blur();
    });
    const refresh = () => {
      p.querySelector('#tpInv').classList.toggle('on', T.invincible);
      p.querySelector('#tpNoSpawn').classList.toggle('on', T.noSpawn);
    };
    p.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      b.blur();
      if (b.dataset.e) { era(+b.dataset.e); return; }
      const a = b.dataset.a;
      if (a === 'toggle') p.classList.toggle('min');
      else if (a === 'inv') T.invincible = !T.invincible;
      else if (a === 'nospawn') T.noSpawn = !T.noSpawn;
      else if (actions[a]) { if (st().mode === 'title') st().mode = 'play'; actions[a](); }
      refresh();
    });
    // 面板上的點擊不要傳到遊戲（避免射箭）
    for (const ev of ['mousedown', 'touchstart', 'pointerdown']) p.addEventListener(ev, e => e.stopPropagation());
    refresh();
  }

  window.addEventListener('load', () => {
    // 城堡無敵、停止自然出怪：包住原本的函式
    const dmg = G.damageCastle;
    G.damageCastle = function (s, d) { if (T.invincible) { s.castle.shake = 0.15; return; } dmg(s, d); };
    const spawner = G.updateSpawner;
    G.updateSpawner = function (s, dt) { if (!T.noSpawn) spawner(s, dt); };
    build();
  });
})();
