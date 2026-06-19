// scripts/extract-pk-data.mjs
//
// One-shot extractor: reads PKCalc's data files (sibling clone at ../PKCalc)
// and emits src/data/pk-data.mjs in the engine's `Mon` / `Move` shape.
//
// PKCalc data layout discovered post-clone (IMPLEMENTATION_PLAN §9 resolved):
//   ../PKCalc/src/js/data/dex/species.js     → `const SPECIES = {...}` (PK dex with PK base stats)
//   ../PKCalc/src/js/data/dex/moves.js       → `const MOVES   = {...}` (PK move data)
//   ../PKCalc/src/js/data/sets.js            → `const SETDEX_PK = {...}` (per-trainer Pokémon sets)
//   ../PKCalc/src/js/data/trainer_flags.js   → `const TRAINER_AI_FLAGS_PK = {...}` (11 AI flags per trainer)
//
// All four files are browser globals (`const FOO = {...};` with no exports),
// so we evaluate them in a Node `vm` sandbox to pull the bindings out.
//
// Scope (locked with user): just the 6 mons needed by today's golden cases —
// Gyarados, Garchomp, Donphan, Gengar, Snorlax, Blissey. Extending later is
// adding entries to MON_RECIPES below.
//
// Effect tags: PKCalc moves carry prose `effect` strings, not the engine's
// tag system (`damage`, `recovery`, `highcrit`, ...). We maintain a small
// hand-curated map (EFFECT_BY_MOVE_ID) keyed by move id. Adding a move that
// the engine needs to reason about = add one entry to that map. Moves not in
// the map default to `damage` (or `status` if category is status), which is
// what the engine treats as a vanilla attack.

import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PKCALC = resolve(ROOT, '../../PKCalc');
const OUT = resolve(ROOT, '../src/data/pk-data.mjs');

// --- load PKCalc data ---------------------------------------------------------

function loadGlobal(path, name) {
  // PKCalc data files declare browser globals as `const NAME = {...};`. In a
  // vm script, top-level `const` is lexical and doesn't reach the sandbox
  // object, so we rewrite the leading binding to a global assignment.
  const src = readFileSync(path, 'utf8').replace(
    new RegExp(`^const\\s+${name}\\s*=`),
    `globalThis.${name} =`,
  );
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  if (!(name in ctx)) throw new Error(`expected global ${name} in ${path}`);
  return ctx[name];
}

const SPECIES = loadGlobal(`${PKCALC}/src/js/data/dex/species.js`, 'SPECIES');
const MOVES   = loadGlobal(`${PKCALC}/src/js/data/dex/moves.js`,   'MOVES');
const SETDEX  = loadGlobal(`${PKCALC}/src/js/data/sets.js`,        'SETDEX_PK');
const FLAGS   = loadGlobal(`${PKCALC}/src/js/data/trainer_flags.js`, 'TRAINER_AI_FLAGS_PK');

// --- effect-tag mapping -------------------------------------------------------

// Tags the engine's scoring modules look for (see src/modules/*.mjs).
// Extend this as new moves enter the corpus; one entry per move id.
const EFFECT_BY_MOVE_ID = {
  // Recovery
  rest: 'recovery', recover: 'recovery', roost: 'recovery',
  synthesis: 'recovery', softboiled: 'recovery', milkdrink: 'recovery',
  slackoff: 'recovery', moonlight: 'recovery', morningsun: 'recovery',

  // High-crit damaging moves (Expert flag "highcrit" routine)
  slash: 'highcrit', crosspoison: 'highcrit', stoneedge: 'highcrit',
  airslash: 'highcrit', nightslash: 'highcrit', psychocut: 'highcrit',
  shadowclaw: 'highcrit', drillpeck: 'highcrit',

  // Paralysis inducers
  thunderwave: 'paralysis', stunspore: 'paralysis', glare: 'paralysis',

  // Sleep / poison / burn (engine reads these via STATUS_INDUCERS in basic.mjs)
  sleeppowder: 'sleep', spore: 'sleep', hypnosis: 'sleep', sing: 'sleep',
  toxic: 'poison', poisonpowder: 'poison',
  willowisp: 'burn',

  // Stat boost moves — the engine's `basic` module reads `move.stat` for the
  // capped-boost check. `dragondance` boosts atk+spe; we record `spe` as the
  // primary because Dragon Dance's strategic value is the speed tier.
  dragondance: { effect: 'statboost', stat: 'spe' },
  swordsdance: { effect: 'statboost', stat: 'atk' },
  bulkup:      { effect: 'statboost', stat: 'atk' },
  nastyplot:   { effect: 'statboost', stat: 'spa' },
  calmmind:    { effect: 'statboost', stat: 'spa' },
  agility:     { effect: 'statboost', stat: 'spe' },
  rockpolish:  { effect: 'statboost', stat: 'spe' },
  irondefense: { effect: 'statboost', stat: 'def' },
  amnesia:     { effect: 'statboost', stat: 'spd' },

  // Self-damaging / priority routines flagged by evalAtt + expert
  selfdestruct: 'selfdestruct', explosion: 'selfdestruct',
  focuspunch: 'focuspunch',
  suckerpunch: 'suckerpunch',
  futuresight: 'futuresight', doomdesire: 'futuresight',
};

function effectTagFor(moveId, category) {
  const entry = EFFECT_BY_MOVE_ID[moveId];
  if (entry) return typeof entry === 'string' ? { effect: entry } : entry;
  if (category === 'status') return { effect: 'status' };
  return { effect: 'damage' };
}

// --- helpers ------------------------------------------------------------------

// Map PKCalc lowercase type ids to the engine's Capitalized type names.
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Convert PKCalc ability id ("thickfat") to PS-style spaced ("Thick Fat").
// We only need a few; PKCalc itself doesn't carry the display name.
const ABILITY_DISPLAY = {
  thickfat: 'Thick Fat', intimidate: 'Intimidate', sandveil: 'Sand Veil',
  sturdy: 'Sturdy', levitate: 'Levitate', naturalcure: 'Natural Cure',
  battlearmor: 'Battle Armor',
};
const abilityDisplay = (id) => ABILITY_DISPLAY[id] || id;

// PKCalc IV keys use 2-letter codes (at/df/hp/sa/sd/sp). Map to our stat keys.
const IV_KEY = { hp: 'hp', at: 'atk', df: 'def', sa: 'spa', sd: 'spd', sp: 'spe' };

// Gen-4 nature multipliers. Returns { stat: 1.1 | 0.9 } map.
const NATURE_MODS = {
  // attack-boosting
  Lonely:  { atk: 1.1, def: 0.9 }, Brave: { atk: 1.1, spe: 0.9 },
  Adamant: { atk: 1.1, spa: 0.9 }, Naughty: { atk: 1.1, spd: 0.9 },
  // defense-boosting
  Bold:    { def: 1.1, atk: 0.9 }, Relaxed: { def: 1.1, spe: 0.9 },
  Impish:  { def: 1.1, spa: 0.9 }, Lax:     { def: 1.1, spd: 0.9 },
  // speed-boosting
  Timid:   { spe: 1.1, atk: 0.9 }, Hasty:   { spe: 1.1, def: 0.9 },
  Jolly:   { spe: 1.1, spa: 0.9 }, Naive:   { spe: 1.1, spd: 0.9 },
  // spa-boosting
  Modest:  { spa: 1.1, atk: 0.9 }, Mild:    { spa: 1.1, def: 0.9 },
  Quiet:   { spa: 1.1, spe: 0.9 }, Rash:    { spa: 1.1, spd: 0.9 },
  // spd-boosting
  Calm:    { spd: 1.1, atk: 0.9 }, Gentle:  { spd: 1.1, def: 0.9 },
  Sassy:   { spd: 1.1, spe: 0.9 }, Careful: { spd: 1.1, spa: 0.9 },
  // neutral
  Hardy: {}, Docile: {}, Bashful: {}, Quirky: {}, Serious: {},
};
const natureMult = (nature, stat) => (NATURE_MODS[nature]?.[stat]) ?? 1;

// Gen-4 stat formula. PKCalc sets don't include EVs; we assume 0 EVs (no
// trainer-Pokémon explicit EV training in PK by default). Documented in the
// emitted file.
function computeStat(stat, base, iv, level, nature) {
  if (stat === 'hp') {
    return Math.floor(((2 * base + iv) * level) / 100) + level + 10;
  }
  const raw = Math.floor(((2 * base + iv) * level) / 100) + 5;
  return Math.floor(raw * natureMult(nature, stat));
}

function buildMon(speciesName, set, { hpFraction = 1 } = {}) {
  const speciesId = speciesName.toLowerCase();
  const sp = SPECIES[speciesId];
  if (!sp) throw new Error(`species not in PKCalc dex: ${speciesName}`);

  const ivs = {};
  for (const [pkKey, ourKey] of Object.entries(IV_KEY)) ivs[ourKey] = set.ivs[pkKey];

  const stats = {};
  for (const stat of ['hp', 'atk', 'def', 'spa', 'spd', 'spe']) {
    stats[stat] = computeStat(stat, sp.baseStats[stat], ivs[stat], set.level, set.nature);
  }

  const moves = set.moves.map((moveDisplayName) => {
    const moveId = moveDisplayName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const mv = MOVES[moveId];
    if (!mv) throw new Error(`move not in PKCalc dex: ${moveDisplayName} (id ${moveId})`);
    const categoryMap = { physical: 'phys', special: 'spec', status: 'status' };
    const { effect, stat } = effectTagFor(moveId, mv.category);
    const out = {
      name: mv.name,
      type: cap(mv.type),
      power: mv.basePower,
      category: categoryMap[mv.category],
      priority: mv.priority,
      effect,
    };
    if (stat) out.stat = stat;
    return out;
  });

  return {
    name: sp.name,
    level: set.level,
    types: sp.types.map(cap),
    ability: abilityDisplay(set.ability ? set.ability.toLowerCase().replace(/\s+/g, '') : sp.abilities[0]),
    item: set.item || null,
    status: 'none',
    boosts: {},
    stats,
    cur: { hp: Math.floor(stats.hp * hpFraction) },
    moves,
  };
}

// --- recipes: which trainer's set to use for each mon -------------------------
//
// Picked to closely echo the original sample-data scenarios while using real
// PK numbers. "Galactic Titan #1" Gyarados has DD/Ice Fang/Waterfall/EQ — the
// closest real match to the original DD/Ice Fang/Waterfall/Bounce intent.

const MON_RECIPES = [
  { exportName: 'gyarados', species: 'Gyarados', trainer: 'Galactic Titan #1' },
  { exportName: 'garchomp', species: 'Garchomp', trainer: null, hpFraction: 150/180 }, // weakened
  { exportName: 'donphan',  species: 'Donphan',  trainer: 'Roughneck Rafael' },        // EQ + Stone Edge (highcrit)
  { exportName: 'gengar',   species: 'Gengar',   trainer: null },                       // your Levitate wall
  // PK has no Snorlax set with Rest; Slack Off triggers the same Expert recovery
  // routine, which is what the at-full-HP test actually validates.
  { exportName: 'snorlax',  species: 'Snorlax',  trainer: 'Galactic Ganymede #2' },     // Slack Off + Body Slam
  { exportName: 'blissey',  species: 'Blissey',  trainer: null },                       // your special wall
];

// For mons without a trainer (your team), pick a sensible "your-side" set.
// We hand-pick level 50 mons with default natures/IVs.
const PLAYER_SETS = {
  Garchomp: { level: 50, nature: 'Hardy', ivs: { at:31, df:31, hp:31, sa:31, sd:31, sp:31 }, ability: 'sandveil', item: null, moves: ['Earthquake', 'Outrage', 'Stone Edge', 'Swords Dance'] },
  Gengar:   { level: 50, nature: 'Timid', ivs: { at:31, df:31, hp:31, sa:31, sd:31, sp:31 }, ability: 'levitate', item: null, moves: ['Shadow Ball', 'Sludge Bomb', 'Focus Blast', 'Thunderbolt'] },
  Blissey:  { level: 50, nature: 'Bold',  ivs: { at:31, df:31, hp:31, sa:31, sd:31, sp:31 }, ability: 'naturalcure', item: null, moves: ['Seismic Toss', 'Soft-Boiled', 'Thunder Wave', 'Toxic'] },
};

// --- emit ---------------------------------------------------------------------

function emitMon(recipe) {
  const set = recipe.trainer
    ? SETDEX[recipe.species]?.[recipe.trainer]
    : PLAYER_SETS[recipe.species];
  if (!set) throw new Error(`no set found: ${recipe.species} / ${recipe.trainer}`);

  const mon = buildMon(recipe.species, set, { hpFraction: recipe.hpFraction || 1 });

  // Pretty-print as a JS literal (not JSON — keeps it readable + editable).
  const moveLines = mon.moves
    .map((m) => '    ' + JSON.stringify(m))
    .join(',\n');
  return `export const ${recipe.exportName} = mon({
  name: ${JSON.stringify(mon.name)},
  level: ${mon.level},
  types: ${JSON.stringify(mon.types)},
  ability: ${JSON.stringify(mon.ability)},
  item: ${JSON.stringify(mon.item)},
  stats: ${JSON.stringify(mon.stats)},
  cur: ${JSON.stringify(mon.cur)},
  moves: [
${moveLines}
  ],
});`;
}

const header = `// src/data/pk-data.mjs — REAL Platinum Kaizo data.
// Generated by scripts/extract-pk-data.mjs from a sibling clone of PKCalc.
// Do not edit by hand; re-run the extractor when new mons are added.
//
// Stats computed with Gen-4 formula, 0 EVs (PKCalc trainer sets do not encode
// EVs). For player-team mons (Garchomp, Gengar, Blissey) the set is hand-picked
// in scripts/extract-pk-data.mjs PLAYER_SETS — the engine doesn't read player
// moves for AI scoring, but the stat block is real.

const mon = (o) => ({ status: 'none', boosts: {}, item: null, ...o });
`;

const trainerFlagsExport = `// Per-trainer AI flag bitmasks lifted from PKCalc TRAINER_AI_FLAGS_PK.
// Each value is the list of module names the predictor should run for that
// trainer. Pass via { flags: trainerFlags[<trainer>] } when scoring.
// PKCalc names map 1:1 to our module ids (lowercased): Basic→basic, etc.
export const trainerFlags = ${JSON.stringify(compileTrainerFlags(), null, 2)};
`;

function compileTrainerFlags() {
  const FLAG_TO_MODULE = {
    Basic: 'basic', EvaluateAttack: 'evalAtt', Expert: 'expert',
    Setup: 'setup', Risky: 'risky', DamagePriority: 'damagePriority',
    BatonPass: 'batonPass', TagStrategy: 'tagStrategy', CheckHP: 'checkHp',
    Weather: 'weather', Harassment: 'harassment',
  };
  const out = {};
  for (const [trainer, bits] of Object.entries(FLAGS)) {
    const enabled = [];
    for (const [pkFlag, moduleId] of Object.entries(FLAG_TO_MODULE)) {
      if (bits[pkFlag]) enabled.push(moduleId);
    }
    out[trainer] = enabled;
  }
  return out;
}

const monBlocks = MON_RECIPES.map(emitMon).join('\n\n');
const body = `${header}\n${monBlocks}\n\n${trainerFlagsExport}`;

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, body);
console.log(`wrote ${OUT}`);
console.log(`  ${MON_RECIPES.length} mons, ${Object.keys(FLAGS).length} trainer flag entries`);
