// Static design data: terrain table, unit classes and the two battle maps.
// Everything the engine and renderer agree on lives here, nowhere else.

// Terrain: move cost to enter (Infinity = blocked), defense (flat damage
// soaked), evade (hit-chance penalty for attackers), label for the HUD.
export const TERRAIN = {
  '.': { name: 'Embergrass', cost: 1, def: 0, evade: 0 },
  '=': { name: 'Old Road', cost: 1, def: 0, evade: 0 },
  'F': { name: 'Duskwood', cost: 2, def: 2, evade: 15 },
  'H': { name: 'High Ground', cost: 2, def: 2, evade: 5 },
  'R': { name: 'Ruins', cost: 2, def: 3, evade: 10 },
  'B': { name: 'Stone Bridge', cost: 1, def: 0, evade: 0 },
  '~': { name: 'River', cost: Infinity, def: 0, evade: 0 },
  'M': { name: 'Crag', cost: Infinity, def: 0, evade: 0 },
  '#': { name: 'Broken Wall', cost: Infinity, def: 0, evade: 0 },
};

// Unit classes. rng = [min, max] attack distance (Manhattan). heal > 0 marks
// a healer; splash = damage dealt to enemies beside the target; flank =
// bonus damage when an ally also stands next to the target.
export const CLASSES = {
  knight:  { label: 'Knight',   hp: 36, mov: 4, rng: [1, 1], atk: 13, def: 6, spd: 5, crit: 8 },
  archer:  { label: 'Archer',   hp: 23, mov: 4, rng: [2, 3], atk: 12, def: 3, spd: 8, crit: 15 },
  mage:    { label: 'Embermage', hp: 21, mov: 4, rng: [1, 2], atk: 15, def: 2, spd: 6, crit: 10, splash: 4 },
  cleric:  { label: 'Cleric',   hp: 24, mov: 4, rng: [1, 2], atk: 8, def: 3, spd: 7, crit: 5, heal: 15 },
  cavalry: { label: 'Lancer',   hp: 29, mov: 6, rng: [1, 1], atk: 12, def: 4, spd: 9, crit: 12, flank: 4 },
  brute:   { label: 'Ash Brute', hp: 28, mov: 4, rng: [1, 1], atk: 12, def: 4, spd: 4, crit: 8 },
  skirm:   { label: 'Cinder Skirmisher', hp: 21, mov: 5, rng: [1, 1], atk: 10, def: 3, spd: 9, crit: 18, flank: 3 },
  hexer:   { label: 'Hexer',    hp: 18, mov: 4, rng: [1, 2], atk: 12, def: 2, spd: 6, crit: 10, splash: 3 },
  spitter: { label: 'Ash Spitter', hp: 20, mov: 4, rng: [2, 3], atk: 9, def: 2, spd: 7, crit: 10 },
  boss:    { label: 'Ashen Warlord', hp: 42, mov: 4, rng: [1, 2], atk: 14, def: 6, spd: 6, crit: 14 },
  warden:  { label: 'Grave Warden', hp: 38, mov: 4, rng: [1, 1], atk: 14, def: 7, spd: 5, crit: 10 },
};

export const MAPS = [
  {
    name: 'The Ashen Ford',
    objective: 'Rout the Ashen Host',
    rows: [
      '..F....~~..F',
      '.F..HH.~~.R.',
      '....HH.BB...',
      '.R...F.BB.F.',
      '...F...~~...',
      '..==F..~~.H.',
      '.F.==..~~HH.',
      '...==F.BB...',
      '..F....~~.R.',
    ],
    player: [
      ['knight', 'Ser Branna', 1, 4],
      ['archer', 'Wren', 0, 2],
      ['mage', 'Odric', 0, 6],
      ['cleric', 'Sister Mael', 1, 7],
      ['cavalry', 'Tomas', 2, 5],
    ],
    enemy: [
      ['boss', 'Vharok', 10, 4],
      ['brute', 'Ghor', 9, 3],
      ['brute', 'M Urz', 9, 6],
      ['skirm', 'Pell', 9, 1],
      ['hexer', 'Sable', 11, 6],
      ['spitter', 'Isk', 11, 2],
      ['skirm', 'Rusk', 8, 7],
    ],
  },
  {
    name: 'Ruins of the Ninth Bell',
    objective: 'Break the Grave Warden',
    rows: [
      '.F..M....F..',
      '..R.M..R....',
      '.F....#..H..',
      '...FF.#.HH..',
      '.R....#...R.',
      '...==...F...',
      '.H.==.FF....',
      '.HH...R..F..',
      '..F....M....',
    ],
    player: [
      ['knight', 'Ser Branna', 1, 4],
      ['archer', 'Wren', 0, 1],
      ['mage', 'Odric', 0, 7],
      ['cleric', 'Sister Mael', 1, 6],
      ['cavalry', 'Tomas', 2, 3],
    ],
    enemy: [
      ['warden', 'The Warden', 10, 4],
      ['brute', 'Ghor', 9, 2],
      ['hexer', 'Sable', 11, 5],
      ['spitter', 'Isk', 10, 1],
      ['skirm', 'Pell', 8, 6],
      ['skirm', 'Rusk', 8, 3],
      ['brute', 'M Urz', 9, 7],
    ],
  },
];
