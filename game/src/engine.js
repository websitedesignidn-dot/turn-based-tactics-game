// Pure turn-based tactics engine: grid, terrain, initiative queue, movement
// ranges (Dijkstra over terrain costs), attack ranges, damage forecast,
// combat resolution with counterattacks, healing, XP and win/lose. No DOM,
// no rendering — the browser shell and the node tests drive the same rules.
import { CLASSES, MAPS, TERRAIN } from './data.js';
import { makeRng } from './rng.js';

export const key = (x, y) => `${x},${y}`;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

let nextId = 1;
function makeUnit(side, cls, name, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, side, cls, name, x, y,
    hp: c.hp, maxHp: c.hp, mov: c.mov, rng: [...c.rng], atk: c.atk,
    def: c.def, spd: c.spd, crit: c.crit, heal: c.heal || 0,
    splash: c.splash || 0, flank: c.flank || 0,
    xp: 0, level: 1, alive: true, acted: false,
  };
}

export class Battle {
  constructor(seed = 1, mapIndex = 0, campaignScore = 0) {
    this.seed = seed >>> 0;
    this.rng = makeRng(this.seed);
    this.mapIndex = mapIndex;
    this.map = MAPS[mapIndex % MAPS.length];
    this.w = this.map.rows[0].length;
    this.h = this.map.rows.length;
    this.campaignScore = campaignScore;
    nextId = 1;
    this.units = [
      ...this.map.player.map(([cls, name, x, y]) => makeUnit('player', cls, name, x, y)),
      ...this.map.enemy.map(([cls, name, x, y]) => makeUnit('enemy', cls, name, x, y)),
    ];
    this.round = 1;
    this.activations = 0;
    this.log = [`${this.map.name} — ${this.map.objective}.`];
    this.over = null; // 'victory' | 'defeat'
    this.queue = this.initiativeOrder();
  }

  // --- board queries -------------------------------------------------------
  terrainAt(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return TERRAIN[this.map.rows[y][x]];
  }
  terrainChar(x, y) { return this.map.rows[y][x]; }
  unitAt(x, y) { return this.units.find((u) => u.alive && u.x === x && u.y === y) || null; }
  byId(id) { return this.units.find((u) => u.id === id) || null; }
  living(side) { return this.units.filter((u) => u.alive && u.side === side); }
  active() {
    while (this.queue.length && !this.byId(this.queue[0])?.alive) this.queue.shift();
    return this.queue.length ? this.byId(this.queue[0]) : null;
  }

  // Initiative: fastest first; ties go to the player, then roster order.
  // The queue interleaves both sides — this is the visible turn order.
  initiativeOrder() {
    return this.units.filter((u) => u.alive)
      .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
      .map((u) => u.id);
  }
  // Next few activations for the turn-order bar (wraps into a fresh round).
  upcoming(count = 12) {
    const ids = this.queue.filter((id) => this.byId(id)?.alive);
    if (ids.length < count) {
      for (const id of this.initiativeOrder()) if (ids.length < count) ids.push(id);
    }
    return ids.slice(0, count).map((id) => this.byId(id));
  }

  // Dijkstra over terrain costs. Allies may be passed through, enemies block,
  // nobody may stop on an occupied tile. Returns Map key -> {x,y,cost,path}.
  reachable(unit) {
    const start = key(unit.x, unit.y);
    const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] }]]);
    const frontier = [best.get(start)];
    while (frontier.length) {
      frontier.sort((a, b) => a.cost - b.cost);
      const cur = frontier.shift();
      if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = cur.x + dx, y = cur.y + dy;
        const t = this.terrainAt(x, y);
        if (!t || !Number.isFinite(t.cost)) continue;
        const occ = this.unitAt(x, y);
        if (occ && occ.side !== unit.side) continue;
        const cost = cur.cost + t.cost;
        if (cost > unit.mov) continue;
        const k = key(x, y);
        if (!best.has(k) || cost < best.get(k).cost) {
          const node = { x, y, cost, path: [...cur.path, [x, y]] };
          best.set(k, node);
          frontier.push(node);
        }
      }
    }
    // Cannot stop on a tile another unit holds (own start tile is fine).
    for (const [k, node] of [...best]) {
      const occ = this.unitAt(node.x, node.y);
      if (occ && occ.id !== unit.id) best.delete(k);
    }
    return best;
  }

  inRange(unit, fromX, fromY, tx, ty) {
    const d = manhattan(fromX, fromY, tx, ty);
    return d >= unit.rng[0] && d <= unit.rng[1];
  }
  // Every tile the unit could attack after moving (for the red overlay).
  threatTiles(unit) {
    const tiles = new Set();
    for (const node of this.reachable(unit).values()) {
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        if (this.inRange(unit, node.x, node.y, x, y)) tiles.add(key(x, y));
      }
    }
    return tiles;
  }
  // Legal targets standing in range of a position: foes to attack, and for a
  // healer, wounded allies to mend.
  targetsFrom(unit, fromX, fromY) {
    const foes = this.units.filter((u) => u.alive && u.side !== unit.side
      && this.inRange(unit, fromX, fromY, u.x, u.y));
    const mend = unit.heal > 0
      ? this.units.filter((u) => u.alive && u.side === unit.side && u.hp < u.maxHp
        && manhattan(fromX, fromY, u.x, u.y) >= 1 && manhattan(fromX, fromY, u.x, u.y) <= 2)
      : [];
    return { foes, mend };
  }

  // --- combat math ---------------------------------------------------------
  flankBonus(attacker, defender) {
    if (!attacker.flank) return 0;
    const helped = this.units.some((u) => u.alive && u.side === attacker.side
      && u.id !== attacker.id && manhattan(u.x, u.y, defender.x, defender.y) === 1);
    return helped ? attacker.flank : 0;
  }
  strikeStats(attacker, defender, fromX = attacker.x, fromY = attacker.y) {
    const ground = this.terrainAt(defender.x, defender.y);
    const highGround = this.terrainChar(fromX, fromY) === 'H' ? 2 : 0;
    const flank = this.flankBonus(attacker, defender);
    const dmg = Math.max(1, attacker.atk + highGround + flank - defender.def - ground.def);
    const hit = Math.max(50, Math.min(98,
      88 + (attacker.spd - defender.spd) * 2 - ground.evade + (highGround ? 8 : 0)));
    return { dmg, hit, crit: attacker.crit, flank, highGround };
  }
  // What the forecast panel shows before the player commits: both blows.
  forecast(attacker, defender, fromX = attacker.x, fromY = attacker.y) {
    const strike = this.strikeStats(attacker, defender, fromX, fromY);
    const canCounter = defender.alive
      && this.inRange(defender, defender.x, defender.y, fromX, fromY);
    const counter = canCounter ? this.strikeStats(defender, attacker) : null;
    // Counter damage is computed against the attacker's destination tile.
    if (counter) {
      const ground = this.terrainAt(fromX, fromY);
      counter.dmg = Math.max(1, Math.round(
        (defender.atk - attacker.def - ground.def) * 0.75));
      counter.hit = Math.max(50, Math.min(98,
        84 + (defender.spd - attacker.spd) * 2 - ground.evade));
    }
    return {
      strike, counter,
      lethal: strike.dmg >= defender.hp,
      counterLethal: !!counter && counter.dmg >= attacker.hp && !this.forecastKill(strike, defender),
      splash: attacker.splash,
    };
  }
  forecastKill(strike, defender) { return strike.dmg >= defender.hp; }

  gainXp(unit, amount, events) {
    if (unit.side !== 'player' || !unit.alive) return;
    unit.xp += amount;
    while (unit.xp >= 100) {
      unit.xp -= 100; unit.level += 1;
      unit.atk += 2; unit.maxHp += 4; unit.hp = Math.min(unit.maxHp, unit.hp + 6);
      events.push({ type: 'level', unitId: unit.id, text: `${unit.name} reaches level ${unit.level}!` });
      this.log.push(`${unit.name} reaches level ${unit.level}.`);
    }
  }

  hurt(unit, amount, events, kind = 'hit') {
    unit.hp = Math.max(0, unit.hp - amount);
    events.push({ type: kind, unitId: unit.id, amount, x: unit.x, y: unit.y });
    if (unit.hp <= 0 && unit.alive) {
      unit.alive = false;
      events.push({ type: 'death', unitId: unit.id, x: unit.x, y: unit.y });
      this.log.push(`${unit.name} falls.`);
    }
  }

  // --- actions (each validates; illegal actions return null) ---------------
  move(unit, x, y) {
    if (this.over || !unit.alive || this.active()?.id !== unit.id) return null;
    const node = this.reachable(unit).get(key(x, y));
    if (!node) return null;
    unit.x = x; unit.y = y;
    return node.path;
  }

  attack(attacker, defender) {
    if (this.over || !attacker.alive || !defender.alive) return null;
    if (attacker.side === defender.side) return null;
    if (this.active()?.id !== attacker.id) return null;
    if (!this.inRange(attacker, attacker.x, attacker.y, defender.x, defender.y)) return null;
    const fc = this.forecast(attacker, defender);
    const events = [{ type: 'attack', unitId: attacker.id, targetId: defender.id,
      fromX: attacker.x, fromY: attacker.y, toX: defender.x, toY: defender.y }];
    const roll = this.rng() * 100;
    if (roll < fc.strike.hit) {
      const crit = this.rng() * 100 < fc.strike.crit;
      const dmg = crit ? Math.round(fc.strike.dmg * 1.6) : fc.strike.dmg;
      this.hurt(defender, dmg, events, crit ? 'crit' : 'hit');
      this.log.push(`${attacker.name} ${crit ? 'crits' : 'hits'} ${defender.name} for ${dmg}.`);
      if (attacker.splash > 0) {
        for (const u of this.units.filter((v) => v.alive && v.side === defender.side
          && v.id !== defender.id && manhattan(v.x, v.y, defender.x, defender.y) === 1)) {
          this.hurt(u, attacker.splash, events, 'splash');
          this.log.push(`Embers scorch ${u.name} for ${attacker.splash}.`);
        }
      }
      this.gainXp(attacker, defender.alive ? 34 : 70, events);
    } else {
      events.push({ type: 'miss', unitId: defender.id, x: defender.x, y: defender.y });
      this.log.push(`${attacker.name} misses ${defender.name}.`);
      this.gainXp(attacker, 12, events);
    }
    // Counterattack: defender still standing and attacker inside its range.
    if (defender.alive && fc.counter) {
      events.push({ type: 'attack', unitId: defender.id, targetId: attacker.id,
        fromX: defender.x, fromY: defender.y, toX: attacker.x, toY: attacker.y, counter: true });
      if (this.rng() * 100 < fc.counter.hit) {
        const crit = this.rng() * 100 < fc.counter.crit;
        const dmg = crit ? Math.round(fc.counter.dmg * 1.6) : fc.counter.dmg;
        this.hurt(attacker, dmg, events, crit ? 'crit' : 'hit');
        this.log.push(`${defender.name} counters for ${dmg}.`);
      } else {
        events.push({ type: 'miss', unitId: attacker.id, x: attacker.x, y: attacker.y });
        this.log.push(`${defender.name}'s counter misses.`);
      }
    }
    this.checkEnd();
    return events;
  }

  healUnit(healer, ally) {
    if (this.over || !healer.alive || !ally.alive || healer.heal <= 0) return null;
    if (this.active()?.id !== healer.id || ally.side !== healer.side) return null;
    const d = manhattan(healer.x, healer.y, ally.x, ally.y);
    if (d < 1 || d > 2 || ally.hp >= ally.maxHp) return null;
    const amount = Math.min(healer.heal, ally.maxHp - ally.hp);
    ally.hp += amount;
    const events = [{ type: 'heal', unitId: ally.id, amount, x: ally.x, y: ally.y }];
    this.log.push(`${healer.name} mends ${ally.name} for ${amount}.`);
    this.gainXp(healer, 40, events);
    return events;
  }

  // End the active unit's activation; rebuild the queue each new round.
  endActivation() {
    const unit = this.active();
    if (unit) unit.acted = true;
    this.queue.shift();
    this.activations += 1;
    this.checkEnd();
    if (!this.over && this.queue.filter((id) => this.byId(id)?.alive).length === 0) {
      this.round += 1;
      for (const u of this.units) u.acted = false;
      this.queue = this.initiativeOrder();
      this.log.push(`— Round ${this.round} —`);
    }
    return this.active();
  }

  checkEnd() {
    if (this.over) return this.over;
    if (this.living('enemy').length === 0) this.over = 'victory';
    else if (this.living('player').length === 0) this.over = 'defeat';
    if (this.over) this.log.push(this.over === 'victory' ? 'The field is yours.' : 'The banner falls.');
    return this.over;
  }

  score() {
    const standing = this.living('player');
    const hpFrac = standing.reduce((s, u) => s + u.hp / u.maxHp, 0) / 5;
    const base = this.over === 'victory' ? 1000 : 200;
    const total = Math.round(base + standing.length * 160 + hpFrac * 300
      - Math.max(0, this.round - 6) * 45 + this.campaignScore);
    const rank = this.over !== 'victory' ? '—'
      : total >= 2100 ? 'S' : total >= 1750 ? 'A' : total >= 1400 ? 'B' : 'C';
    return { total, rank, standing: standing.length, rounds: this.round };
  }

  snapshot() {
    return {
      seed: this.seed, map: this.map.name, round: this.round,
      activations: this.activations, over: this.over,
      activeId: this.active()?.id ?? null,
      units: this.units.map((u) => ({ id: u.id, name: u.name, cls: u.cls, side: u.side,
        x: u.x, y: u.y, hp: u.hp, maxHp: u.maxHp, alive: u.alive, level: u.level })),
      log: [...this.log],
    };
  }
}
