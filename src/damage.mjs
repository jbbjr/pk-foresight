// damage.mjs — placeholder calc + type chart.
// REPLACE the damage internals with a binding to PKCalc's calculate().
// The two exported views (aiDamage / realDamage) are the contract the rest of
// the engine depends on, so swapping the internals later changes nothing above.

// Minimal Gen-4 type chart: attackType -> { defenderType: multiplier }.
// Only non-1.0 entries are listed; anything absent is 1.0.
const CHART = {
  Normal:   { Ghost: 0, Rock: 0.5, Steel: 0.5 },
  Water:    { Fire: 2, Ground: 2, Rock: 2, Water: 0.5, Grass: 0.5, Dragon: 0.5 },
  Ice:      { Grass: 2, Ground: 2, Flying: 2, Dragon: 2, Fire: 0.5, Water: 0.5, Ice: 0.5, Steel: 0.5 },
  Flying:   { Grass: 2, Fighting: 2, Bug: 2, Electric: 0.5, Rock: 0.5, Steel: 0.5 },
  Ground:   { Fire: 2, Electric: 2, Poison: 2, Rock: 2, Steel: 2, Grass: 0.5, Bug: 0.5, Flying: 0 },
  Rock:     { Fire: 2, Ice: 2, Flying: 2, Bug: 2, Fighting: 0.5, Ground: 0.5, Steel: 0.5 },
  Ghost:    { Ghost: 2, Psychic: 2, Normal: 0, Dark: 0.5 },
  Fire:     { Grass: 2, Ice: 2, Bug: 2, Steel: 2, Fire: 0.5, Water: 0.5, Rock: 0.5, Dragon: 0.5 },
  Electric: { Water: 2, Flying: 2, Electric: 0.5, Grass: 0.5, Dragon: 0.5, Ground: 0 },
  Fighting: { Normal: 2, Ice: 2, Rock: 2, Dark: 2, Steel: 2, Flying: 0.5, Poison: 0.5, Bug: 0.5, Psychic: 0.5, Ghost: 0 },
};

function typeMult(moveType, defenderType) {
  const row = CHART[moveType];
  if (!row) return 1;
  return defenderType in row ? row[defenderType] : 1;
}

// The AI's effectiveness multiplier. STAB is intentionally omitted (see plan §6).
// The AI "cheats" to see a handful of damage-nullifying abilities directly.
export function aiEffectiveness(moveType, defender) {
  // Ability cheat: the effectiveness check sees Levitate/Wonder Guard etc.
  if (moveType === 'Ground' && defender.ability === 'Levitate') return 0;
  return defender.types.reduce((m, t) => m * typeMult(moveType, t), 1);
}

// Real effectiveness for player-facing answers (same chart; STAB handled in realDamage).
export function realEffectiveness(moveType, defender) {
  return aiEffectiveness(moveType, defender);
}

// Core Gen-4 damage number WITHOUT output multipliers (no STAB / type / crit / random).
function baseDamage(move, attacker, defender) {
  if (move.category === 'status') return 0;
  const A = move.category === 'phys' ? attacker.stats.atk : attacker.stats.spa;
  const D = move.category === 'phys' ? defender.stats.def : defender.stats.spd;
  const lvlFactor = (2 * attacker.level) / 5 + 2;
  return Math.floor((Math.floor((lvlFactor * move.power * A) / D) / 50) + 2);
}

// AI damage view: raw base damage * AI effectiveness (STAB omitted). Plan §6.
export function aiDamage(move, attacker, defender) {
  if (move.category === 'status') return 0;
  return baseDamage(move, attacker, defender) * aiEffectiveness(move.type, defender);
}

// Player-facing damage (max roll): includes STAB + type effectiveness.
// Kept simple; swap for PKCalc for exact rolls/ranges.
export function realDamage(move, attacker, defender) {
  if (move.category === 'status') return 0;
  const stab = attacker.types.includes(move.type) ? 1.5 : 1;
  return Math.floor(baseDamage(move, attacker, defender) * stab * realEffectiveness(move.type, defender));
}

export const calc = { aiEffectiveness, realEffectiveness, aiDamage, realDamage };
