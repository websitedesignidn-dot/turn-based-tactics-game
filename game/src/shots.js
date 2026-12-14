// Deterministic screenshot staging (?shot=cover|forecast|battle|end).
// Each scene rearranges a fresh battle into a real mid-game moment using the
// engine's own state — highlights, forecast and turn order are then computed
// by the shell exactly as in live play. Nothing is composited or faked.
import { tileCenter } from './render.js';

function place(battle, name, x, y, hp) {
  const unit = battle.units.find((u) => u.name === name);
  unit.x = x; unit.y = y;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}
function setQueue(battle, names) {
  battle.queue = names.map((n) => battle.units.find((u) => u.name === n).id);
}
function floater(text, tileX, tileY, color, size = 26) {
  const { px, py } = tileCenter(tileX, tileY);
  return { text, x: px, y: py - 34, color, size, t: 0.25, life: 2.4 };
}

export function stageShot(name, battle) {
  if (name === 'cover') {
    // Round 3 at the ford: Ser Branna selected, blue move range + red attack
    // reach over the bridge, both forces bloodied, boss in view.
    battle.round = 3;
    place(battle, 'Ser Branna', 4, 4, 29);
    place(battle, 'Wren', 4, 2, 18);
    place(battle, 'Odric', 4, 6, 21);
    place(battle, 'Sister Mael', 3, 7, 24);
    place(battle, 'Tomas', 6, 5, 22);
    place(battle, 'Vharok', 10, 4, 42);
    place(battle, 'Ghor', 8, 3, 19);
    place(battle, 'M Urz', 9, 6, 28);
    place(battle, 'Pell', 9, 1, 21);
    place(battle, 'Sable', 11, 6, 18);
    place(battle, 'Isk', 11, 2, 14);
    place(battle, 'Rusk', 8, 7, 16);
    setQueue(battle, ['Ser Branna', 'Pell', 'Tomas', 'Isk', 'Wren', 'Sister Mael',
      'Vharok', 'Odric', 'Rusk', 'Ghor', 'Sable', 'M Urz']);
    battle.log = ['Wren hits Isk for 9.', 'Tomas flanks Rusk for 13.', '— Round 3 —'];
    return { found: true, phase: 'move', cursor: { x: 6, y: 3 },
      path: [[4, 4], [5, 4], [6, 4], [6, 3]], floaters: [], projectiles: [] };
  }
  if (name === 'forecast') {
    // Wren on the high ground drawing on Ghor at the bridge: the forecast
    // panel prices the shot and the counter before she commits.
    battle.round = 4;
    place(battle, 'Ser Branna', 5, 4, 24);
    place(battle, 'Wren', 5, 2, 18);
    place(battle, 'Odric', 4, 6, 15);
    place(battle, 'Sister Mael', 4, 7, 24);
    place(battle, 'Tomas', 6, 6, 20);
    place(battle, 'Vharok', 10, 4, 35);
    place(battle, 'Ghor', 7, 3, 17);
    place(battle, 'M Urz', 9, 5, 28);
    place(battle, 'Pell', 9, 1, 12);
    place(battle, 'Sable', 11, 6, 18);
    place(battle, 'Isk', 8, 2, 14);
    place(battle, 'Rusk', 8, 7, 16);
    setQueue(battle, ['Wren', 'Pell', 'Tomas', 'Isk', 'Sister Mael', 'Vharok',
      'Odric', 'Ser Branna', 'Rusk', 'Ghor', 'Sable', 'M Urz']);
    battle.log = ['Odric scorches M Urz for 11.', '— Round 4 —'];
    const wren = battle.units.find((u) => u.name === 'Wren');
    const ghor = battle.units.find((u) => u.name === 'Ghor');
    return { found: true, phase: 'forecast', cursor: { x: 7, y: 3 },
      forecastFrom: { x: wren.x, y: wren.y }, forecastTargetId: ghor.id,
      targetTiles: [{ x: 7, y: 3, kind: 'attack' }, { x: 8, y: 2, kind: 'attack' }],
      floaters: [], projectiles: [] };
  }
  if (name === 'battle') {
    // Enemy phase: Vharok's ember bolt in flight, a crit and a heal landing.
    battle.round = 5;
    place(battle, 'Ser Branna', 6, 4, 17);
    place(battle, 'Wren', 5, 2, 11);
    place(battle, 'Odric', 5, 6, 9);
    place(battle, 'Sister Mael', 4, 7, 19);
    place(battle, 'Tomas', 6, 6, 13);
    place(battle, 'Vharok', 9, 4, 28);
    place(battle, 'Ghor', 8, 3, 8);
    place(battle, 'M Urz', 9, 6, 20);
    place(battle, 'Pell', 9, 1, 12);
    place(battle, 'Sable', 10, 6, 18);
    place(battle, 'Isk', 9, 2, 14);
    place(battle, 'Rusk', 8, 7, 16);
    setQueue(battle, ['Vharok', 'Tomas', 'Isk', 'Wren', 'Sister Mael', 'Odric',
      'Ser Branna', 'Rusk', 'Pell', 'Ghor', 'Sable', 'M Urz']);
    battle.log = ['Sister Mael mends Odric for 12.', 'Vharok crits Ser Branna for 14.'];
    const from = tileCenter(9, 4), to = tileCenter(6, 4);
    return { found: true, phase: 'enemy', cursor: { x: 9, y: 4 },
      banner: { text: 'ENEMY PHASE', sub: 'Vharok, Ashen Warlord acts', color: '#fb4d6d', t: 0.6, life: 2.4 },
      floaters: [
        floater('-14 CRIT!', 6, 4, '#f87171', 30),
        floater('+12', 5, 6, '#4ade80', 26),
        floater('MISS', 6, 6, '#e7e5e4', 22),
      ],
      projectiles: [{ x0: from.px - 10, y0: from.py - 30, x1: to.px, y1: to.py - 16,
        t: 0.55, color: '#fb923c', r: 6 }] };
  }
  if (name === 'end') {
    // Victory at the ford: host routed, four of the banner standing.
    battle.round = 7;
    place(battle, 'Ser Branna', 9, 4, 14);
    place(battle, 'Wren', 6, 2, 9);
    place(battle, 'Odric', 6, 6, 6);
    place(battle, 'Sister Mael', 7, 7, 18);
    const tomas = place(battle, 'Tomas', 9, 5, 0);
    tomas.alive = false;
    for (const u of battle.units.filter((v) => v.side === 'enemy')) {
      u.hp = 0; u.alive = false;
    }
    place(battle, 'Vharok', 10, 4, 0);
    battle.over = 'victory';
    battle.log = ['Vharok falls.', 'The field is yours.'];
    return { found: true, phase: 'end', cursor: { x: 9, y: 4 },
      floaters: [], projectiles: [] };
  }
  return { found: false };
}
