// ui.js：HUD、升級選單、結算與存檔（里程碑 1、3、7 實作）
window.Game = window.Game || {};

Game.SAVE_KEY = 'yashou-castle-save';

// ---------- 經驗與升級 ----------

// 升到下一級需要的經驗
Game.xpToNext = function (level) { return 5 + (level - 1) * 4; };

// ---------- 金幣強化：城堡與弓（在錶盤旁的面板購買） ----------
// cost(lv)：從目前等級 lv（0 起算）升一級的花費；apply(state)：套用效果
Game.CASTLE_UPGRADES = [
  { id: 'dmg',   name: '鋒利箭頭', desc: '箭矢傷害 +15%',   max: 10, cost: lv => 15 + lv * 10, apply: s => { s.stats.damageMul += 0.15; } },
  { id: 'rate',  name: '快速上弦', desc: '射速 +12%',       max: 10, cost: lv => 15 + lv * 10, apply: s => { s.stats.fireRateMul += 0.12; } },
  { id: 'speed', name: '強弓',     desc: '箭速 +8%，射程更遠', max: 5, cost: lv => 20 + lv * 15, apply: s => { s.stats.speedMul += 0.08; } },
  // 副射擊手（2026-12-08 使用者要求，取代加固城牆）：站在城堡上自動瞄準射擊，箭的主箭與屬性和玩家相同（見 main.js）
  { id: 'helper', name: '副射擊手', desc: '自動射擊，箭與你相同', max: 4, cost: lv => 40 + lv * 40, apply: s => {} },
];

Game.castleUpgradeCost = function (state, u) {
  const lv = state.upLevel[u.id] || 0;
  return lv >= u.max ? null : u.cost(lv);
};
Game.buyCastleUpgrade = function (state, u) {
  const cost = Game.castleUpgradeCost(state, u);
  if (cost == null || state.gold < cost) return false;
  state.gold -= cost;
  state.upLevel[u.id] = (state.upLevel[u.id] || 0) + 1;
  u.apply(state);
  Game.sfx('buy');
  return true;
};

// ---------- 等級：只用來解鎖，並強化、修復城堡 ----------
Game.LEVEL_UP = {
  hpBonus: 10,   // 每升一級城堡 HP 上限 +10
  healRatio: 1,  // 回復最大 HP 的比例（1 = 回滿；之後可依難度調整）
};

Game.gainXp = function (state, amount) {
  state.xp += amount;
  while (state.xp >= Game.xpToNext(state.level)) {
    state.xp -= Game.xpToNext(state.level);
    state.level++;
    Game.onLevelUp(state);
  }
};

Game.onLevelUp = function (state) {
  const c = state.castle;
  c.maxHp += Game.LEVEL_UP.hpBonus;
  c.hp = Math.min(c.maxHp, c.hp + c.maxHp * Game.LEVEL_UP.healRatio);
  Game.sfx('levelup');
  for (let i = 0; i < 24; i++) {
    Game.spawnParticle(state, c.x + (Math.random() - 0.5) * 150, c.y - Math.random() * 150, (Math.random() - 0.5) * 30, -60 - Math.random() * 80, 0.8, '#8fe36b', 3, true);
  }
  // 解鎖新東西時城堡發出金光（不顯示文字）
  for (const id of Game.modsUnlockedAt(state.level)) Game.unlockMod(state, id);
  for (const id of Game.typesUnlockedAt(state.level)) Game.unlockType(state, id);
};

// 解鎖屬性：加入轉盤，並自動裝到空著的指針上（短針優先）
Game.unlockMod = function (state, id) {
  if (state.unlocked.includes(id)) return;
  state.unlocked.push(id);
  const hands = state.loadout.mods;
  const empty = hands.indexOf(null);
  if (empty >= 0) hands[empty] = id;
  const m = Game.ARROW_MODS[id];
  Game.sfx('unlock');
  Game.castleFlash(state);
};

// 解鎖主箭：加入錶盤中心的切換清單
Game.unlockType = function (state, id) {
  if (state.unlockedTypes.includes(id)) return;
  state.unlockedTypes.push(id);
  Game.sfx('unlock');
  Game.castleFlash(state);
};

// 城堡金光：持續 CASTLE_GLOW 秒，並灑出金色光點
Game.CASTLE_GLOW = 1.6;
Game.castleFlash = function (state) {
  state.castleGlow = Game.CASTLE_GLOW;
  const c = state.castle;
  for (let i = 0; i < 30; i++) {
    Game.spawnParticle(state, c.x + (Math.random() - 0.5) * 120, c.y - 60 - Math.random() * 110, (Math.random() - 0.5) * 50, -80 - Math.random() * 120, 1.1, '#ffd86b', 3, true);
  }
};

// 切換到下一個已解鎖的主箭
Game.cycleArrowType = function (state, lo) {
  lo = lo || state.loadout;
  const list = Game.TYPE_ORDER.filter(id => state.unlockedTypes.includes(id));
  const i = list.indexOf(lo.type);
  lo.type = list[(i + 1) % list.length];
};

// ---------- 副射擊手各自的箭（2026-12-12 使用者要求） ----------
// state.helperLoadouts[i]：null＝跟玩家一樣；物件＝自己的 { type, mods }
// state.editing：錶盤正在設定誰，-1＝玩家，0～3＝第幾名副射擊手
Game.helperCount = state => state.upLevel.helper || 0;
Game.helperLoadout = function (state, i) {
  const h = state.helperLoadouts && state.helperLoadouts[i];
  return h || state.loadout;
};
// write：要修改時傳 true，跟隨玩家的副射擊手會先複製一份玩家的箭變成自己的
Game.editLoadout = function (state, write) {
  const i = state.editing;
  if (i == null || i < 0 || i >= Game.helperCount(state)) return state.loadout;
  if (!state.helperLoadouts) state.helperLoadouts = [];
  if (!state.helperLoadouts[i]) {
    if (!write) return state.loadout;
    state.helperLoadouts[i] = { type: state.loadout.type, mods: state.loadout.mods.slice() };
  }
  return state.helperLoadouts[i];
};

// ---------- 儲存的組合（2026-12-12 使用者要求） ----------
// 4 格，存主箭與兩根指針；存在 localStorage，重新開始也保留。1～4 鍵直接換上（玩家）
Game.PRESET_COUNT = 4;
Game.presets = (function () {
  try { const v = JSON.parse(localStorage.getItem('yashou.presets')); if (Array.isArray(v)) return v.slice(0, 4); } catch (e) {}
  return [];
})();
function savePresets() { try { localStorage.setItem('yashou.presets', JSON.stringify(Game.presets)); } catch (e) {} }
Game.savePreset = function (state, k, lo) {
  Game.presets[k] = { type: lo.type, mods: lo.mods.slice() };
  savePresets();
  Game.sfx('buy');
};
// 把第 k 格套到 lo 上（還沒解鎖的主箭或屬性會略過）；回傳是否成功
Game.applyPreset = function (state, k, lo) {
  const pr = Game.presets[k];
  if (!pr) return false;
  lo = lo || state.loadout;
  if (state.unlockedTypes.includes(pr.type)) lo.type = pr.type;
  lo.mods = pr.mods.map(m => (m && state.unlocked.includes(m) ? m : null));
  Game.sfx('dial');
  return true;
};
const sameLoadout = (a, b) => a && b && a.type === b.type && a.mods[0] === b.mods[0] && a.mods[1] === b.mods[1];

// ---------- 右上角圖示按鈕（2026-12-08 使用者要求：鍵盤功能都能用滑鼠點，只畫圖示） ----------
// 由左到右：自動射擊(F)、音樂(N)、音效(M)、暫停(P)。游標停在按鈕上時下方顯示小提示
Game.TOP_BTNS = [
  { id: 'fullscreen', tip: '全螢幕', when: () => Game.isTouch && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) },
  { id: 'dial',  tip: '時鐘錶盤（右鍵）', when: s => s.mode === 'play' },
  { id: 'auto',  tip: '自動射擊（F）' },
  { id: 'music', tip: '音樂（N）' },
  { id: 'sound', tip: '音效（M）' },
  { id: 'pause', tip: '暫停（P）' },
  { id: 'restart', tip: '重新開始（R）', when: s => s.mode === 'over' || s.mode === 'win' }, // 只在結算畫面出現
];
Game.topBtnList = function (state) { return Game.TOP_BTNS.filter(b => !b.when || b.when(state)); };
Game.TOP_BTN = { size: 34, gap: 8, y: 16, right: 16 };
Game.TOP_BTN_TOUCH = { size: 50, gap: 10, y: 12, right: 14 }; // 手機上按鈕放大
Game.topBtnRect = function (i, n) {
  const b = Game.isTouch ? Game.TOP_BTN_TOUCH : Game.TOP_BTN;
  return { x: 1280 - b.right - (n - i) * b.size - (n - 1 - i) * b.gap, y: b.y, w: b.size, h: b.size };
};
Game.topBtnAt = function (state, mx, my) {
  const list = Game.topBtnList(state);
  for (let i = 0; i < list.length; i++) {
    const r = Game.topBtnRect(i, list.length);
    if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) return list[i].id;
  }
  return null;
};
// 按鈕是否為「開啟／啟用」狀態
function topBtnOn(state, id) {
  if (id === 'dial') return state.dial.open;
  if (id === 'auto') return Game.autoFire;
  if (id === 'music') return Game.musicOn && !Game.muted;
  if (id === 'sound') return !Game.muted;
  if (id === 'pause') return state.mode === 'paused';
  return false;
}
// 圖示（以 0,0 為中心，約 20px）
const TOP_ICONS = {
  auto(ctx, on) { // 準星＋連發箭頭
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -12); ctx.lineTo(0, -4); ctx.moveTo(0, 4); ctx.lineTo(0, 12);
    ctx.moveTo(-12, 0); ctx.lineTo(-4, 0); ctx.moveTo(4, 0); ctx.lineTo(12, 0);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
  },
  music(ctx, on) { // 八分音符
    ctx.beginPath(); ctx.ellipse(-4, 7, 4.5, 3.5, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, 5, 4.5, 3.5, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(0, -9); ctx.lineTo(10, -11); ctx.lineTo(10, 5); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(10, -10); ctx.stroke();
    if (!on) slash(ctx);
  },
  sound(ctx, on) { // 喇叭
    ctx.beginPath();
    ctx.moveTo(-10, -4); ctx.lineTo(-5, -4); ctx.lineTo(1, -9); ctx.lineTo(1, 9); ctx.lineTo(-5, 4); ctx.lineTo(-10, 4);
    ctx.closePath(); ctx.fill();
    if (on) {
      ctx.beginPath(); ctx.arc(2, 0, 6, -0.8, 0.8); ctx.stroke();
      ctx.beginPath(); ctx.arc(2, 0, 10, -0.8, 0.8); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(5, -5); ctx.lineTo(12, 5); ctx.moveTo(12, -5); ctx.lineTo(5, 5); ctx.stroke();
    }
  },
  dial(ctx) { // 時鐘：錶面＋短針、長針
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -7); ctx.moveTo(0, 0); ctx.lineTo(5, 3); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill();
  },
  fullscreen(ctx) { // 四個角
    const a = 10, b = 4;
    ctx.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.moveTo(sx * a, sy * (a - b)); ctx.lineTo(sx * a, sy * a); ctx.lineTo(sx * (a - b), sy * a);
    }
    ctx.stroke();
  },
  restart(ctx) { // 繞圈箭頭
    ctx.beginPath(); ctx.arc(0, 0, 8, -Math.PI * 0.35, Math.PI * 1.45); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, -10); ctx.lineTo(8.5, -3); ctx.lineTo(2, -5); ctx.closePath(); ctx.fill();
  },
  pause(ctx, on) { // 暫停中顯示「繼續」三角形，否則顯示暫停雙槓
    if (on) {
      ctx.beginPath(); ctx.moveTo(-6, -9); ctx.lineTo(9, 0); ctx.lineTo(-6, 9); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillRect(-7, -9, 5, 18); ctx.fillRect(2, -9, 5, 18);
    }
  },
};
function slash(ctx) {
  ctx.save(); ctx.strokeStyle = '#ff8a7a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-11, 11); ctx.lineTo(11, -11); ctx.stroke(); ctx.restore();
}
Game.drawTopButtons = function (ctx, state) {
  const hover = Game.topBtnAt(state, state.mouse.x, state.mouse.y);
  const list = Game.topBtnList(state);
  list.forEach((b, i) => {
    const r = Game.topBtnRect(i, list.length);
    const on = topBtnOn(state, b.id);
    const lit = on && (b.id === 'auto' || b.id === 'pause' || b.id === 'dial'); // 自動射擊、暫停、錶盤：開啟時亮綠
    ctx.fillStyle = lit ? 'rgba(90,170,80,0.85)' : (hover === b.id ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.35)');
    roundRect(ctx, r.x, r.y, r.w, r.h, 7); ctx.fill();
    ctx.strokeStyle = lit ? '#bff0a8' : 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    if (Game.isTouch) ctx.scale(1.35, 1.35);
    const col = lit ? '#fff' : (on || ['pause', 'restart', 'dial', 'fullscreen'].includes(b.id) ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.5)');
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.lineCap = 'round';
    TOP_ICONS[b.id](ctx, on);
    ctx.restore();
    if (hover === b.id && !Game.isTouch) { // 小提示（手機沒有游標停留，不顯示）
      ctx.font = '12px sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(b.tip, 1280 - Game.TOP_BTN.right, r.y + r.h + 18);
    }
  });
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------- 屬性圖示（錶盤上只畫圖示，不寫字） ----------
// 以 (x, y) 為中心、約 24px 大小的幾何圖示
const MOD_ICONS = {
  fire(ctx) { // 火焰
    ctx.beginPath();
    ctx.moveTo(0, 11);
    ctx.bezierCurveTo(-11, 9, -10, -2, -3, -6);
    ctx.bezierCurveTo(-4, -1, -1, 1, 0, -1);
    ctx.bezierCurveTo(1, -6, 3, -9, 2, -13);
    ctx.bezierCurveTo(10, -7, 11, 8, 0, 11);
    ctx.fill();
  },
  ice(ctx) { // 雪花
    ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.save(); ctx.rotate(i * Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 12);
      ctx.moveTo(-4, -9); ctx.lineTo(0, -6); ctx.lineTo(4, -9);
      ctx.moveTo(-4, 9); ctx.lineTo(0, 6); ctx.lineTo(4, 9);
      ctx.stroke(); ctx.restore();
    }
  },
  lead(ctx) { // 秤錘
    ctx.beginPath(); ctx.arc(0, -8, 4, 0, Math.PI * 2); ctx.lineWidth = 2.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(6, -4); ctx.lineTo(11, 11); ctx.lineTo(-11, 11); ctx.closePath(); ctx.fill();
  },
  explode(ctx) { // 爆裂星
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8, r = i % 2 ? 5 : 13;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
  },
  acid(ctx) { // 水滴與泡泡
    ctx.beginPath(); ctx.moveTo(-2, -12);
    ctx.bezierCurveTo(-4, -4, -10, 0, -10, 5);
    ctx.arc(-2, 5, 8, Math.PI, 0, true);
    ctx.bezierCurveTo(6, 0, 0, -4, -2, -12);
    ctx.fill();
    ctx.beginPath(); ctx.arc(8, -6, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(10, 2, 2, 0, Math.PI * 2); ctx.fill();
  },
  lightning(ctx) { // 閃電
    ctx.beginPath();
    ctx.moveTo(3, -13); ctx.lineTo(-7, 2); ctx.lineTo(-1, 2); ctx.lineTo(-4, 13); ctx.lineTo(7, -3); ctx.lineTo(1, -3); ctx.closePath();
    ctx.fill();
  },
  gravity(ctx) { // 向下的箭頭壓在地面
    ctx.beginPath(); ctx.moveTo(-4, -12); ctx.lineTo(4, -12); ctx.lineTo(4, -1); ctx.lineTo(9, -1); ctx.lineTo(0, 8); ctx.lineTo(-9, -1); ctx.lineTo(-4, -1); ctx.closePath(); ctx.fill();
    ctx.fillRect(-12, 10, 24, 3);
  },
  helium(ctx) { // 氣球
    ctx.beginPath(); ctx.ellipse(0, -4, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-2, 6); ctx.lineTo(2, 6); ctx.lineTo(0, 8); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(-4, 11, 1, 14); ctx.stroke();
  },
  teleport(ctx) { // 漩渦傳送門
    ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) { const a = i * 0.42, r = 2 + i * 0.28; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.stroke();
  },
  field(ctx) { // 同心圓的場
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
  },
  charm(ctx) { // 愛心
    ctx.beginPath(); ctx.arc(-5, -3, 6, 0, Math.PI * 2); ctx.arc(5, -3, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-10.5, 0); ctx.lineTo(10.5, 0); ctx.lineTo(0, 12); ctx.closePath(); ctx.fill();
  },
  time(ctx) { // 沙漏
    ctx.fillRect(-9, -13, 18, 3); ctx.fillRect(-9, 10, 18, 3);
    ctx.beginPath(); ctx.moveTo(-7, -10); ctx.lineTo(7, -10); ctx.lineTo(1, 0); ctx.lineTo(7, 10); ctx.lineTo(-7, 10); ctx.lineTo(-1, 0); ctx.closePath();
    ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4, 10); ctx.lineTo(4, 10); ctx.lineTo(0, 5); ctx.closePath(); ctx.fill();
  },
};
// ---------- 組合技圖示（55 種，2026-12-12）：深色圖形畫在組合顏色的圓上，座標約 ±13 ----------
const CI = {
  poly(c, pts, stroke) { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); stroke ? c.stroke() : c.fill(); },
  line(c, pts, w) { c.lineWidth = w || 2; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); },
  dot(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); },
  ring(c, x, y, r, w) { c.lineWidth = w || 2; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); },
  mini(c, id, x, y, s) { c.save(); c.translate(x, y); c.scale(s, s); MOD_ICONS[id](c); c.restore(); },
  flame(c, x, y, s) { c.save(); c.translate(x, y); c.scale(s, s); MOD_ICONS.fire(c); c.restore(); },
  bolt(c, x, y, s) { c.save(); c.translate(x, y); c.scale(s, s); MOD_ICONS.lightning(c); c.restore(); },
  heart(c, x, y, s) { c.save(); c.translate(x, y); c.scale(s, s); MOD_ICONS.charm(c); c.restore(); },
  drop(c, x, y, s) { c.save(); c.translate(x, y); c.scale(s, s); c.beginPath(); c.moveTo(0, -10); c.bezierCurveTo(-3, -4, -7, 0, -7, 4); c.arc(0, 4, 7, Math.PI, 0, true); c.bezierCurveTo(7, 0, 3, -4, 0, -10); c.fill(); c.restore(); },
  cloud(c, x, y, s) { c.save(); c.translate(x, y); c.scale(s, s); c.beginPath(); c.arc(-6, 2, 5, 0, Math.PI * 2); c.arc(0, -2, 7, 0, Math.PI * 2); c.arc(7, 2, 5, 0, Math.PI * 2); c.fill(); c.fillRect(-6, 2, 13, 5); c.restore(); },
  bomb(c, x, y, r) { CI.dot(c, x, y, r); CI.line(c, [[x + r * 0.6, y - r * 0.6], [x + r * 0.9, y - r * 1.1], [x + r * 1.3, y - r * 1.2]], 2); },
  arrow(c, x1, y1, x2, y2, w) { CI.line(c, [[x1, y1], [x2, y2]], w || 2.5); const a = Math.atan2(y2 - y1, x2 - x1); CI.poly(c, [[x2 + Math.cos(a) * 3, y2 + Math.sin(a) * 3], [x2 + Math.cos(a + 2.4) * 6, y2 + Math.sin(a + 2.4) * 6], [x2 + Math.cos(a - 2.4) * 6, y2 + Math.sin(a - 2.4) * 6]]); },
  star(c, x, y, r1, r2, n) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, r = i % 2 ? r2 : r1; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill(); },
  portal(c, x, y, rx, ry) { c.lineWidth = 2.5; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.stroke(); },
};
const COMBO_ICONS = {
  steam(c) { CI.cloud(c, 0, 5, 1.1); for (const x of [-5, 0, 5]) CI.line(c, [[x, -2], [x - 2, -6], [x + 1, -9], [x - 1, -13]], 1.8); },
  firebomb(c) { CI.bomb(c, -2, 3, 9); CI.flame(c, 9, -9, 0.35); },
  iceburst(c) { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; CI.poly(c, [[Math.cos(a) * 13, Math.sin(a) * 13], [Math.cos(a + 0.35) * 5, Math.sin(a + 0.35) * 5], [Math.cos(a - 0.35) * 5, Math.sin(a - 0.35) * 5]]); } CI.dot(c, 0, 0, 4); },
  absolutezero(c, bg) { c.fillRect(-3, -13, 6, 18); CI.dot(c, 0, 7, 6); c.fillStyle = bg; c.fillRect(-1, -11, 2, 14); CI.dot(c, 0, 7, 3); c.fillStyle = '#1a1a1a'; for (const y of [-9, -5, -1]) CI.line(c, [[4, y], [7, y]], 1.5); },
  thunderstorm(c) { CI.star(c, 0, 1, 9, 4, 8); CI.bolt(c, -9, -8, 0.4); CI.bolt(c, 9, -8, 0.4); CI.bolt(c, 0, 11, 0.35); },
  implosion(c) { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; CI.arrow(c, Math.cos(a) * 13, Math.sin(a) * 13, Math.cos(a) * 6, Math.sin(a) * 6, 2.2); } CI.dot(c, 0, 0, 3); },
  timebomb(c, bg) { CI.bomb(c, -1, 2, 10); c.strokeStyle = bg; c.fillStyle = bg; CI.ring(c, -1, 2, 6, 1.5); CI.line(c, [[-1, 2], [-1, -2]], 1.5); CI.line(c, [[-1, 2], [2, 3]], 1.5); },
  electrolysis(c, bg) { CI.drop(c, 0, 2, 1.25); c.fillStyle = bg; CI.bolt(c, 0, 5, 0.5); },
  thundercloud(c) { CI.cloud(c, 0, -5, 1.2); CI.bolt(c, 0, 8, 0.45); },
  weightless(c) { CI.dot(c, 0, 0, 5); CI.arrow(c, -9, 6, -9, -10, 2.2); CI.arrow(c, 9, -6, 9, 10, 2.2); },
  molten(c) { CI.poly(c, [[-5, -11], [5, -11], [9, -1], [-9, -1]]); for (const [x, l] of [[-6, 9], [0, 12], [6, 7]]) { CI.line(c, [[x, -1], [x, l - 2]], 3); CI.dot(c, x, l, 2.2); } },
  toxicsmoke(c, bg) { CI.dot(c, 0, -2, 9); c.fillRect(-5, 5, 10, 6); c.fillStyle = bg; CI.dot(c, -3.5, -2, 2.6); CI.dot(c, 3.5, -2, 2.6); c.fillRect(-2, 7, 1.5, 4); c.fillRect(1, 7, 1.5, 4); },
  plasma(c, bg) { CI.dot(c, 0, 0, 11); c.fillStyle = bg; CI.bolt(c, 0, 0, 0.62); c.strokeStyle = '#1a1a1a'; CI.ring(c, 0, 0, 13, 1.2); },
  meteor(c) { CI.dot(c, 5, 5, 7); CI.line(c, [[0, 0], [-12, -12]], 3); CI.line(c, [[4, -3], [-6, -13]], 2); CI.line(c, [[-3, 4], [-13, -6]], 2); },
  firegate(c) { CI.portal(c, 0, 2, 11, 7); CI.flame(c, 0, -2, 0.62); },
  hotair(c) { c.beginPath(); c.arc(0, -4, 9, Math.PI, 0); c.lineTo(4, 6); c.lineTo(-4, 6); c.closePath(); c.fill(); c.fillRect(-3, 9, 6, 4); CI.line(c, [[-4, 6], [-3, 9]], 1); CI.line(c, [[4, 6], [3, 9]], 1); },
  passion(c) { CI.heart(c, 0, 4, 0.75); CI.flame(c, -6, -7, 0.4); CI.flame(c, 6, -7, 0.4); CI.flame(c, 0, -10, 0.35); },
  eternalflame(c) {
    CI.flame(c, 0, -4, 0.62);
    c.lineWidth = 2; c.beginPath();
    for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI * 2, k = 1 + Math.sin(t) ** 2; c.lineTo(9 * Math.cos(t) / k, 9 + 9 * Math.sin(t) * Math.cos(t) / k); }
    c.stroke();
  },
  icicle(c) { CI.poly(c, [[-9, -12], [9, -12], [0, 13]]); CI.poly(c, [[-11, -12], [-5, -12], [-8, 0]]); },
  brittle(c, bg) { CI.poly(c, [[0, -12], [11, -6], [11, 6], [0, 12], [-11, 6], [-11, -6]]); c.strokeStyle = bg; CI.line(c, [[-2, -12], [1, -4], [-3, 1], [2, 6], [0, 12]], 2); CI.line(c, [[-3, 1], [-11, 3]], 1.6); },
  superconduct(c) { CI.bolt(c, -2, 1, 0.8); CI.mini(c, 'ice', 8, -8, 0.42); },
  iceberg(c) { CI.poly(c, [[-9, 0], [-3, -12], [2, -6], [6, -10], [10, 0]]); c.globalAlpha = 0.45; CI.poly(c, [[-11, 3], [12, 3], [6, 13], [-6, 12]]); c.globalAlpha = 1; CI.line(c, [[-13, 1.5], [13, 1.5]], 1.2); },
  frostgate(c) { CI.mini(c, 'teleport', 0, 0, 1); CI.mini(c, 'ice', 8, 8, 0.32); },
  icesculpture(c, bg) { c.fillRect(-9, -7, 18, 18); c.strokeStyle = bg; CI.line(c, [[-5, -3], [-1, -3]], 2); CI.line(c, [[-5, -3], [-5, 2]], 2); c.strokeStyle = '#1a1a1a'; CI.line(c, [[0, -7], [0, -13]], 1.5); CI.dot(c, 0, -13, 1.5); },
  frozenheart(c, bg) { CI.heart(c, 0, 0, 1.05); c.fillStyle = bg; c.strokeStyle = bg; CI.mini(c, 'ice', 0, -1, 0.42); },
  shrapnel(c) { CI.dot(c, 0, 0, 5); for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7 + 0.3; c.save(); c.translate(Math.cos(a) * 10, Math.sin(a) * 10); c.rotate(a); CI.poly(c, [[3, 0], [-2, -2], [-2, 2]]); c.restore(); } },
  leadpoison(c, bg) { c.fillRect(-3, -13, 6, 5); CI.poly(c, [[-3, -8], [3, -8], [10, 10], [-10, 10]]); c.fillStyle = bg; CI.drop(c, 0, 3, 0.55); },
  lightningrod(c) { c.fillRect(-1.5, -4, 3, 17); CI.poly(c, [[0, -8], [3, -3], [-3, -3]]); c.fillRect(-7, 11, 14, 2); CI.bolt(c, 7, -7, 0.45); },
  crushweight(c) { CI.mini(c, 'lead', 0, -3, 0.85); c.fillRect(-13, 10, 26, 2.5); CI.line(c, [[-12, 6], [-9, 8]], 1.5); CI.line(c, [[12, 6], [9, 8]], 1.5); },
  anchor(c) { CI.ring(c, 0, -10, 3, 2); CI.line(c, [[0, -7], [0, 11]], 2.5); CI.line(c, [[-6, -3], [6, -3]], 2.5); c.lineWidth = 2.5; c.beginPath(); c.arc(0, 2, 10, 0.25, Math.PI - 0.25); c.stroke(); CI.poly(c, [[-11, 2], [-7, 6], [-12, 7]]); CI.poly(c, [[11, 2], [7, 6], [12, 7]]); },
  ballast(c) { c.beginPath(); c.ellipse(0, -7, 6, 7, 0, 0, Math.PI * 2); c.fill(); CI.line(c, [[0, 0], [0, 5]], 1.2); CI.poly(c, [[-4, 5], [4, 5], [7, 13], [-7, 13]]); },
  heavylove(c) { CI.heart(c, 0, -2, 0.85); c.fillRect(-12, 10, 24, 2.5); CI.line(c, [[-12, 5], [-9, 7]], 1.5); CI.line(c, [[12, 5], [9, 7]], 1.5); },
  sluggish(c, bg) { CI.dot(c, 2, -1, 8); c.strokeStyle = bg; c.lineWidth = 1.6; c.beginPath(); for (let i = 0; i <= 30; i++) { const a = i * 0.4, r = 1 + i * 0.2; c.lineTo(2 + Math.cos(a) * r, -1 + Math.sin(a) * r); } c.stroke(); c.fillStyle = '#1a1a1a'; c.fillRect(-12, 7, 24, 4); CI.line(c, [[-10, 7], [-12, 1]], 1.5); CI.line(c, [[-8, 7], [-8, 1]], 1.5); },
  acidbomb(c, bg) { CI.bomb(c, -1, 2, 10); c.fillStyle = bg; CI.drop(c, -1, 2, 0.6); },
  rift(c) { CI.poly(c, [[-1, -13], [4, -6], [0, -3], [5, 3], [1, 6], [3, 13], [-3, 6], [0, 2], [-5, -3], [-1, -6]]); },
  blastwave(c) { CI.dot(c, 0, 9, 3.5); c.lineWidth = 2.2; for (const r of [7, 12, 17]) { c.beginPath(); c.arc(0, 9, r, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); } },
  frenzy(c) { for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 - Math.PI / 2; CI.heart(c, Math.cos(a) * 7, Math.sin(a) * 7 + 1, 0.42); } c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, 12, 0.2, 1.4); c.stroke(); c.beginPath(); c.arc(0, 0, 12, Math.PI + 0.2, Math.PI + 1.4); c.stroke(); },
  acidswamp(c) { c.beginPath(); c.ellipse(0, 7, 13, 5, 0, 0, Math.PI * 2); c.fill(); CI.ring(c, -4, -3, 3, 1.8); CI.ring(c, 4, -8, 2.2, 1.6); CI.ring(c, 6, 0, 1.6, 1.4); },
  dissolve(c) { c.beginPath(); c.moveTo(0, -12); c.lineTo(10, -8); c.lineTo(10, 0); c.quadraticCurveTo(9, 8, 0, 12); c.quadraticCurveTo(-9, 8, -10, 0); c.lineTo(-10, -8); c.closePath(); c.fill(); for (const [x, y] of [[-6, 11], [4, 13]]) CI.drop(c, x, y, 0.3); },
  acidrain(c) { CI.cloud(c, 0, -6, 1.15); for (const [x, y] of [[-7, 7], [0, 11], [7, 7]]) CI.drop(c, x, y, 0.35); },
  corrosivekiss(c, bg) { c.beginPath(); c.moveTo(-12, 0); c.quadraticCurveTo(-6, -9, 0, -4); c.quadraticCurveTo(6, -9, 12, 0); c.quadraticCurveTo(0, 12, -12, 0); c.fill(); c.strokeStyle = bg; CI.line(c, [[-10, 0], [0, 2], [10, 0]], 1.5); c.fillStyle = '#1a1a1a'; CI.drop(c, 4, 11, 0.3); },
  fastcorrode(c) { CI.drop(c, 4, 1, 1.05); for (const y of [-4, 1, 6]) CI.line(c, [[-13, y], [-6, y]], 2); },
  magstorm(c, bg) { c.lineWidth = 6; c.lineCap = 'butt'; c.beginPath(); c.arc(0, -2, 8, 0, Math.PI, true); c.stroke(); c.fillRect(-11, -2, 6, 8); c.fillRect(5, -2, 6, 8); c.fillStyle = bg; c.fillRect(-11, 3, 6, 3); c.fillRect(5, 3, 6, 3); c.fillStyle = '#1a1a1a'; CI.bolt(c, 0, 8, 0.38); },
  blinkchain(c) { CI.portal(c, -8, 0, 4, 9); CI.portal(c, 8, 0, 4, 9); CI.line(c, [[-5, -4], [-1, 2], [1, -2], [5, 4]], 2.2); },
  telepathy(c) { CI.dot(c, 0, 0, 5); c.lineWidth = 2; for (const r of [8, 12]) { c.beginPath(); c.arc(0, 0, r, -0.7, 0.7); c.stroke(); c.beginPath(); c.arc(0, 0, r, Math.PI - 0.7, Math.PI + 0.7); c.stroke(); } },
  echo(c) { c.globalAlpha = 0.4; CI.bolt(c, 5, -1, 0.85); c.globalAlpha = 1; CI.bolt(c, -4, 1, 0.85); },
  skyfall(c) { CI.portal(c, 0, -10, 9, 3); CI.arrow(c, 0, -6, 0, 6, 3); c.fillRect(-12, 10, 24, 2.5); },
  attraction(c) { CI.heart(c, 0, 0, 0.55); CI.arrow(c, -13, 0, -8, 0, 2); CI.arrow(c, 13, 0, 8, 0, 2); CI.arrow(c, 0, 13, 0, 8, 2); },
  stasis(c) { CI.ring(c, 0, 0, 11, 2.5); c.fillRect(-5, -5, 3.5, 10); c.fillRect(1.5, -5, 3.5, 10); },
  skyport(c) { CI.portal(c, 0, -9, 9, 3); CI.arrow(c, 0, 12, 0, -3, 3); },
  infiltrator(c, bg) { c.beginPath(); c.moveTo(-13, -4); c.quadraticCurveTo(0, -9, 13, -4); c.quadraticCurveTo(12, 6, 3, 4); c.lineTo(0, 1); c.lineTo(-3, 4); c.quadraticCurveTo(-12, 6, -13, -4); c.fill(); c.fillStyle = bg; c.beginPath(); c.ellipse(-6, -1, 3.5, 2.2, 0, 0, Math.PI * 2); c.ellipse(6, -1, 3.5, 2.2, 0, 0, Math.PI * 2); c.fill(); },
  rewind(c) { CI.poly(c, [[-12, 0], [0, -9], [0, 9]]); CI.poly(c, [[0, 0], [12, -9], [12, 9]]); },
  lovebubble(c) { CI.heart(c, 0, -4, 0.85); CI.line(c, [[0, 6], [-2, 9], [1, 13]], 1.4); },
  slowmo(c, bg) { c.beginPath(); c.arc(0, 2, 9, Math.PI, 0); c.fill(); c.fillRect(-11, 2, 22, 2); CI.dot(c, 11, 0, 3); c.fillRect(-7, 4, 3, 5); c.fillRect(4, 4, 3, 5); c.strokeStyle = bg; CI.line(c, [[-5, -3], [0, -6], [5, -3]], 1.4); CI.line(c, [[0, -6], [0, 1]], 1.4); },
  eternallove(c) {
    c.lineWidth = 2.5; c.beginPath();
    for (let i = 0; i <= 50; i++) { const t = i / 50 * Math.PI * 2, k = 1 + Math.sin(t) ** 2; c.lineTo(12 * Math.cos(t) / k, 12 * Math.sin(t) * Math.cos(t) / k); }
    c.stroke(); CI.heart(c, 0, -1, 0.4);
  },
};
// 畫組合技圖示：r 是外圓半徑
function drawComboIcon(ctx, combo, x, y, r) {
  const f = COMBO_ICONS[combo.id];
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = combo.color;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  if (f) {
    ctx.scale(r / 17, r / 17);
    ctx.fillStyle = '#1a1a1a'; ctx.strokeStyle = '#1a1a1a';
    f(ctx, combo.color);
  }
  ctx.restore();
}
Game.drawComboIcon = drawComboIcon;
function drawModIcon(ctx, id, x, y, color) {
  const f = MOD_ICONS[id];
  if (!f) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color; ctx.strokeStyle = color;
  f(ctx);
  ctx.restore();
}
// 鎖頭圖示（尚未解鎖）
function drawLockIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#778'; ctx.fillStyle = '#778'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, -3, 6, Math.PI, 0); ctx.lineTo(6, 1); ctx.moveTo(-6, 1); ctx.lineTo(-6, -3); ctx.stroke();
  roundRect(ctx, -9, 0, 18, 13, 3); ctx.fill();
  ctx.fillStyle = '#141a26';
  ctx.beginPath(); ctx.arc(0, 5, 2, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(-1, 5, 2, 5);
  ctx.restore();
}

// ---------- 時鐘轉盤 ----------
Game.DIAL = { x: 600, y: 330, r: 150, inner: 50, btnR: 208, outer: 236, typeBtnY: 84 };
Game.dialSlotAngle = function (i) { return -Math.PI / 2 + i * Math.PI * 2 / Game.DIAL_ORDER.length; };
function dialPoint(i, rad) {
  const a = Game.dialSlotAngle(i);
  return { x: Game.DIAL.x + Math.cos(a) * rad, y: Game.DIAL.y + Math.sin(a) * rad };
}

// 依游標位置找出指向的東西：{ center } / { upgrade: id } / { id } / null
Game.dialHover = function (mx, my) {
  const d = Game.DIAL;
  const dx = mx - d.x, dy = my - d.y;
  const dist = Math.hypot(dx, dy);
  if (Math.hypot(mx - d.x, my - (d.y + d.typeBtnY)) < 20) return { typeUp: true };
  if (dist < d.inner) return { center: true };
  if (dist > d.outer + 10) return null;
  const n = Game.DIAL_ORDER.length;
  let a = Math.atan2(dy, dx) + Math.PI / 2;
  a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const i = Math.round(a / (Math.PI * 2 / n)) % n;
  const id = Game.DIAL_ORDER[i];
  if (!id) return null;
  if (dist > d.btnR - 20) return { upgrade: id };
  return { id };
};

// 錶盤右側的強化面板（城堡與弓）
Game.SHOP = { x: 880, y: 150, w: 360, rowH: 64, headH: 50 };
Game.shopHover = function (mx, my) {
  const p = Game.SHOP;
  if (mx < p.x || mx > p.x + p.w) return -1;
  const i = Math.floor((my - p.y - p.headH) / p.rowH);
  return i >= 0 && i < Game.CASTLE_UPGRADES.length ? i : -1;
};

// 在轉盤上點擊：外圈金幣鈕＝強化；屬性＝設定目前輪到的指針；中心＝切換主箭
Game.dialClick = function (state, mx, my) {
  if (leftPanelClick(state, mx, my)) return;
  const si = Game.shopHover(mx, my);
  if (si >= 0) {
    if (Game.buyCastleUpgrade(state, Game.CASTLE_UPGRADES[si])) state.dial.pulse = { id: 'shop' + si, t: 0.3 };
    return;
  }
  const h = Game.dialHover(mx, my);
  if (!h) return;
  const lo = Game.editLoadout(state, !h.typeUp && !h.upgrade);
  const hands = lo.mods;
  if (h.typeUp) {
    if (Game.buyTypeUpgrade(state, lo.type)) state.dial.pulse = { id: 'center', t: 0.3 };
    return;
  }
  if (h.center) { Game.cycleArrowType(state, lo); state.dial.pulse = { id: 'center', t: 0.3 }; return; }
  if (h.upgrade) {
    if (Game.buyModUpgrade(state, h.upgrade)) state.dial.pulse = { id: h.upgrade, t: 0.3 };
    return;
  }
  if (!state.unlocked.includes(h.id)) return;
  const k = state.dial.next;
  if (hands[1 - k] === h.id) hands[1 - k] = hands[k]; // 已在另一根指針上：兩根交換
  hands[k] = h.id;
  state.dial.next = 1 - k;
};

// ---------- 繪製 ----------

function bar(ctx, x, y, w, h, ratio, fg, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fg;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, ratio)), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (label) {
    ctx.fillStyle = '#fff';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }
}

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

Game.drawHUD = function (ctx, state) {
  const W = state.W;
  // 經驗條（畫面頂端）
  const need = Game.xpToNext(state.level);
  bar(ctx, 0, 0, W, 10, state.xp / need, '#4fc3f7');
  // 左上：時間、等級、金幣（擊殺數只在結算畫面顯示）
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(fmtTime(state.time), 16, 40);
  ctx.font = '16px sans-serif';
  ctx.fillText(`等級 ${state.level}`, 16, 64);
  // 金幣（拾取時閃一下）
  const gx = 16 + ctx.measureText(`等級 ${state.level}　`).width;
  drawCoinIcon(ctx, gx + 7, 58, state.goldFlash > 0 ? 8 : 6.5);
  ctx.fillStyle = state.goldFlash > 0 ? '#fff3b0' : '#f2c94c';
  ctx.fillText(String(state.gold), gx + 18, 64);
  // 限時分裂箭：剩餘時間條
  if (state.splitT > 0) {
    ctx.fillStyle = '#6fa8dc'; ctx.font = 'bold 14px sans-serif';
    ctx.fillText('分裂箭', 16, 88);
    bar(ctx, 70, 78, 90, 8, Math.min(1, state.splitT / Game.SPLIT_BUFF.duration), '#6fa8dc', '');
  }
  // 中上：城堡 HP
  const c = state.castle;
  bar(ctx, W / 2 - 160, 22, 320, 20, c.hp / c.maxHp, c.hp / c.maxHp > 0.3 ? '#6fcf6a' : '#e8574a',
    `城堡 HP ${Math.ceil(c.hp)} / ${c.maxHp}`);
  // 右上：剩餘時間
  ctx.textAlign = 'right';
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  // 右上：只在需要時顯示狀態（不顯示剩餘時間，使用者要求）
  // 圖示按鈕列（暫停畫面與結算畫面另外再畫一次，蓋在遮罩上）
  Game.drawTopButtons(ctx, state);
  ctx.textAlign = 'right'; ctx.font = '16px sans-serif';
  const lines = [];
  if (state.endless) lines.push([`無盡模式 第 ${Math.floor(state.time / Game.RUN_LENGTH) + 1} 輪`, '#ffe27a']);
  else if (state.time >= Game.RUN_LENGTH) lines.push(['擊敗最後的 Boss 即可通關', '#ff7a5c']);
  lines.forEach(([text, color], i) => { ctx.fillStyle = color; ctx.fillText(text, W - 16, 90 + i * 22); });

  // Boss 血條（含護盾）
  if (state.boss && !state.boss.dead) {
    const b = state.boss, bt = Game.ENEMY_TYPES[b.type];
    bar(ctx, W / 2 - 260, 52, 520, 16, b.hp / b.maxHp, '#c0392b', '');
    if (b.maxShield) {
      ctx.fillStyle = 'rgba(94,240,255,0.8)';
      ctx.fillRect(W / 2 - 260, 68, 520 * (b.shield / b.maxShield), 4);
    }
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd1c8';
    ctx.fillText(bt.name, W / 2, 88);
  }

  // 解鎖提示
  if (state.banner && !state.dial.open) {
    const b = state.banner;
    ctx.globalAlpha = Math.min(1, b.life);
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(b.text).width + 40;
    ctx.fillRect(W / 2 - w / 2, 110, w, 44);
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, W / 2, 141);
    ctx.globalAlpha = 1;
  }
};

function overlay(ctx, state, alpha) {
  ctx.fillStyle = `rgba(8,10,16,${alpha})`;
  ctx.fillRect(0, 0, state.W, state.H);
}

function centerText(ctx, text, x, y, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
}

function drawCoinIcon(ctx, x, y, r) {
  ctx.fillStyle = '#f2c94c';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3b0';
  ctx.fillRect(x - r * 0.35, y - r * 0.55, r * 0.4, r * 0.4);
}

// 主箭小圖示：依支數畫成扇形
function drawArrowIcon(ctx, x, y, type) {
  const n = type.count;
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 4 + (k - (n - 1) / 2) * 0.35;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.strokeStyle = type.shaft; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(10, 0); ctx.stroke();
    ctx.fillStyle = type.color;
    ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(8, -4); ctx.lineTo(8, 4); ctx.closePath(); ctx.fill();
    if (type.hits > 1) { ctx.fillRect(-2, -5, 2, 10); ctx.fillRect(3, -5, 2, 10); } // 穿透：兩道橫線
    ctx.restore();
  }
}

// 圓形金幣鈕：顯示花費（買不起變灰、滿級顯示 MAX）；label 顯示在按鈕上方
function drawCostButton(ctx, x, y, cost, gold, hovered, label) {
  const can = cost != null && gold >= cost;
  ctx.fillStyle = cost == null ? 'rgba(255,255,255,0.06)' : can ? (hovered ? '#3a3320' : '#2a2618') : 'rgba(255,255,255,0.05)';
  ctx.strokeStyle = can ? '#f2c94c' : 'rgba(255,255,255,0.15)';
  ctx.lineWidth = hovered && can ? 2.5 : 1.5;
  ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (cost == null) centerText(ctx, 'MAX', x, y + 4, 'bold 10px sans-serif', '#8899b5');
  else {
    drawCoinIcon(ctx, x, y - 5, 4);
    centerText(ctx, String(cost), x, y + 10, 'bold 11px sans-serif', can ? '#f2c94c' : '#778');
  }
  if (label) centerText(ctx, label, x, y - 22, 'bold 11px sans-serif', '#c9b27a');
}

// 錶盤右側：金幣與城堡／弓的強化
function drawShop(ctx, state) {
  const p = Game.SHOP;
  const hi = Game.shopHover(state.mouse.x, state.mouse.y);
  const h = p.headH + p.rowH * Game.CASTLE_UPGRADES.length + 10;
  ctx.fillStyle = '#141a26';
  ctx.fillRect(p.x, p.y, p.w, h);
  ctx.strokeStyle = '#c9b27a'; ctx.lineWidth = 2;
  ctx.strokeRect(p.x, p.y, p.w, h);
  drawCoinIcon(ctx, p.x + 26, p.y + 26, 9);
  ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#f2c94c';
  ctx.fillText(String(state.gold), p.x + 44, p.y + 34);
  Game.CASTLE_UPGRADES.forEach((u, i) => {
    const y = p.y + p.headH + i * p.rowH;
    const cost = Game.castleUpgradeCost(state, u);
    const lv = state.upLevel[u.id] || 0;
    const pulse = state.dial.pulse && state.dial.pulse.id === 'shop' + i;
    if (hi === i || pulse) { ctx.fillStyle = pulse ? 'rgba(242,201,76,0.18)' : 'rgba(255,255,255,0.05)'; ctx.fillRect(p.x + 4, y, p.w - 8, p.rowH - 4); }
    ctx.textAlign = 'left';
    ctx.font = 'bold 17px sans-serif'; ctx.fillStyle = '#f4efe2';
    ctx.fillText(u.name, p.x + 16, y + 24);
    ctx.font = '13px sans-serif'; ctx.fillStyle = '#9aa6bd';
    ctx.fillText(u.desc, p.x + 16, y + 46);
    for (let k = 0; k < u.max; k++) {
      ctx.fillStyle = k < lv ? '#c9b27a' : 'rgba(255,255,255,0.12)';
      ctx.fillRect(p.x + 130 + k * 13, y + 14, 9, 9);
    }
    drawCostButton(ctx, p.x + p.w - 32, y + 28, cost, state.gold, hi === i, null);
  });
}

// 文字自動換行（中文逐字斷行），回傳畫了幾行
function wrapText(ctx, text, x, y, maxW, lineH) {
  let line = '', n = 0;
  for (const ch of text) {
    if (line && ctx.measureText(line + ch).width > maxW) { ctx.fillText(line, x, y + n * lineH); n++; line = ch; }
    else line += ch;
  }
  if (line) { ctx.fillText(line, x, y + n * lineH); n++; }
  return n;
}

// 錶盤左側：目前的箭（主箭、短針、長針）與組合技效果
Game.COMBO_PANEL = { x: 24, y: 150, w: 320 };
let comboPanelBottom = 400;
function drawComboPanel(ctx, state) {
  const p = Game.COMBO_PANEL, pad = 16, tw = p.w - pad * 2 - 40;
  const lo = Game.editLoadout(state);
  const hands = lo.mods;
  const combo = Game.comboFor(hands);
  const type = Game.ARROW_TYPES[lo.type];
  // 先量高度：用離屏的量測（同一個 ctx，先不畫）
  ctx.font = '13px sans-serif';
  const lines = t => { let w = 0, n = 1, line = ''; for (const ch of t) { if (line && ctx.measureText(line + ch).width > tw) { n++; line = ch; } else line += ch; } return n; };
  const rows = [hands[0], hands[1]].map((id, i) => ({ id, label: i ? '長針' : '短針' }));
  let h = 58;
  for (const r of rows) h += r.id ? 30 + lines(Game.ARROW_MODS[r.id].desc) * 18 : 34;
  ctx.font = '14px sans-serif';
  const comboH = combo ? 64 + lines(combo.desc) * 20 : 40;
  h += comboH + 14;
  // 外框
  ctx.fillStyle = '#141a26';
  ctx.fillRect(p.x, p.y, p.w, h);
  ctx.strokeStyle = '#c9b27a'; ctx.lineWidth = 2;
  ctx.strokeRect(p.x, p.y, p.w, h);
  comboPanelBottom = p.y + h;
  // 主箭
  drawArrowIcon(ctx, p.x + 32, p.y + 30, type);
  ctx.textAlign = 'left';
  ctx.font = 'bold 19px sans-serif'; ctx.fillStyle = '#f4efe2';
  ctx.fillText(type.name, p.x + 60, p.y + 36);
  let y = p.y + 58;
  // 短針、長針
  for (const r of rows) {
    ctx.textAlign = 'left';
    if (!r.id) {
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 2; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(p.x + pad + 14, y + 12, 13, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = '14px sans-serif'; ctx.fillStyle = '#778';
      ctx.fillText('未設定', p.x + pad + 40, y + 17);
      y += 34; continue;
    }
    const m = Game.ARROW_MODS[r.id];
    ctx.fillStyle = m.color;
    ctx.beginPath(); ctx.arc(p.x + pad + 14, y + 14, 14, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(p.x + pad + 14, y + 14); ctx.scale(0.62, 0.62);
    drawModIcon(ctx, r.id, 0, -2, '#1a1a1a'); ctx.restore();
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px sans-serif'; ctx.fillStyle = m.color;
    ctx.fillText(m.name, p.x + pad + 40, y + 12);
    ctx.font = '13px sans-serif'; ctx.fillStyle = '#b8c0d0';
    const n = wrapText(ctx, m.desc, p.x + pad + 40, y + 31, tw, 18);
    y += 30 + n * 18;
  }
  // 分隔線
  y += 4;
  ctx.strokeStyle = 'rgba(201,178,122,0.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(p.x + pad, y); ctx.lineTo(p.x + p.w - pad, y); ctx.stroke();
  y += 10;
  // 組合技
  ctx.textAlign = 'left';
  if (combo) {
    ctx.fillStyle = combo.color; ctx.globalAlpha = 0.12;
    ctx.fillRect(p.x + 6, y - 4, p.w - 12, comboH);
    ctx.globalAlpha = 1;
    drawComboIcon(ctx, combo, p.x + pad + 20, y + 24, 22);
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = '#c9b27a';
    ctx.fillText('組合技', p.x + pad + 52, y + 14);
    ctx.font = 'bold 20px sans-serif'; ctx.fillStyle = combo.color;
    ctx.fillText(combo.name, p.x + pad + 52, y + 38);
    ctx.font = '14px sans-serif'; ctx.fillStyle = '#e4e4e4';
    wrapText(ctx, combo.desc, p.x + pad, y + 70, p.w - pad * 2, 20);
  } else {
    ctx.font = '14px sans-serif'; ctx.fillStyle = '#778';
    const msg = !(hands[0] && hands[1]) ? '設定兩根指針可觸發組合技'
      : hands.includes('field') ? '場會把另一個屬性變成範圍效果' : '這兩個屬性沒有組合技';
    ctx.fillText(msg, p.x + pad, y + 22);
  }
}

// ---------- 錶盤左側：設定對象分頁（玩家／副射擊手）與儲存的組合 ----------
// 位置每次繪製時算好，點擊時沿用
let leftRects = { tabs: [], link: null, slots: [] };
const inRect = (r, x, y) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

// 小弓圖示（玩家分頁）
function drawBowIcon(ctx, x, y, color) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-4, 0, 11, -Math.PI / 2.6, Math.PI / 2.6); ctx.stroke();
  ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-4 + 11 * Math.cos(Math.PI / 2.6), -11 * Math.sin(Math.PI / 2.6)); ctx.lineTo(-4 + 11 * Math.cos(Math.PI / 2.6), 11 * Math.sin(Math.PI / 2.6)); ctx.stroke();
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(11, 0); ctx.stroke();
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(8, -3.5); ctx.lineTo(8, 3.5); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// 小人圖示＋號碼（副射擊手分頁）
function drawHelperIcon(ctx, x, y, n, color) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(-3, -6, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-7.5, -1, 9, 11);
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(n), 9, 3);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}
// 鏈結圖示（同步玩家）
function drawLinkIcon(ctx, x, y, color, on) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 4);
  ctx.strokeStyle = color; ctx.lineWidth = 2.2;
  roundRect(ctx, -10, -4, 11, 8, 4); ctx.stroke();
  roundRect(ctx, -1, -4, 11, 8, 4); ctx.stroke();
  ctx.restore();
  if (!on) { ctx.strokeStyle = '#e06060'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 9, y + 9); ctx.lineTo(x + 9, y - 9); ctx.stroke(); }
}
// 存檔圖示：箭頭往下放進托盤
function drawSaveIcon(ctx, x, y, color) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-9, 2); ctx.lineTo(-9, 9); ctx.lineTo(9, 9); ctx.lineTo(9, 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(-5, 0); ctx.lineTo(5, 0); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// 縮小的一組箭：主箭＋兩個屬性泡泡（或組合技圖示）
function drawLoadoutChip(ctx, state, lo, x, y) {
  const combo = Game.comboFor(lo.mods);
  if (combo) Game.drawComboIcon(ctx, combo, x + 14, y, 14);
  else lo.mods.forEach((m, k) => {
    const cx = x + 6 + k * 16;
    if (!m) { ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, y, 7, 0, Math.PI * 2); ctx.stroke(); return; }
    const locked = !state.unlocked.includes(m);
    ctx.fillStyle = locked ? '#556' : Game.ARROW_MODS[m].color;
    ctx.beginPath(); ctx.arc(cx, y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(cx, y); ctx.scale(0.42, 0.42); if (!locked) drawModIcon(ctx, m, 0, -2, '#1a1a1a'); ctx.restore();
  });
  const t = Game.ARROW_TYPES[lo.type];
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = combo ? combo.color : '#ddd';
  const name = combo ? combo.name : lo.mods.filter(Boolean).map(m => Game.ARROW_MODS[m].name).join('＋') || '無屬性';
  ctx.fillText(name, x + 36, y - 1);
  ctx.font = '11px sans-serif'; ctx.fillStyle = '#8a93a6';
  ctx.fillText(t.name, x + 36, y + 13);
}

function drawLeftExtras(ctx, state) {
  const p = Game.COMBO_PANEL;
  const n = Game.helperCount(state);
  const editing = state.editing >= 0 && state.editing < n ? state.editing : -1;
  const mx = state.mouse.x, my = state.mouse.y;
  leftRects = { tabs: [], link: null, slots: [] };
  // 分頁：玩家＋已有的副射擊手（沒有副射擊手時不顯示）
  if (n > 0) {
    for (let i = -1; i < n; i++) {
      const r = { x: p.x + (i + 1) * 54, y: p.y - 44, w: 48, h: 38, i };
      leftRects.tabs.push(r);
      const on = i === editing, hov = inRect(r, mx, my);
      ctx.fillStyle = on ? '#2a3348' : hov ? '#1d2433' : '#141a26';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = on ? '#c9b27a' : 'rgba(201,178,122,0.35)'; ctx.lineWidth = on ? 2 : 1;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      const col = on ? '#f4efe2' : '#8a93a6';
      if (i < 0) drawBowIcon(ctx, r.x + r.w / 2 + 1, r.y + r.h / 2, col);
      else {
        drawHelperIcon(ctx, r.x + r.w / 2 - 2, r.y + r.h / 2 + 1, i + 1, col);
        // 跟隨玩家的副射擊手：右上角小鏈結點
        if (!(state.helperLoadouts && state.helperLoadouts[i])) { ctx.fillStyle = '#c9b27a'; ctx.beginPath(); ctx.arc(r.x + r.w - 6, r.y + 6, 3, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    // 正在設定副射擊手：面板右上角顯示「同步玩家」開關
    if (editing >= 0) {
      const linked = !(state.helperLoadouts && state.helperLoadouts[editing]);
      const r = { x: p.x + p.w - 40, y: p.y + 10, w: 30, h: 30 };
      leftRects.link = r;
      if (inRect(r, mx, my)) { ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(r.x, r.y, r.w, r.h); }
      drawLinkIcon(ctx, r.x + r.w / 2, r.y + r.h / 2, linked ? '#c9b27a' : '#778', linked);
    }
  }
  // 儲存的組合
  const lo = Game.editLoadout(state);
  const top = Math.max(comboPanelBottom + 10, 476), rowH = 44; // 固定位置，不隨上方說明長短跳動
  ctx.fillStyle = '#141a26';
  ctx.fillRect(p.x, top, p.w, rowH * Game.PRESET_COUNT + 8);
  ctx.strokeStyle = '#c9b27a'; ctx.lineWidth = 2;
  ctx.strokeRect(p.x, top, p.w, rowH * Game.PRESET_COUNT + 8);
  for (let k = 0; k < Game.PRESET_COUNT; k++) {
    const y = top + 4 + k * rowH;
    const slot = { x: p.x + 4, y, w: p.w - 52, h: rowH - 4 };
    const save = { x: p.x + p.w - 46, y, w: 42, h: rowH - 4 };
    leftRects.slots.push({ slot, save, k });
    const pr = Game.presets[k];
    const active = pr && sameLoadout(pr, lo);
    const pulse = state.dial.pulse && state.dial.pulse.id === 'preset' + k;
    if (active || pulse) { ctx.fillStyle = pulse ? 'rgba(242,201,76,0.2)' : 'rgba(201,178,122,0.12)'; ctx.fillRect(slot.x, slot.y, slot.w, slot.h); }
    else if (inRect(slot, mx, my)) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(slot.x, slot.y, slot.w, slot.h); }
    // 快捷鍵號碼（觸控時不顯示）
    ctx.textAlign = 'center'; ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = '#c9b27a';
    if (!Game.isTouch) ctx.fillText(String(k + 1), slot.x + 12, y + 25);
    if (pr) drawLoadoutChip(ctx, state, pr, slot.x + 26, y + 18);
    else {
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
      ctx.strokeRect(slot.x + 26, y + 6, slot.w - 34, slot.h - 12); ctx.setLineDash([]);
    }
    if (inRect(save, mx, my)) { ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(save.x, save.y, save.w, save.h); }
    drawSaveIcon(ctx, save.x + save.w / 2, save.y + save.h / 2, inRect(save, mx, my) ? '#f2c94c' : '#c9b27a');
  }
  // 游標提示
  let tip = null;
  for (const r of leftRects.tabs) if (inRect(r, mx, my)) tip = r.i < 0 ? '設定自己的箭' : `設定副射擊手 ${r.i + 1} 的箭`;
  if (inRect(leftRects.link, mx, my)) tip = state.helperLoadouts && state.helperLoadouts[editing] ? '改回和自己相同的箭' : '和自己相同（點錶盤即可改成自己的箭）';
  for (const s2 of leftRects.slots) {
    if (inRect(s2.save, mx, my)) tip = '把目前的箭存到這一格';
    else if (inRect(s2.slot, mx, my)) tip = Game.presets[s2.k] ? '換上這組箭' : '空格：點右邊的存檔鈕儲存';
  }
  if (tip && !Game.isTouch) {
    ctx.font = '13px sans-serif';
    const w = ctx.measureText(tip).width + 16;
    const tx = Math.min(mx + 14, Game.DIAL.x - Game.DIAL.outer - w), ty = my + 18;
    ctx.fillStyle = 'rgba(14,18,28,0.95)'; ctx.fillRect(tx, ty, w, 24);
    ctx.strokeStyle = 'rgba(201,178,122,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(tx, ty, w, 24);
    ctx.textAlign = 'left'; ctx.fillStyle = '#ddd'; ctx.fillText(tip, tx + 8, ty + 17);
  }
}

function leftPanelClick(state, mx, my) {
  for (const r of leftRects.tabs) if (inRect(r, mx, my)) { state.editing = r.i; Game.sfx('dial'); return true; }
  if (inRect(leftRects.link, mx, my)) {
    const i = state.editing;
    if (state.helperLoadouts && state.helperLoadouts[i]) state.helperLoadouts[i] = null; // 改回跟隨玩家
    Game.sfx('dial');
    return true;
  }
  for (const s2 of leftRects.slots) {
    const lo = Game.editLoadout(state, inRect(s2.slot, mx, my) && !!Game.presets[s2.k]);
    if (inRect(s2.save, mx, my)) { Game.savePreset(state, s2.k, lo); state.dial.pulse = { id: 'preset' + s2.k, t: 0.3 }; return true; }
    if (inRect(s2.slot, mx, my)) {
      if (Game.applyPreset(state, s2.k, lo)) state.dial.pulse = { id: 'preset' + s2.k, t: 0.3 };
      return true;
    }
  }
  return false;
}

Game.drawDial = function (ctx, state) {
  const d = Game.DIAL;
  const lo = Game.editLoadout(state);
  const hands = lo.mods;
  const hover = Game.dialHover(state.mouse.x, state.mouse.y);
  const n = Game.DIAL_ORDER.length;
  overlay(ctx, state, 0.35);
  // 錶盤
  ctx.fillStyle = '#141a26';
  ctx.beginPath(); ctx.arc(d.x, d.y, d.outer, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9b27a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(d.x, d.y, d.outer, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(201,178,122,0.25)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(d.x, d.y, d.btnR - 24, 0, Math.PI * 2); ctx.stroke();

  for (let i = 0; i < n; i++) {
    const id = Game.DIAL_ORDER[i];
    const p = dialPoint(i, d.r);
    if (!id) {
      // 空格：之後新增屬性的位置
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(p.x, p.y, 22, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      continue;
    }
    const m = Game.ARROW_MODS[id];
    const open = state.unlocked.includes(id);
    const isHover = hover && hover.id === id;
    const pulse = state.dial.pulse && state.dial.pulse.id === id ? state.dial.pulse.t * 20 : 0;
    ctx.fillStyle = open ? m.color : 'rgba(255,255,255,0.06)';
    ctx.globalAlpha = open ? (isHover ? 1 : 0.85) : 1;
    ctx.beginPath(); ctx.arc(p.x, p.y, (isHover && open ? 30 : 27) + pulse, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    if (hands.includes(id)) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, 33, 0, Math.PI * 2); ctx.stroke();
    }
    if (!open) { drawLockIcon(ctx, p.x, p.y - 2); continue; }
    drawModIcon(ctx, id, p.x, p.y - 3, '#1a1a1a');
    // 強化等級點點
    const lv = Game.modLevel(state, id);
    for (let k = 0; k < Game.MOD_MAX_LEVEL; k++) {
      ctx.fillStyle = k < lv ? '#1a1a1a' : 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.arc(p.x - 12 + k * 6, p.y + 17, 2, 0, Math.PI * 2); ctx.fill();
    }
    // 外圈：強化鈕（金幣 + 花費）
    const b = dialPoint(i, d.btnR);
    drawCostButton(ctx, b.x, b.y, Game.modUpgradeCost(state, id), state.gold, hover && hover.upgrade === id, null);
  }
  // 游標停在已解鎖屬性上：錶盤下方顯示名稱與效果（錶盤上只有圖示）
  if (hover && hover.id && state.unlocked.includes(hover.id)) {
    const m = Game.ARROW_MODS[hover.id];
    ctx.font = '14px sans-serif';
    const tw = Math.max(160, ctx.measureText(m.desc).width + 32);
    ctx.fillStyle = 'rgba(14,18,28,0.92)';
    roundRect(ctx, d.x - tw / 2, d.y + d.outer + 8, tw, 54, 8); ctx.fill();
    ctx.strokeStyle = m.color; ctx.lineWidth = 1.5; ctx.stroke();
    centerText(ctx, m.name, d.x, d.y + d.outer + 30, 'bold 17px sans-serif', m.color);
    centerText(ctx, m.desc, d.x, d.y + d.outer + 51, '14px sans-serif', '#ddd');
  }
  // 指針：短針粗短、長針細長
  // 指針畫成箭：箭身＋三角箭頭＋尾端羽毛
  const drawHand = (id, len, width, color) => {
    let a = -Math.PI / 2;
    if (id) a = Game.dialSlotAngle(Game.DIAL_ORDER.indexOf(id));
    const head = 10 + width * 2.2, hw = 5 + width * 1.1;
    ctx.save();
    ctx.translate(d.x, d.y); ctx.rotate(a);
    ctx.fillStyle = color; ctx.strokeStyle = color;
    ctx.lineWidth = width; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(-d.inner * 0.2, 0); ctx.lineTo(len - head + 2, 0); ctx.stroke();
    // 箭頭
    ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(len - head, -hw); ctx.lineTo(len - head * 0.72, 0); ctx.lineTo(len - head, hw); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    // 羽毛（藏在中心圓外側一點點）
    const tail = d.inner + 6;
    ctx.fillStyle = color; ctx.globalAlpha = 0.85;
    for (const sgn of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(tail + 16, 0); ctx.lineTo(tail + 4, sgn * (hw + 1)); ctx.lineTo(tail - 4, sgn * (hw + 1)); ctx.lineTo(tail + 4, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  };
  drawHand(hands[0], d.r * 0.72, 7, hands[0] ? Game.ARROW_MODS[hands[0]].color : 'rgba(255,255,255,0.25)');
  drawHand(hands[1], d.r * 0.88, 3.5, hands[1] ? Game.ARROW_MODS[hands[1]].color : 'rgba(255,255,255,0.25)');
  // 中心：目前的主箭（點擊切換）
  const type = Game.ARROW_TYPES[lo.type];
  const many = state.unlockedTypes.length > 1;
  const cp = state.dial.pulse && state.dial.pulse.id === 'center' ? state.dial.pulse.t * 16 : 0;
  ctx.fillStyle = '#22293a';
  ctx.beginPath(); ctx.arc(d.x, d.y, d.inner + cp, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = hover && hover.center && many ? '#fff' : '#c9b27a';
  ctx.lineWidth = hover && hover.center && many ? 2.5 : 2;
  ctx.stroke();
  drawArrowIcon(ctx, d.x, d.y - 8, type);
  centerText(ctx, type.name, d.x, d.y + 20, 'bold 13px sans-serif', '#f4efe2');
  // 已解鎖主箭的小點（亮點＝目前這支）
  const list = Game.TYPE_ORDER.filter(id => state.unlockedTypes.includes(id));
  if (many) list.forEach((id, k) => {
    ctx.fillStyle = id === lo.type ? '#f4efe2' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(d.x - (list.length - 1) * 5 + k * 10, d.y + 33, 2.5, 0, Math.PI * 2); ctx.fill();
  });
  // 中心下方：主箭強化鈕
  const tLv = Game.typeLevel(state, lo.type);
  const tCost = Game.typeUpgradeCost(state, lo.type);
  drawCostButton(ctx, d.x, d.y + d.typeBtnY, tCost, state.gold, hover && hover.typeUp, `Lv${tLv}`);

  drawShop(ctx, state);
  drawComboPanel(ctx, state);
  drawLeftExtras(ctx, state);
};

Game.drawTitle = function (ctx, state) {
  overlay(ctx, state, 0.55);
  const W = state.W, H = state.H;
  centerText(ctx, '矢守魔堡', W / 2, H / 2 - 80, 'bold 64px sans-serif', '#ffe27a');
  centerText(ctx, `守住城堡，撐過五個時代並擊敗最後的 Boss`, W / 2, H / 2 - 30, '20px sans-serif', '#ddd');
  centerText(ctx, Game.isTouch ? '手指觸碰瞄準・按住連發・箭會落在手指的位置' : '滑鼠瞄準・左鍵射箭（按住連發）・箭會落在游標位置', W / 2, H / 2 + 20, '18px sans-serif', '#bbb');
  centerText(ctx, Game.isTouch ? '升級解鎖屬性與主箭後，點右上角的時鐘按鈕開啟錶盤切換' : '升級解鎖屬性與主箭後，按右鍵或右上角的時鐘按鈕開啟錶盤切換', W / 2, H / 2 + 46, '18px sans-serif', '#bbb');
  centerText(ctx, Game.isTouch ? '右上角按鈕：錶盤・自動射擊・音樂・音效・暫停' : 'F 自動射擊・P 暫停・M 開關音效・N 開關音樂', W / 2, H / 2 + 72, '16px sans-serif', '#999');
  centerText(ctx, '點擊畫面開始', W / 2, H / 2 + 112, 'bold 24px sans-serif', '#fff');
};

Game.drawPause = function (ctx, state) {
  overlay(ctx, state, 0.5);
  centerText(ctx, '暫停中', state.W / 2, state.H / 2, 'bold 48px sans-serif', '#fff');
  centerText(ctx, '按 P 或右上角按鈕繼續', state.W / 2, state.H / 2 + 40, '18px sans-serif', '#ccc');
};

Game.drawGameOver = function (ctx, state, win) {
  overlay(ctx, state, 0.7);
  const W = state.W, H = state.H;
  centerText(ctx, win ? '守城成功！' : (state.endless ? '無盡模式結束' : '城堡陷落'), W / 2, H / 2 - 70, 'bold 56px sans-serif', win ? '#ffe27a' : '#e8574a');
  centerText(ctx, `存活 ${fmtTime(state.time)}　等級 ${state.level}　擊殺 ${state.kills}`, W / 2, H / 2 - 10, '22px sans-serif', '#eee');
  if (win) {
    centerText(ctx, '點擊：繼續無盡模式', W / 2, H / 2 + 50, 'bold 22px sans-serif', '#ffe27a');
    centerText(ctx, '按 R 重新開始', W / 2, H / 2 + 84, '18px sans-serif', '#ccc');
  } else centerText(ctx, '點擊或按 R 重新開始', W / 2, H / 2 + 50, 'bold 22px sans-serif', '#fff');
};
