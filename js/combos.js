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
    } else if (z.kind === 'flames') {
      // 火海：地面一排跳動的火舌
      ctx.globalAlpha = 0.25 * fade;
      ctx.fillStyle = '#ff5a1f';
      ctx.fillRect(z.x - z.r, z.y - 4, z.r * 2, 6);
      const n = Math.max(4, Math.round(z.r / 9));
      for (let i = 0; i < n; i++) {
        const fx = z.x - z.r + (i + 0.5) * (z.r * 2 / n);
        const h = 10 + 10 * (0.5 + 0.5 * Math.sin(now * 12 + i * 1.7 + z.seed));
        ctx.globalAlpha = 0.75 * fade;
        ctx.fillStyle = i % 2 ? '#ff7a2e' : '#ffc14d';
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
};
