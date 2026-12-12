// arrows.js：主箭與屬性資料表、箭矢物理與效果（里程碑 1–3、6 實作）
window.Game = window.Game || {};

// 主箭：決定箭的「物理」行為（幾支、能穿過幾隻、傷害），在基礎箭上做修改。
// 屬性（火焰、冰凍…）另外裝在短針、長針上，兩者自由搭配。點錶盤中心切換主箭。
//   damage：每支箭傷害；speed：出手速度（px/s）；radius：命中判定半徑
//   count／spread：一次射出幾支、扇形每支間隔（弧度）；hits：每支最多命中幾隻（>1 即穿透）
//   unlockLevel：達到此等級解鎖；shaft：箭身顏色（辨識主箭）
Game.ARROW_TYPES = {
  basic:  { name: '基礎箭', damage: 13, speed: 950,  radius: 6, color: '#f4efe2', shaft: '#a8865a', count: 1, spread: 0,    hits: 1, unlockLevel: 1,
            desc: '單發、單體傷害' },
  pierce: { name: '穿透箭', damage: 11, speed: 1050, radius: 6, color: '#f4efe2', shaft: '#d8d8d8', count: 1, spread: 0,    hits: 3, unlockLevel: 8,
            desc: '穿過最多 3 隻敵人，每穿過一隻都觸發屬性' },
  homing: { name: '追跡箭', damage: 12, speed: 900,  radius: 6, color: '#f4efe2', shaft: '#c7a2ff', count: 1, spread: 0,    hits: 1, unlockLevel: 15, homing: true,
            desc: '自動鎖定敵人追蹤攻擊，傷害較低' },
};
// 追跡箭：先鎖定離瞄準點最近的敵人（lockRange 內），沒有就鎖定箭前方 range 內最近的敵人；
//   turn：每秒最多轉向幾弧度；time：追蹤幾秒後失去動力、照拋物線落下
Game.HOMING = { lockRange: 260, range: 420, turn: 7, time: 2.5 };
// 分裂箭不再是常駐主箭（2026-12-07 使用者決定）：改為打倒獎勵敵人後的限時效果（Game.SPLIT_BUFF，在 eras.js）
Game.TYPE_ORDER = ['basic', 'pierce', 'homing']; // 點錶盤中心時的切換順序

// 主箭強化（金幣，錶盤中心下方的按鈕）：每級傷害 +20%；分裂箭 Lv3、Lv5 各多 1 支；穿透箭每級多穿 1 隻
Game.TYPE_MAX_LEVEL = 5;
Game.TYPE_UPGRADE_COST = [15, 30, 50, 75];
Game.typeLevel = function (state, id) { return (state.typeLevel && state.typeLevel[id]) || 1; };
Game.typeUpgradeCost = function (state, id) {
  const lv = Game.typeLevel(state, id);
  return lv >= Game.TYPE_MAX_LEVEL ? null : Game.TYPE_UPGRADE_COST[lv - 1];
};
Game.buyTypeUpgrade = function (state, id) {
  const cost = Game.typeUpgradeCost(state, id);
  if (cost == null || state.gold < cost) return false;
  state.gold -= cost;
  state.typeLevel[id] = Game.typeLevel(state, id) + 1;
  Game.sfx('buy');
  return true;
};
// 套用強化後的主箭數值
Game.typeStats = function (state, id) {
  const t = Game.ARROW_TYPES[id];
  const lv = Game.typeLevel(state, id);
  return {
    damage: t.damage * (1 + (lv - 1) * 0.2),
    speed: t.speed,
    count: t.count,
    spread: t.spread,
    hits: t.hits + (id === 'pierce' ? lv - 1 : 0),
  };
};

Game.typesUnlockedAt = function (level) {
  return Object.keys(Game.ARROW_TYPES).filter(id => Game.ARROW_TYPES[id].unlockLevel === level);
};

// 屬性：每個只做一件事，依裝備順序觸發。color 用於辨識。
// onHit(ctx)：效果函式。ctx = { state, x, y, arrow, damage, power, targets }
//   targets：目前「受影響的敵人」清單，前一個屬性可以改寫它（例如爆炸把它換成範圍內所有敵人），
//   因此順序不同結果不同：火焰→爆炸＝只點燃被射中的那隻；爆炸→火焰＝爆炸範圍內全部點燃。
//   觸發順序：短針 → 長針（暫時不分主副）。
//   unlockLevel：玩家達到此等級時解鎖，可在右鍵時鐘轉盤裝備（不進升級抽牌）。
//   power：該屬性的強化倍率（升級「屬性強化」會提高）。
Game.ARROW_MODS = {
  fire: {
    name: '火焰', color: '#e84a3c', batch: 1, unlockLevel: 2,
    desc: '命中後灼燒 3 秒',
    powerDesc: '灼燒傷害 +50%',
    duration: 3, dpsRatio: 0.5, // 每秒灼燒傷害 = 箭傷害 × dpsRatio × power
    onHit(ctx) {
      for (const e of ctx.targets) Game.applyBurn(e, this.duration, ctx.damage * this.dpsRatio * ctx.power);
    },
  },
  ice: {
    name: '冰凍', color: '#bdf3ff', batch: 1, unlockLevel: 4,
    desc: '命中的敵人減速 50%，持續 3 秒',
    powerDesc: '冰凍持續時間 +50%',
    duration: 3, slow: 0.5, // 速度倍率；power 提高持續時間
    onHit(ctx) {
      for (const e of ctx.targets) Game.applySlow(e, this.duration * ctx.power, this.slow);
    },
  },
  explode: {
    name: '爆炸', color: '#ff9a2e', batch: 1, unlockLevel: 6,
    desc: '命中處範圍傷害，之後的屬性作用於範圍內所有敵人',
    powerDesc: '爆炸範圍面積 +50%',
    radius: 70, dmgRatio: 0.6, // 範圍半徑隨 power 擴大，傷害 = 箭傷害 × dmgRatio
    onHit(ctx) {
      const r = this.radius * Math.sqrt(ctx.power) * (ctx.radiusMul || 1); // 燃燒彈組合會放大範圍
      const hit = [];
      for (const e of Game.queryEnemies(ctx.x, ctx.y, r + 40, Game._near)) {
        const ex = e.x, ey = e.y - e.h / 2;
        if (Math.hypot(ex - ctx.x, ey - ctx.y) <= r + e.w / 2) hit.push(e);
      }
      Game.sfx('explode');
      for (const e of hit) Game.damageEnemy(ctx.state, e, ctx.damage * this.dmgRatio, e.x < ctx.x ? -1 : 1, '#ffb35c');
      ctx.state.effects.push({ kind: 'ring', x: ctx.x, y: ctx.y, r, life: 0.35, max: 0.35, color: this.color });
      for (let i = 0; i < 14; i++) {
        const ang = Math.random() * Math.PI * 2, sp = 100 + Math.random() * 220;
        Game.spawnParticle(ctx.state, ctx.x, ctx.y, Math.cos(ang) * sp, Math.sin(ang) * sp - 80, 0.45, i % 2 ? '#ff9a2e' : '#ffd36b', 4);
      }
      ctx.targets = hit; // 之後的屬性改作用在整個爆炸範圍
    },
  },
  // ---- 物理屬性（里程碑 6） ----
  gravity: {
    name: '重力', color: '#9b5cff', batch: 3, unlockLevel: 10,
    desc: '命中的敵人變重、減速 40%；飛行敵人會墜落到地面並受到撞擊傷害',
    powerDesc: '變重持續時間 +50%',
    duration: 3, factor: 0.6, impactRatio: 1.5, // 墜地傷害 = 箭傷害 × impactRatio × power
    onHit(ctx) {
      for (const e of ctx.targets) Game.applyHeavy(e, this.duration * ctx.power, this.factor, ctx.damage * this.impactRatio * ctx.power);
    },
  },
  helium: {
    name: '氦氣', color: '#8fd3ff', batch: 3, unlockLevel: 13,
    desc: '命中的敵人持續上浮 2 秒：地面敵人浮空時不能移動與攻擊，落地受摔落傷害；飛行敵人照常行動',
    powerDesc: '上浮時間與摔落傷害 +50%',
    duration: 2, fallRatio: 1.5, // 摔落傷害 = 箭傷害 × fallRatio × power
    onHit(ctx) {
      for (const e of ctx.targets) Game.applyFloat(e, this.duration * ctx.power, ctx.damage * this.fallRatio * ctx.power);
    },
  },
  time: {
    name: '時間', color: '#f2c94c', batch: 3, unlockLevel: 16,
    desc: '命中的敵人時間變慢 4 秒：移動與攻擊速度 -50%（可與冰凍疊加）',
    powerDesc: '時間減慢持續 +50%',
    duration: 4, factor: 0.5,
    onHit(ctx) {
      for (const e of ctx.targets) Game.applyTimeSlow(e, this.duration * ctx.power, this.factor);
    },
  },
  // ---- 第 4 批（2026-12-07 使用者設計） ----
  lead: {
    name: '鉛', color: '#9aa3ad', batch: 4, unlockLevel: 5,
    desc: '沉重的鉛箭：攻擊力 +50%，但下墜較快、射程較短',
    powerDesc: '攻擊力加成 +50%',
    dmgBonus: 0.5,   // 箭傷害 × (1 + dmgBonus × power)，在射出時套用
    gravityMul: 1.7, // 箭的重力倍率（瞄準與預覽線會跟著算，仍落在游標上）
  },
  acid: {
    name: '酸', color: '#9be84a', batch: 4, unlockLevel: 7,
    desc: '命中的敵人被腐蝕 4 秒：無視裝甲、每層受到傷害 +15%（最多 3 層），並持續受少量傷害',
    powerDesc: '腐蝕增傷 +50%',
    duration: 4, vuln: 0.15, maxStacks: 3, dpsRatio: 0.2,
    onHit(ctx) {
      const max = ctx.combo && ctx.combo.acidStacks || this.maxStacks; // 鉛毒組合：上限 5 層
      for (const e of ctx.targets) Game.applyAcid(e, this.duration, this.vuln * ctx.power, max, ctx.damage * this.dpsRatio);
    },
  },
  lightning: {
    name: '雷電', color: '#8f9bff', batch: 4, unlockLevel: 9,
    desc: '命中處放出連鎖雷電，依序跳向附近 3 隻敵人，之後的屬性作用於所有被電到的敵人',
    powerDesc: '連鎖次數 +1',
    chains: 3, range: 160, dmgRatio: 0.45, // 每跳傷害 = 箭傷害 × dmgRatio
    onHit(ctx) {
      const st = ctx.state;
      const cb = ctx.combo || {};
      const n = this.chains + Math.round((ctx.power - 1) * 2) + (cb.chainBonus || 0); // 每升一級多跳 1 次
      const range = this.range * (cb.rangeMul || 1); // 超導、閃現連鎖組合會加大距離
      const hit = ctx.targets.slice();
      const pts = [[ctx.x, ctx.y]];
      const electro = ctx.combo && ctx.combo.id === 'electrolysis'; // 電解：優先跳向有酸的敵人，傷害 ×2
      let cx = ctx.x, cy = ctx.y;
      for (let i = 0; i < n; i++) {
        let best = null, bd = (i === 0 && !hit.length) ? 90 : range;
        for (const e of Game.queryEnemies(cx, cy, range + 40, Game._near)) {
          if (hit.includes(e)) continue;
          const d = Math.hypot(e.x - cx, e.y - e.h / 2 - cy);
          if (d > range) continue;
          const score = electro && e.acid ? d - 120 : d;
          if (score < bd) { bd = score; best = e; }
        }
        if (!best) break;
        hit.push(best);
        cx = best.x; cy = best.y - best.h / 2;
        pts.push([cx, cy]);
        let k = electro && best.acid ? 2 : 1;
        if (cb.slowBonus && (best.slow || best.freezeT > 0)) k *= cb.slowBonus; // 超導：打減速中的敵人
        Game.damageEnemy(st, best, ctx.damage * this.dmgRatio * k, 0, electro && best.acid ? '#d8ff8a' : '#c9d0ff');
      }
      if (pts.length > 1) {
        st.effects.push({ kind: 'bolt', pts, life: 0.25, max: 0.25, color: this.color });
        Game.sfx('zap');
      }
      ctx.targets = hit.filter(e => !e.dead); // 之後的屬性作用在所有被電到的敵人
    },
  },
  // ---- 第 5 批（2026-12-08 使用者設計） ----
  teleport: {
    name: '傳送', color: '#4fd1c5', batch: 5, unlockLevel: 11,
    desc: '命中的敵人被隨機傳送到離城堡更近或更遠的地方，地面敵人可能被傳到空中摔下',
    powerDesc: '傳到空中的機率與摔落傷害 +50%',
    airChance: 0.4, fallRatio: 1.5,
    onHit(ctx) {
      const air = Math.min(0.9, this.airChance * ctx.power);
      const opt = ctx.combo && ctx.combo.tp; // 組合：傳到最遠／畫面邊緣／最高空
      const fall = ctx.damage * this.fallRatio * ctx.power * (opt && opt.fallMul || 1);
      for (const e of ctx.targets) Game.teleportEnemy(ctx.state, e, fall, air, opt);
    },
  },
  field: {
    name: '場', color: '#f4f0ff', batch: 5, unlockLevel: 12,
    desc: '命中處形成圓形的場，場內敵人每 0.5 秒受到另一根指針屬性的效果（沒有另一個屬性時造成傷害）',
    powerDesc: '場的持續時間 +50%',
    radius: 90, duration: 3, tick: 0.5, dmgRatio: 0.5, // 每次觸發時的箭傷害比例
    onHit(ctx) {
      const other = ctx.arrow && ctx.arrow.mods.find(id => id !== 'field' && Game.ARROW_MODS[id].onHit) || null;
      Game.addField(ctx.state, {
        x: ctx.x, y: ctx.y, r: this.radius, time: this.duration * ctx.power, max: this.duration * ctx.power,
        mod: other, damage: ctx.damage * this.dmgRatio, tick: 0,
        color: other ? Game.ARROW_MODS[other].color : this.color,
      });
    },
  },
  charm: {
    name: '魅惑', color: '#ff7ad9', batch: 5, unlockLevel: 14,
    desc: '命中的敵人被魅惑 3 秒，轉而攻擊附近的敵人，被打的敵人會反擊',
    powerDesc: '魅惑時間 +50%',
    duration: 3,
    onHit(ctx) {
      for (const e of ctx.targets) Game.applyCharm(e, this.duration * ctx.power);
      if (ctx.targets.length) Game.sfx('charm');
    },
  },
};

// ---------- 場（場之箭） ----------
Game.MAX_FIELDS = 16;
// 附近已有相同屬性的場就只延長時間，不疊加
Game.addField = function (state, f) {
  for (const o of state.fields) {
    if (o.mod === f.mod && Math.hypot(o.x - f.x, o.y - f.y) < o.r * 0.6) {
      o.time = Math.max(o.time, f.time); o.max = Math.max(o.max, f.time);
      return;
    }
  }
  if (state.fields.length >= Game.MAX_FIELDS) state.fields.shift();
  f.spin = 0;
  state.fields.push(f);
};

Game.updateFields = function (state, dt) {
  const near = Game._fieldNear || (Game._fieldNear = []);
  const F = Game.ARROW_MODS.field;
  for (const f of state.fields) {
    f.time -= dt;
    f.spin += dt;
    f.tick -= dt;
    if (f.tick > 0) continue;
    f.tick = F.tick;
    const inside = [];
    for (const e of Game.queryEnemies(f.x, f.y, f.r + 60, near)) {
      if (Math.hypot(f.x - e.x, f.y - (e.y - e.h / 2)) <= f.r + e.w / 2) inside.push(e);
    }
    if (!inside.length) continue;
    if (f.mod) {
      const ctx = { state, x: f.x, y: f.y, arrow: null, damage: f.damage, power: Game.modPower(state, f.mod), targets: inside };
      Game.ARROW_MODS[f.mod].onHit(ctx);
    } else {
      for (const e of inside) Game.damageEnemy(state, e, f.damage, 0, '#e8e2ff');
    }
  }
  Game.compact(state.fields, f => f.time <= 0);
};

Game.drawFields = function (ctx, state) {
  for (const f of state.fields) {
    const fade = Math.min(1, f.time / 0.4);
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.globalAlpha = 0.12 * fade;
    ctx.fillStyle = f.color;
    ctx.beginPath(); ctx.arc(0, 0, f.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.7 * fade;
    ctx.strokeStyle = f.color;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -f.spin * 30;
    ctx.beginPath(); ctx.arc(0, 0, f.r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // 觸發時向外擴散的波紋
    const k = 1 - Math.max(0, f.tick) / Game.ARROW_MODS.field.tick;
    ctx.globalAlpha = 0.4 * (1 - k) * fade;
    ctx.beginPath(); ctx.arc(0, 0, f.r * k, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
};

// 射出時套用的屬性（鉛）：傷害倍率與箭的重力
Game.shotDamageMul = function (state, mods) {
  let k = 1;
  for (const id of mods) { const m = id && Game.ARROW_MODS[id]; if (m && m.dmgBonus) k *= 1 + m.dmgBonus * Game.modPower(state, id); }
  return k;
};
Game.shotGravity = function (mods) {
  let g = Game.GRAVITY;
  for (const id of mods) { const m = id && Game.ARROW_MODS[id]; if (m && m.gravityMul) g *= m.gravityMul; }
  return g;
};

// ---------- 火花（火焰箭飛行時落下，沾到的敵人會灼燒） ----------
Game.EMBER = { every: 0.1, life: 1.2, burnTime: 2, dpsRatio: 0.25, max: 300 }; // 每支箭每 every 秒落下一顆；dpsRatio：灼燒每秒傷害 = 箭傷害 × dpsRatio × 火焰強化倍率

Game.updateEmbers = function (state, dt) {
  const near = Game._emberNear || (Game._emberNear = []);
  for (const k of state.embers) {
    k.life -= dt;
    if (!k.landed) {
      k.vy += 700 * dt;
      k.x += k.vx * dt; k.y += k.vy * dt;
      if (k.y >= state.groundY - 2) { k.y = state.groundY - 2; k.landed = true; }
    }
    for (const e of Game.queryEnemies(k.x, k.y, 30, near)) {
      if (Math.abs(k.x - e.x) < e.w / 2 + 3 && k.y > e.y - e.h - 3 && k.y < e.y + 3) {
        Game.applyBurn(e, Game.EMBER.burnTime, k.dps);
        k.life = 0;
        break;
      }
    }
  }
  Game.compact(state.embers, k => k.life <= 0);
};

Game.drawEmbers = function (ctx, state) {
  for (const k of state.embers) {
    const a = Math.min(1, k.life / 0.4);
    ctx.globalAlpha = 0.35 * a;
    ctx.fillStyle = '#ff7a2e';
    ctx.beginPath(); ctx.arc(k.x, k.y, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = a;
    ctx.fillStyle = Math.random() < 0.5 ? '#ffd36b' : '#ff9a2e';
    ctx.fillRect(k.x - 1.5, k.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
};

// 時鐘轉盤上的排列順序（含尚未實作的屬性，顯示為未開放）
// 12 格對應時鐘的 12 個鐘點（第 0 格 = 12 點）；null 為之後新增屬性的空位
// 依解鎖等級排列（使用者要求）：火焰 2、冰凍 4、鉛 5、爆炸 6、酸 7、雷電 9、重力 10、傳送 11、場 12、氦氣 13、魅惑 14、時間 16
Game.DIAL_ORDER = ['fire', 'ice', 'lead', 'explode', 'acid', 'lightning', 'gravity', 'teleport', 'field', 'helium', 'charm', 'time'];
Game._near = []; // 範圍查詢共用的暫存陣列
Game.MAX_MODS_PER_ARROW = 2; // 短針 + 長針

// ---------- 屬性強化（用金幣，在轉盤上購買） ----------
Game.MOD_MAX_LEVEL = 5;
Game.MOD_POWER_STEP = 0.5;            // 每升一級效果 +50%
Game.MOD_UPGRADE_COST = [10, 20, 35, 55]; // Lv1→2、2→3…的金幣花費
Game.modLevel = function (state, id) { return (state.modLevel && state.modLevel[id]) || 1; };
Game.modPower = function (state, id) { return 1 + (Game.modLevel(state, id) - 1) * Game.MOD_POWER_STEP; };
Game.modUpgradeCost = function (state, id) {
  const lv = Game.modLevel(state, id);
  return lv >= Game.MOD_MAX_LEVEL ? null : Game.MOD_UPGRADE_COST[lv - 1];
};
Game.buyModUpgrade = function (state, id) {
  const cost = Game.modUpgradeCost(state, id);
  if (cost == null || state.gold < cost || !state.unlocked.includes(id)) return false;
  state.gold -= cost;
  state.modLevel[id] = Game.modLevel(state, id) + 1;
  Game.sfx('buy');
  return true;
};

// 升到 level 時新解鎖的屬性（unlockLevel 寫在屬性資料表；沒有效果函式的不解鎖）
Game.modImplemented = function (m) { return !!(m.onHit || m.dmgBonus); }; // 鉛沒有命中效果，只在射出時作用
Game.modsUnlockedAt = function (level) {
  return Object.keys(Game.ARROW_MODS).filter(id => Game.modImplemented(Game.ARROW_MODS[id]) && Game.ARROW_MODS[id].unlockLevel === level);
};


// 箭命中（敵人或地面）時呼叫：先結算主箭傷害，再依裝備順序觸發屬性
// target 為 null 代表落地；落地時只有會產生範圍的屬性（例如爆炸）有作用
Game.triggerHit = function (state, a, x, y, target) {
  if (target) {
    Game.sfx('hit');
    Game.damageEnemy(state, target, a.damage, a.vx > 0 ? 1 : -1);
    Game.hitSparks(state, x, y, a.color);
  }
  // 組合效果（combos.js）：兩根指針是某一對屬性時，額外觸發
  const combo = a.combo === undefined ? (a.combo = Game.comboFor(a.mods)) : a.combo;
  const ctx = { state, x, y, arrow: a, damage: a.damage, power: 1, targets: target ? [target] : [], first: target, combo };
  if (combo && combo.before) { ctx.power = Game.comboPower(state, combo); combo.before(ctx); }
  for (const id of a.mods) {
    const m = Game.ARROW_MODS[id];
    if (!m || !m.onHit) continue;
    ctx.power = Game.modPower(state, id);
    m.onHit(ctx);
    ctx.targets = ctx.targets.filter(e => !e.dead); // 死掉的就不再受後續效果
  }
  if (combo && combo.after) { ctx.power = Game.comboPower(state, combo); combo.after(ctx); }
};

Game.GRAVITY = 900;          // 箭矢拋物線重力（px/s²）
Game.ARROW_STUCK_TIME = 1.2; // 插在地上的箭停留秒數

// 計算「以固定初速打中目標點」的出手角度（取低拋物線）。
// 目標超出射程時退回 45 度方向的最遠拋射。回傳速度向量 {vx, vy}（畫布座標，y 向下）。
Game.aimVelocity = function (ox, oy, tx, ty, speed, gravity) {
  const g = gravity || Game.GRAVITY;
  const dx = tx - ox;
  const dy = oy - ty; // 往上為正
  const adx = Math.abs(dx) < 1 ? 1 : Math.abs(dx);
  const dir = dx >= 0 ? 1 : -1;
  const v2 = speed * speed;
  const disc = v2 * v2 - g * (g * adx * adx + 2 * dy * v2);
  let angle;
  if (disc >= 0) {
    angle = Math.atan((v2 - Math.sqrt(disc)) / (g * adx));
  } else {
    angle = Math.PI / 4; // 超出射程：盡量拋遠
  }
  return { vx: Math.cos(angle) * speed * dir, vy: -Math.sin(angle) * speed };
};

Game.createArrow = function (type, mods, ox, oy, vx, vy, damage, hits, gravity) {
  const a = makeArrow(type, mods, ox, oy, vx, vy, damage, hits, gravity);
  if (a.combo && a.combo.onCreate) a.combo.onCreate(a); // 組合效果：射出時改變箭（例如冰錐多穿 2 隻）
  return a;
};
function makeArrow(type, mods, ox, oy, vx, vy, damage, hits, gravity) {
  const t = Game.ARROW_TYPES[type];
  mods = mods.filter(Boolean); // 指針可能是空的
  // 箭頭顏色取第一個屬性的顏色，方便辨識
  const color = mods.length ? Game.ARROW_MODS[mods[0]].color : t.color;
  return {
    type, mods: mods.slice(), x: ox, y: oy, vx, vy,
    damage, radius: t.radius, color, shaft: t.shaft, trail: 0,
    hitsLeft: hits || t.hits, hitIds: [], // 穿透：剩餘可命中數、已命中過的敵人
    stuck: false, life: Game.ARROW_STUCK_TIME, dead: false,
    g: gravity || Game.GRAVITY, // 鉛箭的重力較大
    homing: !!t.homing, homeT: t.homing ? Game.HOMING.time : 0, target: null,
    combo: Game.comboFor ? Game.comboFor(mods) : null,
  };
};

// 更新所有箭：拋物線移動、命中敵人、落地插地
Game.updateArrows = function (state, dt) {
  const g = Game.GRAVITY;
  for (const a of state.arrows) {
    if (a.dead) continue;
    if (a.stuck) {
      a.life -= dt;
      if (a.life <= 0) a.dead = true;
      continue;
    }
    // 火焰箭：飛行中落下火花
    if (a.mods.includes('fire') && state.embers.length < Game.EMBER.max && (a.emberT = (a.emberT || 0) - dt) <= 0) {
      a.emberT = Game.EMBER.every;
      const dps = a.damage * Game.ARROW_MODS.fire.dpsRatio * Game.modPower(state, 'fire') * Game.EMBER.dpsRatio / Game.ARROW_MODS.fire.dpsRatio;
      state.embers.push({ x: a.x, y: a.y, vx: a.vx * 0.05 + (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, life: Game.EMBER.life, dps, landed: false });
    }
    // 屬性箭留下該屬性顏色的拖尾
    if (a.mods.length) {
      a.trail -= dt;
      if (a.trail <= 0) {
        a.trail = 0.03;
        const m = Game.ARROW_MODS[a.mods[Math.floor(Math.random() * a.mods.length)]];
        Game.spawnParticle(state, a.x, a.y, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30 - 300 * dt, 0.25, m.color, 3, true);
      }
    }
    if (a.homing && a.homeT > 0) Game.steerHoming(state, a, dt);
    // 以小步前進避免高速穿過敵人
    const steps = 2;
    const sdt = dt / steps;
    for (let i = 0; i < steps && !a.dead && !a.stuck; i++) {
      if (!a.target) a.vy += a.g * sdt; // 追跡箭鎖定目標時不受重力
      a.x += a.vx * sdt;
      a.y += a.vy * sdt;

      // 命中敵人
      for (const e of Game.queryEnemies(a.x, a.y, a.radius + 48, a._near || (a._near = []))) {
        const ex = e.x, ey = e.y - e.h / 2;
        if (Math.abs(a.x - ex) < e.w / 2 + a.radius && Math.abs(a.y - ey) < e.h / 2 + a.radius) {
          if (a.hitIds.includes(e)) continue; // 同一支箭不重複命中同一隻
          a.hitIds.push(e);
          a.hitsLeft--;
          if (a.hitsLeft <= 0) a.dead = true;
          Game.triggerHit(state, a, a.x, a.y, e);
          if (a.dead) break;
        }
      }

      // 落地
      if (!a.dead && a.y >= state.groundY) {
        a.y = state.groundY;
        a.stuck = true;
        if (a.mods.length) Game.triggerHit(state, a, a.x, a.y, null);
      }
      // 飛出畫面左右或過高太遠
      if (a.x < -100 || a.x > state.W + 100) a.dead = true;
    }
  }
  Game.compact(state.arrows, a => a.dead);
};

// 追跡箭：找目標並轉向
Game.findHomingTarget = function (state, a) {
  const H = Game.HOMING;
  let best = null, bd = Infinity;
  if (a.aimX != null) { // 第一次鎖定：離瞄準點最近的敵人
    for (const e of state.enemies) {
      if (e.dead || e.hp <= 0 || a.hitIds.includes(e)) continue;
      const d = Math.hypot(e.x - a.aimX, e.y - e.h / 2 - a.aimY);
      if (d < H.lockRange && d < bd) { bd = d; best = e; }
    }
    a.aimX = null;
    if (best) return best;
  }
  for (const e of state.enemies) { // 之後：箭前方最近的敵人
    if (e.dead || e.hp <= 0 || a.hitIds.includes(e)) continue;
    const dx = e.x - a.x, dy = e.y - e.h / 2 - a.y;
    if (dx * a.vx + dy * a.vy < 0) continue;
    const d = Math.hypot(dx, dy);
    if (d < H.range && d < bd) { bd = d; best = e; }
  }
  return best;
};
Game.steerHoming = function (state, a, dt) {
  a.homeT -= dt;
  if (a.homeT <= 0) { a.target = null; return; }
  if (!a.target || a.target.dead || a.target.hp <= 0) a.target = Game.findHomingTarget(state, a);
  const e = a.target;
  if (!e) return;
  const sp = Math.max(600, Math.hypot(a.vx, a.vy));
  const cur = Math.atan2(a.vy, a.vx);
  const want = Math.atan2(e.y - e.h / 2 - a.y, e.x - a.x);
  let d = want - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const max = Game.HOMING.turn * dt;
  const ang = cur + Math.max(-max, Math.min(max, d));
  a.vx = Math.cos(ang) * sp;
  a.vy = Math.sin(ang) * sp;
};

Game.hitSparks = function (state, x, y, color) {
  for (let i = 0; i < 6; i++) {
    const ang = Math.random() * Math.PI * 2;
    const sp = 80 + Math.random() * 160;
    Game.spawnParticle(state, x, y, Math.cos(ang) * sp, Math.sin(ang) * sp - 60, 0.35, color, 3);
  }
};

Game.drawArrows = function (ctx, state) {
  ctx.lineCap = 'round';
  for (const a of state.arrows) {
    const ang = Math.atan2(a.vy, a.vx);
    const alpha = a.stuck ? Math.max(0, a.life / Game.ARROW_STUCK_TIME) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(a.x, a.y);
    ctx.rotate(ang);
    // 箭身
    ctx.strokeStyle = a.shaft;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();
    // 箭頭
    ctx.fillStyle = a.color;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-3, -4);
    ctx.lineTo(-3, 4);
    ctx.closePath();
    ctx.fill();
    // 箭羽：有第二個屬性時用它的顏色
    ctx.strokeStyle = a.mods.length > 1 ? Game.ARROW_MODS[a.mods[1]].color : '#e8e2d0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-22, 0); ctx.lineTo(-27, -4);
    ctx.moveTo(-22, 0); ctx.lineTo(-27, 4);
    ctx.stroke();
    ctx.restore();
  }
};
