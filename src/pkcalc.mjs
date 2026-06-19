// src/pkcalc.mjs — shared PKCalc data loader + Mon builder.
//
// Used by:
//   - scripts/extract-pk-data.mjs (offline, freezes data into src/data/pk-data.mjs)
//   - scripts/simulate.mjs        (online, builds player mons from a Showdown paste)
//
// Depends on a sibling clone at ../PKCalc. Plan §6 calls PKCalc "the only
// external dependency"; this module is the place that touches it.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PKCALC = resolve(ROOT, '../../PKCalc');

// --- raw data loading ---------------------------------------------------------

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

export const SPECIES = loadGlobal(`${PKCALC}/src/js/data/dex/species.js`, 'SPECIES');
export const MOVES   = loadGlobal(`${PKCALC}/src/js/data/dex/moves.js`,   'MOVES');
export const SETDEX  = loadGlobal(`${PKCALC}/src/js/data/sets.js`,        'SETDEX_PK');
export const FLAGS   = loadGlobal(`${PKCALC}/src/js/data/trainer_flags.js`, 'TRAINER_AI_FLAGS_PK');

// --- effect-tag mapping -------------------------------------------------------

// Tags the engine's scoring modules look for (see src/modules/*.mjs).
// Extend as new moves enter the corpus; one entry per move id.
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

  // Stat boost moves — basic module reads `move.stat` for the capped-boost check.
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

export function effectTagFor(moveId, category) {
  const entry = EFFECT_BY_MOVE_ID[moveId];
  if (entry) return typeof entry === 'string' ? { effect: entry } : entry;
  if (category === 'status') return { effect: 'status' };
  return { effect: 'damage' };
}

// --- naming / display helpers -------------------------------------------------

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const ABILITY_DISPLAY = {
  thickfat: 'Thick Fat', intimidate: 'Intimidate', sandveil: 'Sand Veil',
  sturdy: 'Sturdy', levitate: 'Levitate', naturalcure: 'Natural Cure',
  battlearmor: 'Battle Armor', rockhead: 'Rock Head', solidrock: 'Solid Rock',
  cutecharm: 'Cute Charm', limber: 'Limber', swiftswim: 'Swift Swim',
  flamebody: 'Flame Body', gluttony: 'Gluttony', simple: 'Simple',
  innerfocus: 'Inner Focus', icebody: 'Ice Body', roughskin: 'Rough Skin',
  compoundeyes: 'Compound Eyes',
};
export const abilityDisplay = (id) => ABILITY_DISPLAY[id] || id;

const IV_KEY = { hp: 'hp', at: 'atk', df: 'def', sa: 'spa', sd: 'spd', sp: 'spe' };

// Gen-4 nature multipliers.
const NATURE_MODS = {
  Lonely:  { atk: 1.1, def: 0.9 }, Brave: { atk: 1.1, spe: 0.9 },
  Adamant: { atk: 1.1, spa: 0.9 }, Naughty: { atk: 1.1, spd: 0.9 },
  Bold:    { def: 1.1, atk: 0.9 }, Relaxed: { def: 1.1, spe: 0.9 },
  Impish:  { def: 1.1, spa: 0.9 }, Lax:     { def: 1.1, spd: 0.9 },
  Timid:   { spe: 1.1, atk: 0.9 }, Hasty:   { spe: 1.1, def: 0.9 },
  Jolly:   { spe: 1.1, spa: 0.9 }, Naive:   { spe: 1.1, spd: 0.9 },
  Modest:  { spa: 1.1, atk: 0.9 }, Mild:    { spa: 1.1, def: 0.9 },
  Quiet:   { spa: 1.1, spe: 0.9 }, Rash:    { spa: 1.1, spd: 0.9 },
  Calm:    { spd: 1.1, atk: 0.9 }, Gentle:  { spd: 1.1, def: 0.9 },
  Sassy:   { spd: 1.1, spe: 0.9 }, Careful: { spd: 1.1, spa: 0.9 },
  Hardy: {}, Docile: {}, Bashful: {}, Quirky: {}, Serious: {},
};
const natureMult = (nature, stat) => (NATURE_MODS[nature]?.[stat]) ?? 1;

// Gen-4 stat formula.
export function computeStat(stat, base, iv, ev, level, nature) {
  if (stat === 'hp') {
    return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + level + 10;
  }
  const raw = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + 5;
  return Math.floor(raw * natureMult(nature, stat));
}

// --- mon builder --------------------------------------------------------------

// Showdown sometimes uses post-Gen-4 names. PKCalc keeps Gen-4 ids.
const MOVE_ALIAS = {
  feintattack: 'faintattack',
};
const moveId = (displayName) => {
  const id = displayName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return MOVE_ALIAS[id] || id;
};

// Build an engine Mon from species + a set-like object. `set` shape:
//   { ability, item, level, nature, moves: string[], ivs: {hp,atk,def,spa,spd,spe}|{at,df,...}, evs?: same shape }
// PKCalc uses 2-letter IV keys (at/df/...) and no EVs. Showdown paste uses
// engine-style keys (hp/atk/...) with 0 defaults. Both forms accepted.
export function buildMon(speciesName, set, { hpFraction = 1, hpCurrent = null } = {}) {
  const speciesId = speciesName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const sp = SPECIES[speciesId];
  if (!sp) throw new Error(`species not in PKCalc dex: ${speciesName}`);

  const ivs = {};
  for (const stat of ['hp', 'atk', 'def', 'spa', 'spd', 'spe']) {
    if (set.ivs && stat in set.ivs) ivs[stat] = set.ivs[stat];
    else if (set.ivs && IV_KEY) {
      const pkKey = Object.entries(IV_KEY).find(([_, v]) => v === stat)?.[0];
      ivs[stat] = pkKey && set.ivs[pkKey] !== undefined ? set.ivs[pkKey] : 0;
    } else ivs[stat] = 31;
  }
  const evs = {};
  for (const stat of ['hp', 'atk', 'def', 'spa', 'spd', 'spe']) evs[stat] = set.evs?.[stat] ?? 0;

  const stats = {};
  for (const stat of ['hp', 'atk', 'def', 'spa', 'spd', 'spe']) {
    stats[stat] = computeStat(stat, sp.baseStats[stat], ivs[stat], evs[stat], set.level, set.nature || 'Hardy');
  }

  const moves = (set.moves || []).map((moveDisplayName) => {
    const id = moveId(moveDisplayName);
    const mv = MOVES[id];
    if (!mv) throw new Error(`move not in PKCalc dex: ${moveDisplayName} (id ${id})`);
    const categoryMap = { physical: 'phys', special: 'spec', status: 'status' };
    const { effect, stat } = effectTagFor(id, mv.category);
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

  const abilityId = set.ability ? set.ability.toLowerCase().replace(/[^a-z0-9]/g, '') : sp.abilities[0];

  return {
    name: sp.name,
    level: set.level,
    types: sp.types.map(cap),
    ability: abilityDisplay(abilityId),
    item: set.item || null,
    status: 'none',
    boosts: {},
    stats,
    cur: { hp: hpCurrent != null ? hpCurrent : Math.floor(stats.hp * hpFraction) },
    moves,
  };
}

// Convenience: pull a PKCalc trainer's set for a given species.
export function trainerSet(species, trainer) {
  return SETDEX[species]?.[trainer] || null;
}

// PKCalc → engine module-name mapping for the 11 AI flags.
const FLAG_TO_MODULE = {
  Basic: 'basic', EvaluateAttack: 'evalAtt', Expert: 'expert',
  Setup: 'setup', Risky: 'risky', DamagePriority: 'damagePriority',
  BatonPass: 'batonPass', TagStrategy: 'tagStrategy', CheckHP: 'checkHp',
  Weather: 'weather', Harassment: 'harassment',
};

export function flagsForTrainer(trainer) {
  const bits = FLAGS[trainer];
  if (!bits) return null;
  const enabled = [];
  for (const [pkFlag, moduleId] of Object.entries(FLAG_TO_MODULE)) {
    if (bits[pkFlag]) enabled.push(moduleId);
  }
  return enabled;
}
