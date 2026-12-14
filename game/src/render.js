// Canvas painter for Banner of the Ashen Vale: dusk battlefield, terrain,
// class silhouettes drawn in code, range overlays, turn-order bar, selected
// unit card, damage forecast, banners and end screens. Pure drawing — it
// reads the battle + UI state the shell hands it and mutates nothing.
import { CLASSES } from './data.js';
import { key } from './engine.js';

export const VIEW = { w: 1280, h: 720, boardX: 28, boardY: 104, tile: 62, panelX: 792 };
export const tileCenter = (x, y) => ({
  px: VIEW.boardX + x * VIEW.tile + VIEW.tile / 2,
  py: VIEW.boardY + y * VIEW.tile + VIEW.tile / 2,
});
export function tileAt(px, py) {
  const x = Math.floor((px - VIEW.boardX) / VIEW.tile);
  const y = Math.floor((py - VIEW.boardY) / VIEW.tile);
  return { x, y };
}

const INK = '#f5ead9';
const GOLD = '#fbbf24';
const TEAL = '#2dd4bf';
const CRIMSON = '#fb4d6d';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function pill(ctx, x, y, w, h, fill, stroke) {
  roundRect(ctx, x, y, w, h, Math.min(12, h / 2));
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
}
function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function sans(ctx, str, x, y, size, color = INK, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, 'Segoe UI', sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
// Deterministic per-tile jitter so terrain detail never flickers.
const jitter = (x, y, n) => {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return (h % 1000) / 1000;
};

function drawBackground(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#1b1030'); g.addColorStop(0.45, '#33193a'); g.addColorStop(1, '#160d24');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Ember motes drifting up.
  for (let i = 0; i < 42; i++) {
    const x = (jitter(i, 7, 1) * VIEW.w + time * (6 + jitter(i, 7, 2) * 10)) % VIEW.w;
    const y = VIEW.h - ((jitter(i, 7, 3) * VIEW.h + time * (14 + jitter(i, 7, 4) * 22)) % VIEW.h);
    ctx.fillStyle = `rgba(251,146,60,${0.25 + jitter(i, 7, 5) * 0.5})`;
    ctx.beginPath(); ctx.arc(x, y, 1 + jitter(i, 7, 6) * 2, 0, Math.PI * 2); ctx.fill();
  }
  // Distant crags behind the board.
  ctx.fillStyle = 'rgba(46,26,64,0.85)';
  ctx.beginPath(); ctx.moveTo(0, 104);
  for (let x = 0; x <= VIEW.w; x += 80) ctx.lineTo(x + 40, 34 + jitter(x, 3, 1) * 44);
  ctx.lineTo(VIEW.w, 104); ctx.closePath(); ctx.fill();
}

const TILE_FILL = {
  '.': ['#4a5d3a', '#435636'], '=': ['#8a7350', '#7d6847'], 'F': ['#33513a', '#2d4a34'],
  'H': ['#7a6242', '#6f583c'], 'R': ['#5d5a6e', '#544f63'], 'B': ['#8a6a48', '#7d6040'],
  '~': ['#24506e', '#1f4763'], 'M': ['#4c4658', '#443f50'], '#': ['#5d5a6e', '#544f63'],
};

function drawTerrain(ctx, battle, time) {
  const { boardX, boardY, tile } = VIEW;
  // Board frame + drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, boardX - 8, boardY - 4, battle.w * tile + 16, battle.h * tile + 16, 14); ctx.fill();
  for (let y = 0; y < battle.h; y++) for (let x = 0; x < battle.w; x++) {
    const ch = battle.terrainChar(x, y);
    const px = boardX + x * tile, py = boardY + y * tile;
    ctx.fillStyle = TILE_FILL[ch][(x + y) % 2];
    ctx.fillRect(px, py, tile, tile);
    // Dusk light from the west, shade to the east.
    const lg = ctx.createLinearGradient(px, py, px + tile, py + tile);
    lg.addColorStop(0, 'rgba(251,191,36,0.10)'); lg.addColorStop(1, 'rgba(10,6,24,0.20)');
    ctx.fillStyle = lg; ctx.fillRect(px, py, tile, tile);
    const cx = px + tile / 2, cy = py + tile / 2;
    if (ch === '.' || ch === '=') {
      ctx.strokeStyle = ch === '.' ? 'rgba(190,220,150,0.35)' : 'rgba(60,44,26,0.4)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        const gx = px + 8 + jitter(x, y, i) * (tile - 16);
        const gy = py + 10 + jitter(x, y, i + 9) * (tile - 18);
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 2, gy - 6); ctx.stroke();
      }
    } else if (ch === 'F') {
      for (const [ox, oy, s] of [[-14, 8, 1], [12, 12, 0.85], [0, -6, 1.15]]) {
        ctx.fillStyle = '#4a3421'; ctx.fillRect(cx + ox - 2.5, cy + oy + 8 * s, 5, 9);
        for (let tier = 0; tier < 3; tier++) {
          const wdt = (24 - tier * 6) * s, ty = cy + oy + 12 * s - tier * 11 * s;
          ctx.fillStyle = ['#1e4028', '#265233', '#2f633e'][tier];
          ctx.beginPath();
          ctx.moveTo(cx + ox - wdt / 2, ty); ctx.lineTo(cx + ox + wdt / 2, ty);
          ctx.lineTo(cx + ox, ty - 16 * s); ctx.closePath(); ctx.fill();
        }
      }
    } else if (ch === 'H') {
      ctx.strokeStyle = 'rgba(46,32,18,0.55)'; ctx.lineWidth = 2;
      for (const r of [22, 15, 8]) {
        ctx.beginPath(); ctx.ellipse(cx, cy + 8, r, r * 0.5, 0, Math.PI, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#a8895c';
      ctx.beginPath(); ctx.moveTo(cx - 16, cy + 14); ctx.lineTo(cx, cy - 16);
      ctx.lineTo(cx + 16, cy + 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(251,191,36,0.5)';
      ctx.beginPath(); ctx.moveTo(cx - 6, cy - 4); ctx.lineTo(cx, cy - 16);
      ctx.lineTo(cx + 6, cy - 4); ctx.closePath(); ctx.fill();
    } else if (ch === '~') {
      ctx.strokeStyle = 'rgba(165,220,252,0.55)'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const wy = py + 14 + i * 17;
        const off = Math.sin(time * 2 + x * 1.3 + y + i * 2) * 4;
        ctx.beginPath();
        ctx.moveTo(px + 6 + off, wy);
        ctx.quadraticCurveTo(px + tile / 2 + off, wy - 5, px + tile - 6 + off, wy);
        ctx.stroke();
      }
    } else if (ch === 'B') {
      ctx.fillStyle = '#9a7850'; ctx.fillRect(px + 2, py + 8, tile - 4, tile - 16);
      ctx.strokeStyle = 'rgba(58,38,20,0.7)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(px + 4, py + 14 + i * 12); ctx.lineTo(px + tile - 4, py + 14 + i * 12); ctx.stroke();
      }
      ctx.fillStyle = '#6e5233';
      ctx.fillRect(px + 2, py + 4, tile - 4, 6); ctx.fillRect(px + 2, py + tile - 10, tile - 4, 6);
    } else if (ch === 'R' || ch === '#') {
      ctx.fillStyle = '#8d89a3';
      const heights = ch === '#' ? [34, 40, 30] : [30, 18, 24];
      heights.forEach((hh, i) => {
        const bx = px + 8 + i * 18;
        ctx.fillRect(bx, py + tile - 8 - hh, 11, hh);
        ctx.fillStyle = '#a5a1ba'; ctx.fillRect(bx - 2, py + tile - 12 - hh, 15, 6);
        ctx.fillStyle = '#8d89a3';
      });
      ctx.fillStyle = 'rgba(20,16,34,0.5)';
      ctx.fillRect(px + 6, py + tile - 10, tile - 12, 5);
    } else if (ch === 'M') {
      ctx.fillStyle = '#6b6478';
      ctx.beginPath(); ctx.moveTo(px + 4, py + tile - 6); ctx.lineTo(cx - 4, py + 8);
      ctx.lineTo(px + tile - 6, py + tile - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#847c96';
      ctx.beginPath(); ctx.moveTo(cx - 4, py + 8); ctx.lineTo(px + tile - 6, py + tile - 6);
      ctx.lineTo(cx + 6, py + tile - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8e4f2';
      ctx.beginPath(); ctx.moveTo(cx - 11, py + 22); ctx.lineTo(cx - 4, py + 8);
      ctx.lineTo(cx + 3, py + 22); ctx.lineTo(cx - 4, py + 18); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(12,8,26,0.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
  }
  ctx.strokeStyle = 'rgba(251,191,36,0.55)'; ctx.lineWidth = 2.5;
  roundRect(ctx, boardX - 3, boardY - 3, battle.w * tile + 6, battle.h * tile + 6, 10); ctx.stroke();
}

function drawOverlays(ctx, battle, ui, time) {
  const { boardX, boardY, tile } = VIEW;
  const pulse = 0.5 + 0.5 * Math.sin(time * 5);
  if (ui.threatTiles) {
    for (const k of ui.threatTiles) {
      const [x, y] = k.split(',').map(Number);
      if (ui.moveTiles?.has(k)) continue;
      ctx.fillStyle = 'rgba(244,63,94,0.34)';
      ctx.fillRect(boardX + x * tile + 2, boardY + y * tile + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(251,113,133,0.85)'; ctx.lineWidth = 2;
      ctx.strokeRect(boardX + x * tile + 3, boardY + y * tile + 3, tile - 6, tile - 6);
    }
  }
  if (ui.moveTiles) {
    for (const k of ui.moveTiles) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = `rgba(56,189,248,${0.34 + pulse * 0.12})`;
      ctx.fillRect(boardX + x * tile + 2, boardY + y * tile + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(125,211,252,0.9)'; ctx.lineWidth = 2;
      ctx.strokeRect(boardX + x * tile + 3, boardY + y * tile + 3, tile - 6, tile - 6);
    }
  }
  if (ui.targetTiles) {
    for (const t of ui.targetTiles) {
      const px = boardX + t.x * tile, py = boardY + t.y * tile;
      ctx.strokeStyle = t.kind === 'heal' ? '#4ade80' : `rgba(251,191,36,${0.65 + pulse * 0.35})`;
      ctx.lineWidth = 3.5;
      const c = 13;
      for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(px + sx * tile + dx * 3, py + sy * tile + dy * (3 + c));
        ctx.lineTo(px + sx * tile + dx * 3, py + sy * tile + dy * 3);
        ctx.lineTo(px + sx * tile + dx * (3 + c), py + sy * tile + dy * 3);
        ctx.stroke();
      }
    }
  }
  if (ui.path && ui.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3.5;
    ctx.setLineDash([2, 7]); ctx.lineCap = 'round';
    ctx.beginPath();
    ui.path.forEach(([x, y], i) => {
      const { px, py } = tileCenter(x, y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.setLineDash([]);
    const [lx, ly] = ui.path[ui.path.length - 1];
    const end = tileCenter(lx, ly);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(end.px, end.py, 5, 0, Math.PI * 2); ctx.fill();
  }
  if (ui.cursor) {
    const px = boardX + ui.cursor.x * tile, py = boardY + ui.cursor.y * tile;
    ctx.strokeStyle = `rgba(255,255,255,${0.75 + pulse * 0.25})`; ctx.lineWidth = 3;
    ctx.strokeRect(px + 1.5, py + 1.5, tile - 3, tile - 3);
  }
}

// --- unit silhouettes ------------------------------------------------------
// Each class reads at a glance: plume+shield knight, hood+bow archer, tall
// hat+orb mage, halo cleric, horse lancer; horned brute, dagger skirmisher,
// antler hexer, spitter, crowned boss, winged-helm warden.
const SIDE_COLORS = {
  player: { main: '#0f766e', light: '#2dd4bf', trim: GOLD, skin: '#f2c79b' },
  enemy: { main: '#7f1d2d', light: '#fb4d6d', trim: '#fda4af', skin: '#c9a189' },
};

export function drawUnitFigure(ctx, unit, px, py, scale = 1, opts = {}) {
  const c = SIDE_COLORS[unit.side];
  const s = scale;
  const bob = opts.bob || 0;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.scale(s, s);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  // Ground shadow + side ring.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 24, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? TEAL : CRIMSON;
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(0, 24, 19, 6.5, 0, 0, Math.PI * 2); ctx.stroke();
  const body = (w, h, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w / 2, 23); ctx.lineTo(-w / 2 + 3, 23 - h);
    ctx.quadraticCurveTo(0, 18 - h, w / 2 - 3, 23 - h);
    ctx.lineTo(w / 2, 23); ctx.closePath(); ctx.fill();
  };
  const head = (r = 7.5, skin = c.skin) => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, -17, r, 0, Math.PI * 2); ctx.fill();
  };
  const eyes = (color = '#1c1428') => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(-2.8, -17, 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(2.8, -17, 1.3, 0, Math.PI * 2); ctx.fill();
  };
  switch (unit.cls) {
    case 'knight': case 'warden': {
      body(30, 34, c.main); head(8, '#d7dde8');
      ctx.fillStyle = '#aeb9cc'; ctx.fillRect(-8, -26, 16, 7); // helm band
      ctx.fillStyle = c.trim; // plume / wings
      if (unit.cls === 'knight') {
        ctx.beginPath(); ctx.moveTo(0, -26); ctx.quadraticCurveTo(14, -34, 16, -22);
        ctx.quadraticCurveTo(7, -24, 0, -21); ctx.closePath(); ctx.fill();
      } else {
        for (const dir of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(dir * 7, -24); ctx.lineTo(dir * 20, -33);
          ctx.lineTo(dir * 17, -18); ctx.closePath(); ctx.fill();
        }
      }
      eyes('#0e2a33');
      // Shield with banner sigil.
      ctx.fillStyle = '#c8d2e0';
      ctx.beginPath(); ctx.moveTo(-19, -8); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8);
      ctx.quadraticCurveTo(-12, 17, -19, 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = unit.side === 'player' ? '#0f766e' : '#7f1d2d';
      ctx.beginPath(); ctx.arc(-12.5, 1, 4.5, 0, Math.PI * 2); ctx.fill();
      // Sword.
      ctx.strokeStyle = '#e8eef7'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(13, 4); ctx.lineTo(23, -14); ctx.stroke();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(16, 7); ctx.stroke();
      break;
    }
    case 'archer': case 'spitter': {
      ctx.fillStyle = unit.cls === 'archer' ? '#365314' : '#3f2a14'; // hood behind
      ctx.beginPath(); ctx.arc(0, -16, 11.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-11, -14); ctx.lineTo(11, -14); ctx.lineTo(8, 2);
      ctx.lineTo(-8, 2); ctx.closePath(); ctx.fill();
      body(24, 30, unit.cls === 'archer' ? '#65a30d' : '#92400e');
      ctx.fillStyle = unit.cls === 'archer' ? '#3f6212' : '#451a03';
      ctx.fillRect(-12, 6, 24, 5); // belt
      head(7.5, unit.cls === 'archer' ? '#f2c79b' : '#b08968');
      eyes(unit.cls === 'archer' ? '#1c1428' : '#fda4af');
      if (unit.cls === 'archer') {
        ctx.strokeStyle = '#92600f'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.arc(14, -2, 17, -1.25, 1.25); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
        const bx = 14 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
        ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(6, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
        ctx.strokeStyle = '#e7d8b8'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(24, -2); ctx.stroke();
      } else {
        ctx.fillStyle = '#a3e635'; // acid sac + tube
        ctx.beginPath(); ctx.arc(13, 6, 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#65a30d'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(20, -12, 26, -16); ctx.stroke();
        ctx.fillStyle = '#d9f99d';
        ctx.beginPath(); ctx.arc(27, -17, 3.4, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'mage': case 'hexer': {
      body(26, 36, unit.cls === 'mage' ? '#6d28d9' : '#4a044e'); head();
      ctx.fillStyle = unit.cls === 'mage' ? '#4c1d95' : '#2e1065';
      ctx.beginPath(); ctx.moveTo(-13, -21); ctx.lineTo(13, -21); ctx.lineTo(2, -44);
      ctx.quadraticCurveTo(-4, -32, -6, -21); ctx.closePath(); ctx.fill();
      ctx.fillStyle = GOLD; ctx.fillRect(-13, -23, 26, 4);
      eyes(unit.cls === 'mage' ? '#1c1428' : '#f0abfc');
      // Staff with glowing orb.
      ctx.strokeStyle = '#7c4a21'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(15, 22); ctx.lineTo(19, -22); ctx.stroke();
      const orb = ctx.createRadialGradient(19, -27, 1, 19, -27, 10);
      const glow = unit.cls === 'mage' ? '251,146,60' : '217,70,239';
      orb.addColorStop(0, '#fff7ed'); orb.addColorStop(0.4, `rgba(${glow},0.95)`);
      orb.addColorStop(1, `rgba(${glow},0)`);
      ctx.fillStyle = orb;
      ctx.beginPath(); ctx.arc(19, -27, 10, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'cleric': {
      body(27, 35, '#e7e0cf'); head();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3; // halo
      ctx.beginPath(); ctx.ellipse(0, -29, 9, 3.4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#b45309'; ctx.fillRect(-13, -4, 26, 5); // sash
      eyes();
      ctx.strokeStyle = '#92600f'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(14, 20); ctx.lineTo(18, -16); ctx.stroke();
      ctx.fillStyle = '#fde68a'; // mace head / sun
      ctx.beginPath(); ctx.arc(18, -20, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(18 + Math.cos(a) * 7, -20 + Math.sin(a) * 7);
        ctx.lineTo(18 + Math.cos(a) * 10, -20 + Math.sin(a) * 10);
        ctx.stroke();
      }
      break;
    }
    case 'cavalry': {
      // Horse.
      ctx.fillStyle = '#7c4a2d';
      ctx.beginPath(); ctx.ellipse(0, 12, 21, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(14, 8); ctx.lineTo(26, -6); ctx.lineTo(31, -2);
      ctx.lineTo(21, 12); ctx.closePath(); ctx.fill(); // neck+head
      ctx.fillStyle = '#3f2a14';
      ctx.beginPath(); ctx.moveTo(15, 6); ctx.lineTo(24, -8); ctx.lineTo(19, 8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6b3f24'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
      for (const lx of [-14, -6, 10, 17]) {
        ctx.beginPath(); ctx.moveTo(lx, 18); ctx.lineTo(lx + (lx < 0 ? -3 : 3), 27); ctx.stroke();
      }
      ctx.strokeStyle = '#3f2a14'; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(-20, 8); ctx.quadraticCurveTo(-27, 16, -24, 25); ctx.stroke();
      ctx.fillStyle = '#0f766e'; ctx.fillRect(-11, 2, 20, 9); // saddle cloth
      // Rider with lance + pennant.
      ctx.fillStyle = c.main;
      ctx.beginPath(); ctx.moveTo(-8, 4); ctx.lineTo(-5, -14); ctx.lineTo(6, -14);
      ctx.lineTo(8, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.skin;
      ctx.beginPath(); ctx.arc(0, -19, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#aeb9cc'; ctx.fillRect(-7, -27, 14, 6);
      ctx.strokeStyle = '#e7d8b8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16, 10); ctx.lineTo(27, -22); ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.moveTo(20, -17); ctx.lineTo(31, -13); ctx.lineTo(22, -10); ctx.closePath(); ctx.fill();
      break;
    }
    case 'brute': case 'boss': {
      const big = unit.cls === 'boss' ? 1.22 : 1.08;
      ctx.scale(big, big);
      body(34, 36, unit.cls === 'boss' ? '#3b0a1e' : '#57251f'); head(8.5, '#b08968');
      ctx.fillStyle = '#e7d8b8'; // horns / crown spikes
      for (const dir of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(dir * 6, -23); ctx.lineTo(dir * 17, -33);
        ctx.lineTo(dir * 13, -18); ctx.closePath(); ctx.fill();
      }
      if (unit.cls === 'boss') {
        ctx.fillStyle = GOLD;
        for (const ox of [-6, 0, 6]) {
          ctx.beginPath(); ctx.moveTo(ox - 3, -24); ctx.lineTo(ox, -35);
          ctx.lineTo(ox + 3, -24); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = '#fb4d6d'; // ember core in the chest
        ctx.beginPath(); ctx.arc(0, -2, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fecdd3';
        ctx.beginPath(); ctx.arc(0, -2, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      eyes('#fda4af');
      // Greataxe.
      ctx.strokeStyle = '#7c4a21'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(15, 18); ctx.lineTo(24, -18); ctx.stroke();
      ctx.fillStyle = '#c8d2e0';
      ctx.beginPath(); ctx.moveTo(24, -20); ctx.quadraticCurveTo(38, -14, 34, 0);
      ctx.quadraticCurveTo(28, -6, 23, -6); ctx.closePath(); ctx.fill();
      break;
    }
    case 'skirm': {
      body(23, 31, '#713f12'); head();
      ctx.fillStyle = '#451a03';
      ctx.beginPath(); ctx.arc(0, -18, 9.5, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = CRIMSON; ctx.fillRect(-9, -20, 18, 4); // headband
      eyes();
      ctx.strokeStyle = '#e8eef7'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(11, 2); ctx.lineTo(22, -8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-11, 4); ctx.lineTo(-20, -4); ctx.stroke();
      break;
    }
    default: body(26, 33, c.main); head(); eyes();
  }
  if (opts.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, opts.flash);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(0, -4, 17, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawUnits(ctx, battle, ui, anim, time) {
  const sorted = [...battle.units].sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    const pos = anim.positions.get(unit.id);
    const alpha = pos?.alpha ?? (unit.alive ? 1 : 0);
    if (alpha <= 0) continue;
    const { px, py } = pos
      ? { px: VIEW.boardX + pos.x * VIEW.tile + VIEW.tile / 2,
          py: VIEW.boardY + pos.y * VIEW.tile + VIEW.tile / 2 }
      : tileCenter(unit.x, unit.y);
    const active = battle.active()?.id === unit.id && !battle.over;
    if (active) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 5);
      ctx.strokeStyle = `rgba(251,191,36,${0.7 + pulse * 0.3})`; ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(px, py + 24, 24 + pulse * 3, 8.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = GOLD; // bouncing marker
      const my = py - 52 - pulse * 5;
      ctx.beginPath(); ctx.moveTo(px - 8, my); ctx.lineTo(px + 8, my);
      ctx.lineTo(px, my + 11); ctx.closePath(); ctx.fill();
    }
    const bob = unit.alive ? Math.sin(time * 2.4 + unit.id * 1.7) * 1.6 : 0;
    drawUnitFigure(ctx, unit, px, py - 4, unit.cls === 'boss' ? 1.12 : 1,
      { bob, alpha, flash: pos?.flash || 0 });
    if (!unit.alive) continue;
    // HP bar with numeric HP.
    const w = 46, hx = px - w / 2, hy = py + 29;
    ctx.fillStyle = 'rgba(10,6,20,0.82)';
    roundRect(ctx, hx - 2, hy - 2, w + 4, 13, 5); ctx.fill();
    const frac = unit.hp / unit.maxHp;
    ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.28 ? '#fbbf24' : '#f87171';
    roundRect(ctx, hx, hy, Math.max(3, w * frac), 5, 2.5); ctx.fill();
    sans(ctx, `${unit.hp}`, px, hy + 10.5, 10.5, '#fff', 'center', 800);
    if (unit.level > 1) sans(ctx, `Lv${unit.level}`, px + 30, hy + 4, 10, GOLD, 'left', 800);
    if (unit.cls === 'boss' || unit.cls === 'warden') {
      pill(ctx, px - 34, py - 68, 68, 17, 'rgba(59,10,30,0.88)', CRIMSON);
      sans(ctx, unit.name.toUpperCase(), px, py - 59, 11, '#fecdd3', 'center', 800);
    }
  }
  // Projectiles + floating combat text.
  for (const p of anim.projectiles) {
    const t = Math.min(1, p.t);
    const x = p.x0 + (p.x1 - p.x0) * t;
    const y = p.y0 + (p.y1 - p.y0) * t - Math.sin(t * Math.PI) * 42;
    ctx.strokeStyle = p.color; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - (p.x1 - p.x0) * 0.06, y + 5); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, p.r || 4, 0, Math.PI * 2); ctx.fill();
  }
  for (const f of anim.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / f.life);
    text(ctx, f.text, f.x, f.y - f.t * 44, f.size || 24, f.color, 'center', 900);
    ctx.globalAlpha = 1;
  }
}

// --- HUD -------------------------------------------------------------------
function drawTopBar(ctx, battle, ui) {
  // Objective banner.
  pill(ctx, 28, 10, 560, 36, 'rgba(24,14,40,0.92)', 'rgba(251,191,36,0.7)');
  text(ctx, '⚑', 50, 29, 20, GOLD, 'center');
  text(ctx, `${battle.map.objective} — Turn ${battle.round}`, 72, 29, 21, INK);
  sans(ctx, battle.map.name, 572, 29, 14, '#cbb8e8', 'right', 600);
  // Force tally.
  pill(ctx, 602, 10, 170, 36, 'rgba(24,14,40,0.92)', 'rgba(45,212,191,0.6)');
  sans(ctx, `Banner ${battle.living('player').length}  ·  Host ${battle.living('enemy').length}`,
    687, 29, 15, INK, 'center', 700);
  pill(ctx, VIEW.panelX, 10, 460, 36, 'rgba(24,14,40,0.92)', 'rgba(251,191,36,0.45)');
  text(ctx, 'Banner of the Ashen Vale', VIEW.panelX + 230, 29, 20, GOLD, 'center');
  // Turn-order / initiative bar: who acts next, both sides interleaved.
  sans(ctx, 'TURN ORDER', 28, 62, 12, '#cbb8e8', 'left', 800);
  const order = battle.upcoming(battle.over ? 4 : 11);
  const chipW = 66, gap = 5, y0 = 50;
  let chipX = 114;
  order.forEach((unit, i) => {
    const x = chipX;
    const active = i === 0 && !battle.over;
    const w = active ? chipW + 16 : chipW;
    chipX += w + gap;
    pill(ctx, x, y0, w, 44,
      active ? 'rgba(120,72,10,0.95)' : 'rgba(24,14,40,0.9)',
      active ? GOLD : unit.side === 'player' ? 'rgba(45,212,191,0.75)' : 'rgba(251,77,109,0.75)');
    drawUnitFigure(ctx, unit, x + 15, y0 + 21, 0.4, {});
    sans(ctx, unit.name.split(' ').pop().slice(0, 7), x + 27, y0 + 15, active ? 13 : 11.5,
      active ? '#fff7ed' : INK, 'left', 800);
    const frac = unit.hp / unit.maxHp;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x + 27, y0 + 27, w - 33, 5);
    ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.28 ? '#fbbf24' : '#f87171';
    ctx.fillRect(x + 27, y0 + 27, (w - 33) * frac, 5);
    if (i < order.length - 1) sans(ctx, '›', x + w + 1, y0 + 22, 15, '#8b7bb5', 'center', 800);
  });
  if (ui.auto) {
    pill(ctx, 1090, 52, 162, 30, 'rgba(76,29,149,0.92)', '#a78bfa');
    sans(ctx, 'AUTOPILOT DEMO', 1171, 67, 13, '#ede9fe', 'center', 800);
  }
}

function statRow(ctx, x, y, label, value, color = INK) {
  sans(ctx, label, x, y, 13, '#a99bc9', 'left', 700);
  sans(ctx, value, x + 118, y, 15, color, 'right', 800);
}

function drawPanel(ctx, battle, ui) {
  const x = VIEW.panelX, w = 460;
  pill(ctx, x, 104, w, 558, 'rgba(20,12,36,0.94)', 'rgba(251,191,36,0.4)');
  const unit = ui.panelUnit;
  if (unit) {
    const sideColor = unit.side === 'player' ? TEAL : CRIMSON;
    pill(ctx, x + 14, 118, w - 28, 118, 'rgba(255,255,255,0.05)', sideColor);
    drawUnitFigure(ctx, unit, x + 54, 176, 1.2, {});
    text(ctx, unit.name, x + 122, 140, 25, INK);
    sans(ctx, `${CLASSES[unit.cls].label}${unit.level > 1 ? ` · Level ${unit.level}` : ''} · ${unit.side === 'player' ? 'Your banner' : 'Ashen Host'}`,
      x + 122, 164, 14, sideColor, 'left', 700);
    // HP bar.
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(ctx, x + 122, 180, 290, 13, 6); ctx.fill();
    const frac = unit.hp / unit.maxHp;
    ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.28 ? '#fbbf24' : '#f87171';
    roundRect(ctx, x + 122, 180, Math.max(6, 290 * frac), 13, 6); ctx.fill();
    sans(ctx, `HP ${unit.hp} / ${unit.maxHp}`, x + 267, 187, 13, '#140d24', 'center', 900);
    const ground = battle.terrainAt(unit.x, unit.y);
    sans(ctx, `On ${ground.name}${ground.def ? ` · +${ground.def} DEF` : ''}${ground.evade ? ` · ${ground.evade}% evade` : ''}`,
      x + 122, 212, 13.5, '#cbb8e8', 'left', 600);
    // Stat grid.
    const sx = x + 26, sy = 258;
    statRow(ctx, sx, sy, 'MOV', `${unit.mov} tiles`);
    statRow(ctx, sx, sy + 26, 'RANGE', unit.rng[0] === unit.rng[1] ? `${unit.rng[0]}` : `${unit.rng[0]}–${unit.rng[1]}`);
    statRow(ctx, sx, sy + 52, 'ATK', `${unit.atk}`);
    statRow(ctx, sx + 218, sy, 'DEF', `${unit.def}`);
    statRow(ctx, sx + 218, sy + 26, 'SPEED', `${unit.spd}`);
    statRow(ctx, sx + 218, sy + 52, 'CRIT', `${unit.crit}%`);
    const trait = unit.heal ? `Mends allies for ${unit.heal} HP (range 1–2)`
      : unit.splash ? `Ember splash: ${unit.splash} dmg beside the target`
      : unit.flank ? `Flank: +${unit.flank} dmg with an ally beside the foe`
      : unit.cls === 'archer' ? 'Dead zone: cannot shoot adjacent foes'
      : unit.cls === 'knight' ? 'Anchor of the line — high DEF'
      : unit.cls === 'boss' ? 'Slay Vharok and rout his host'
      : 'Holds the line';
    sans(ctx, trait, x + 26, sy + 84, 14, GOLD, 'left', 700);
  }
  // Action / forecast area.
  const ay = 412;
  ctx.strokeStyle = 'rgba(251,191,36,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x + 16, ay - 14); ctx.lineTo(x + w - 16, ay - 14); ctx.stroke();
  if (ui.forecast && ui.forecastTarget) {
    const a = ui.panelUnit, d = ui.forecastTarget, fc = ui.forecast;
    text(ctx, 'DAMAGE FORECAST', x + 26, ay + 8, 17, GOLD);
    // Attacker vs defender portraits.
    drawUnitFigure(ctx, a, x + 92, ay + 58, 0.95, {});
    sans(ctx, a.name.split(' ').pop(), x + 92, ay + 98, 13, TEAL, 'center', 800);
    text(ctx, '⚔', x + 230, ay + 54, 28, GOLD, 'center');
    drawUnitFigure(ctx, d, x + 368, ay + 58, 0.95, {});
    sans(ctx, d.name.split(' ').pop(), x + 368, ay + 98, 13, CRIMSON, 'center', 800);
    sans(ctx, `${fc.strike.dmg} dmg · ${fc.strike.hit}% hit · ${fc.strike.crit}% crit`,
      x + w / 2, ay + 118, 17, '#fff', 'center', 900);
    sans(ctx, fc.lethal ? '☠ LETHAL — the foe falls'
      : `Foe HP ${d.hp} → ${Math.max(0, d.hp - fc.strike.dmg)}${fc.splash ? ` · +${fc.splash} splash beside target` : ''}`,
      x + w / 2, ay + 140, 14, fc.lethal ? '#f87171' : '#cbb8e8', 'center', 700);
    if (fc.counter && !fc.lethal) {
      sans(ctx, `Counter: ${fc.counter.dmg} dmg · ${fc.counter.hit}% hit`,
        x + 26, ay + 162, 15, '#fda4af', 'left', 800);
      sans(ctx, fc.counterLethal ? '⚠ The counter would slay you' : `Your HP ${a.hp} → ${Math.max(0, a.hp - fc.counter.dmg)}`,
        x + 434, ay + 162, 14, fc.counterLethal ? '#f87171' : '#cbb8e8', 'right', 700);
    } else {
      sans(ctx, fc.lethal ? 'No counter — target falls first' : 'No counterattack (out of their range)',
        x + w / 2, ay + 162, 14.5, '#86efac', 'center', 700);
    }
    pill(ctx, x + 26, ay + 176, 196, 36, 'rgba(153,27,27,0.95)', GOLD);
    sans(ctx, '⚔  ATTACK  [Enter]', x + 124, ay + 195, 16, '#fff7ed', 'center', 900);
    pill(ctx, x + 238, ay + 176, 196, 36, 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.4)');
    sans(ctx, 'Back  [Esc]', x + 336, ay + 195, 15, INK, 'center', 700);
  } else if (ui.phase === 'target') {
    text(ctx, 'Choose a target', x + 26, ay + 8, 19, GOLD);
    sans(ctx, 'Gold brackets mark foes in range. Hover for the', x + 26, ay + 38, 14.5, INK);
    sans(ctx, 'damage forecast, click / Enter to confirm.', x + 26, ay + 60, 14.5, INK);
    pill(ctx, x + 26, ay + 84, 196, 38, 'rgba(15,118,110,0.95)', TEAL);
    sans(ctx, '⛨  WAIT  [E]', x + 124, ay + 104, 16, '#ecfdf5', 'center', 900);
    pill(ctx, x + 238, ay + 84, 196, 38, 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.4)');
    sans(ctx, 'Undo move  [Esc]', x + 336, ay + 104, 15, INK, 'center', 700);
  } else if (ui.phase === 'move') {
    text(ctx, `${ui.panelUnit?.name || ''} to move`, x + 26, ay + 8, 19, GOLD);
    sans(ctx, 'Blue tiles: movement range · Red: attack reach.', x + 26, ay + 38, 14.5, INK);
    sans(ctx, 'Forest/ruins/hills soak damage; hills hit harder.', x + 26, ay + 60, 14.5, INK);
    pill(ctx, x + 26, ay + 84, 196, 38, 'rgba(15,118,110,0.95)', TEAL);
    sans(ctx, '⛨  WAIT  [E]', x + 124, ay + 104, 16, '#ecfdf5', 'center', 900);
    pill(ctx, x + 238, ay + 84, 196, 38, 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.4)');
    sans(ctx, 'Inspect foe  [Tab]', x + 336, ay + 104, 15, INK, 'center', 700);
  } else if (ui.phase === 'enemy') {
    text(ctx, 'Enemy phase', x + 26, ay + 8, 19, CRIMSON);
    sans(ctx, 'The Ashen Host moves…', x + 26, ay + 38, 14.5, INK);
  }
  // Battle log (latest lines).
  (ui.forecast ? [] : battle.log.slice(-2)).forEach((line, i, arr) => {
    sans(ctx, line, x + 26, 612 + i * 19, 13, i === arr.length - 1 ? INK : '#9d8fc0', 'left', 600);
  });
  sans(ctx, 'Mouse/WASD · Enter confirm · Esc back · E wait · P help · M mute · R restart',
    x + w / 2, 650, 12.5, '#8b7bb5', 'center', 600);
}

function drawBanner(ctx, banner) {
  if (!banner) return;
  const a = Math.min(1, banner.t * 4, (banner.life - banner.t) * 3);
  ctx.globalAlpha = Math.max(0, a);
  pill(ctx, 190, 112, 620, 76, 'rgba(20,10,36,0.92)', GOLD);
  text(ctx, banner.text, 500, 142, 33, banner.color || GOLD, 'center', 900);
  if (banner.sub) sans(ctx, banner.sub, 500, 170, 15.5, INK, 'center', 700);
  ctx.globalAlpha = 1;
}

function drawEnd(ctx, battle, ui) {
  ctx.fillStyle = 'rgba(10,5,22,0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const win = battle.over === 'victory';
  const score = battle.score();
  pill(ctx, 340, 116, 600, 466, 'rgba(24,14,42,0.97)', win ? GOLD : CRIMSON);
  text(ctx, win ? '⚑  VICTORY' : '☠  DEFEAT', 640, 196, 54, win ? GOLD : CRIMSON, 'center', 900);
  sans(ctx, win ? `${battle.map.name} is yours. The banner still flies.`
    : 'The Ashen Host holds the field. The vale remembers.',
    640, 242, 17, INK, 'center', 600);
  if (win) {
    // Rank medallion.
    ctx.fillStyle = 'rgba(251,191,36,0.16)';
    ctx.beginPath(); ctx.arc(640, 322, 46, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(640, 322, 46, 0, Math.PI * 2); ctx.stroke();
    text(ctx, score.rank, 640, 326, 56, GOLD, 'center', 900);
    sans(ctx, 'RANK', 640, 384, 13, '#cbb8e8', 'center', 800);
  }
  const rows = [
    ['Rounds taken', `${score.rounds}`],
    ['Units standing', `${score.standing} / 5`],
    ['Enemies routed', `${7 - battle.living('enemy').length} / 7`],
    ['Score', `${score.total}`],
  ];
  rows.forEach(([label, value], i) => {
    const y = win ? 418 + i * 29 : 300 + i * 36;
    sans(ctx, label, 480, y, 17, '#cbb8e8', 'left', 600);
    sans(ctx, value, 800, y, 19, '#fff', 'right', 900);
  });
  const hint = win && battle.mapIndex === 0
    ? 'Enter — next battle (Ninth Bell) · R — replay'
    : 'R / Enter — fight again';
  pill(ctx, 430, 524, 420, 40, win ? 'rgba(15,118,110,0.95)' : 'rgba(153,27,27,0.95)', GOLD);
  sans(ctx, hint, 640, 545, 15.5, '#fff7ed', 'center', 800);
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(10,5,22,0.78)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  pill(ctx, 290, 84, 700, 552, 'rgba(24,14,42,0.98)', GOLD);
  text(ctx, 'How to command the banner', 640, 128, 30, GOLD, 'center', 900);
  const lines = [
    'Units act in TURN ORDER (top bar) — fastest first, both sides mixed.',
    'On your unit: click a blue tile to move, then a bracketed foe to strike.',
    'The DAMAGE FORECAST shows damage, hit %, crit and the counterattack',
    'before you commit. Esc steps back; E waits in place.',
    '',
    'Terrain matters: Duskwood +2 DEF & evade, Ruins +3 DEF,',
    'High Ground +2 damage and accuracy. Rivers and crags block movement;',
    'cross at the stone bridges. Archers cannot shoot adjacent foes.',
    'Embermage splash burns foes beside the target. Tomas the Lancer',
    'hits harder when an ally stands beside his foe (flank).',
    'Sister Mael mends allies instead of attacking. Kills earn XP;',
    'level-ups raise ATK and HP. Rout all 7 of the Ashen Host to win.',
    '',
    'Mouse or WASD/arrows + Enter · Tab inspect · P help · M mute · R restart',
    '?seed=N replays a battle · ?auto=1 autopilot demo',
  ];
  lines.forEach((line, i) => sans(ctx, line, 640, 176 + i * 29, 16.5, INK, 'center', 600));
  pill(ctx, 540, 580, 200, 38, 'rgba(15,118,110,0.95)', TEAL);
  sans(ctx, 'Close  [P]', 640, 600, 15, '#ecfdf5', 'center', 800);
}

export function drawScene(ctx, battle, ui, anim, time) {
  ctx.save();
  if (anim.shake > 0) {
    ctx.translate((Math.random() - 0.5) * anim.shake, (Math.random() - 0.5) * anim.shake);
  }
  drawBackground(ctx, time);
  drawTopBar(ctx, battle, ui);
  drawTerrain(ctx, battle, time);
  drawOverlays(ctx, battle, ui, time);
  drawUnits(ctx, battle, ui, anim, time);
  drawPanel(ctx, battle, ui);
  drawBanner(ctx, anim.banner);
  ctx.restore();
  if (battle.over && ui.phase === 'end') drawEnd(ctx, battle, ui);
  if (ui.help) drawHelp(ctx);
  if (ui.paused && !ui.help) {
    ctx.fillStyle = 'rgba(10,5,22,0.55)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    text(ctx, 'PAUSED', 640, 350, 44, GOLD, 'center', 900);
    sans(ctx, 'P to resume', 640, 392, 16, INK, 'center', 700);
  }
}
export { key };
