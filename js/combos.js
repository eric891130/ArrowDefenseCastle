// combos.js：屬性組合效果（2026-12-12 使用者要求，先做 10 種）
// 短針、長針同時裝著某一對屬性時，這支箭帶有組合效果（不看先後順序）。
// 兩個屬性原本的效果照常依「短針 → 長針」觸發，組合效果是額外加上去的：
//   before(ctx)：在兩個屬性觸發前呼叫（例如先把敵人吸過來再爆炸）
//   after(ctx) ：在兩個屬性觸發後呼叫；ctx.targets 是最後受影響的敵人，ctx.first 是被射中的那隻
//   ctx.power  ：兩個屬性強化倍率的平均
// 設計全表見 Claude Docs「矢守魔堡 屬性組合效果設計」。
window.Game = window.Game || {};

Game.COMBOS = [
  {
    id: 'steam', mods: ['fire', 'ice'], name: '蒸氣', color: '#e8eef2',
    desc: '冒出蒸氣雲 3 秒：雲裡的敵人減速並持續燙傷，遠程敵人看不清、射不中城堡',
    after(ctx) {
      Game.addZone(ctx.state, {
        kind: 'cloud', x: ctx.x, y: Math.min(ctx.y, ctx.state.groundY - 40), r: 95 * Math.sqrt(ctx.power), time: 3, color: this.color,
        every: 0.5, onTick(st, z, inside) {
          for (const e of inside) {
            Game.applySlow(e, 0.7, 0.6);
            e.blindT = Math.max(e.blindT || 0, 0.7);
            Game.damageEnemy(st, e, z.dmg, 0, '#f4f8ff');
          }
        }, dmg: ctx.damage * 0.15 * ctx.power,
      });
      Game.sfx('steam');
    },
  },
  {
    id: 'firebomb', mods: ['fire', 'explode'], name: '燃燒彈', color: '#ff6a2e',
    desc: '爆炸範圍 +30%，爆炸後地上留下火海 3 秒',
    before(ctx) { ctx.radiusMul = 1.3; },
    after(ctx) {
      const r = Game.ARROW_MODS.explode.radius * 1.3 * Math.sqrt(Game.modPower(ctx.state, 'explode'));
      Game.addZone(ctx.state, {
        kind: 'flames', x: ctx.x, y: ctx.state.groundY, r, time: 3, color: this.color, ground: true,
        every: 0.5, dps: ctx.damage * 0.35 * ctx.power,
        onTick(st, z, inside) { for (const e of inside) Game.applyBurn(e, 1.2, z.dps); },
      });
    },
  },
  {
    id: 'iceburst', mods: ['ice', 'explode'], name: '冰爆', color: '#9fe8ff',
    desc: '爆炸噴出碎冰，範圍內的敵人完全凍住 1 秒',
    after(ctx) {
      for (const e of ctx.targets) Game.applyFreeze(e, 1 * ctx.power);
      shards(ctx.state, ctx.x, ctx.y, this.color, 16);
    },
  },
  {
    id: 'absolutezero', mods: ['ice', 'time'], name: '絕對零度', color: '#d8f6ff',
    desc: '命中的敵人完全凍結 2 秒，不能移動也不能攻擊（Boss 0.5 秒）',
    after(ctx) {
      for (const e of ctx.targets) Game.applyFreeze(e, 2 * ctx.power);
      shards(ctx.state, ctx.x, ctx.y, this.color, 10);
    },
  },
  {
    id: 'thunderstorm', mods: ['explode', 'lightning'], name: '雷暴', color: '#b8b0ff',
    desc: '爆炸範圍內的每隻敵人各自再往外跳一道雷電',
    after(ctx) {
      const st = ctx.state, hit = new Set(ctx.targets), near = Game._comboNear || (Game._comboNear = []);
      let n = 0;
      for (const src of ctx.targets.slice(0, 10)) {
        const sx = src.x, sy = src.y - src.h / 2;
        let best = null, bd = 170;
        for (const e of Game.queryEnemies(sx, sy, 210, near)) {
          if (hit.has(e) || e.dead) continue;
          const d = Math.hypot(e.x - sx, e.y - e.h / 2 - sy);
          if (d < bd) { bd = d; best = e; }
        }
        if (!best) continue;
        hit.add(best);
        st.effects.push({ kind: 'bolt', pts: [[sx, sy], [best.x, best.y - best.h / 2]], life: 0.25, max: 0.25, color: Game.ARROW_MODS.lightning.color });
        Game.damageEnemy(st, best, ctx.damage * 0.45 * ctx.power, 0, '#c9d0ff');
        n++;
      }
      if (n) Game.sfx('zap');
    },
  },
  {
    id: 'implosion', mods: ['explode', 'gravity'], name: '內爆', color: '#c08cff',
    desc: '先把周圍的敵人吸到中心，再爆炸（聚怪）',
    before(ctx) {
      const st = ctx.state, R = 190 * Math.sqrt(ctx.power), near = Game._comboNear || (Game._comboNear = []);
      for (const e of Game.queryEnemies(ctx.x, ctx.y, R + 40, near)) {
        const t = Game.ENEMY_TYPES[e.type];
        if (t.boss || e.dead) continue;
        if (Math.hypot(e.x - ctx.x, e.y - e.h / 2 - ctx.y) > R) continue;
        e.x = ctx.x + (e.x - ctx.x) * 0.2;
      }
      st.effects.push({ kind: 'implode', x: ctx.x, y: ctx.y, r: R, life: 0.3, max: 0.3, color: this.color });
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        Game.spawnParticle(st, ctx.x + Math.cos(a) * R, ctx.y + Math.sin(a) * R * 0.6, -Math.cos(a) * R * 2.5, -Math.sin(a) * R * 1.5, 0.35, this.color, 3, true);
      }
    },
  },
  {
    id: 'timebomb', mods: ['explode', 'time'], name: '定時炸彈', color: '#ffcf5c',
    desc: '箭上綁著炸彈，2 秒後大爆炸（傷害 ×2、範圍 ×1.5）',
    after(ctx) {
      const st = ctx.state;
      if (st.bombs.length >= 24) return;
      const r = Game.ARROW_MODS.explode.radius * 1.5 * Math.sqrt(Game.modPower(st, 'explode'));
      const host = ctx.first && !ctx.first.dead ? ctx.first : null;
      st.bombs.push({ x: ctx.x, y: ctx.y, host, dx: host ? ctx.x - host.x : 0, dy: host ? ctx.y - host.y : 0, time: 2, r, dmg: ctx.damage * Game.ARROW_MODS.explode.dmgRatio * 2 * ctx.power });
    },
  },
  {
    id: 'electrolysis', mods: ['acid', 'lightning'], name: '電解', color: '#c3f06a',
    desc: '雷電優先跳向身上有酸的敵人，打到有酸的敵人傷害 ×2',
    // 效果寫在雷電的 onHit 裡（看 ctx.combo）
  },
  {
    id: 'thundercloud', mods: ['lightning', 'helium'], name: '雷雲', color: '#7f8cff',
    desc: '浮空的敵人變成雷雲，每秒對下方附近的敵人落雷',
    after(ctx) {
      const dur = Game.ARROW_MODS.helium.duration * Game.modPower(ctx.state, 'helium') + 1;
      for (const e of ctx.targets) {
        if (Game.ENEMY_TYPES[e.type].boss) continue;
        e.stormT = Math.max(e.stormT || 0, dur);
        e.stormDmg = Math.max(e.stormDmg || 0, ctx.damage * 0.6 * ctx.power);
        e.stormTick = e.stormTick || 0.4;
      }
    },
  },
  {
    id: 'weightless', mods: ['gravity', 'helium'], name: '失重', color: '#b6a8ff',
    desc: '敵人急速浮到高處，再以三倍速度重摔：摔落傷害 ×2.5，落地震波傷害周圍敵人',
    after(ctx) {
      const st = ctx.state;
      for (const e of ctx.targets) {
        const t = Game.ENEMY_TYPES[e.type];
        if (t.boss || t.fly) continue;
        e.floatT = Math.min(e.floatT || 0, 0.9);
        e.riseMul = 3; e.fallMul = 3;
        e.fallDmg = ctx.damage * Game.ARROW_MODS.helium.fallRatio * Game.modPower(st, 'helium') * 2.5;
        e.slamDmg = ctx.damage * 1.2 * ctx.power;
      }
    },
  },
];

// 依兩個屬性查組合（不看順序）
Game.comboFor = function (mods) {
  const list = (mods || []).filter(Boolean);
  if (list.length < 2) return null;
  for (const c of Game.COMBOS) if (list.includes(c.mods[0]) && list.includes(c.mods[1])) return c;
  return null;
};
Game.comboPower = function (state, c) {
  return (Game.modPower(state, c.mods[0]) + Game.modPower(state, c.mods[1])) / 2;
};

function shards(state, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 120 + Math.random() * 200;
    Game.spawnParticle(state, x, y, Math.cos(a) * sp, Math.sin(a) * sp - 60, 0.5, i % 2 ? color : '#ffffff', 3);
  }
}

// ---------- 區域（蒸氣雲、火海） ----------
Game.MAX_ZONES = 20;
Game.addZone = function (state, z) {
  if (state.zones.length >= Game.MAX_ZONES) state.zones.shift();
  z.max = z.time; z.tick = 0; z.seed = Math.random() * 10;
  state.zones.push(z);
};
Game.updateZones = function (state, dt) {
  const near = Game._zoneNear || (Game._zoneNear = []);
  for (const z of state.zones) {
    z.time -= dt;
    z.tick -= dt;
    if (z.tick > 0) continue;
    z.tick = z.every;
    const inside = [];
    for (const e of Game.queryEnemies(z.x, z.y, z.r + 60, near)) {
      if (e.dead) continue;
      // 火海只燒到地面上的敵人
      if (z.ground ? (Math.abs(e.x - z.x) <= z.r + e.w / 2 && e.y >= state.groundY - 12) : Math.hypot(e.x - z.x, e.y - e.h / 2 - z.y) <= z.r + e.w / 2) inside.push(e);
    }
    if (inside.length) z.onTick(state, z, inside);
  }
  Game.compact(state.zones, z => z.time <= 0);
};
Game.drawZones = function (ctx, state) {
  const now = state.time;
  for (const z of state.zones) {
    const fade = Math.min(1, z.time / 0.5, (z.max - z.time) / 0.2 + 0.3);
    if (z.kind === 'cloud') {
      // 蒸氣：幾團半透明白色圓，慢慢翻動
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2 + now * 0.4 + z.seed;
        const d = z.r * (0.25 + 0.45 * ((i * 37) % 10) / 10);
        ctx.globalAlpha = 0.18 * fade;
        ctx.fillStyle = z.color;
        ctx.beginPath(); ctx.arc(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.6, z.r * 0.45, 0, Math.PI * 2); ctx.fill();
      }
    } else if (z.kind === 'pool') {
      // 地上的液體池（酸沼）：扁平橢圓＋冒泡
      ctx.globalAlpha = 0.45 * fade;
      ctx.fillStyle = z.color;
      ctx.beginPath(); ctx.ellipse(z.x, z.y - 2, z.r, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.8 * fade;
      for (let i = 0; i < 4; i++) {
        const bx = z.x + Math.sin(now * 2 + i * 2.1 + z.seed) * z.r * 0.7, by = z.y - 4 - ((now * 20 + i * 7) % 12);
        ctx.beginPath(); ctx.arc(bx, by, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    } else if (z.kind === 'wall') {
      // 冰牆
      ctx.globalAlpha = 0.75 * fade;
      ctx.fillStyle = '#cfefff';
      ctx.fillRect(z.x - z.r, z.y - 70, z.r * 2, 70);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.strokeRect(z.x - z.r, z.y - 70, z.r * 2, 70);
      ctx.beginPath(); ctx.moveTo(z.x - z.r + 4, z.y - 50); ctx.lineTo(z.x + z.r - 6, z.y - 62); ctx.stroke();
    } else if (z.kind === 'rod') {
      // 避雷針：插在地上的鉛棒，頂端閃電光
      ctx.globalAlpha = fade;
      ctx.strokeStyle = '#9aa3ad'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(z.x, z.y); ctx.lineTo(z.x, z.y - 46); ctx.stroke();
      ctx.fillStyle = Math.random() < 0.5 ? '#c9d0ff' : '#8f9bff';
      ctx.beginPath(); ctx.arc(z.x, z.y - 48, 4 + Math.random() * 2, 0, Math.PI * 2); ctx.fill();
    } else if (z.kind === 'flames') {
      // 火海：地面一排跳動的火舌
      ctx.globalAlpha = 0.25 * fade;
      ctx.fillStyle = z.base || '#ff5a1f';
      ctx.fillRect(z.x - z.r, z.y - 4, z.r * 2, 6);
      const n = Math.max(4, Math.round(z.r / 9));
      for (let i = 0; i < n; i++) {
        const fx = z.x - z.r + (i + 0.5) * (z.r * 2 / n);
        const h = 10 + 10 * (0.5 + 0.5 * Math.sin(now * 12 + i * 1.7 + z.seed));
        ctx.globalAlpha = 0.75 * fade;
        ctx.fillStyle = z.tint ? (i % 2 ? z.tint : '#ffc14d') : (i % 2 ? '#ff7a2e' : '#ffc14d');
        ctx.beginPath(); ctx.moveTo(fx - 5, z.y); ctx.quadraticCurveTo(fx, z.y - h * 1.4, fx + 5, z.y); ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
};

// ---------- 定時炸彈 ----------
Game.updateBombs = function (state, dt) {
  const near = Game._bombNear || (Game._bombNear = []);
  for (const b of state.bombs) {
    if (b.host && !b.host.dead) { b.x = b.host.x + b.dx; b.y = b.host.y + b.dy; }
    b.time -= dt;
    if (b.time > 0) continue;
    for (const e of Game.queryEnemies(b.x, b.y, b.r + 40, near)) {
      if (Math.hypot(e.x - b.x, e.y - e.h / 2 - b.y) <= b.r + e.w / 2) Game.damageEnemy(state, e, b.dmg, e.x < b.x ? -1 : 1, '#ffd36b');
    }
    state.effects.push({ kind: 'ring', x: b.x, y: b.y, r: b.r, life: 0.45, max: 0.45, color: '#ffcf5c' });
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2, sp = 140 + Math.random() * 260;
      Game.spawnParticle(state, b.x, b.y, Math.cos(a) * sp, Math.sin(a) * sp - 90, 0.55, i % 2 ? '#ff9a2e' : '#ffe27a', 4);
    }
    state.quake = Math.max(state.quake || 0, 0.15);
    Game.sfx('explode');
  }
  Game.compact(state.bombs, b => b.time <= 0);
};
Game.drawBombs = function (ctx, state) {
  for (const b of state.bombs) {
    const blink = Math.sin((2 - b.time) * (6 + (2 - b.time) * 10)) > 0;
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath(); ctx.arc(b.x, b.y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = blink ? '#ff4a3a' : '#ffcf5c';
    ctx.beginPath(); ctx.arc(b.x, b.y - 8, 3, 0, Math.PI * 2); ctx.fill();
    // 倒數圈
    ctx.strokeStyle = 'rgba(255,207,92,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(b.x, b.y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (b.time / 2)); ctx.stroke();
  }
};

// ---------- 雷雲（每秒對下方敵人落雷） ----------
Game.updateStorms = function (state, dt) {
  const near = Game._stormNear || (Game._stormNear = []);
  for (const e of state.enemies) {
    if (!(e.stormT > 0) || e.dead) continue;
    e.stormT -= dt;
    e.stormTick -= dt;
    if (e.stormTick > 0) continue;
    e.stormTick = 1;
    let best = null, bd = 140;
    for (const o of Game.queryEnemies(e.x, state.groundY - 20, 180, near)) {
      if (o === e || o.dead) continue;
      const d = Math.abs(o.x - e.x);
      if (d < bd) { bd = d; best = o; }
    }
    if (!best) continue;
    const top = e.y - e.h - 10;
    state.effects.push({ kind: 'bolt', pts: [[e.x, top + 14], [best.x, best.y - best.h / 2]], life: 0.2, max: 0.2, color: '#7f8cff' });
    Game.damageEnemy(state, best, e.stormDmg, 0, '#c9d0ff');
    Game.sfx('zap');
  }
};
// 雷雲畫在敵人頭上（drawEnemies 之後呼叫）
Game.drawStorms = function (ctx, state) {
  for (const e of state.enemies) {
    if (!(e.stormT > 0)) continue;
    const x = e.x, y = e.y - e.h - 14;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#4a4f78';
    for (const [ox, oy, r] of [[-9, 2, 8], [0, -3, 10], [10, 2, 8]]) { ctx.beginPath(); ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2); ctx.fill(); }
    if (Math.random() < 0.3) {
      ctx.strokeStyle = '#c9d0ff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - 2, y + 6); ctx.lineTo(x + 2, y + 12); ctx.lineTo(x - 1, y + 12); ctx.lineTo(x + 3, y + 19); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
};

// 每步更新（main.js 呼叫）
Game.updateCombos = function (state, dt) {
  Game.updateZones(state, dt);
  Game.updateBombs(state, dt);
  Game.updateStorms(state, dt);
  Game.updateAuras(state, dt);
  Game.updateEchoes(state, dt);
};

// ======================================================================
// 第 2 批組合（2026-12-12，補齊其餘 45 種；「場」本身就是組合，不另外設計）
// ======================================================================
const isSlowed = e => e.slow || e.freezeT > 0 || e.timeT > 0 || e.heavyT > 0;
const notBoss = e => !Game.ENEMY_TYPES[e.type].boss;
const groundOnly = e => !Game.ENEMY_TYPES[e.type].fly;
function pullTo(list, x, k) { for (const e of list) if (notBoss(e) && !e.dead) e.x = x + (e.x - x) * k; }
function enemiesNear(state, x, y, r, skip) {
  const out = [];
  for (const e of Game.queryEnemies(x, y, r + 40, Game._comboNear || (Game._comboNear = []))) {
    if (e === skip || e.dead) continue;
    if (Math.hypot(e.x - x, e.y - e.h / 2 - y) <= r + e.w / 2) out.push(e);
  }
  return out;
}
function charmFx(list, fx) {
  for (const e of list) if (e.charmT > 0) e.charmFx = Object.assign(e.charmFx || {}, fx);
}

Game.COMBOS.push(
  // ---- 火焰 ----
  {
    id: 'molten', mods: ['fire', 'lead'], name: '熔鉛', color: '#ff8a3c',
    desc: '灑出熔化的鉛液，地上形成燃燒池 3 秒：經過的敵人灼燒並減速',
    after(ctx) {
      Game.addZone(ctx.state, { kind: 'flames', x: ctx.x, y: ctx.state.groundY, r: 55 * Math.sqrt(ctx.power), time: 3, ground: true, base: '#8a8f96', tint: '#c9ced6',
        every: 0.5, dps: ctx.damage * 0.4 * ctx.power,
        onTick(st, z, inside) { for (const e of inside) { Game.applyBurn(e, 1.2, z.dps); Game.applySlow(e, 0.6, 0.6); } } });
    },
  },
  {
    id: 'toxicsmoke', mods: ['fire', 'acid'], name: '毒煙', color: '#c8d84a',
    desc: '冒出黃綠色毒煙 3 秒，煙裡的敵人每秒疊 1 層酸',
    after(ctx) {
      Game.addZone(ctx.state, { kind: 'cloud', x: ctx.x, y: Math.min(ctx.y, ctx.state.groundY - 40), r: 90 * Math.sqrt(ctx.power), time: 3, color: this.color,
        every: 1, dps: ctx.damage * 0.2,
        onTick(st, z, inside) { for (const e of inside) Game.applyAcid(e, 4, 0.15, 3, z.dps); } });
    },
  },
  {
    id: 'plasma', mods: ['fire', 'lightning'], name: '電漿', color: '#ff7ae0',
    desc: '雷電多跳 1 次，被電到的敵人全部著火',
    chainBonus: 1,
    after(ctx) {
      const dps = ctx.damage * 0.4 * ctx.power;
      for (const e of ctx.targets) { Game.applyBurn(e, 3, dps); Game.hitSparks(ctx.state, e.x, e.y - e.h / 2, '#ff7ae0'); }
    },
  },
  {
    id: 'meteor', mods: ['fire', 'gravity'], name: '隕石', color: '#ff6a3c',
    desc: '飛行敵人變成火球墜地，撞地時引發火焰爆炸；地面敵人被點燃',
    after(ctx) {
      for (const e of ctx.targets) {
        if (Game.ENEMY_TYPES[e.type].fly && !(e.drop > 0)) e.meteorDmg = ctx.damage * 1.2 * ctx.power;
        Game.applyBurn(e, 3, ctx.damage * 0.3 * ctx.power);
      }
    },
  },
  {
    id: 'firegate', mods: ['fire', 'teleport'], name: '火焰傳送門', color: '#ff9a5c',
    desc: '敵人消失和出現的位置都留下火圈 2 秒',
    before(ctx) { ctx.from = ctx.targets.map(e => e.x); },
    after(ctx) {
      const dps = ctx.damage * 0.4 * ctx.power;
      const xs = (ctx.from || []).concat(ctx.targets.map(e => e.x));
      for (const x of xs.slice(0, 6)) {
        Game.addZone(ctx.state, { kind: 'flames', x, y: ctx.state.groundY, r: 40, time: 2, ground: true, every: 0.5, dps,
          onTick(st, z, inside) { for (const e of inside) Game.applyBurn(e, 1.2, z.dps); } });
      }
    },
  },
  {
    id: 'hotair', mods: ['fire', 'helium'], name: '熱氣球', color: '#ffb36b',
    desc: '熱空氣讓敵人浮得更久，落地傷害 ×2',
    after(ctx) {
      const H = Game.ARROW_MODS.helium, hp = Game.modPower(ctx.state, 'helium');
      for (const e of ctx.targets) {
        if (!groundOnly(e) || !notBoss(e)) continue;
        e.floatT = Math.max(e.floatT || 0, H.duration * hp * 1.6);
        e.fallDmg = ctx.damage * H.fallRatio * hp * 2;
      }
    },
  },
  {
    id: 'passion', mods: ['fire', 'charm'], name: '熱情如火', color: '#ff6aa0',
    desc: '被魅惑的敵人全身著火，攻擊誰就點燃誰',
    after(ctx) {
      for (const e of ctx.targets) Game.applyBurn(e, 3, ctx.damage * 0.2);
      charmFx(ctx.targets, { burn: ctx.damage * 0.5 * ctx.power });
    },
  },
  {
    id: 'eternalflame', mods: ['fire', 'time'], name: '永燃之火', color: '#ffb02e',
    desc: '灼燒時間 ×3',
    after(ctx) {
      const F = Game.ARROW_MODS.fire;
      for (const e of ctx.targets) if (e.burn) e.burn.time = Math.max(e.burn.time, F.duration * 3 * ctx.power);
    },
  },
  // ---- 冰凍 ----
  {
    id: 'icicle', mods: ['ice', 'lead'], name: '冰錐', color: '#c8ecff',
    desc: '箭變成沉重的冰錐，可以多穿過 2 隻敵人',
    onCreate(a) { a.hitsLeft += 2; a.shaft = '#bdf3ff'; },
  },
  {
    id: 'brittle', mods: ['ice', 'acid'], name: '脆化', color: '#c6f5d0',
    desc: '同時被冰凍和酸蝕的敵人變脆，受到的傷害 ×1.5（4 秒）',
    after(ctx) { for (const e of ctx.targets) e.brittleT = Math.max(e.brittleT || 0, 4); },
  },
  {
    id: 'superconduct', mods: ['ice', 'lightning'], name: '超導', color: '#a8d8ff',
    desc: '雷電跳躍距離 +50%，打到減速中的敵人傷害 ×1.5',
    rangeMul: 1.5, slowBonus: 1.5,
  },
  {
    id: 'iceberg', mods: ['ice', 'gravity'], name: '冰山', color: '#bfe6ff',
    desc: '砸下一塊巨冰造成範圍傷害，並留下冰牆擋住敵人 3 秒',
    after(ctx) {
      const st = ctx.state;
      Game.shockwave(st, ctx.x, 80, ctx.damage * 1.0 * ctx.power, '#bfe6ff', 0);
      shards(st, ctx.x, st.groundY - 40, '#bfe6ff', 14);
      Game.addZone(st, { kind: 'wall', x: ctx.x, y: st.groundY, r: 16, time: 3 * ctx.power, ground: true, every: 0.05,
        onTick(s2, z, inside) { for (const e of inside) if (notBoss(e)) Game.applyFreeze(e, 0.1); } });
    },
  },
  {
    id: 'frostgate', mods: ['ice', 'teleport'], name: '冰封傳送', color: '#9fe8f0',
    desc: '被傳送的敵人落地時凍住 1.5 秒',
    after(ctx) { for (const e of ctx.targets) { Game.applyFreeze(e, 1.5 * ctx.power); shards(ctx.state, e.x, e.y - e.h / 2, this.color, 6); } },
  },
  {
    id: 'icesculpture', mods: ['ice', 'helium'], name: '冰雕', color: '#dff6ff',
    desc: '浮空的敵人被凍成冰塊，落地時碎裂，炸傷周圍敵人',
    after(ctx) {
      for (const e of ctx.targets) {
        if (!groundOnly(e) || !notBoss(e)) continue;
        e.freezeT = Math.max(e.freezeT || 0, e.floatT || 0);
        e.slamDmg = ctx.damage * 1.0 * ctx.power;
        e.slamColor = '#bfe6ff';
      }
    },
  },
  {
    id: 'frozenheart', mods: ['ice', 'charm'], name: '冰之心', color: '#d6b8ff',
    desc: '被魅惑的敵人攻擊會凍住目標',
    after(ctx) { charmFx(ctx.targets, { freeze: 0.8 * ctx.power }); },
  },
  // ---- 鉛 ----
  {
    id: 'shrapnel', mods: ['lead', 'explode'], name: '破片彈', color: '#b8bec6',
    desc: '爆炸向四周噴出鉛彈破片，打到爆炸範圍外的敵人',
    after(ctx) {
      const st = ctx.state, inBlast = new Set(ctx.targets);
      const far = enemiesNear(st, ctx.x, ctx.y, 230).filter(e => !inBlast.has(e)).slice(0, 6);
      for (const e of far) {
        Game.damageEnemy(st, e, ctx.damage * 0.5 * ctx.power, e.x < ctx.x ? -1 : 1, '#d0d5db');
        st.effects.push({ kind: 'bolt', pts: [[ctx.x, ctx.y], [e.x, e.y - e.h / 2]], life: 0.08, max: 0.08, color: '#9aa3ad' });
      }
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        Game.spawnParticle(st, ctx.x, ctx.y, Math.cos(a) * 500, Math.sin(a) * 500, 0.25, '#9aa3ad', 2);
      }
    },
  },
  {
    id: 'leadpoison', mods: ['lead', 'acid'], name: '鉛毒', color: '#a9c47a',
    desc: '酸的層數上限從 3 層提高到 5 層',
    acidStacks: 5,
  },
  {
    id: 'lightningrod', mods: ['lead', 'lightning'], name: '避雷針', color: '#a3acff',
    desc: '箭插在地上變成避雷針，5 秒內每秒電擊附近的敵人',
    after(ctx) {
      const st = ctx.state;
      if (st.zones.filter(z => z.kind === 'rod').length >= 6) return;
      Game.addZone(st, { kind: 'rod', x: ctx.x, y: st.groundY, r: 160, time: 5, every: 1, dmg: ctx.damage * 0.6 * ctx.power,
        onTick(s2, z, inside) {
          let best = null, bd = Infinity;
          for (const e of inside) { const d = Math.abs(e.x - z.x); if (d < bd) { bd = d; best = e; } }
          if (!best) return;
          s2.effects.push({ kind: 'bolt', pts: [[z.x, z.y - 48], [best.x, best.y - best.h / 2]], life: 0.2, max: 0.2, color: '#8f9bff' });
          Game.damageEnemy(s2, best, z.dmg, 0, '#c9d0ff');
          Game.sfx('zap');
        } });
    },
  },
  {
    id: 'crushweight', mods: ['lead', 'gravity'], name: '千斤墜', color: '#8a7fb0',
    desc: '命中時往下砸出震波，附近的地面敵人受傷並被震暈 0.5 秒',
    after(ctx) { Game.shockwave(ctx.state, ctx.x, 100, ctx.damage * 0.7 * ctx.power, this.color, 0.5); },
  },
  {
    id: 'anchor', mods: ['lead', 'teleport'], name: '錨定', color: '#7fb8b0',
    desc: '傳送一定把敵人送到最遠處',
    tp: { far: true },
  },
  {
    id: 'ballast', mods: ['lead', 'helium'], name: '壓艙石', color: '#a8b8c8',
    desc: '敵人浮起後立刻被鉛拉下來重摔，摔落傷害 ×2',
    after(ctx) {
      const H = Game.ARROW_MODS.helium, hp = Game.modPower(ctx.state, 'helium');
      for (const e of ctx.targets) {
        if (!groundOnly(e) || !notBoss(e)) continue;
        e.floatT = Math.min(e.floatT || 0, 0.4);
        e.riseMul = 2.5; e.fallMul = 2;
        e.fallDmg = ctx.damage * H.fallRatio * hp * 2;
      }
    },
  },
  {
    id: 'heavylove', mods: ['lead', 'charm'], name: '沉重的愛', color: '#c98ab8',
    desc: '被魅惑的敵人攻擊力再 ×2',
    after(ctx) { charmFx(ctx.targets, { dmgMul: 2 * ctx.power }); },
  },
  {
    id: 'sluggish', mods: ['lead', 'time'], name: '遲緩重擊', color: '#c8b070',
    desc: '對減速中（冰凍、重力、時間）的敵人傷害 +50%',
    before(ctx) {
      const e = ctx.first;
      if (e && !e.dead && isSlowed(e)) Game.damageEnemy(ctx.state, e, ctx.damage * 0.5, 0, '#ffd36b');
    },
  },
  // ---- 爆炸 ----
  {
    id: 'acidbomb', mods: ['explode', 'acid'], name: '酸液炸彈', color: '#b5e84a',
    desc: '爆炸範圍內的敵人全部疊 2 層酸',
    after(ctx) {
      const A = Game.ARROW_MODS.acid, p = Game.modPower(ctx.state, 'acid');
      for (const e of ctx.targets) for (let i = 0; i < 2; i++) Game.applyAcid(e, A.duration, A.vuln * p, A.maxStacks, ctx.damage * A.dpsRatio);
    },
  },
  {
    id: 'rift', mods: ['explode', 'teleport'], name: '空間撕裂', color: '#7fe0d8',
    desc: '爆炸範圍內的敵人全部被隨機傳送',
    after(ctx) {
      const T = Game.ARROW_MODS.teleport, p = Game.modPower(ctx.state, 'teleport');
      for (const e of ctx.targets) Game.teleportEnemy(ctx.state, e, ctx.damage * T.fallRatio * p, Math.min(0.9, T.airChance * p));
    },
  },
  {
    id: 'blastwave', mods: ['explode', 'helium'], name: '衝擊波', color: '#ffd08a',
    desc: '把範圍內的敵人炸飛到空中，落地受傷',
    after(ctx) {
      const H = Game.ARROW_MODS.helium, hp = Game.modPower(ctx.state, 'helium');
      for (const e of ctx.targets) {
        Game.applyFloat(e, 1, ctx.damage * H.fallRatio * hp);
        if (groundOnly(e) && notBoss(e)) { e.riseMul = 3; e.fallMul = 1.5; }
      }
    },
  },
  {
    id: 'frenzy', mods: ['explode', 'charm'], name: '狂亂', color: '#ff9ab8',
    desc: '爆炸範圍內的敵人全部被魅惑 1 秒',
    after(ctx) { for (const e of ctx.targets) Game.applyCharm(e, 1 * ctx.power); if (ctx.targets.length) Game.sfx('charm'); },
  },
  // ---- 酸 ----
  {
    id: 'acidswamp', mods: ['acid', 'gravity'], name: '酸沼', color: '#8fcf3a',
    desc: '地上形成酸池 4 秒，經過的敵人變重減速並疊酸',
    after(ctx) {
      Game.addZone(ctx.state, { kind: 'pool', x: ctx.x, y: ctx.state.groundY, r: 65 * Math.sqrt(ctx.power), time: 4, ground: true, color: '#8fcf3a',
        every: 0.5, dps: ctx.damage * 0.2,
        onTick(st, z, inside) { for (const e of inside) { Game.applyHeavy(e, 0.7, 0.6, 0); if (Math.random() < 0.5) Game.applyAcid(e, 4, 0.15, 3, z.dps); } } });
    },
  },
  {
    id: 'dissolve', mods: ['acid', 'teleport'], name: '溶解', color: '#6fe0a0',
    desc: '被傳送的敵人護盾直接歸零',
    after(ctx) { for (const e of ctx.targets) if (e.shield > 0) { e.shield = 0; e.shieldWait = Game.SHIELD_DELAY * 2; } },
  },
  {
    id: 'acidrain', mods: ['acid', 'helium'], name: '酸雨', color: '#a8e86a',
    desc: '浮空的敵人身上滴下酸雨，下面的敵人疊酸',
    after(ctx) {
      for (const e of ctx.targets) {
        e.rainT = Math.max(e.rainT || 0, (e.floatT || 0) + 1);
        e.rainDps = ctx.damage * 0.2;
      }
    },
  },
  {
    id: 'corrosivekiss', mods: ['acid', 'charm'], name: '腐蝕之吻', color: '#c8e87a',
    desc: '被魅惑的敵人攻擊會讓目標疊酸',
    after(ctx) { charmFx(ctx.targets, { acid: ctx.damage * 0.2 }); },
  },
  {
    id: 'fastcorrode', mods: ['acid', 'time'], name: '加速腐蝕', color: '#d8e05a',
    desc: '腐蝕傷害的速度 ×3',
    after(ctx) {
      const A = Game.ARROW_MODS.acid;
      for (const e of ctx.targets) if (e.acid) e.acid.dps = Math.max(e.acid.dps, ctx.damage * A.dpsRatio * 3 * ctx.power);
    },
  },
  // ---- 雷電 ----
  {
    id: 'magstorm', mods: ['lightning', 'gravity'], name: '磁暴', color: '#a88cff',
    desc: '被電到的敵人互相吸在一起，擠成一團',
    after(ctx) {
      const list = ctx.targets.filter(notBoss);
      if (list.length < 2) return;
      const cx = list.reduce((s2, e) => s2 + e.x, 0) / list.length;
      pullTo(list, cx, 0.25);
      ctx.state.effects.push({ kind: 'implode', x: cx, y: ctx.state.groundY - 30, r: 120, life: 0.3, max: 0.3, color: this.color });
    },
  },
  {
    id: 'blinkchain', mods: ['lightning', 'teleport'], name: '閃現連鎖', color: '#6fd8e8',
    desc: '雷電沒有距離限制，可以跳向全畫面的敵人',
    rangeMul: 8,
  },
  {
    id: 'telepathy', mods: ['lightning', 'charm'], name: '心電感應', color: '#d08cff',
    desc: '魅惑會沿著雷電傳給每個被電到的敵人',
    after(ctx) {
      const C = Game.ARROW_MODS.charm, p = Game.modPower(ctx.state, 'charm');
      for (const e of ctx.targets) Game.applyCharm(e, C.duration * p * 0.7);
    },
  },
  {
    id: 'echo', mods: ['lightning', 'time'], name: '迴響', color: '#e0c880',
    desc: '1 秒後雷電沿著同一條路線再打一次',
    after(ctx) {
      if (ctx.targets.length && ctx.state.echoes.length < 20) {
        ctx.state.echoes.push({ time: 1, targets: ctx.targets.slice(), dmg: ctx.damage * Game.ARROW_MODS.lightning.dmgRatio * ctx.power });
      }
    },
  },
  // ---- 重力 ----
  {
    id: 'skyfall', mods: ['gravity', 'teleport'], name: '天降', color: '#8fa0ff',
    desc: '把敵人傳送到其他敵人頭上摔下來，砸傷下面的敵人',
    after(ctx) {
      const st = ctx.state;
      for (const e of ctx.targets) {
        if (!groundOnly(e) || !notBoss(e)) continue;
        const others = st.enemies.filter(o => o !== e && !o.dead && groundOnly(o) && Math.abs(o.x - st.castle.x) > 90);
        if (!others.length) continue;
        const o = others[Math.floor(Math.random() * others.length)];
        e.x = o.x; e.lift = 220; e.liftV = 0; e.floatT = 0;
        e.fallDmg = ctx.damage * 1.5 * ctx.power;
        e.slamDmg = ctx.damage * 1.2 * ctx.power; e.slamColor = this.color;
      }
    },
  },
  {
    id: 'attraction', mods: ['gravity', 'charm'], name: '萬有引力', color: '#c88cff',
    desc: '被魅惑的敵人把周圍的敵人吸過來一起打',
    after(ctx) {
      for (const e of ctx.targets) {
        if (!(e.charmT > 0)) continue;
        pullTo(enemiesNear(ctx.state, e.x, e.y - e.h / 2, 180, e), e.x, 0.4);
      }
    },
  },
  {
    id: 'stasis', mods: ['gravity', 'time'], name: '時空凝滯', color: '#d0b0ff',
    desc: '敵人幾乎停住（速度 ×0.2）2 秒',
    after(ctx) { for (const e of ctx.targets) Game.applyTimeSlow(e, 2 * ctx.power, 0.2); },
  },
  // ---- 傳送、氦氣、魅惑、時間 ----
  {
    id: 'skyport', mods: ['teleport', 'helium'], name: '高空傳送', color: '#8fe0ff',
    desc: '一定傳送到最高的空中，摔落傷害 ×2',
    tp: { high: true, fallMul: 2 },
  },
  {
    id: 'infiltrator', mods: ['teleport', 'charm'], name: '臥底', color: '#ff9ae0',
    desc: '被魅惑的敵人直接傳送到敵群中間去搗亂',
    after(ctx) {
      const st = ctx.state;
      for (const e of ctx.targets) {
        if (!(e.charmT > 0) || !notBoss(e)) continue;
        const side = e.x < st.castle.x ? -1 : 1;
        const xs = st.enemies.filter(o => o !== e && !o.dead && (o.x < st.castle.x ? -1 : 1) === side).map(o => o.x).sort((a, b) => a - b);
        if (xs.length) e.x = xs[Math.floor(xs.length / 2)];
      }
    },
  },
  {
    id: 'rewind', mods: ['teleport', 'time'], name: '時光倒流', color: '#e8d08a',
    desc: '把敵人送回它出現的畫面邊緣，要重走一遍',
    tp: { edge: true },
  },
  {
    id: 'lovebubble', mods: ['helium', 'charm'], name: '愛心氣球', color: '#ffa8e0',
    desc: '浮空的敵人吸引附近的敵人聚過來',
    after(ctx) {
      for (const e of ctx.targets) e.lureT = Math.max(e.lureT || 0, (e.floatT || 0) + 0.5);
    },
  },
  {
    id: 'slowmo', mods: ['helium', 'time'], name: '慢動作', color: '#d8e0a0',
    desc: '浮空時間 ×2，期間完全不能移動',
    after(ctx) {
      for (const e of ctx.targets) {
        if (!notBoss(e)) continue;
        e.floatT = (e.floatT || 0) * 2;
        if (Game.ENEMY_TYPES[e.type].fly) Game.applyFreeze(e, e.floatT);
      }
    },
  },
  {
    id: 'eternallove', mods: ['charm', 'time'], name: '永恆之愛', color: '#ffb0d0',
    desc: '魅惑時間 ×2，Boss 也能被魅惑 2 秒',
    after(ctx) {
      const C = Game.ARROW_MODS.charm, p = Game.modPower(ctx.state, 'charm');
      for (const e of ctx.targets) {
        const t = Game.ENEMY_TYPES[e.type];
        if (t.reward) continue;
        e.charmT = Math.max(e.charmT || 0, t.boss ? 2 : C.duration * p * 2);
      }
    },
  },
);

// 雷電組合的參數（電漿、超導、閃現連鎖）由雷電的 onHit 讀 ctx.combo.chainBonus／rangeMul／slowBonus

// ---------- 隕石：墜地時的火焰爆炸 ----------
Game.meteorBlast = function (state, e) {
  const r = 80;
  for (const o of enemiesNear(state, e.x, state.groundY - 20, r, null)) {
    Game.damageEnemy(state, o, e.meteorDmg, o.x < e.x ? -1 : 1, '#ff9a5c');
    Game.applyBurn(o, 3, e.meteorDmg * 0.3);
  }
  state.effects.push({ kind: 'ring', x: e.x, y: state.groundY - 10, r, life: 0.4, max: 0.4, color: '#ff6a3c' });
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI, sp = 120 + Math.random() * 200;
    Game.spawnParticle(state, e.x, state.groundY - 6, Math.cos(a) * sp, -Math.sin(a) * sp, 0.5, i % 2 ? '#ff6a3c' : '#ffd36b', 4);
  }
  state.quake = Math.max(state.quake || 0, 0.15);
  Game.sfx('explode');
};

// ---------- 敵人身上的光環：酸雨、愛心氣球 ----------
Game.updateAuras = function (state, dt) {
  for (const e of state.enemies) {
    if (e.dead) continue;
    if (e.rainT > 0) {
      e.rainT -= dt;
      if (Math.random() < dt * 10) Game.spawnParticle(state, e.x + (Math.random() - 0.5) * e.w, e.y, 0, 260, 0.5, '#9be84a', 2);
      e.rainTick = (e.rainTick || 0) - dt;
      if (e.rainTick <= 0) {
        e.rainTick = 0.5;
        for (const o of enemiesNear(state, e.x, state.groundY - 20, 60, e)) if (o.y > e.y) Game.applyAcid(o, 4, 0.15, 3, e.rainDps);
      }
    }
    if (e.lureT > 0) {
      e.lureT -= dt;
      if (Math.random() < dt * 4) Game.spawnParticle(state, e.x, e.y - e.h, (Math.random() - 0.5) * 30, -40, 0.6, '#ff7ad9', 3, true);
      for (const o of enemiesNear(state, e.x, state.groundY - 20, 220, e)) {
        if (!notBoss(o) || o.charmT > 0) continue;
        o.x += Math.sign(e.x - o.x) * Math.min(60 * dt, Math.abs(e.x - o.x));
      }
    }
  }
};

// ---------- 迴響：1 秒後再打一次 ----------
Game.updateEchoes = function (state, dt) {
  for (const ec of state.echoes) {
    ec.time -= dt;
    if (ec.time > 0) continue;
    const alive = ec.targets.filter(e => !e.dead);
    if (alive.length) {
      state.effects.push({ kind: 'bolt', pts: alive.map(e => [e.x, e.y - e.h / 2]).concat(alive.length === 1 ? [[alive[0].x, alive[0].y - alive[0].h - 30]] : []), life: 0.25, max: 0.25, color: '#e0c880' });
      for (const e of alive) Game.damageEnemy(state, e, ec.dmg, 0, '#ffe8a0');
      Game.sfx('zap');
    }
  }
  Game.compact(state.echoes, ec => ec.time <= 0);
};
