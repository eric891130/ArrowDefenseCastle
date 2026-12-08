// core.js：效能相關的共用工具（里程碑 4）——物件池、就地移除、格狀分區。最先載入。
window.Game = window.Game || {};

// ---------- 就地移除 ----------
// 把 arr 中 isDead(item) 為真的元素移除（不建立新陣列），被移除的元素交給 onRemove（例如還給物件池）
Game.compact = function (arr, isDead, onRemove) {
  let w = 0;
  for (let i = 0; i < arr.length; i++) {
    const it = arr[i];
    if (isDead(it)) { if (onRemove) onRemove(it); }
    else arr[w++] = it;
  }
  arr.length = w;
};

// ---------- 粒子物件池 ----------
Game.MAX_PARTICLES = 1200; // 同屏粒子上限，超過就不再產生
const particlePool = [];

Game.spawnParticle = function (state, x, y, vx, vy, life, color, size, noGravity) {
  if (state.particles.length >= Game.MAX_PARTICLES) return;
  const p = particlePool.pop() || {};
  p.x = x; p.y = y; p.vx = vx; p.vy = vy;
  p.life = life; p.max = life; p.color = color; p.size = size || 3; p.noGravity = !!noGravity;
  state.particles.push(p);
};

Game.updateParticles = function (state, dt) {
  for (const p of state.particles) {
    if (!p.noGravity) p.vy += 500 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.life -= dt;
  }
  Game.compact(state.particles, p => p.life <= 0, p => particlePool.push(p));
};

// ---------- 格狀分區（spatial grid） ----------
// 每個更新步重建一次；碰撞與範圍查詢只檢查附近格子裡的敵人
Game.GRID_CELL = 64;
const gridCells = new Map(); // key → 敵人陣列（陣列重複使用）
const usedKeys = [];

function cellKey(cx, cy) { return (cx + 512) * 4096 + (cy + 512); }

Game.rebuildGrid = function (enemies) {
  for (const k of usedKeys) gridCells.get(k).length = 0;
  usedKeys.length = 0;
  const S = Game.GRID_CELL;
  for (const e of enemies) {
    if (e.dead) continue;
    // 以敵人包圍盒涵蓋的格子登記（大型敵人可能跨多格）
    const x0 = Math.floor((e.x - e.w / 2) / S), x1 = Math.floor((e.x + e.w / 2) / S);
    const y0 = Math.floor((e.y - e.h) / S), y1 = Math.floor(e.y / S);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const k = cellKey(cx, cy);
        let arr = gridCells.get(k);
        if (!arr) { arr = []; gridCells.set(k, arr); }
        if (arr.length === 0) usedKeys.push(k);
        arr.push(e);
      }
    }
  }
};

// 查詢圓形範圍附近的敵人，結果寫入 out（會先清空）。同一隻只會出現一次。
let queryStamp = 0;
Game.queryEnemies = function (x, y, r, out) {
  out.length = 0;
  queryStamp++;
  const S = Game.GRID_CELL;
  const x0 = Math.floor((x - r) / S), x1 = Math.floor((x + r) / S);
  const y0 = Math.floor((y - r) / S), y1 = Math.floor((y + r) / S);
  for (let cx = x0; cx <= x1; cx++) {
    for (let cy = y0; cy <= y1; cy++) {
      const arr = gridCells.get(cellKey(cx, cy));
      if (!arr) continue;
      for (const e of arr) {
        if (e.dead || e._q === queryStamp) continue;
        e._q = queryStamp;
        out.push(e);
      }
    }
  }
  return out;
};
