// eras.js：時代時間軸、生成規則與 Boss（里程碑 5 實作）
window.Game = window.Game || {};

// spawns：[敵人, 權重]；pack：每隔一段時間成群出現的敵人；packSize：一群的數量範圍；boss：時代結尾的 Boss
Game.ERAS = [
  { id: 'ancient',    name: '古代',   start: 0,   ground: '#5b4a32', boss: 'sabertooth', reward: 'goldbird',
    spawns: [['wolf', 3], ['tribal', 1]], pack: 'wolf', packSize: [4, 7] },
  { id: 'medieval',   name: '中世紀', start: 120, ground: '#3f5a36', boss: 'dragon', reward: 'goldballoon',
    spawns: [['swordsman', 3], ['archer', 2], ['cavalry', 1]], pack: 'swordsman', packSize: [4, 6] },
  { id: 'industrial', name: '工業',   start: 240, ground: '#4a4a4a', boss: 'colossus', reward: 'goldairship',
    spawns: [['steambot', 2], ['musketeer', 2], ['swordsman', 1]], pack: 'steambot', packSize: [2, 4] },
  { id: 'modern',     name: '現代',   start: 360, ground: '#3a4652', boss: 'heli', reward: 'goldplane',
    spawns: [['soldier', 3], ['drone', 3], ['tank', 1]], pack: 'drone', packSize: [5, 8] },
  { id: 'future',     name: '未來',   start: 480, ground: '#2a2346', boss: 'mothership', reward: 'goldufo',
    spawns: [['battlebot', 3], ['laserdrone', 1], ['alien', 3]], pack: 'alien', packSize: [4, 7] },
];

Game.ERA_LENGTH = 120;    // 每個時代 2 分鐘
Game.BOSS_LEAD = 20;      // 時代結束前幾秒 Boss 出場
Game.RUN_LENGTH = 600;    // 一局 10 分鐘（秒）；擊敗最後的 Boss 才算通關
Game.MAX_ENEMIES = 300;   // 同屏敵人上限（格狀分區碰撞，300 隻仍維持流暢）
// 獎勵敵人：每隔 REWARD_RANDOM 秒（隨機）出現一隻；保底：時代第 REWARD_TIMES[k] 秒時，這個時代若還不到 k+1 隻就補一隻
Game.REWARD_RANDOM = [30, 70];
Game.REWARD_TIMES = [35, 75];
Game.SPLIT_BUFF = { duration: 15, count: 3, spread: 0.09, dmgMul: 0.7 }; // 打倒獎勵敵人：限時分裂箭（每支傷害 ×dmgMul）
Game.ENDLESS_BOSS_SCALE = 0.6; // 無盡模式：每輪 Boss 血量（與護盾）多 60%
// 無盡模式：從進入無盡模式那一刻起，每分鐘一般敵人血量再多 hpPerMin、數量（生成與成群）多 countPerMin
Game.ENDLESS = { hpPerMin: 0.08, countPerMin: 0.12 };
Game.endlessMinutes = function (state) {
  return state.endless ? Math.max(0, (state.time - state.endlessStart) / 60) : 0;
};
Game.endlessHpMul = function (state) { return 1 + Game.endlessMinutes(state) * Game.ENDLESS.hpPerMin; };
Game.endlessCountMul = function (state) { return 1 + Game.endlessMinutes(state) * Game.ENDLESS.countPerMin; };
function randRange([lo, hi]) { return lo + Math.random() * (hi - lo); }

// 第幾個時代（時間不會因 Boss 停下）。一般模式停在最後一個時代；無盡模式五個時代輪流
Game.eraIndexAt = function (state, t) {
  const n = Math.floor(t / Game.ERA_LENGTH);
  return state.endless ? n % Game.ERAS.length : Math.min(n, Game.ERAS.length - 1);
};

// ---------- 時代流程 ----------
// 時間持續前進；每個時代結束前 BOSS_LEAD 秒該時代的 Boss 出場，沒打倒也會留在場上
Game.advanceTime = function (state, dt) {
  state.time += dt;
  const idx = Game.eraIndexAt(state, state.time);
  if (idx !== state.eraIdx) {
    state.eraIdx = idx;
    state.spawner.packTimer = Game.SPAWN.packEvery;
  }
  // 獎勵敵人：隨機出現，加上每個時代的保底
  const eraNo = Math.floor(state.time / Game.ERA_LENGTH);
  if (eraNo !== state.rewardEra) { state.rewardEra = eraNo; state.eraRewards = 0; }
  if (!state.rewardTimer) state.rewardTimer = randRange(Game.REWARD_RANDOM);
  state.rewardTimer -= dt;
  const inEra = state.time - eraNo * Game.ERA_LENGTH;
  const owed = Game.REWARD_TIMES.filter(t => inEra >= t).length; // 到目前為止保底應有的數量
  if (state.rewardTimer <= 0 || state.eraRewards < owed) {
    Game.spawnEnemy(state, Game.ERAS[idx].reward);
    state.eraRewards++;
    state.rewardTimer = randRange(Game.REWARD_RANDOM);
  }
  const n = state.nextBoss; // 下一個要出場的 Boss 序號（第 n 個時代的 Boss）
  if ((n < Game.ERAS.length || state.endless) && state.time >= (n + 1) * Game.ERA_LENGTH - Game.BOSS_LEAD) {
    const era = Game.ERAS[n % Game.ERAS.length];
    const b = Game.spawnEnemy(state, era.boss);
    const loop = Math.floor(n / Game.ERAS.length);
    if (loop > 0) {
      const k = 1 + loop * Game.ENDLESS_BOSS_SCALE;
      b.hp = b.maxHp = Math.round(b.maxHp * k);
      if (b.maxShield) b.shield = b.maxShield = Math.round(b.maxShield * k);
    }
    b.finalBoss = n === Game.ERAS.length - 1;
    state.boss = b; // HUD 顯示最新出場的 Boss
    state.quake = 0.6;
    Game.sfx('boss');
    state.nextBoss++;
    state.banner = { text: `${Game.ENEMY_TYPES[era.boss].name} 來襲！`, color: '#ff7a5c', life: 3 };
  }
};

// 擊敗 Boss：最後一個時代的 Boss 第一次被打倒就通關（可選擇繼續無盡模式）
Game.onBossDefeated = function (state, e) {
  state.quake = 0.7;
  if (e.finalBoss && !state.endless) { state.mode = 'win'; Game.sfx('win'); }
  else {
    Game.sfx('bossDown');
    state.banner = { text: `擊敗${Game.ENEMY_TYPES[e.type].name}！`, color: '#ffe27a', life: 2.5 };
  }
  if (state.boss === e) state.boss = state.enemies.find(x => !x.dead && x !== e && Game.ENEMY_TYPES[x.type].boss) || null;
};

// 打倒獎勵敵人：限時分裂箭（可累加時間）
Game.onRewardKilled = function (state, e) {
  state.splitT = Math.min(state.splitT + Game.SPLIT_BUFF.duration, Game.SPLIT_BUFF.duration * 2);
  state.banner = { text: `分裂箭 ${Math.ceil(state.splitT)} 秒！`, color: '#6fa8dc', life: 2.5 };
  Game.sfx('unlock');
};

// 通關後選擇繼續：時間接著走，Boss 每 2 分鐘輪番出場且越來越強
Game.startEndless = function (state) {
  state.endless = true;
  state.endlessStart = state.time;
  state.mode = 'play';
  // 從目前這個時代的 Boss 接著出（通關得晚時，跳過已經過去的時代）
  state.nextBoss = Math.max(state.nextBoss, Math.floor(state.time / Game.ERA_LENGTH));
  state.banner = { text: '無盡模式：敵人會越來越多、越來越強', color: '#ffe27a', life: 3.5 };
};

// 生成規則：interval 隨時間縮短，並定期來一群。Boss 在場時一般敵人減少。
Game.SPAWN = {
  baseInterval: 1.6,  // 開局每隻間隔（秒）
  minInterval: 0.3,   // 最短間隔
  rampPerMin: 0.4,    // 每分鐘生成速度增加的比例（1 + 分鐘 × 此值）
  packEvery: 15,      // 每隔幾秒來一群
  bossSlow: 1.8,      // Boss 在場時生成間隔倍率
};

Game.spawnIntervalAt = function (t) {
  const s = Game.SPAWN;
  return Math.max(s.minInterval, s.baseInterval / (1 + (t / 60) * s.rampPerMin));
};

function pickWeighted(list) {
  let total = 0;
  for (const [, w] of list) total += w;
  let r = Math.random() * total;
  for (const [id, w] of list) { if ((r -= w) < 0) return id; }
  return list[0][0];
}

// 每個更新步呼叫：依目前時代生成敵人
Game.updateSpawner = function (state, dt) {
  const sp = state.spawner;
  const era = Game.ERAS[state.eraIdx];
  sp.timer -= dt;
  sp.packTimer -= dt;
  if (sp.timer <= 0) {
    sp.timer = Game.spawnIntervalAt(state.time) * (state.boss ? Game.SPAWN.bossSlow : 1);
    // 無盡模式：每次生成的數量隨時間增加（小數部分用機率）
    const cm = Game.endlessCountMul(state);
    const n = Math.floor(cm) + (Math.random() < cm % 1 ? 1 : 0);
    for (let i = 0; i < n && state.enemies.length < Game.MAX_ENEMIES; i++) Game.spawnEnemy(state, pickWeighted(era.spawns));
  }
  if (sp.packTimer <= 0) {
    sp.packTimer = Game.SPAWN.packEvery;
    const [lo, hi] = era.packSize;
    const n = Math.round((lo + Math.floor(Math.random() * (hi - lo + 1))) * Game.endlessCountMul(state));
    const side = Math.random() < 0.5 ? -1 : 1; // 一群從同一邊來
    for (let i = 0; i < n && state.enemies.length < Game.MAX_ENEMIES; i++) Game.spawnEnemy(state, era.pack, side);
  }
};

// 天色：一局從黃昏 → 半夜 → 黎明。at 為一局進度（0–1），顏色在關鍵影格間內插。
// stars：星星亮度；shade：地面變暗程度
Game.SKY_KEYS = [
  { at: 0.00, top: '#3b3566', bottom: '#f08a5d', hills: '#4a3550', stars: 0,   shade: 0 },    // 黃昏
  { at: 0.15, top: '#262a52', bottom: '#9a5a74', hills: '#2e2a45', stars: 0.2, shade: 0.15 }, // 日落後
  { at: 0.35, top: '#0e1228', bottom: '#2a2f55', hills: '#161a30', stars: 0.8, shade: 0.35 }, // 入夜
  { at: 0.55, top: '#05070f', bottom: '#141a33', hills: '#0c0f1e', stars: 1,   shade: 0.45 }, // 半夜
  { at: 0.80, top: '#141b3a', bottom: '#4a4a72', hills: '#1c2038', stars: 0.6, shade: 0.3 },  // 破曉前
  { at: 0.92, top: '#3a5288', bottom: '#e89a7a', hills: '#3a3a58', stars: 0.1, shade: 0.12 }, // 曙光
  { at: 1.00, top: '#6a9ad0', bottom: '#ffd59a', hills: '#5a5a74', stars: 0,   shade: 0 },    // 黎明
  // 10 分鐘之後（無盡模式或還沒打倒最後的 Boss）：白天，再慢慢回到黃昏，20 分鐘一個循環
  { at: 1.20, top: '#4f8fd6', bottom: '#cfe8f7', hills: '#6a7890', stars: 0,   shade: 0 },    // 早晨
  { at: 1.50, top: '#3f86d8', bottom: '#bfe2f7', hills: '#6f8098', stars: 0,   shade: 0 },    // 正午
  { at: 1.80, top: '#5a6aa8', bottom: '#f3b37a', hills: '#5a4a68', stars: 0,   shade: 0 },    // 午後
  { at: 2.00, top: '#3b3566', bottom: '#f08a5d', hills: '#4a3550', stars: 0,   shade: 0 },    // 黃昏（回到開局）
];

function lerpColor(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const mix = s => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * k);
  return '#' + ((1 << 24) | (mix(16) << 16) | (mix(8) << 8) | mix(0)).toString(16).slice(1);
}

Game.skyAt = function (t) {
  const k = (t % (Game.RUN_LENGTH * 2)) / Game.RUN_LENGTH; // 0～2：黃昏→半夜→黎明→白天→黃昏
  const keys = Game.SKY_KEYS;
  let i = 0;
  while (i < keys.length - 2 && k > keys[i + 1].at) i++;
  const a = keys[i], b = keys[i + 1];
  const f = Math.max(0, Math.min(1, (k - a.at) / (b.at - a.at)));
  return {
    top: lerpColor(a.top, b.top, f),
    bottom: lerpColor(a.bottom, b.bottom, f),
    hills: lerpColor(a.hills, b.hills, f),
    stars: a.stars + (b.stars - a.stars) * f,
    shade: a.shade + (b.shade - a.shade) * f,
  };
};
