// enemies.js：敵人資料表與行為（里程碑 1、4、5 實作）
window.Game = window.Game || {};

// ---------- 敵人資料表 ----------
// 共通欄位：hp、speed、damage（每次攻擊城堡）、attackRate（每秒攻擊次數）、xp、goldChance／gold（掉落機率／每枚面額）
//   w／h：碰撞與繪製尺寸（腳底為原點）；color：主色；draw：剪影種類
// 行為欄位（選填，各自獨立）：
//   fly：飛行高度（離地 px）；range：遠程，停在離城堡此距離射擊（shot：彈的顏色、大小）
//   armor：每次受傷減少的固定值（至少保留 25% 傷害）；shield／shieldRegen：護盾量與每秒回復
//   deathBlast：死亡時爆炸，離城牆夠近就傷害城堡；charge：{ every, dur, mult } 定時衝鋒
//   summon：{ type, every } 定時召喚；boss：Boss（不受時間加血、掉落 coins 枚金幣）
//   knockResist：不會被擊退
Game.ENEMY_TYPES = {
  // 古代
  wolf:      { name: '野狼',     hp: 20,  speed: 80,  damage: 5,  attackRate: 1,   xp: 0.5, goldChance: 0.6, gold: 1, w: 46, h: 26, color: '#8a7058', draw: 'wolf' },
  tribal:    { name: '石矛戰士', hp: 40,  speed: 55,  damage: 8,  attackRate: 0.8, xp: 0.8, goldChance: 0.7, gold: 1, w: 24, h: 46, color: '#a0703f', draw: 'human', weapon: 'spear' },
  sabertooth:{ name: '劍齒虎',   hp: 800, speed: 60, damage: 10, attackRate: 1,   xp: 15,  goldChance: 1, gold: 1, coins: 25, w: 110, h: 60, color: '#c98a3a', draw: 'saber',
               boss: true, knockResist: true, charge: { every: 5, dur: 1.1, mult: 4 } },
  // 中世紀
  swordsman: { name: '劍士',     hp: 40,  speed: 60,  damage: 8,  attackRate: 1,   xp: 0.8, goldChance: 0.6, gold: 1, w: 24, h: 48, color: '#7d8796', draw: 'human', weapon: 'sword' },
  archer:    { name: '弓箭手',   hp: 28,  speed: 55,  damage: 3,  attackRate: 0.4, xp: 0.8, goldChance: 0.7, gold: 1, w: 22, h: 46, color: '#5f7a4a', draw: 'human', weapon: 'bow',
               range: 380, shot: { color: '#d8c79a', size: 3 } },
  cavalry:   { name: '騎兵',     hp: 70,  speed: 140, damage: 12, attackRate: 0.8, xp: 1.2, goldChance: 0.8, gold: 1, w: 60, h: 56, color: '#6b4a32', draw: 'cavalry', knockResist: true },
  dragon:    { name: '巨龍',     hp: 2000, speed: 55, damage: 10, attackRate: 0.7, xp: 25,  goldChance: 1, gold: 1, coins: 30, w: 170, h: 80, color: '#7a2a3a', draw: 'dragon',
               boss: true, knockResist: true, fly: 230, range: 330, shot: { color: '#ff7a2e', size: 9 } },
  // 工業
  steambot:  { name: '蒸汽機器人', hp: 110, speed: 40, damage: 12, attackRate: 0.7, xp: 1.5, goldChance: 0.9, gold: 1, w: 40, h: 56, color: '#8a6e4b', draw: 'steambot',
               knockResist: true, deathBlast: 15 },
  musketeer: { name: '火槍手',   hp: 50,  speed: 55,  damage: 5,  attackRate: 0.35, xp: 1,  goldChance: 0.7, gold: 1, w: 24, h: 48, color: '#6a6a80', draw: 'human', weapon: 'musket',
               range: 420, shot: { color: '#ffe08a', size: 3 } },
  colossus:  { name: '蒸汽巨像', hp: 5000, speed: 22, damage: 40, attackRate: 0.5, xp: 35, goldChance: 1, gold: 1, coins: 35, w: 130, h: 190, color: '#7a5a3a', draw: 'colossus',
               boss: true, knockResist: true, armor: 2, deathBlast: 0 },
  // 現代
  soldier:   { name: '士兵',     hp: 80,  speed: 70,  damage: 4,  attackRate: 0.7, xp: 1,   goldChance: 0.6, gold: 1, w: 24, h: 48, color: '#6a7a4a', draw: 'human', weapon: 'rifle',
               range: 300, shot: { color: '#fff2a8', size: 2 } },
  drone:     { name: '無人機',   hp: 45,  speed: 120, damage: 6,  attackRate: 1,   xp: 0.8, goldChance: 0.6, gold: 1, w: 34, h: 16, color: '#6a7480', draw: 'drone', fly: 110 },
  tank:      { name: '坦克',     hp: 200, speed: 35,  damage: 10, attackRate: 0.2, xp: 3,  goldChance: 1, gold: 2, w: 90, h: 46, color: '#5a6040', draw: 'tank',
               knockResist: true, armor: 3, range: 400, shot: { color: '#ffb347', size: 6 } },
  heli:      { name: '武裝直升機', hp: 4000, speed: 70, damage: 4, attackRate: 3, xp: 40, goldChance: 1, gold: 1, coins: 40, w: 170, h: 70, color: '#5a6a50', draw: 'heli',
               boss: true, knockResist: true, fly: 220, range: 380, shot: { color: '#fff2a8', size: 3 } },
  // 未來
  battlebot: { name: '戰鬥機器人', hp: 110, speed: 100, damage: 7, attackRate: 0.8, xp: 1.5, goldChance: 0.7, gold: 1, w: 34, h: 54, color: '#7a84a0', draw: 'battlebot',
               shield: 40, shieldRegen: 12 },
  laserdrone:{ name: '雷射無人機', hp: 40, speed: 90,  damage: 5,  attackRate: 0.5, xp: 1.2, goldChance: 0.7, gold: 1, w: 34, h: 30, color: '#5a6a8a', draw: 'laserdrone',
               fly: 200, range: 360, shield: 20, shieldRegen: 8, shot: { color: '#5ef0ff', size: 4 } },
  alien:     { name: '外星生物', hp: 70,  speed: 150, damage: 6, attackRate: 0.8, xp: 1.2, goldChance: 0.6, gold: 1, w: 42, h: 30, color: '#6a3a7a', draw: 'alien' },
  mothership:{ name: '母艦核心', hp: 4500, speed: 40, damage: 10, attackRate: 1.2, xp: 60, goldChance: 1, gold: 1, coins: 50, w: 260, h: 90, color: '#4a5272', draw: 'mothership',
               boss: true, knockResist: true, fly: 340, range: 260, shield: 400, shieldRegen: 20, shot: { color: '#5ef0ff', size: 6 },
               summon: { type: 'laserdrone', every: 10 } },
  // 獎勵敵人（每個時代 2 次）：在畫面最高處從一側飛到另一側、不攻擊、血量高；打倒後一段時間變成分裂箭（Game.SPLIT_BUFF）
  goldbird:    { name: '金翅巨鳥', hp: 200, speed: 55, damage: 0, attackRate: 0, xp: 3, goldChance: 1, gold: 1, coins: 6, w: 100, h: 40, color: '#e0b040', draw: 'goldbird',
                 reward: true, passBy: true, knockResist: true, fly: 440 },
  goldballoon: { name: '黃金熱氣球', hp: 300, speed: 45, damage: 0, attackRate: 0, xp: 3, goldChance: 1, gold: 1, coins: 6, w: 70, h: 100, color: '#d9a93a', draw: 'goldballoon',
                 reward: true, passBy: true, knockResist: true, fly: 440 },
  goldairship: { name: '黃金飛艇', hp: 400, speed: 50, damage: 0, attackRate: 0, xp: 3, goldChance: 1, gold: 1, coins: 6, w: 130, h: 60, color: '#e0b040', draw: 'goldairship',
                 reward: true, passBy: true, knockResist: true, fly: 440 },
  goldplane:   { name: '運鈔飛機', hp: 500, speed: 75, damage: 0, attackRate: 0, xp: 3, goldChance: 1, gold: 1, coins: 6, w: 120, h: 40, color: '#c9b070', draw: 'goldplane',
                 reward: true, passBy: true, knockResist: true, fly: 440 },
  goldufo:     { name: '黃金飛碟', hp: 650, speed: 80, damage: 0, attackRate: 0, xp: 3, goldChance: 1, gold: 1, coins: 6, w: 110, h: 40, color: '#f0c850', draw: 'goldufo',
                 reward: true, passBy: true, knockResist: true, fly: 440 },
};

Game.CASTLE_HALF_WIDTH = 75; // 近戰敵人停下攻擊的位置（距城堡中心）
Game.BOSS_RECOIL = { melee: 1100, ranged: 250 }; // Boss 攻擊後的擊退初速（約退後 速度/7 像素）
Game.SHOT_SPEED = 420;       // 敵方遠程彈速度
Game.SHIELD_DELAY = 2;       // 護盾受擊後幾秒才開始回復

// 一般敵人：時間越久血量越高（每分鐘 +10%）；Boss 不加成
Game.enemyHpScale = function (t) { return 1 + (t / 60) * 0.1; };

// side：-1 從左、1 從右，不給就隨機；x 不給就從畫面外進場
Game.spawnEnemy = function (state, typeId, side, x) {
  const t = Game.ENEMY_TYPES[typeId];
  if (side == null) side = Math.random() < 0.5 ? -1 : 1;
  const hp = Math.round(t.hp * (t.boss ? 1 : Game.enemyHpScale(state.time) * Game.endlessHpMul(state)));
  const e = {
    type: typeId, side,
    x: x != null ? x : (side < 0 ? -t.w / 2 - 20 - Math.random() * 80 : state.W + t.w / 2 + 20 + Math.random() * 80),
    y: t.fly ? state.groundY - t.fly : state.groundY,
    w: t.w, h: t.h,
    hp, maxHp: hp,
    shield: t.shield || 0, maxShield: t.shield || 0, shieldWait: 0,
    speed: t.speed * (t.boss ? 1 : 0.85 + Math.random() * 0.3),
    attackCd: 0.5, flash: 0, knock: 0, bob: Math.random() * 10,
    chargeT: t.charge ? t.charge.every : 0, charging: 0,
    summonT: t.summon ? t.summon.every : 0,
    dead: false,
  };
  state.enemies.push(e);
  return e;
};

// dir：擊退方向（0 = 不擊退）；color：傷害數字顏色
Game.damageEnemy = function (state, e, dmg, dir, color) {
  if (e.dead) return;
  const t = Game.ENEMY_TYPES[e.type];
  // 腐蝕（酸）：無視裝甲，且每層增傷
  if (e.acid) dmg *= 1 + e.acid.vuln * e.acid.stacks;
  if (e.brittleT > 0 && e.acid && (e.slow || e.freezeT > 0)) dmg *= 1.5; // 組合：脆化
  else if (t.armor) dmg = Math.max(dmg * 0.25, dmg - t.armor);
  e.shieldWait = Game.SHIELD_DELAY;
  // 護盾先吸收
  if (e.shield > 0) {
    const absorb = Math.min(e.shield, dmg);
    e.shield -= absorb;
    dmg -= absorb;
    if (dmg <= 0) {
      e.flash = 0.05;
      if (state.floaters.length < 160) state.floaters.push({ x: e.x, y: e.y - e.h - 6, text: String(Math.round(absorb)), life: 0.5, color: '#5ef0ff' });
      return;
    }
  }
  e.hp -= dmg;
  e.flash = 0.1;
  if (dir && !t.knockResist) e.knock = 60 * dir; // 擊退速度
  if (state.floaters.length < 160) state.floaters.push({ x: e.x + (Math.random() - 0.5) * 10, y: e.y - e.h - 6, text: String(Math.round(dmg)), life: 0.6, color: color || '#fff' });
  if (e.hp <= 0) killEnemy(state, e, t);
};

function killEnemy(state, e, t) {
  e.dead = true;
  state.kills++;
  Game.gainXp(state, t.xp);
  const n = t.coins || (Math.random() < t.goldChance ? 1 : 0);
  for (let i = 0; i < n; i++) Game.dropCoin(state, e.x + (Math.random() - 0.5) * e.w * 0.6, e.y - e.h / 2, t.gold);
  const parts = t.boss ? 60 : 8;
  for (let i = 0; i < parts; i++) {
    const ang = -Math.random() * Math.PI;
    const sp = 60 + Math.random() * (t.boss ? 360 : 140);
    Game.spawnParticle(state, e.x + (Math.random() - 0.5) * e.w * 0.5, e.y - e.h / 2, Math.cos(ang) * sp, Math.sin(ang) * sp, t.boss ? 1 : 0.5, t.boss ? '#ffd36b' : '#8fe36b', t.boss ? 5 : 3);
  }
  if (t.deathBlast != null) {
    state.effects.push({ kind: 'ring', x: e.x, y: e.y - e.h / 2, r: t.boss ? 220 : 80, life: 0.4, max: 0.4, color: '#ff9a2e' });
    if (t.deathBlast > 0 && Math.abs(e.x - state.castle.x) < Game.CASTLE_HALF_WIDTH + 80) Game.damageCastle(state, t.deathBlast);
  }
  if (t.boss) Game.onBossDefeated(state, e);
  if (t.reward) Game.onRewardKilled(state, e);
}

// 清場（時代切換時）：不給經驗與金幣，只留下消散的粒子
Game.clearEnemies = function (state) {
  for (const e of state.enemies) {
    if (e.dead) continue;
    e.dead = true;
    for (let i = 0; i < 6; i++) Game.spawnParticle(state, e.x, e.y - e.h / 2, (Math.random() - 0.5) * 80, -40 - Math.random() * 80, 0.6, '#ffffff', 3, true);
  }
  state.eshots.length = 0;
};

// ---------- 狀態效果（由屬性效果函式呼叫，各自獨立） ----------

// 灼燒：持續扣血；重複命中時刷新時間、取較高的每秒傷害
Game.applyBurn = function (e, duration, dps) {
  e.burn = e.burn || { time: 0, dps: 0, tick: 0 };
  e.burn.time = Math.max(e.burn.time, duration);
  e.burn.dps = Math.max(e.burn.dps, dps);
};

// 減速：factor 為速度倍率（0.5 = 減速 50%）；同時拖慢攻擊
Game.applySlow = function (e, duration, factor) {
  e.slow = e.slow || { time: 0, factor: 1 };
  e.slow.time = Math.max(e.slow.time, duration);
  e.slow.factor = Math.min(e.slow.factor, factor);
};

// 浮空（氦氣）：duration 秒內持續上浮。地面敵人浮空時不能移動與攻擊，落地受 fallDmg；飛行敵人照常行動，之後慢慢降回原高度
Game.FLOAT = { rise: 60, maxLift: 150, fall: 900, flyerSink: 70, bossTime: 0.5, bossMaxLift: 40 };
Game.applyFloat = function (e, duration, fallDmg) {
  const t = Game.ENEMY_TYPES[e.type];
  if (t.boss) duration = Math.min(duration, Game.FLOAT.bossTime);
  e.floatT = Math.max(e.floatT || 0, duration);
  if (!t.fly) e.fallDmg = Math.max(e.fallDmg || 0, fallDmg);
  e.lift = e.lift || 0;
  e.liftV = 0;
};

// 變重（重力）：減速；飛行敵人墜落到地面，第一次撞地受 impactDmg，效果結束後飛回原高度
Game.HEAVY = { fall: 900, rise: 120, bossDrop: 0.5 }; // Boss 只會下墜到一半高度
Game.applyHeavy = function (e, duration, factor, impactDmg) {
  e.heavyT = Math.max(e.heavyT || 0, duration);
  e.heavyF = Math.min(e.heavyF || 1, factor);
  if (Game.ENEMY_TYPES[e.type].fly && !(e.drop > 0)) e.impactDmg = impactDmg;
};

// 凍結（組合效果：冰爆、絕對零度）：完全不能移動與攻擊。Boss 最多 0.5 秒
Game.applyFreeze = function (e, duration) {
  if (Game.ENEMY_TYPES[e.type].boss) duration = Math.min(duration, 0.5);
  e.freezeT = Math.max(e.freezeT || 0, duration);
};

// 時間減慢（時間）：移動與攻擊變慢，和冰凍相乘
Game.applyTimeSlow = function (e, duration, factor) {
  e.timeT = Math.max(e.timeT || 0, duration);
  e.timeMul = Math.min(e.timeMul || 1, factor);
};

// 腐蝕（酸）：每次命中疊 1 層（上限 maxStacks），重新計時
Game.applyAcid = function (e, duration, vuln, maxStacks, dps) {
  if (!e.acid) e.acid = { time: 0, stacks: 0, vuln: 0, dps: 0, tick: 0 };
  e.acid.time = duration;
  e.acid.stacks = Math.min(maxStacks, e.acid.stacks + 1);
  e.acid.vuln = Math.max(e.acid.vuln, vuln);
  e.acid.dps = Math.max(e.acid.dps, dps);
};

// 魅惑：duration 秒內轉而攻擊其他敵人；被攻擊的敵人會反擊（互相攻擊）。Boss 最多 1 秒
Game.CHARM = { dmgMul: 3, bossTime: 1, seek: 420 };
Game.applyCharm = function (e, duration) {
  const t = Game.ENEMY_TYPES[e.type];
  if (t.reward) return; // 獎勵敵人不會攻擊，魅惑無效
  if (t.boss) duration = Math.min(duration, Game.CHARM.bossTime);
  e.charmT = Math.max(e.charmT || 0, duration);
};

// 傳送：瞬間移到同一側隨機距離（120～620px）；地面敵人有機率被傳到空中再摔下（受 fallDmg）
Game.TELEPORT = { minD: 120, maxD: 620, airChance: 0.4, airMin: 80, airMax: 260, cooldown: 1 };
// opt（組合效果）：far 傳到最遠、edge 傳回畫面邊緣、high 一定傳到最高的空中
Game.teleportEnemy = function (state, e, fallDmg, airChance, opt) {
  opt = opt || {};
  const t = Game.ENEMY_TYPES[e.type];
  if (t.boss || e.tpCd > 0) return;
  const c = state.castle, T = Game.TELEPORT;
  const color = Game.ARROW_MODS.teleport.color;
  for (let i = 0; i < 10; i++) Game.spawnParticle(state, e.x + (Math.random() - 0.5) * e.w, e.y - Math.random() * e.h, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 0.4, color, 3, true);
  const side = e.x < c.x ? -1 : 1;
  e.x = opt.edge ? (side < 0 ? 15 : state.W - 15)
    : c.x + side * (opt.far ? T.maxD : T.minD + Math.random() * (T.maxD - T.minD));
  e.knock = 0;
  e.tpCd = T.cooldown;
  if (!t.fly && (opt.high || Math.random() < airChance)) {
    e.lift = opt.high ? T.airMax : T.airMin + Math.random() * (T.airMax - T.airMin);
    e.liftV = 0;
    e.floatT = 0;
    e.fallDmg = Math.max(e.fallDmg || 0, fallDmg);
  }
  const ny = (t.fly ? state.groundY - t.fly : state.groundY) - (e.lift || 0);
  for (let i = 0; i < 10; i++) Game.spawnParticle(state, e.x + (Math.random() - 0.5) * e.w, ny - Math.random() * e.h, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 0.4, color, 3, true);
  Game.sfx('warp');
};

Game.BURN_TICK = 0.5; // 灼燒每幾秒結算一次

function updateStatus(state, e, dt) {
  if (e.burn && e.burn.time > 0) {
    e.burn.time -= dt;
    e.burn.tick += dt;
    if (e.burn.tick >= Game.BURN_TICK) {
      e.burn.tick -= Game.BURN_TICK;
      Game.damageEnemy(state, e, e.burn.dps * Game.BURN_TICK, 0, '#ff7a5c');
    }
    if (Math.random() < dt * 14) {
      Game.spawnParticle(state, e.x + (Math.random() - 0.5) * e.w, e.y - Math.random() * e.h, (Math.random() - 0.5) * 20, -40 - Math.random() * 40, 0.4, Math.random() < 0.5 ? '#e84a3c' : '#ffb347', 3, true);
    }
    if (e.burn && e.burn.time <= 0) e.burn = null;
  }
  if (e.acid) {
    e.acid.time -= dt;
    e.acid.tick += dt;
    if (e.acid.tick >= Game.BURN_TICK) {
      e.acid.tick -= Game.BURN_TICK;
      Game.damageEnemy(state, e, e.acid.dps * Game.BURN_TICK, 0, '#b6f36b');
    }
    if (Math.random() < dt * 8) {
      Game.spawnParticle(state, e.x + (Math.random() - 0.5) * e.w, e.y - Math.random() * e.h, 0, 30, 0.5, '#9be84a', 3);
    }
    if (e.acid && e.acid.time <= 0) e.acid = null;
  }
  if (e.slow && e.slow.time > 0) {
    e.slow.time -= dt;
    if (e.slow.time <= 0) e.slow = null;
  }
}

// 落地時揚起塵土
function groundDust(state, e) {
  Game.sfx('thud');
  for (let i = 0; i < 6; i++) Game.spawnParticle(state, e.x + (Math.random() - 0.5) * e.w, state.groundY - 2, (Math.random() - 0.5) * 140, -Math.random() * 90, 0.4, '#b8a888', 3);
}

// 地面震波（組合效果用）：傷害 x 附近 r 內地面上的敵人，stun 秒數 > 0 時順便震暈（凍結）
Game.shockwave = function (state, x, r, dmg, color, stun, skip) {
  const near = Game._slamNear || (Game._slamNear = []);
  for (const o of Game.queryEnemies(x, state.groundY - 20, r + 20, near)) {
    if (o === skip || o.dead || Math.abs(o.x - x) > r || o.y < state.groundY - 30) continue;
    Game.damageEnemy(state, o, dmg, o.x < x ? -1 : 1, color);
    if (stun > 0) Game.applyFreeze(o, stun);
  }
  state.effects.push({ kind: 'ring', x, y: state.groundY - 4, r, life: 0.35, max: 0.35, color });
  state.quake = Math.max(state.quake || 0, 0.12);
};

// ---------- 行為 ----------

Game.updateEnemies = function (state, dt) {
  const c = state.castle;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const t = Game.ENEMY_TYPES[e.type];
    updateStatus(state, e, dt);
    if (e.dead) continue;
    // 時間減慢與變重：和冰凍的減速相乘
    let timeMul = 1, heavyMul = 1;
    if (e.timeT > 0) { e.timeT -= dt; timeMul = e.timeMul; } else e.timeMul = 1;
    if (e.heavyT > 0) { e.heavyT -= dt; heavyMul = e.heavyF; } else e.heavyF = 1;
    let freezeMul = 1;
    if (e.freezeT > 0) { e.freezeT -= dt; freezeMul = 0; }
    if (e.blindT > 0) e.blindT -= dt;
    if (e.brittleT > 0) e.brittleT -= dt;
    if (e.charmFx && !(e.charmT > 0)) e.charmFx = null;
    const slowMul = (e.slow ? e.slow.factor : 1) * timeMul * heavyMul * freezeMul;
    e.flash = Math.max(0, e.flash - dt);
    e.bob += dt * (t.fly ? 4 : e.speed * slowMul * 0.15);
    // 護盾回復
    if (e.maxShield && e.shield < e.maxShield) {
      e.shieldWait -= dt;
      if (e.shieldWait <= 0) e.shield = Math.min(e.maxShield, e.shield + t.shieldRegen * dt);
    }
    // 浮空（氦氣）
    let floating = false; // 地面敵人浮空中：不移動、不攻擊
    if (e.floatT > 0 || e.lift > 0) {
      const maxH = t.boss ? Game.FLOAT.bossMaxLift : Game.FLOAT.maxLift;
      if (e.floatT > 0) {
        e.floatT -= dt;
        e.lift = Math.min(maxH, e.lift + Game.FLOAT.rise * (e.riseMul || 1) * dt);
        e.liftV = 0;
        floating = !t.fly;
      } else if (t.fly) {
        e.lift = Math.max(0, e.lift - Game.FLOAT.flyerSink * dt); // 飛行敵人慢慢降回
      } else {
        floating = true;
        e.liftV += Game.FLOAT.fall * (e.fallMul || 1) * dt;
        e.lift -= e.liftV * dt;
        if (e.lift <= 0) {
          e.lift = 0;
          floating = false;
          if (e.fallDmg > 0) {
            Game.damageEnemy(state, e, e.fallDmg, 0, Game.ARROW_MODS.helium.color);
            groundDust(state, e);
          }
          if (e.slamDmg > 0) Game.shockwave(state, e.x, 110, e.slamDmg, e.slamColor || '#b6a8ff', 0, e); // 組合：落地震波
          e.fallDmg = 0; e.slamDmg = 0; e.slamColor = null; e.riseMul = 0; e.fallMul = 0;
          if (e.dead) continue;
        }
      }
    }
    // 變重：飛行敵人墜落（drop = 往下掉的距離）
    if (t.fly) {
      const maxDrop = t.boss ? t.fly * Game.HEAVY.bossDrop : t.fly;
      if (e.heavyT > 0) {
        e.dropV = (e.dropV || 0) + Game.HEAVY.fall * dt;
        e.drop = Math.min(maxDrop, (e.drop || 0) + e.dropV * dt);
        if (e.drop >= maxDrop && e.impactDmg > 0) {
          Game.damageEnemy(state, e, e.impactDmg, 0, Game.ARROW_MODS.gravity.color);
          groundDust(state, e);
          e.impactDmg = 0;
          if (e.meteorDmg > 0) { Game.meteorBlast(state, e); e.meteorDmg = 0; } // 組合：隕石
          if (e.dead) continue;
        }
      } else if (e.drop > 0) {
        e.dropV = 0;
        e.drop = Math.max(0, e.drop - Game.HEAVY.rise * dt);
      }
    }
    // 飛行：在固定高度上下浮動
    const baseY = t.fly ? state.groundY - t.fly + (e.drop || 0) + Math.sin(e.bob) * 6 * (1 - (e.drop || 0) / t.fly) : state.groundY;
    e.y = baseY - (e.lift || 0);
    if (floating) continue;
    // 擊退衰減
    if (e.knock) {
      e.x += e.knock * dt;
      e.knock *= Math.pow(0.001, dt);
      if (Math.abs(e.knock) < 2) e.knock = 0;
    }
    // 衝鋒
    let speedMul = 1;
    if (t.charge) {
      if (e.charging > 0) { e.charging -= dt; speedMul = t.charge.mult; }
      else if ((e.chargeT -= dt) <= 0) { e.chargeT = t.charge.every; e.charging = t.charge.dur; }
    }
    // 召喚
    if (t.summon && (e.summonT -= dt) <= 0) {
      e.summonT = t.summon.every;
      if (state.enemies.length < Game.MAX_ENEMIES) Game.spawnEnemy(state, t.summon.type, e.side, e.x);
    }
    if (e.tpCd > 0) e.tpCd -= dt;
    // 魅惑：走向最近的其他敵人並攻擊它
    if (e.charmT > 0) {
      e.charmT -= dt;
      if (updateCharmed(state, e, t, slowMul, dt)) continue;
    }
    // 被魅惑的敵人纏上：停下來反擊
    if (e.aggro) {
      const a = e.aggro;
      if (a.dead || !(a.charmT > 0) || Math.abs(a.x - e.x) > (a.w + e.w) / 2 + 30) e.aggro = null;
      else if (!t.passBy) {
        e.attackCd -= dt * slowMul;
        if (e.attackCd <= 0) { e.attackCd = 1 / (t.attackRate || 1); Game.damageEnemy(state, a, t.damage * Game.CHARM.dmgMul, 0, '#ff9ad9'); }
        continue;
      }
    }
    // 傳送、魅惑之後可能換到城堡另一側：依位置重算從哪一側來
    if (!t.passBy) e.side = e.x < c.x ? -1 : 1;
    // 獎勵敵人：一路走到畫面另一側，離開畫面就消失（沒有獎勵）
    if (t.passBy) {
      e.x -= e.side * e.speed * slowMul * dt;
      if (-e.side * (e.x - c.x) > c.x + e.w) e.dead = true;
      if (Math.random() < dt * 6) Game.spawnParticle(state, e.x + (Math.random() - 0.5) * e.w, e.y - Math.random() * e.h, 0, -20, 0.6, '#fff3b0', 2, true);
      continue;
    }
    // 移動到停下的位置：遠程停在射程，近戰停在城牆（大型敵人依體型往外）
    const stopD = t.range || (Game.CASTLE_HALF_WIDTH + Math.max(0, e.w / 2 - 24));
    const stopX = c.x + e.side * stopD;
    const dist = (e.x - stopX) * e.side; // >0 代表還沒到
    if (dist > 0) {
      e.x -= e.side * Math.min(e.speed * slowMul * speedMul * dt, dist);
    } else {
      // 抵達：定時攻擊（減速時攻擊也變慢）
      e.attackCd -= dt * slowMul;
      if (e.attackCd <= 0) {
        e.attackCd = 1 / t.attackRate;
        if (t.range) fireShot(state, e, t);
        else Game.damageCastle(state, t.damage);
        // Boss 攻擊城堡後被反彈擊退，之後要重新靠近（避免打不死 Boss 時掉血太快）
        if (t.boss) e.knock = e.side * (t.range ? Game.BOSS_RECOIL.ranged : Game.BOSS_RECOIL.melee);
      }
    }
  }
  Game.compact(state.enemies, e => e.dead);
};

// 魅惑中的行為：回傳 true 表示這一步已處理完（不再走向城堡）
function updateCharmed(state, e, t, slowMul, dt) {
  const near = Game._charmNear || (Game._charmNear = []);
  let best = null, bd = Game.CHARM.seek;
  for (const o of Game.queryEnemies(e.x, e.y - e.h / 2, Game.CHARM.seek, near)) {
    if (o === e || o.charmT > 0 || Game.ENEMY_TYPES[o.type].reward) continue;
    const d = Math.abs(o.x - e.x);
    if (d < bd) { bd = d; best = o; }
  }
  if (!best) return false; // 附近沒有敵人：魅惑中但照常行動
  e.charmFace = best.x > e.x ? 1 : -1;
  const reach = t.range ? Math.min(t.range, 260) : (best.w + e.w) / 2 + 6;
  if (bd > reach) {
    e.x += e.charmFace * Math.min(e.speed * slowMul * dt, bd - reach);
  } else {
    e.attackCd -= dt * slowMul;
    if (e.attackCd <= 0) {
      e.attackCd = 1 / (t.attackRate || 1);
      const fx = e.charmFx; // 組合效果附加在魅惑攻擊上
      Game.damageEnemy(state, best, t.damage * Game.CHARM.dmgMul * (fx && fx.dmgMul || 1), 0, '#ff9ad9');
      if (fx && !best.dead) {
        if (fx.burn) Game.applyBurn(best, 3, fx.burn);
        if (fx.freeze) Game.applyFreeze(best, fx.freeze);
        if (fx.acid) Game.applyAcid(best, 4, 0.15, 3, fx.acid);
      }
      if (!best.dead && !best.aggro) best.aggro = e; // 被打的會反擊
      if (t.range) state.effects.push({ kind: 'bolt', pts: [[e.x, e.y - e.h / 2], [best.x, best.y - best.h / 2]], life: 0.12, max: 0.12, color: '#ff7ad9' });
    }
  }
  return true;
}

// ---------- 敵方遠程彈 ----------
function fireShot(state, e, t) {
  const c = state.castle;
  const sx = e.x - e.side * e.w * 0.4, sy = e.y - e.h * 0.6;
  const tx = c.x + e.side * 40, ty = c.y - 70 - Math.random() * 50;
  const d = Math.hypot(tx - sx, ty - sy) || 1;
  // 被蒸氣遮住視線：往上亂射，打不到城堡
  const miss = e.blindT > 0;
  const my = miss ? ty - 220 - Math.random() * 120 : ty;
  const dm = Math.hypot(tx - sx, my - sy) || 1;
  state.eshots.push({ x: sx, y: sy, vx: (tx - sx) / dm * Game.SHOT_SPEED, vy: (my - sy) / dm * Game.SHOT_SPEED, life: (miss ? 1.6 : 1) * dm / Game.SHOT_SPEED, dmg: t.damage, color: t.shot.color, size: t.shot.size, dead: false, miss });
}

Game.updateEnemyShots = function (state, dt) {
  for (const s of state.eshots) {
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) {
      s.dead = true;
      if (s.miss) continue; // 射偏了
      Game.damageCastle(state, s.dmg);
      for (let i = 0; i < 4; i++) Game.spawnParticle(state, s.x, s.y, (Math.random() - 0.5) * 120, -Math.random() * 100, 0.3, s.color, 3);
    }
  }
  Game.compact(state.eshots, s => s.dead);
};

Game.drawEnemyShots = function (ctx, state) {
  for (const s of state.eshots) {
    ctx.fillStyle = s.color;
    ctx.globalAlpha = 0.35;
    ctx.beginPath(); ctx.arc(s.x - s.vx * 0.02, s.y - s.vy * 0.02, s.size, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill();
  }
};

// ---------- 金幣：敵人掉落，彈一下後自動飛回城堡拾取 ----------
Game.COIN_FLY_DELAY = 0.5; // 落地彈跳多久後開始飛向城堡

Game.dropCoin = function (state, x, y, value) {
  state.coins.push({ x, y, vx: (Math.random() - 0.5) * 120, vy: -180 - Math.random() * 80, t: 0, value, dead: false, spin: Math.random() * 6 });
};

Game.updateCoins = function (state, dt) {
  const c = state.castle;
  const tx = c.x, ty = c.y - 140; // 飛向城堡頂端
  for (const k of state.coins) {
    k.t += dt;
    k.spin += dt * 8;
    if (k.t < Game.COIN_FLY_DELAY) {
      k.vy += 900 * dt;
      k.x += k.vx * dt; k.y += k.vy * dt;
      if (k.y > state.groundY - 6) { k.y = state.groundY - 6; k.vy *= -0.4; k.vx *= 0.6; }
    } else {
      // 越飛越快地被吸回城堡
      const dx = tx - k.x, dy = ty - k.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = 300 + (k.t - Game.COIN_FLY_DELAY) * 1600;
      k.x += dx / d * Math.min(d, sp * dt);
      k.y += dy / d * Math.min(d, sp * dt);
      if (d < 14) {
        k.dead = true;
        state.gold += k.value;
        state.goldFlash = 0.25;
        Game.sfx('coin');
      }
    }
  }
  Game.compact(state.coins, k => k.dead);
};

Game.drawCoins = function (ctx, state) {
  for (const k of state.coins) {
    const w = Math.abs(Math.cos(k.spin)) * 6 + 1.5; // 旋轉感
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath(); ctx.ellipse(k.x, k.y, w, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(k.x - w * 0.3, k.y - 4, Math.max(1, w * 0.4), 3);
  }
};

// ---------- 繪製 ----------

Game.drawEnemies = function (ctx, state) {
  for (const e of state.enemies) {
    const t = Game.ENEMY_TYPES[e.type];
    ctx.save();
    ctx.translate(e.x, e.y);
    // 面向城堡（剪影都畫成面向 +x）；魅惑時面向攻擊目標
    ctx.scale(e.charmT > 0 && e.charmFace ? e.charmFace : -e.side, 1);
    const col = e.flash > 0 ? '#ffffff' : t.color;
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    (DRAWERS[t.draw] || DRAWERS.box)(ctx, e, t, col);
    // 冰凍：覆蓋一層青白色
    if (e.slow) {
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = Game.ARROW_MODS.ice.color;
      ctx.beginPath(); ctx.ellipse(0, -e.h / 2, e.w / 2 + 2, e.h / 2 + 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // 凍結：冰塊外框
    if (e.freezeT > 0) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#d8f6ff';
      ctx.fillRect(-e.w / 2 - 4, -e.h - 4, e.w + 8, e.h + 6);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.strokeRect(-e.w / 2 - 4, -e.h - 4, e.w + 8, e.h + 6);
      ctx.globalAlpha = 1;
    }
    // 時間減慢：金色；變重：紫色；腐蝕：綠色
    if (e.timeT > 0 || e.heavyT > 0 || e.acid) {
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = e.timeT > 0 ? Game.ARROW_MODS.time.color : e.heavyT > 0 ? Game.ARROW_MODS.gravity.color : Game.ARROW_MODS.acid.color;
      ctx.beginPath(); ctx.ellipse(0, -e.h / 2, e.w / 2 + 3, e.h / 2 + 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // 魅惑：粉紅色覆蓋
    if (e.charmT > 0) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = Game.ARROW_MODS.charm.color;
      ctx.beginPath(); ctx.ellipse(0, -e.h / 2, e.w / 2 + 3, e.h / 2 + 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // 護盾
    if (e.shield > 0) {
      ctx.globalAlpha = 0.15 + 0.35 * (e.shield / e.maxShield);
      ctx.strokeStyle = '#5ef0ff';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, -e.h / 2, e.w / 2 + 8, e.h / 2 + 8, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (e.charmT > 0) { // 頭上的愛心
      const hx = e.x, hy = e.y - e.h - 16 + Math.sin(e.bob * 3) * 2;
      ctx.fillStyle = '#ff7ad9';
      ctx.beginPath(); ctx.arc(hx - 3, hy, 3.5, 0, Math.PI * 2); ctx.arc(hx + 3, hy, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx - 6.5, hy + 1); ctx.lineTo(hx + 6.5, hy + 1); ctx.lineTo(hx, hy + 8); ctx.fill();
    }
    // 血條（受傷才顯示；Boss 的血條在 HUD）
    if (!t.boss && e.hp < e.maxHp) {
      const bw = Math.max(30, e.w * 0.8);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(e.x - bw / 2, e.y - e.h - 12, bw, 4);
      ctx.fillStyle = '#e8574a';
      ctx.fillRect(e.x - bw / 2, e.y - e.h - 12, bw * Math.max(0, e.hp / e.maxHp), 4);
    }
  }
};

// 每種剪影：ctx 原點在腳底（飛行單位在機身底部），面向 +x；col 為主色（受擊時是白色）
function legPair(ctx, x, top, len, w, swing) {
  ctx.fillRect(x - w / 2 + swing, top, w, len);
  ctx.fillRect(x - w / 2 - swing, top, w, len);
}

const DRAWERS = {
  // ---- 獎勵敵人（高空飛行） ----
  goldbird(ctx, e, t, col) {
    const flap = Math.sin(e.bob * 2.5) * 16;
    ctx.beginPath(); ctx.ellipse(0, -20, 30, 10, 0, 0, Math.PI * 2); ctx.fill();   // 身體
    ctx.beginPath(); ctx.arc(32, -24, 8, 0, Math.PI * 2); ctx.fill();               // 頭
    ctx.beginPath(); ctx.moveTo(38, -26); ctx.lineTo(50, -22); ctx.lineTo(38, -20); ctx.fill(); // 喙
    ctx.beginPath(); ctx.moveTo(-26, -22); ctx.lineTo(-46, -30); ctx.lineTo(-44, -12); ctx.fill(); // 尾
    ctx.beginPath(); ctx.moveTo(-12, -24); ctx.lineTo(4, -24); ctx.lineTo(-10, -24 - 22 - flap); ctx.fill(); // 翅膀
  },
  goldballoon(ctx, e, t, col) {
    ctx.beginPath(); ctx.arc(0, -66, 32, 0, Math.PI * 2); ctx.fill();                // 氣球
    ctx.beginPath(); ctx.moveTo(-26, -48); ctx.lineTo(-10, -22); ctx.lineTo(10, -22); ctx.lineTo(26, -48); ctx.fill();
    ctx.fillStyle = col === '#ffffff' ? col : 'rgba(120,60,20,0.5)';
    ctx.fillRect(-3, -98, 6, 64);                                                    // 條紋
    ctx.fillStyle = col === '#ffffff' ? col : '#6a4a2a';
    ctx.fillRect(-12, -14, 24, 14);                                                  // 籃子
    ctx.fillStyle = col === '#ffffff' ? col : '#f2c94c';
    ctx.fillRect(-9, -18, 18, 5);                                                    // 籃中寶物
  },
  goldairship(ctx, e, t, col) {
    ctx.beginPath(); ctx.ellipse(0, -38, 62, 22, 0, 0, Math.PI * 2); ctx.fill();   // 氣囊
    ctx.beginPath(); ctx.moveTo(-56, -38); ctx.lineTo(-70, -54); ctx.lineTo(-70, -22); ctx.closePath(); ctx.fill(); // 尾翼
    ctx.fillStyle = col === '#ffffff' ? col : '#5a3a1a';
    ctx.fillRect(-20, -14, 40, 12);                                               // 吊艙
    ctx.fillRect(-14, -18, 2, 6); ctx.fillRect(12, -18, 2, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-40, -50, 70, 4);
  },
  goldplane(ctx, e, t, col) {
    ctx.beginPath(); ctx.ellipse(0, -20, 56, 11, 0, 0, Math.PI * 2); ctx.fill();     // 機身
    ctx.beginPath(); ctx.moveTo(-6, -20); ctx.lineTo(14, -20); ctx.lineTo(-4, 4); ctx.lineTo(-18, 4); ctx.fill(); // 主翼
    ctx.beginPath(); ctx.moveTo(-44, -22); ctx.lineTo(-56, -42); ctx.lineTo(-48, -42); ctx.lineTo(-34, -24); ctx.fill(); // 尾翼
    ctx.fillStyle = col === '#ffffff' ? col : '#9fd0ff'; ctx.fillRect(34, -26, 12, 5); // 駕駛艙
    ctx.fillStyle = col === '#ffffff' ? col : '#f2c94c'; ctx.fillRect(-36, -21, 60, 4); // 金色條紋
    const r = Math.abs(Math.sin(e.bob * 8)) * 10 + 2;
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(56, -20 - r, 2, r * 2);   // 螺旋槳
  },
  goldufo(ctx, e, t, col) {
    ctx.beginPath(); ctx.ellipse(0, -16, 55, 13, 0, 0, Math.PI * 2); ctx.fill();   // 碟身
    ctx.fillStyle = col === '#ffffff' ? col : 'rgba(180,240,255,0.8)';
    ctx.beginPath(); ctx.ellipse(0, -26, 22, 16, 0, Math.PI, 0); ctx.fill();        // 圓頂
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = Math.sin(e.bob * 3 + i) > 0 ? '#fff6a0' : '#a07a20';
      ctx.beginPath(); ctx.arc(-36 + i * 18, -14, 3, 0, Math.PI * 2); ctx.fill();
    }
  },

  box(ctx, e) { ctx.fillRect(-e.w / 2, -e.h, e.w, e.h); },

  wolf(ctx, e) {
    const leg = Math.sin(e.bob) * 4;
    ctx.beginPath();
    ctx.moveTo(-22, -10); ctx.lineTo(-14, -22); ctx.lineTo(10, -22); ctx.lineTo(16, -26);
    ctx.lineTo(20, -34); ctx.lineTo(23, -27); ctx.lineTo(30, -24); ctx.lineTo(28, -19);
    ctx.lineTo(16, -16); ctx.lineTo(14, -10); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-20, -18); ctx.lineTo(-32, -14); ctx.lineTo(-20, -13); ctx.closePath(); ctx.fill();
    ctx.fillRect(-18 + leg, -12, 4, 12); ctx.fillRect(-10 - leg, -12, 4, 12);
    ctx.fillRect(6 - leg, -12, 4, 12); ctx.fillRect(12 + leg, -12, 4, 12);
    ctx.fillStyle = '#ffcf4a'; ctx.fillRect(22, -27, 3, 2);
  },

  saber(ctx, e, t, col) {
    ctx.save();
    ctx.scale(e.w / 62, e.h / 34);
    ctx.fillStyle = col;
    DRAWERS.wolf(ctx, e);
    // 獠牙與條紋
    ctx.fillStyle = '#f4efe2';
    ctx.beginPath(); ctx.moveTo(25, -20); ctx.lineTo(27, -11); ctx.lineTo(29, -20); ctx.fill();
    ctx.fillStyle = col === '#ffffff' ? col : '#6a4520';
    for (let i = 0; i < 4; i++) ctx.fillRect(-12 + i * 6, -22, 2, 8);
    ctx.restore();
  },

  human(ctx, e, t, col) {
    const h = e.h, sw = Math.sin(e.bob) * 3;
    legPair(ctx, 0, -h * 0.4, h * 0.4, 5, sw);       // 腿
    ctx.fillRect(-6, -h * 0.78, 12, h * 0.42);         // 身體
    ctx.beginPath(); ctx.arc(1, -h * 0.87, h * 0.11, 0, Math.PI * 2); ctx.fill(); // 頭
    const wc = col === '#ffffff' ? col : '#c9c2b0';
    ctx.strokeStyle = wc; ctx.fillStyle = wc; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath();
    if (t.weapon === 'spear') { ctx.moveTo(-4, -h * 0.4); ctx.lineTo(22, -h * 0.95); ctx.stroke(); ctx.beginPath(); ctx.moveTo(22, -h * 0.95); ctx.lineTo(17, -h * 0.86); ctx.lineTo(25, -h * 0.85); ctx.fill(); }
    else if (t.weapon === 'sword') { ctx.moveTo(6, -h * 0.55); ctx.lineTo(20, -h * 0.85); ctx.stroke(); ctx.fillRect(-12, -h * 0.72, 5, h * 0.3); }
    else if (t.weapon === 'bow') { ctx.arc(10, -h * 0.62, h * 0.22, -Math.PI / 2, Math.PI / 2); ctx.stroke(); }
    else { ctx.moveTo(-4, -h * 0.6); ctx.lineTo(t.weapon === 'musket' ? 26 : 20, -h * 0.64); ctx.stroke(); }
  },

  cavalry(ctx, e, t, col) {
    const sw = Math.sin(e.bob) * 5;
    // 馬
    ctx.beginPath(); ctx.ellipse(0, -28, 24, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(18, -34); ctx.lineTo(30, -48); ctx.lineTo(36, -44); ctx.lineTo(24, -28); ctx.fill();
    legPair(ctx, -14, -20, 20, 4, sw); legPair(ctx, 14, -20, 20, 4, -sw);
    // 騎士與長槍
    ctx.fillStyle = col === '#ffffff' ? col : '#8a8f9a';
    ctx.fillRect(-6, -54, 11, 18);
    ctx.beginPath(); ctx.arc(0, -58, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-4, -44); ctx.lineTo(40, -50); ctx.stroke();
  },

  steambot(ctx, e, t, col) {
    const w = e.w, h = e.h, sw = Math.sin(e.bob) * 2;
    legPair(ctx, 0, -h * 0.3, h * 0.3, w * 0.18, sw);
    ctx.fillRect(-w / 2, -h * 0.75, w, h * 0.47);          // 身體
    ctx.fillRect(-w * 0.3, -h * 0.95, w * 0.55, h * 0.22); // 頭
    ctx.fillRect(-w * 0.45, -h * 1.05, w * 0.14, h * 0.35); // 煙囪
    ctx.fillStyle = col === '#ffffff' ? col : '#ffb347';
    ctx.fillRect(w * 0.08, -h * 0.88, w * 0.12, h * 0.06);   // 眼
    if (Math.random() < 0.08) { ctx.fillStyle = 'rgba(200,200,200,0.5)'; ctx.beginPath(); ctx.arc(-w * 0.38, -h * 1.12 - Math.random() * 10, 4, 0, Math.PI * 2); ctx.fill(); }
  },

  colossus(ctx, e, t, col) {
    DRAWERS.steambot(ctx, e, t, col);
    // 鉚釘與手臂
    ctx.fillStyle = col === '#ffffff' ? col : '#4a3a28';
    for (let i = 0; i < 5; i++) ctx.fillRect(-e.w / 2 + 10 + i * 24, -e.h * 0.7, 6, 6);
    ctx.fillRect(-e.w / 2 - 14, -e.h * 0.7, 14, e.h * 0.35);
    ctx.fillRect(e.w / 2, -e.h * 0.7, 18, e.h * 0.4);
  },

  drone(ctx, e) {
    ctx.fillRect(-10, -12, 20, 8);
    ctx.fillRect(-16, -14, 32, 2);
    const r = Math.abs(Math.sin(e.bob * 6)) * 9 + 3;
    ctx.fillRect(-16 - r / 2, -16, r, 2); ctx.fillRect(16 - r / 2, -16, r, 2);
    ctx.fillStyle = '#ff4a4a'; ctx.fillRect(8, -10, 3, 3);
  },

  tank(ctx, e, t, col) {
    const w = e.w;
    ctx.fillStyle = col === '#ffffff' ? col : '#2e3226';
    ctx.beginPath(); ctx.ellipse(0, -8, w / 2, 9, 0, 0, Math.PI * 2); ctx.fill(); // 履帶
    ctx.fillStyle = col;
    ctx.fillRect(-w * 0.42, -26, w * 0.84, 14);  // 車身
    ctx.fillRect(-w * 0.18, -40, w * 0.36, 14);  // 砲塔
    ctx.fillRect(w * 0.15, -36, w * 0.4, 5);     // 砲管
  },

  battlebot(ctx, e) {
    const h = e.h, sw = Math.sin(e.bob) * 4;
    legPair(ctx, 0, -h * 0.38, h * 0.38, 6, sw);
    ctx.beginPath(); ctx.moveTo(-12, -h * 0.38); ctx.lineTo(-15, -h * 0.78); ctx.lineTo(15, -h * 0.78); ctx.lineTo(10, -h * 0.38); ctx.fill();
    ctx.fillRect(-7, -h, 15, h * 0.2);
    ctx.fillStyle = '#5ef0ff'; ctx.fillRect(1, -h * 0.93, 8, 3);
  },

  laserdrone(ctx, e) {
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(17, -15); ctx.lineTo(0, 0); ctx.lineTo(-17, -15); ctx.closePath(); ctx.fill();
    const g = 3 + Math.abs(Math.sin(e.bob * 3)) * 3;
    ctx.fillStyle = '#5ef0ff';
    ctx.beginPath(); ctx.arc(0, -15, g, 0, Math.PI * 2); ctx.fill();
  },

  alien(ctx, e) {
    const sw = Math.sin(e.bob) * 4;
    ctx.beginPath(); ctx.ellipse(0, -18, 20, 12, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = -1; i <= 1; i++) ctx.fillRect(i * 10 - 2 + (i === 0 ? -sw : sw), -10, 3, 10);
    ctx.fillStyle = '#8fff6b';
    ctx.beginPath(); ctx.arc(12, -21, 3, 0, Math.PI * 2); ctx.arc(5, -24, 2.5, 0, Math.PI * 2); ctx.fill();
  },

  dragon(ctx, e) {
    const w = e.w, flap = Math.sin(e.bob * 1.5);
    ctx.beginPath(); ctx.ellipse(0, -30, w * 0.28, 20, 0, 0, Math.PI * 2); ctx.fill(); // 身體
    ctx.beginPath(); ctx.moveTo(w * 0.2, -38); ctx.lineTo(w * 0.42, -58); ctx.lineTo(w * 0.5, -52); ctx.lineTo(w * 0.28, -28); ctx.fill(); // 頸
    ctx.beginPath(); ctx.moveTo(w * 0.42, -60); ctx.lineTo(w * 0.56, -54); ctx.lineTo(w * 0.46, -48); ctx.fill(); // 頭
    ctx.beginPath(); ctx.moveTo(-w * 0.25, -30); ctx.lineTo(-w * 0.5, -40); ctx.lineTo(-w * 0.26, -22); ctx.fill(); // 尾
    ctx.beginPath(); ctx.moveTo(-w * 0.1, -42); ctx.lineTo(-w * 0.05, -52 - 40 * flap); ctx.lineTo(w * 0.18, -42); ctx.fill(); // 翅膀
    ctx.fillStyle = '#ffcf4a'; ctx.fillRect(w * 0.48, -56, 4, 3);
  },

  heli(ctx, e) {
    const w = e.w;
    ctx.beginPath(); ctx.ellipse(w * 0.1, -30, w * 0.25, 20, 0, 0, Math.PI * 2); ctx.fill(); // 機身
    ctx.fillRect(-w * 0.45, -36, w * 0.4, 8);                // 尾桁
    ctx.fillRect(-w * 0.48, -50, 6, 20);                     // 尾翼
    ctx.fillRect(-10, -54, 24, 6);                           // 旋翼軸
    const rw = Math.abs(Math.cos(e.bob * 8)) * w * 0.5 + 10;
    ctx.fillRect(2 - rw, -57, rw * 2, 3);                    // 主旋翼
    ctx.fillRect(-w * 0.05, -6, w * 0.3, 3);                 // 起落架
    ctx.fillRect(w * 0.3, -22, w * 0.18, 4);                 // 機砲
    ctx.fillStyle = 'rgba(140,200,255,0.7)';
    ctx.beginPath(); ctx.ellipse(w * 0.25, -34, 14, 9, 0, 0, Math.PI * 2); ctx.fill();
  },

  mothership(ctx, e) {
    const w = e.w;
    ctx.beginPath(); ctx.ellipse(0, -30, w / 2, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -48, w * 0.2, 26, 0, Math.PI, 0); ctx.fill();
    const g = 12 + Math.abs(Math.sin(e.bob * 2)) * 8;
    ctx.fillStyle = '#5ef0ff';
    ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(0, -18, g * 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(0, -18, g * 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd36b';
    for (let i = -3; i <= 3; i++) ctx.fillRect(i * w * 0.12 - 2, -32, 4, 4);
  },
};
