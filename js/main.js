// main.js：遊戲迴圈（固定步長）、輸入處理、城堡與射擊
(function () {
  const G = window.Game;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const GROUND_Y = H - 120;

  // 城堡基礎數值（里程碑 7 會加上永久強化）
  const CASTLE = { maxHp: 100, fireRate: 3.5 /* 每秒發數 */, bowOffsetY: 128 };

  let state;
  const mouse = { x: W / 2 + 250, y: GROUND_Y - 150, down: false };

  function newState() {
    const s = {
      W, H, groundY: GROUND_Y,
      mode: 'title', // title | play | paused | over | win
      time: 0,
      eraIdx: 0, boss: null, nextBoss: 0, endless: false, rewardTimer: 0, rewardEra: 0, eraRewards: 0, castleGlow: 0, splitT: 0, // 時代流程（見 eras.js）
      castle: { x: W / 2, y: GROUND_Y, hp: CASTLE.maxHp, maxHp: CASTLE.maxHp, shake: 0 },
      mouse,
      arrows: [], enemies: [], particles: [], floaters: [], effects: [], coins: [], eshots: [], embers: [], fields: [], zones: [], bombs: [], echoes: [],
      gold: 0, goldFlash: 0, // 局內金幣（用來在轉盤強化屬性）
      // 目前的箭：主箭 + [短針屬性, 長針屬性]（null = 空），短針先觸發
      loadout: { type: 'basic', mods: [null, null] },
      helperLoadouts: [], editing: -1, presets: [],
      unlocked: [],  // 已依等級解鎖的屬性
      unlockedTypes: ['basic'], // 已解鎖的主箭
      modLevel: {},  // 各屬性的強化等級（金幣購買）
      dial: { open: false, next: 0 }, // 右鍵時鐘轉盤；next：下一次點擊設定哪根指針（0 短針、1 長針）
      banner: null,  // 畫面上方提示（解鎖屬性等）
      fireCd: 0,
      stats: { damageMul: 1, fireRateMul: 1, speedMul: 1 },
      xp: 0, level: 1,
      upLevel: {},   // 城堡與弓的金幣強化等級
      typeLevel: {}, // 主箭的金幣強化等級
      kills: 0,
      spawner: { timer: 1, packTimer: G.SPAWN.packEvery },
    };
    if (G.onNewState) G.onNewState(s); // 測試模式（test.js）在這裡套用設定
    return s;
  }
  state = newState();

  // ---------- 城堡 ----------
  G.damageCastle = function (s, dmg) {
    s.castle.hp = Math.max(0, s.castle.hp - dmg);
    s.castle.shake = 0.15;
    s.hurt = Math.min(0.6, (s.hurt || 0) + 0.12 + dmg * 0.01); // 畫面邊緣泛紅
    if (dmg >= 15) s.quake = Math.max(s.quake || 0, 0.2);
    G.sfx('castle');
    if (s.castle.hp <= 0 && s.mode === 'play') { s.mode = 'over'; G.sfx('lose'); }
  };

  function bowOrigin() {
    return { x: state.castle.x, y: state.castle.y - CASTLE.bowOffsetY };
  }

  // 目標點：游標，但不低於地面
  // 自動射擊（右上角按鈕或 F 切換，重新開始也保留）：只負責持續射擊，瞄準仍跟著滑鼠
  G.autoFire = false;

  function aimTarget() {
    return { x: mouse.x, y: Math.min(mouse.y, GROUND_Y) };
  }

  // 目前裝備的箭的重力（鉛箭較重）
  function arrowGravity() { return G.shotGravity(state.loadout.mods); }

  function arrowSpeed() {
    return G.typeStats(state, state.loadout.type).speed * state.stats.speedMul;
  }

  function fire() {
    const o = bowOrigin();
    const t = aimTarget();
    const g = arrowGravity();
    const v = G.aimVelocity(o.x, o.y, t.x, t.y, arrowSpeed(), g);
    const lo = state.loadout;
    const type = G.typeStats(state, lo.type);
    const dmg = type.damage * state.stats.damageMul * G.shotDamageMul(state, lo.mods);
    // 限時分裂箭：射出 3 支扇形箭，每支傷害降低
    const split = state.splitT > 0;
    const n = split ? Math.max(type.count, G.SPLIT_BUFF.count) : type.count;
    const spread = split ? G.SPLIT_BUFF.spread : type.spread;
    const shotDmg = split ? dmg * G.SPLIT_BUFF.dmgMul : dmg;
    const baseAng = Math.atan2(v.vy, v.vx);
    const sp = Math.hypot(v.vx, v.vy);
    G.sfx('shoot');
    for (let i = 0; i < n; i++) {
      const a = baseAng + (i - (n - 1) / 2) * spread; // 扇形散開
      const arrow = G.createArrow(lo.type, lo.mods, o.x, o.y, Math.cos(a) * sp, Math.sin(a) * sp, shotDmg, type.hits, g);
      if (split) arrow.shaft = '#6fa8dc';
      if (arrow.homing) { arrow.aimX = t.x; arrow.aimY = t.y; }
      state.arrows.push(arrow);
    }
  }

  // ---------- 輸入 ----------
  // 手機直拿（例如鎖定了自動旋轉）時，畫面順時針轉 90 度顯示，座標也要轉回來
  let rotated = false;
  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    if (rotated) { // r 是旋轉後的外框：寬 = 畫布顯示高度，高 = 畫布顯示寬度
      return { x: (e.clientY - r.top) * (W / r.height), y: (r.right - e.clientX) * (H / r.width) };
    }
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  canvas.addEventListener('mousemove', e => Object.assign(mouse, toCanvas(e)));
  function toggleDial() {
    if (state.mode !== 'play') return;
    state.dial.open = !state.dial.open;
    G.sfx('dial');
    mouse.down = false;
  }
  canvas.addEventListener('mousedown', e => {
    Object.assign(mouse, toCanvas(e));
    // 右鍵：開關時鐘轉盤（也可點右上角的錶盤按鈕）
    if (e.button === 2) { toggleDial(); return; }
    if (e.button !== 0) return;
    press();
  });
  // 左鍵／觸碰按下
  function press() {
    const btn = state.mode === 'title' ? null : G.topBtnAt(state, mouse.x, mouse.y);
    if (btn) { if (btn !== 'dial') G.sfx('dial'); topBtnAction(btn); return; }
    if (state.mode === 'play' && state.dial.open) { G.dialClick(state, mouse.x, mouse.y); return; }
    if (state.mode === 'title') { state.mode = 'play'; return; }
    if (state.mode === 'win') { G.startEndless(state); return; } // 通關後點擊：繼續無盡模式
    if (state.mode === 'over') { state = newState(); state.mode = 'play'; return; }
    mouse.down = true;
  }
  // 觸控（手機）：手指位置就是瞄準點，按住連發；只追蹤第一根手指
  G.isTouch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  let touchId = null;
  const touchOf = e => { for (const t of e.changedTouches) if (t.identifier === touchId) return t; return null; };
  canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (!G.isTouch) { G.isTouch = true; fit(); }
    if (touchId !== null) return;
    const t = e.changedTouches[0];
    touchId = t.identifier;
    Object.assign(mouse, toCanvas(t));
    press();
  }, { passive: false });
  canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const t = touchOf(e);
    if (t) Object.assign(mouse, toCanvas(t));
  }, { passive: false });
  const touchEnd = e => {
    e.preventDefault();
    if (touchOf(e)) { touchId = null; mouse.down = false; }
  };
  canvas.addEventListener('touchend', touchEnd, { passive: false });
  canvas.addEventListener('touchcancel', touchEnd, { passive: false });
  window.addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('blur', () => { mouse.down = false; });
  // 右上角按鈕與鍵盤共用
  function topBtnAction(id) {
    if (id === 'dial') { toggleDial(); return; }
    if (id === 'fullscreen') { toggleFullscreen(); return; }
    if (id === 'auto') G.autoFire = !G.autoFire;
    else if (id === 'music') { if (G.muted) { G.toggleMute(); if (!G.musicOn) G.toggleMusic(); } else G.toggleMusic(); }
    else if (id === 'sound') G.toggleMute();
    else if (id === 'restart') { state = newState(); state.mode = 'play'; }
    else if (id === 'pause') {
      if (state.mode === 'play') { state.mode = 'paused'; state.dial.open = false; }
      else if (state.mode === 'paused') state.mode = 'play';
    }
  }
  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (k === 'escape' && state.mode === 'play' && state.dial.open) state.dial.open = false;
    else if (k === 'p' || k === 'escape') topBtnAction('pause');
    else if (k === 'f') topBtnAction('auto');
    else if (k >= '1' && k <= '4' && state.mode === 'play') G.applyPreset(state, +k - 1, state.dial.open ? G.editLoadout(state, true) : state.loadout); // 換上儲存的組合
    else if (k === 'n') G.toggleMusic();
    else if (k === 'm') G.toggleMute();
    else if (k === 'r' && (state.mode === 'over' || state.mode === 'win')) {
      state = newState(); state.mode = 'play';
    }
  });

  function toggleFullscreen() {
    const d = document, el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else {
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) {
        const p = req.call(el);
        // 全螢幕後鎖定橫向（部分 Android 瀏覽器支援）
        if (p && p.then && screen.orientation && screen.orientation.lock) p.then(() => screen.orientation.lock('landscape').catch(() => {}));
      }
    }
  }

  // 讓畫布等比縮放填滿視窗
  function fit() {
    const vw = window.innerWidth, vh = window.innerHeight;
    rotated = G.isTouch && vh > vw;
    const scale = rotated ? Math.min(vh / W, vw / H) : Math.min(vw / W, vh / H);
    canvas.style.width = W * scale + 'px';
    canvas.style.height = H * scale + 'px';
    canvas.style.transform = rotated ? 'rotate(90deg)' : '';
  }
  window.addEventListener('orientationchange', () => setTimeout(fit, 200));
  window.addEventListener('resize', fit);
  fit();

  // ---------- 更新 ----------
  const STEP = 1 / 60;
  function update(dt) {
    if (state.mode !== 'play') return;
    if (state.dial.pulse && (state.dial.pulse.t -= dt) <= 0) state.dial.pulse = null;
    if (state.dial.open) return; // 轉盤開啟時完全暫停
    if (state.banner && (state.banner.life -= dt) <= 0) state.banner = null;
    if (state.castleGlow > 0) state.castleGlow = Math.max(0, state.castleGlow - dt);
    G.advanceTime(state, dt);

    // 射擊（按住連發；轉盤開啟時不射）
    state.fireCd -= dt;
    const wantFire = G.autoFire || mouse.down;
    if (wantFire && !state.dial.open && state.fireCd <= 0) {
      fire();
      state.fireCd = 1 / (CASTLE.fireRate * state.stats.fireRateMul);
    }
    updateHelpers(dt);

    G.updateSpawner(state, dt);
    G.rebuildGrid(state.enemies);
    G.updateArrows(state, dt);
    G.updateEmbers(state, dt);
    G.updateFields(state, dt);
    G.updateCombos(state, dt);
    G.updateEnemies(state, dt);
    G.updateEnemyShots(state, dt);
    G.updateCoins(state, dt);
    G.updateParticles(state, dt);

    for (const f of state.floaters) { f.y -= 40 * dt; f.life -= dt; }
    G.compact(state.floaters, f => f.life <= 0);
    for (const fx of state.effects) fx.life -= dt;
    G.compact(state.effects, fx => fx.life <= 0);
    state.goldFlash = Math.max(0, state.goldFlash - dt);
    state.castle.shake = Math.max(0, state.castle.shake - dt);
    state.hurt = Math.max(0, (state.hurt || 0) - dt * 1.2);
    state.splitT = Math.max(0, state.splitT - dt);
    state.quake = Math.max(0, (state.quake || 0) - dt);

  }

  // ---------- 繪製 ----------
  // 星星位置固定（開局產生一次）
  const STARS = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * (GROUND_Y - 120), r: Math.random() < 0.2 ? 1.6 : 1, tw: Math.random() * 6 }));

  function drawBackground(era) {
    // 天色照遊戲時間走：黃昏 → 半夜 → 黎明（10 分鐘）→ 白天 → 黃昏（20 分鐘一個循環）
    const skyT = state.time;
    const sk = G.skyAt(skyT);
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, sk.top);
    sky.addColorStop(1, sk.bottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, GROUND_Y);
    // 星星：夜越深越亮
    if (sk.stars > 0.01) {
      for (const st of STARS) {
        ctx.globalAlpha = sk.stars * (0.6 + 0.4 * Math.sin(state.time * 2 + st.tw));
        ctx.fillStyle = '#fff';
        ctx.fillRect(st.x, st.y, st.r, st.r);
      }
      ctx.globalAlpha = 1;
    }
    // 太陽／月亮沿弧線移動（k：0～2 的循環相位）
    const k = (skyT % (G.RUN_LENGTH * 2)) / G.RUN_LENGTH;
    if (k < 1) {
      // 夕陽：開局在右側低處，前 15% 落下
      const sunSet = Math.min(1, k / 0.15);
      if (sunSet < 1) drawOrb(W * 0.82, GROUND_Y - 90 + sunSet * 140, 34, '#ffb46b', 1 - sunSet);
      // 月亮：10%–90% 從左到右劃過
      const mk = (k - 0.1) / 0.8;
      if (mk > 0 && mk < 1) drawOrb(W * (0.1 + 0.8 * mk), GROUND_Y - 120 - Math.sin(mk * Math.PI) * 380, 22, '#f1ecd8', Math.min(1, Math.sin(mk * Math.PI) * 3));
      // 朝陽：最後 12% 從左側升起
      const rise = (k - 0.88) / 0.12;
      if (rise > 0) drawOrb(W * 0.16, GROUND_Y + 30 - rise * 150, 34, '#ffd27a', Math.min(1, rise * 2));
    } else {
      // 白天：太陽從左側升到高空，再落到右側，接回開局的夕陽位置
      const q = k - 1;
      const sx = W * (0.16 + 0.66 * q), sy = GROUND_Y - 120 + 30 * q - Math.sin(q * Math.PI) * 360;
      drawOrb(sx, sy, 34, q < 0.5 ? '#ffe9a8' : '#ffc27a', 1);
    }
    // 遠山剪影
    ctx.fillStyle = sk.hills;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, GROUND_Y - 70 - 40 * Math.sin(x * 0.011) - 25 * Math.sin(x * 0.027));
    ctx.lineTo(W, GROUND_Y);
    ctx.fill();
    // 地面
    ctx.fillStyle = era.ground;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(0, GROUND_Y, W, 4);
    // 夜晚時整個地面變暗
    if (sk.shade > 0) {
      ctx.fillStyle = `rgba(5,8,20,${sk.shade})`;
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    }
  }

  function drawOrb(x, y, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 3);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha * 0.35;
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, r * 3, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawCastle() {
    const c = state.castle;
    const sx = c.shake > 0 ? (Math.random() - 0.5) * 6 : 0;
    ctx.save();
    ctx.translate(sx, 0);
    const hurt = c.shake > 0;
    ctx.fillStyle = hurt ? '#e6b8a8' : '#c9c2b0';
    // 主體與兩座塔
    ctx.fillRect(c.x - 50, c.y - 110, 100, 110);
    ctx.fillRect(c.x - 75, c.y - 150, 30, 150);
    ctx.fillRect(c.x + 45, c.y - 150, 30, 150);
    // 城垛
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(c.x - 75 + i * 11, c.y - 160, 8, 10);
      ctx.fillRect(c.x + 45 + i * 11, c.y - 160, 8, 10);
    }
    // 城門
    ctx.fillStyle = '#4a3a2c';
    ctx.beginPath();
    ctx.moveTo(c.x - 18, c.y);
    ctx.lineTo(c.x - 18, c.y - 34);
    ctx.arc(c.x, c.y - 34, 18, Math.PI, 0);
    ctx.lineTo(c.x + 18, c.y);
    ctx.fill();
    // 窗
    ctx.fillStyle = '#2c3446';
    ctx.fillRect(c.x - 64, c.y - 120, 8, 16);
    ctx.fillRect(c.x + 56, c.y - 120, 8, 16);
    ctx.restore();
    if (state.castleGlow > 0) drawCastleGlow(c, state.castleGlow);

    // 弓手：站在城堡頂，弓朝向游標
    const o = bowOrigin();
    const t = aimTarget();
    const v = G.aimVelocity(o.x, o.y, t.x, t.y, arrowSpeed(), arrowGravity());
    const ang = Math.atan2(v.vy, v.vx);
    ctx.fillStyle = '#2b3a55';
    ctx.fillRect(o.x - 7, c.y - 110 - 22, 14, 22); // 身體
    ctx.beginPath(); ctx.arc(o.x, c.y - 138, 7, 0, Math.PI * 2); ctx.fill(); // 頭
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(ang);
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(4, 0, 16, -Math.PI / 2.2, Math.PI / 2.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    const ready = state.fireCd <= 0;
    const pull = ready ? -6 : -6 + Math.min(1, state.fireCd * CASTLE.fireRate * state.stats.fireRateMul) * 8;
    const ex = 4 + 16 * Math.cos(Math.PI / 2.2), ey = 16 * Math.sin(Math.PI / 2.2);
    ctx.beginPath(); ctx.moveTo(ex, -ey); ctx.lineTo(pull, 0); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.restore();
  }

  // 解鎖新東西：城堡發出一道金光（取代文字提示）
  function drawCastleGlow(c, t) {
    const k = Math.min(1, t / G.CASTLE_GLOW) ; // 1 → 0
    const a = Math.sin(Math.min(1, (1 - k) * 4) * Math.PI / 2) * k; // 快速亮起、慢慢消失
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(c.x, c.y - 90, 10, c.x, c.y - 90, 190);
    g.addColorStop(0, `rgba(255,220,120,${0.55 * a})`);
    g.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(c.x - 200, c.y - 290, 400, 300);
    // 往上的光柱
    const w = 46 + 20 * (1 - k);
    const lg = ctx.createLinearGradient(0, 0, 0, c.y - 160);
    lg.addColorStop(0, 'rgba(255,230,140,0)');
    lg.addColorStop(1, `rgba(255,230,140,${0.5 * a})`);
    ctx.fillStyle = lg;
    ctx.fillRect(c.x - w / 2, 0, w, c.y - 160);
    ctx.restore();
  }

  // ---------- 副射擊手 ----------
  // 依序站在左塔、右塔、城牆左、城牆右；各自找敵人瞄準，射出和玩家一樣的箭（傷害 ×dmgMul）
  G.HELPER = { rate: 1.2, dmgMul: 0.6, range: 900, spots: [[-60, 160], [60, 160], [-28, 110], [28, 110]] };
  function helperCount() { return state.upLevel.helper || 0; }
  function helperPick(i, o) {
    // 單數號看左邊、雙數號看右邊（那邊沒有就看另一邊）；挑離城堡最近的敵人，獎勵敵人最後才打
    const want = i % 2 === 0 ? -1 : 1;
    let best = null, bd = Infinity;
    for (const e of state.enemies) {
      if (e.dead || e.hp <= 0) continue;
      const dx = e.x - o.x;
      if (Math.abs(dx) > G.HELPER.range) continue;
      let d = Math.abs(dx) + (Math.sign(dx) === want ? 0 : 2000);
      if (G.ENEMY_TYPES[e.type].reward) d += 4000;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  function updateHelpers(dt) {
    const n = helperCount();
    if (!state.helperCd) state.helperCd = [];
    const c = state.castle;
    for (let i = 0; i < n; i++) {
      state.helperCd[i] = (state.helperCd[i] || i * 0.2) - dt;
      if (state.helperCd[i] > 0) continue;
      const lo = G.helperLoadout(state, i); // 每名副射擊手可以有自己的箭
      const o = { x: c.x + G.HELPER.spots[i][0], y: c.y - G.HELPER.spots[i][1] - 14 };
      const e = helperPick(i, o);
      if (!e) { state.helperCd[i] = 0.1; continue; }
      state.helperCd[i] = 1 / (G.HELPER.rate * state.stats.fireRateMul);
      const type = G.typeStats(state, lo.type);
      const sp = type.speed * state.stats.speedMul, g = G.shotGravity(lo.mods);
      // 預判：敵人朝城堡移動，往前多瞄一點（不超過城牆）
      const tFly = Math.abs(e.x - o.x) / sp;
      let tx = e.x - e.side * e.speed * tFly * 0.7;
      if (Math.abs(tx - c.x) < 80) tx = e.x;
      const ty = Math.min(GROUND_Y, e.y - e.h / 2);
      const v = G.aimVelocity(o.x, o.y, tx, ty, sp, g);
      const dmg = type.damage * state.stats.damageMul * G.shotDamageMul(state, lo.mods) * G.HELPER.dmgMul;
      const arrow = G.createArrow(lo.type, lo.mods, o.x, o.y, v.vx, v.vy, dmg, type.hits, g);
      if (arrow.homing) { arrow.aimX = tx; arrow.aimY = ty; }
      state.arrows.push(arrow);
      state.helperAim = state.helperAim || [];
      state.helperAim[i] = Math.atan2(v.vy, v.vx);
    }
  }
  function drawHelpers() {
    const c = state.castle;
    for (let i = 0; i < helperCount(); i++) {
      const [ox, oy] = G.HELPER.spots[i];
      const x = c.x + ox, y = c.y - oy;
      ctx.fillStyle = '#3d4f6e';
      ctx.fillRect(x - 5, y - 16, 10, 16);
      ctx.beginPath(); ctx.arc(x, y - 21, 5, 0, Math.PI * 2); ctx.fill();
      // 有自己的箭時，頭頂顯示屬性顏色的小點（跟隨玩家時不顯示）
      const own = state.helperLoadouts && state.helperLoadouts[i];
      if (own) own.mods.forEach((m, k) => { if (!m) return; ctx.fillStyle = G.ARROW_MODS[m].color; ctx.beginPath(); ctx.arc(x - 4 + k * 8, y - 31, 3, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = '#3d4f6e';
      const ang = (state.helperAim && state.helperAim[i] != null) ? state.helperAim[i] : (i % 2 === 0 ? Math.PI : 0);
      ctx.save();
      ctx.translate(x, y - 14);
      ctx.rotate(ang);
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(2, 0, 10, -Math.PI / 2.2, Math.PI / 2.2); ctx.stroke();
      ctx.restore();
    }
  }

  // 拋物線預覽：從弓口模擬到落點
  function drawTrajectory() {
    const o = bowOrigin();
    const t = aimTarget();
    const g = arrowGravity();
    const v = G.aimVelocity(o.x, o.y, t.x, t.y, arrowSpeed(), g);
    let x = o.x, y = o.y, vx = v.vx, vy = v.vy;
    const dt = 1 / 60;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 240; i++) {
      vy += g * dt;
      x += vx * dt; y += vy * dt;
      if (y >= GROUND_Y || x < 0 || x > W) break;
      if (i % 3 === 0) { ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill(); }
    }
    // 準星
    ctx.strokeStyle = 'rgba(255,230,140,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 8, 0, Math.PI * 2);
    ctx.moveTo(t.x - 13, t.y); ctx.lineTo(t.x - 4, t.y);
    ctx.moveTo(t.x + 4, t.y); ctx.lineTo(t.x + 13, t.y);
    ctx.stroke();
  }

  function drawEffects() {
    // 範圍效果（爆炸圓環等）
    for (const fx of state.effects) {
      const k = 1 - fx.life / fx.max; // 0 → 1
      if (fx.kind === 'bolt') {
        // 連鎖雷電：每幀重新抖動的折線
        ctx.globalAlpha = Math.max(0, fx.life / fx.max);
        for (const [w, col] of [[6, fx.color], [2, '#ffffff']]) {
          ctx.strokeStyle = col;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(fx.pts[0][0], fx.pts[0][1]);
          for (let i = 1; i < fx.pts.length; i++) {
            const [x0, y0] = fx.pts[i - 1], [x1, y1] = fx.pts[i];
            for (let s = 1; s <= 4; s++) {
              const k = s / 4, j = s < 4 ? (Math.random() - 0.5) * 22 : 0;
              ctx.lineTo(x0 + (x1 - x0) * k + j, y0 + (y1 - y0) * k + j);
            }
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (fx.kind === 'implode') {
        // 內爆：往中心收縮的圓環
        ctx.globalAlpha = 1 - k * 0.5;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r * (1 - k), 0, Math.PI * 2); ctx.stroke();
      } else if (fx.kind === 'ring') {
        ctx.globalAlpha = (1 - k) * 0.35;
        ctx.fillStyle = fx.color;
        ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r * (0.4 + 0.6 * k), 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r * (0.4 + 0.6 * k), 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px sans-serif';
    for (const f of state.floaters) {
      ctx.globalAlpha = Math.max(0, f.life / 0.6);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  // 城堡受傷時畫面四周泛紅
  function drawHurt() {
    const h = state.hurt || 0;
    if (h <= 0) return;
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
    g.addColorStop(0, 'rgba(200,30,20,0)');
    g.addColorStop(1, `rgba(200,30,20,${h})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function draw() {
    const era = G.ERAS[state.eraIdx];
    drawBackground(era);
    // 畫面震動（Boss 登場、擊敗 Boss、城堡受重擊）：只晃動場景，不晃 HUD
    const q = state.quake || 0;
    ctx.save();
    if (q > 0 && state.mode === 'play' && !state.dial.open) ctx.translate((Math.random() - 0.5) * q * 30, (Math.random() - 0.5) * q * 20);
    G.drawFields(ctx, state);
    G.drawZones(ctx, state);
    G.drawEnemies(ctx, state);
    G.drawStorms(ctx, state);
    G.drawBombs(ctx, state);
    drawCastle();
    drawHelpers();
    G.drawArrows(ctx, state);
    G.drawEmbers(ctx, state);
    G.drawEnemyShots(ctx, state);
    drawEffects();
    G.drawCoins(ctx, state);
    if (state.mode === 'play' && !state.dial.open) drawTrajectory();
    ctx.restore();
    drawHurt();
    G.drawHUD(ctx, state);
    if (state.mode === 'play' && state.dial.open) G.drawDial(ctx, state);

    if (state.mode === 'title') G.drawTitle(ctx, state);
    else if (state.mode === 'paused') G.drawPause(ctx, state);
    else if (state.mode === 'over') G.drawGameOver(ctx, state, false);
    else if (state.mode === 'win') G.drawGameOver(ctx, state, true);
    if (state.mode !== 'title' && (state.mode !== 'play' || state.dial.open)) G.drawTopButtons(ctx, state); // 按鈕蓋在遮罩上方
  }

  let last = performance.now(), acc = 0;
  function frame(now) {
    acc += Math.min((now - last) / 1000, 0.25);
    last = now;
    while (acc >= STEP) { update(STEP); acc -= STEP; }
    draw();
    G.musicTick(state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 除錯用：在主控台可用 Game.debug.state() 查看狀態
  // Game.debug.step(秒數) 可快轉模擬（自動化測試用）
  G.debug = {
    state: () => state,
    step: sec => { for (let i = 0; i < sec / STEP; i++) update(STEP); },
    draw: () => draw(),
  };
})();
