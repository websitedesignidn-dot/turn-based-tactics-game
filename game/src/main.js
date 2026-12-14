// Browser shell for Banner of the Ashen Vale: input (mouse + keyboard),
// animation queue (path movement, lunges, projectiles, floating combat
// text), enemy-phase pacing, autopilot demo and screenshot staging. All
// rules live in engine.js / ai.js; this file only presents them.
import { Battle, key } from './engine.js';
import { chooseAction } from './ai.js';
import { drawScene, tileAt, tileCenter, VIEW } from './render.js';
import { Sound } from './sound.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261214;
const auto = params.get('auto') === '1';
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w; canvas.height = VIEW.h;
const statusEl = document.getElementById('status');
const sound = new Sound();

let battle = new Battle(seed, 0);
let phase = 'move'; // move | target | forecast | anim | enemy | end
let cursor = { x: 1, y: 4 };
let inspectId = null;
let movedFrom = null;
let forecastTargetId = null;
let forecastFrom = null;
let hoverPath = null;
let paused = false;
let help = false;
let frozen = false;
let shotInfo = null;
let lastRound = 1;
const anim = { positions: new Map(), projectiles: [], floaters: [], banner: null, shake: 0 };
const queue = []; // {dur, t, update(t), done()}
let waitTimer = 0;

function activeUnit() { return battle.active(); }
function panelUnit() {
  if (phase === 'forecast' || phase === 'target') return activeUnit();
  return (inspectId && battle.byId(inspectId)?.alive && battle.byId(inspectId)) || activeUnit();
}
function announce(text) { if (statusEl) statusEl.textContent = text; }

function banner(text, sub, color) {
  anim.banner = { text, sub, color, t: 0, life: 1.7 };
}
function floater(text, x, y, color, size = 24) {
  const { px, py } = tileCenter(x, y);
  anim.floaters.push({ text, x: px, y: py - 36, color, size, t: 0, life: 1.25 });
}
function enqueue(dur, update, done) { queue.push({ dur, t: 0, update, done }); }
function enqueueWait(dur, done) { enqueue(dur, null, done); }

// --- animation of engine events -------------------------------------------
function animateMove(unit, path, done) {
  if (!path || path.length < 2) { done?.(); return; }
  sound.play('move');
  const total = path.length - 1;
  enqueue(Math.max(0.28, total * 0.17), (t) => {
    const f = t * total;
    const i = Math.min(total - 1, Math.floor(f));
    const frac = f - i;
    anim.positions.set(unit.id, {
      x: path[i][0] + (path[i + 1][0] - path[i][0]) * frac,
      y: path[i][1] + (path[i + 1][1] - path[i][1]) * frac,
      alpha: 1,
    });
  }, () => { anim.positions.delete(unit.id); done?.(); });
}

function animateEvents(events, done) {
  const steps = [];
  for (const ev of events) {
    if (ev.type === 'attack') steps.push({ kind: 'attack', ev });
    else steps.push({ kind: 'result', ev });
  }
  let i = 0;
  const next = () => {
    if (i >= steps.length) { done?.(); return; }
    const step = steps[i++];
    const ev = step.ev;
    if (step.kind === 'attack') {
      const attacker = battle.byId(ev.unitId);
      const ranged = Math.abs(ev.fromX - ev.toX) + Math.abs(ev.fromY - ev.toY) > 1
        || ['mage', 'hexer', 'archer', 'spitter', 'cleric'].includes(attacker.cls);
      if (ranged) {
        const from = tileCenter(ev.fromX, ev.fromY);
        const to = tileCenter(ev.toX, ev.toY);
        const proj = { x0: from.px + 12, y0: from.py - 34, x1: to.px, y1: to.py - 14,
          t: 0, color: attacker.cls === 'archer' ? '#fde68a'
            : attacker.side === 'player' ? '#fb923c' : '#e879f9', r: 5 };
        anim.projectiles.push(proj);
        enqueue(0.42, (t) => { proj.t = t; }, () => {
          anim.projectiles = anim.projectiles.filter((p) => p !== proj);
          next();
        });
      } else {
        enqueue(0.34, (t) => {
          const lunge = Math.sin(t * Math.PI) * 0.42;
          anim.positions.set(attacker.id, {
            x: ev.fromX + (ev.toX - ev.fromX) * lunge,
            y: ev.fromY + (ev.toY - ev.fromY) * lunge, alpha: 1,
          });
        }, () => { anim.positions.delete(attacker.id); next(); });
      }
    } else if (ev.type === 'hit' || ev.type === 'crit' || ev.type === 'splash') {
      const unit = battle.byId(ev.unitId);
      sound.play(ev.type === 'crit' ? 'crit' : 'hit');
      if (ev.type === 'crit') anim.shake = 7;
      floater(ev.type === 'crit' ? `-${ev.amount} CRIT!` : `-${ev.amount}`,
        ev.x, ev.y, ev.type === 'crit' ? '#f87171' : '#fff', ev.type === 'crit' ? 30 : 24);
      anim.positions.set(unit.id, { x: unit.x, y: unit.y, alpha: 1, flash: 0.8 });
      enqueueWait(0.34, () => {
        if (unit.alive) anim.positions.delete(unit.id);
        next();
      });
    } else if (ev.type === 'miss') {
      sound.play('miss');
      floater('MISS', ev.x, ev.y, '#e7e5e4', 21);
      enqueueWait(0.3, next);
    } else if (ev.type === 'heal') {
      sound.play('heal');
      floater(`+${ev.amount}`, ev.x, ev.y, '#4ade80', 26);
      enqueueWait(0.36, next);
    } else if (ev.type === 'death') {
      const unit = battle.byId(ev.unitId);
      sound.play('death');
      floater('FALLEN', ev.x, ev.y, '#fda4af', 22);
      enqueue(0.55, (t) => {
        anim.positions.set(unit.id, { x: unit.x, y: unit.y, alpha: 1 - t });
      }, () => { anim.positions.delete(unit.id); next(); });
    } else if (ev.type === 'level') {
      const unit = battle.byId(ev.unitId);
      floater(`LEVEL ${unit.level}!`, unit.x, unit.y, '#fbbf24', 24);
      sound.play('heal');
      enqueueWait(0.4, next);
    } else next();
  };
  next();
}

// --- turn flow --------------------------------------------------------------
function beginActivation() {
  inspectId = null; movedFrom = null; forecastTargetId = null; hoverPath = null;
  if (battle.over) { finishBattle(); return; }
  const unit = activeUnit();
  if (!unit) { battle.endActivation(); beginActivation(); return; }
  cursor = { x: unit.x, y: unit.y };
  if (battle.round !== lastRound) {
    lastRound = battle.round;
    banner(`ROUND ${battle.round}`, battle.map.objective, '#fbbf24');
    sound.play('turn');
  }
  announce(`${unit.name} to act. Round ${battle.round}.`);
  if (unit.side === 'enemy' || auto) {
    phase = 'enemy';
    enqueueWait(auto ? 0.22 : 0.5, () => runAiActivation(unit));
  } else {
    phase = 'move';
    sound.play('select');
  }
}

function runAiActivation(unit) {
  if (battle.over || activeUnit()?.id !== unit.id) { beginActivation(); return; }
  const action = chooseAction(battle, unit);
  const path = battle.move(unit, action.destX, action.destY);
  animateMove(unit, path, () => {
    let events = [];
    if (action.kind === 'attack') events = battle.attack(unit, battle.byId(action.targetId)) || [];
    else if (action.kind === 'heal') events = battle.healUnit(unit, battle.byId(action.targetId)) || [];
    animateEvents(events, () => {
      battle.endActivation();
      beginActivation();
    });
  });
}

function finishBattle() {
  phase = 'end';
  const win = battle.over === 'victory';
  sound.play(win ? 'victory' : 'defeat');
  announce(win ? 'Victory.' : 'Defeat.');
}

function afterPlayerAction(events) {
  phase = 'anim';
  animateEvents(events, () => {
    battle.endActivation();
    beginActivation();
  });
}

function playerMoveTo(x, y) {
  const unit = activeUnit();
  const node = battle.reachable(unit).get(key(x, y));
  if (!node) return false;
  movedFrom = { x: unit.x, y: unit.y };
  const path = battle.move(unit, x, y);
  phase = 'anim';
  animateMove(unit, path, () => {
    const { foes, mend } = battle.targetsFrom(unit, unit.x, unit.y);
    if (foes.length || mend.length) {
      phase = 'target';
      const first = foes[0] || mend[0];
      cursor = { x: first.x, y: first.y };
      forecastTargetId = foes[0]?.id ?? null;
      forecastFrom = { x: unit.x, y: unit.y };
    } else {
      battle.endActivation();
      beginActivation();
    }
  });
  return true;
}

function confirmTarget(target) {
  const unit = activeUnit();
  if (!target) return;
  if (target.side !== unit.side) {
    forecastTargetId = target.id;
    forecastFrom = { x: unit.x, y: unit.y };
    phase = 'forecast';
    sound.play('select');
  } else if (unit.heal > 0 && target.hp < target.maxHp) {
    const events = battle.healUnit(unit, target);
    if (events) afterPlayerAction(events);
  }
}

function confirmAttack() {
  const unit = activeUnit();
  const target = battle.byId(forecastTargetId);
  if (!target) return;
  const events = battle.attack(unit, target);
  forecastTargetId = null;
  if (events) afterPlayerAction(events);
  else phase = 'target';
}

function waitTurn() {
  if (phase !== 'move' && phase !== 'target') return;
  forecastTargetId = null;
  battle.endActivation();
  beginActivation();
}

function undoMove() {
  const unit = activeUnit();
  if (phase === 'forecast') { phase = 'target'; return; }
  if (phase === 'target' && movedFrom) {
    unit.x = movedFrom.x; unit.y = movedFrom.y;
    movedFrom = null; forecastTargetId = null;
    phase = 'move';
    cursor = { x: unit.x, y: unit.y };
  }
}

function restart(mapIndex = battle.mapIndex, newSeed = seed, campaignScore = 0) {
  battle = new Battle(newSeed, mapIndex, campaignScore);
  lastRound = 1;
  anim.positions.clear(); anim.projectiles = []; anim.floaters = []; anim.banner = null;
  queue.length = 0;
  banner(battle.map.name.toUpperCase(), battle.map.objective, '#fbbf24');
  beginActivation();
}

function advanceAfterEnd() {
  if (battle.over === 'victory' && battle.mapIndex === 0) {
    restart(1, seed + 1, battle.score().total);
  } else {
    restart(0, seed + Math.floor(Math.random() * 100000), 0);
  }
}

// --- UI state for the renderer ----------------------------------------------
function uiState() {
  const unit = activeUnit();
  const ui = {
    phase, cursor, panelUnit: panelUnit(), help, paused, auto,
    moveTiles: null, threatTiles: null, targetTiles: null, path: null,
    forecast: null, forecastTarget: null,
  };
  if (shotInfo?.targetTiles && phase === 'forecast') ui.targetTiles = shotInfo.targetTiles;
  if (!battle.over && unit && (phase === 'move')) {
    if (unit.side === 'player' || shotName) {
      ui.moveTiles = new Set(battle.reachable(unit).keys());
      ui.threatTiles = battle.threatTiles(unit);
      ui.path = hoverPath || shotInfo?.path || null;
    }
  }
  if (!battle.over && unit && phase === 'target') {
    const { foes, mend } = battle.targetsFrom(unit, unit.x, unit.y);
    ui.targetTiles = [
      ...foes.map((u) => ({ x: u.x, y: u.y, kind: 'attack' })),
      ...mend.map((u) => ({ x: u.x, y: u.y, kind: 'heal' })),
    ];
  }
  if (forecastTargetId && unit && (phase === 'target' || phase === 'forecast')) {
    const target = battle.byId(forecastTargetId);
    if (target?.alive) {
      ui.forecastTarget = target;
      ui.forecast = battle.forecast(unit, target,
        forecastFrom?.x ?? unit.x, forecastFrom?.y ?? unit.y);
      if (phase === 'forecast' && !ui.targetTiles) {
        ui.targetTiles = [{ x: target.x, y: target.y, kind: 'attack' }];
      }
    }
  }
  return ui;
}

// --- input --------------------------------------------------------------------
function pointerPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: (event.clientX - rect.left) * (VIEW.w / rect.width),
    py: (event.clientY - rect.top) * (VIEW.h / rect.height),
  };
}
const inRect = (px, py, x, y, w, h) => px >= x && px <= x + w && py >= y && py <= y + h;
// Panel buttons (must match render.js): forecast row y 588, action row y 496.
const BTN = {
  primary: (px, py, forecast) => inRect(px, py, 818, forecast ? 588 : 496, 196, 38),
  secondary: (px, py, forecast) => inRect(px, py, 1030, forecast ? 588 : 496, 196, 38),
};

canvas.addEventListener('pointermove', (event) => {
  if (frozen || auto) return;
  const { px, py } = pointerPos(event);
  const t = tileAt(px, py);
  if (t.x < 0 || t.y < 0 || t.x >= battle.w || t.y >= battle.h) return;
  cursor = t;
  const unit = activeUnit();
  if (phase === 'move' && unit?.side === 'player') {
    hoverPath = battle.reachable(unit).get(key(t.x, t.y))?.path || null;
    const hovered = battle.unitAt(t.x, t.y);
    inspectId = hovered && hovered.id !== unit.id ? hovered.id : null;
  } else if (phase === 'target' && unit) {
    const hovered = battle.unitAt(t.x, t.y);
    if (hovered && hovered.side !== unit.side
      && battle.inRange(unit, unit.x, unit.y, hovered.x, hovered.y)) {
      forecastTargetId = hovered.id;
      forecastFrom = { x: unit.x, y: unit.y };
    }
  }
});

canvas.addEventListener('pointerdown', (event) => {
  sound.ensure();
  if (frozen || paused || help) return;
  const { px, py } = pointerPos(event);
  if (phase === 'end') { advanceAfterEnd(); return; }
  if (auto) return;
  if (phase === 'forecast') {
    if (BTN.primary(px, py, true)) { confirmAttack(); return; }
    if (BTN.secondary(px, py, true)) { phase = 'target'; return; }
  }
  if (phase === 'move' || phase === 'target') {
    if (BTN.primary(px, py, false)) { waitTurn(); return; }
    if (BTN.secondary(px, py, false)) {
      if (phase === 'target') undoMove(); else cycleInspect();
      return;
    }
  }
  const t = tileAt(px, py);
  if (t.x < 0 || t.y < 0 || t.x >= battle.w || t.y >= battle.h) return;
  cursor = t;
  const unit = activeUnit();
  if (!unit || unit.side !== 'player') return;
  const clicked = battle.unitAt(t.x, t.y);
  if (phase === 'move') {
    if (clicked && clicked.id !== unit.id) { inspectId = clicked.id; return; }
    playerMoveTo(t.x, t.y);
  } else if (phase === 'target') {
    if (clicked) confirmTarget(clicked);
  } else if (phase === 'forecast') {
    if (clicked && clicked.id === forecastTargetId) confirmAttack();
    else if (clicked && clicked.side !== unit.side) confirmTarget(clicked);
  }
});

function cycleInspect() {
  const living = battle.units.filter((u) => u.alive);
  const idx = living.findIndex((u) => u.id === (inspectId ?? activeUnit()?.id));
  inspectId = living[(idx + 1) % living.length].id;
  const unit = battle.byId(inspectId);
  cursor = { x: unit.x, y: unit.y };
  sound.play('select');
}

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) {
    event.preventDefault();
  }
  sound.ensure();
  if (k === 'm') { sound.muted = !sound.muted; announce(sound.muted ? 'Muted.' : 'Sound on.'); return; }
  if (k === 'p' || k === 'h') { help = !help; paused = help; return; }
  if (frozen || paused || help || auto) return;
  if (k === 'r') { restart(battle.mapIndex, seed, battle.campaignScore); return; }
  if (phase === 'end') {
    if (k === 'enter' || k === ' ') advanceAfterEnd();
    return;
  }
  const unit = activeUnit();
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    cursor = {
      x: Math.max(0, Math.min(battle.w - 1, cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(battle.h - 1, cursor.y + moves[k][1])),
    };
    if (phase === 'move' && unit?.side === 'player') {
      hoverPath = battle.reachable(unit).get(key(cursor.x, cursor.y))?.path || null;
    }
    if (phase === 'target' && unit) {
      const hovered = battle.unitAt(cursor.x, cursor.y);
      if (hovered && hovered.side !== unit.side
        && battle.inRange(unit, unit.x, unit.y, hovered.x, hovered.y)) {
        forecastTargetId = hovered.id;
        forecastFrom = { x: unit.x, y: unit.y };
      }
    }
    return;
  }
  if (k === 'tab') { cycleInspect(); return; }
  if (k === 'escape') { undoMove(); return; }
  if (k === 'e') { waitTurn(); return; }
  if ((k === 'enter' || k === ' ') && unit?.side === 'player') {
    if (phase === 'move') {
      const clicked = battle.unitAt(cursor.x, cursor.y);
      if (clicked && clicked.id !== unit.id
        && !battle.reachable(unit).has(key(cursor.x, cursor.y))) {
        inspectId = clicked.id;
      } else playerMoveTo(cursor.x, cursor.y);
    } else if (phase === 'target') {
      confirmTarget(battle.unitAt(cursor.x, cursor.y));
    } else if (phase === 'forecast') {
      confirmAttack();
    }
  }
});

// --- frame loop -----------------------------------------------------------------
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!paused && !frozen) {
    if (queue.length) {
      const step = queue[0];
      step.t += dt;
      const t = Math.min(1, step.t / step.dur);
      step.update?.(t);
      if (t >= 1) { queue.shift(); step.done?.(); }
    }
    for (const f of anim.floaters) f.t += dt;
    anim.floaters = anim.floaters.filter((f) => f.t < f.life);
    if (anim.banner) {
      anim.banner.t += dt;
      if (anim.banner.t >= anim.banner.life) anim.banner = null;
    }
    anim.shake = Math.max(0, anim.shake - dt * 26);
  }
  drawScene(ctx, battle, uiState(), anim, now / 1000);
  requestAnimationFrame(frame);
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = `${Math.floor(VIEW.w * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.h * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// --- boot -----------------------------------------------------------------------
if (shotName) {
  const staged = stageShot(shotName, battle);
  shotInfo = staged;
  frozen = true;
  phase = staged.phase || 'move';
  cursor = staged.cursor || cursor;
  forecastTargetId = staged.forecastTargetId || null;
  forecastFrom = staged.forecastFrom || null;
  anim.floaters = staged.floaters || [];
  anim.projectiles = staged.projectiles || [];
  anim.banner = staged.banner || null;
  lastRound = battle.round;
} else {
  banner(battle.map.name.toUpperCase(), battle.map.objective, '#fbbf24');
  beginActivation();
}
requestAnimationFrame(frame);

window.__game = () => ({
  phase, round: battle.round, over: battle.over, auto, paused, help,
  muted: sound.muted, cursor, mapIndex: battle.mapIndex,
  active: activeUnit() ? { name: activeUnit().name, side: activeUnit().side } : null,
  playerAlive: battle.living('player').length,
  enemyAlive: battle.living('enemy').length,
  forecast: forecastTargetId ? battle.byId(forecastTargetId)?.name : null,
  shot: shotInfo ? { found: !!shotInfo.found, name: shotName } : null,
  score: battle.score(),
  log: battle.log.slice(-3),
});
