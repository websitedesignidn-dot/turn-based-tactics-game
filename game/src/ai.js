// Battle AI shared by the enemy force and the ?auto=1 autopilot (which plays
// both sides by exactly the same rules). For every tile the active unit can
// reach it scores every legal attack/heal by expected value: damage dealt,
// kills, splash, the counterattack it would eat, terrain it would end on,
// and focus fire on wounded foes and enemy healers.
import { Battle, manhattan } from './engine.js';

export function chooseAction(battle, unit) {
  const reach = battle.reachable(unit);
  let best = null;
  const consider = (score, action) => {
    if (!best || score > best.score) best = { score, ...action };
  };
  for (const node of reach.values()) {
    const ground = battle.terrainAt(node.x, node.y);
    const terrainScore = ground.def * 1.6 + ground.evade * 0.06;
    const { foes, mend } = battle.targetsFrom(unit, node.x, node.y);
    for (const foe of foes) {
      const fc = battle.forecast(unit, foe, node.x, node.y);
      const expected = (fc.strike.hit / 100) * Math.min(fc.strike.dmg, foe.hp);
      let score = expected * 3 + terrainScore;
      if (fc.lethal) score += 26 + foe.atk; // finish kills, remove their turn
      score += (1 - foe.hp / foe.maxHp) * 7; // focus the wounded
      if (foe.heal > 0) score += 9; // silence the healer first
      if (foe.cls === 'boss' || foe.cls === 'warden') score += 4;
      if (unit.splash > 0) {
        const splashed = battle.units.filter((u) => u.alive && u.side === foe.side
          && u.id !== foe.id && manhattan(u.x, u.y, foe.x, foe.y) === 1).length;
        score += splashed * unit.splash * 1.8;
      }
      if (fc.counter && !fc.lethal) {
        score -= (fc.counter.hit / 100) * Math.min(fc.counter.dmg, unit.hp) * 2.1;
        if (fc.counter.dmg >= unit.hp) score -= 30; // do not trade into death
      }
      // Ranged units prefer to keep a gap; melee prefer contact.
      const dist = manhattan(node.x, node.y, foe.x, foe.y);
      if (unit.rng[1] >= 2 && dist >= 2) score += 2;
      consider(score, { kind: 'attack', destX: node.x, destY: node.y,
        path: node.path, targetId: foe.id });
    }
    for (const ally of mend) {
      const healed = Math.min(unit.heal, ally.maxHp - ally.hp);
      const score = healed * 3.4 + (ally.hp <= ally.maxHp * 0.35 ? 14 : 0) + terrainScore;
      consider(score, { kind: 'heal', destX: node.x, destY: node.y,
        path: node.path, targetId: ally.id });
    }
  }
  if (best && best.score > 4) return best;
  // No worthwhile blow: advance on the nearest foe (healers shadow the most
  // wounded ally), ending on the safest ground available.
  const foes = battle.living(unit.side === 'player' ? 'enemy' : 'player');
  const wounded = battle.living(unit.side).filter((u) => u.id !== unit.id && u.hp < u.maxHp * 0.6);
  const anchor = unit.heal > 0 && wounded.length
    ? wounded.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
    : foes.sort((a, b) => manhattan(unit.x, unit.y, a.x, a.y)
        - manhattan(unit.x, unit.y, b.x, b.y))[0];
  if (!anchor) return { kind: 'wait', destX: unit.x, destY: unit.y, path: [[unit.x, unit.y]] };
  // Path distance (terrain-aware) so units route around rivers and walls
  // instead of pressing against them at a Manhattan local minimum.
  const field = new Map([[`${anchor.x},${anchor.y}`, 0]]);
  const frontier = [[anchor.x, anchor.y, 0]];
  while (frontier.length) {
    frontier.sort((a, b) => a[2] - b[2]);
    const [cx, cy, cd] = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cx + dx, y = cy + dy;
      const t = battle.terrainAt(x, y);
      if (!t || !Number.isFinite(t.cost)) continue;
      const d = cd + t.cost;
      const k = `${x},${y}`;
      if (!field.has(k) || d < field.get(k)) { field.set(k, d); frontier.push([x, y, d]); }
    }
  }
  let bestMove = null;
  for (const node of reach.values()) {
    const ground = battle.terrainAt(node.x, node.y);
    const dist = field.get(`${node.x},${node.y}`) ?? 99;
    const ideal = unit.heal > 0 ? 2 : unit.rng[1];
    const score = -Math.abs(dist - ideal) * 6 - dist + ground.def * 2 + ground.evade * 0.08;
    if (!bestMove || score > bestMove.score) {
      bestMove = { score, kind: 'wait', destX: node.x, destY: node.y, path: node.path };
    }
  }
  return bestMove;
}

// Apply one full AI activation through the engine's legal-action API.
export function takeAiTurn(battle) {
  const unit = battle.active();
  if (!unit || battle.over) return null;
  const action = chooseAction(battle, unit);
  const path = battle.move(unit, action.destX, action.destY);
  if (!path) { battle.endActivation(); return { unit, action, events: [] }; }
  let events = [];
  if (action.kind === 'attack') events = battle.attack(unit, battle.byId(action.targetId)) || [];
  else if (action.kind === 'heal') events = battle.healUnit(unit, battle.byId(action.targetId)) || [];
  battle.endActivation();
  return { unit, action, events, path };
}

// Whole autopilot battle for tests: both sides by the same AI, capped so a
// stalemate can never hang the suite.
export function runAutoBattle(seed, mapIndex = 0, cap = 400) {
  const battle = new Battle(seed, mapIndex);
  let turns = 0;
  while (!battle.over && turns < cap) { takeAiTurn(battle); turns += 1; }
  return { battle, turns, result: battle.over || 'stalemate' };
}
