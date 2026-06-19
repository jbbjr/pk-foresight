// sample-data.mjs — hand-built mons for the golden scenarios.
// In the real tool these come from PKCalc's trainer sets + your entered team.

const mon = (o) => ({ status: 'none', boosts: {}, item: null, ...o });

// --- Scenario 1: Gyarados vs a weakened Garchomp (Ice Fang is 4x and KOs) ---
export const gyarados = mon({
  name: 'Gyarados', level: 50, types: ['Water', 'Flying'], ability: 'Intimidate',
  stats: { hp: 170, atk: 130, def: 100, spa: 80, spd: 110, spe: 101 },
  cur: { hp: 170 },
  moves: [
    { name: 'Waterfall',    type: 'Water',  power: 80, category: 'phys',   priority: 0, effect: 'damage' },
    { name: 'Ice Fang',     type: 'Ice',    power: 65, category: 'phys',   priority: 0, effect: 'damage' },
    { name: 'Bounce',       type: 'Flying', power: 85, category: 'phys',   priority: 0, effect: 'damage' },
    { name: 'Dragon Dance', type: 'Normal', power: 0,  category: 'status', priority: 0, effect: 'statboost', stat: 'spe' },
  ],
});
export const garchomp = mon({
  name: 'Garchomp', level: 50, types: ['Dragon', 'Ground'], ability: 'Sand Veil',
  stats: { hp: 180, atk: 150, def: 95, spa: 90, spd: 85, spe: 102 },
  cur: { hp: 150 }, // weakened: 4x Ice Fang will KO, neutral hits won't
});

// --- Scenario 2: Donphan into a Levitate Gengar (Earthquake is nullified) ---
export const donphan = mon({
  name: 'Donphan', level: 50, types: ['Ground'], ability: 'Sturdy',
  stats: { hp: 180, atk: 120, def: 120, spa: 60, spd: 60, spe: 50 },
  cur: { hp: 180 },
  moves: [
    { name: 'Earthquake', type: 'Ground', power: 100, category: 'phys', priority: 0, effect: 'damage' },
    { name: 'Rock Slide', type: 'Rock',   power: 75,  category: 'phys', priority: 0, effect: 'highcrit' },
  ],
});
export const gengar = mon({
  name: 'Gengar', level: 50, types: ['Ghost', 'Poison'], ability: 'Levitate',
  stats: { hp: 140, atk: 65, def: 60, spa: 130, spd: 75, spe: 110 },
  cur: { hp: 140 },
});

// --- Scenario 3: Snorlax at full HP with Rest available (recovery is wasted) ---
export const snorlax = mon({
  name: 'Snorlax', level: 50, types: ['Normal'], ability: 'Thick Fat',
  stats: { hp: 280, atk: 110, def: 65, spa: 65, spd: 110, spe: 30 },
  cur: { hp: 280 },
  moves: [
    { name: 'Body Slam', type: 'Normal', power: 85, category: 'phys',   priority: 0, effect: 'damage' },
    { name: 'Rest',      type: 'Normal', power: 0,  category: 'status', priority: 0, effect: 'recovery' },
  ],
});
export const blissey = mon({
  name: 'Blissey', level: 50, types: ['Normal'], ability: 'Natural Cure',
  stats: { hp: 350, atk: 10, def: 45, spa: 75, spd: 135, spe: 55 },
  cur: { hp: 350 },
});
