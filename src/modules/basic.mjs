// modules/basic.mjs
// Philosophy: discourage moves that waste a turn or help the opponent.
// Almost every trainer has this flag. This is a REPRESENTATIVE SUBSET — the
// full module has dozens more effect cases (see PKMoveScoring "Basic Flag").
// Add new cases as `if` blocks; each returns an additive delta. No cross-rule
// stacking within Basic unless the doc says so.

const STATUS_INDUCERS = new Set(['sleep', 'poison', 'burn', 'paralysis']);

export function basic(ctx) {
  const { move, attacker, defender, calc } = ctx;
  let delta = 0;

  // Step 1 — immunity. If the target is immune (typing or cheat-visible
  // ability like Levitate) to a damaging move: -10.
  if (move.category !== 'status' && calc.aiEffectiveness(move.type, defender) === 0) {
    return -10; // immune; nothing else in Basic will rescue it
  }

  // Recovery move at full HP is a wasted turn: -8.
  if (move.effect === 'recovery' && attacker.cur.hp >= attacker.stats.hp) {
    delta += -8;
  }

  // Stat-boosting move already maxed (+6) in the relevant stat: -10.
  if (move.effect === 'statboost') {
    const stat = move.stat;
    if ((attacker.boosts[stat] || 0) >= 6) delta += -10;
  }

  // Status-inducing move against an already-statused target: -10.
  if (STATUS_INDUCERS.has(move.effect) && defender.status && defender.status !== 'none') {
    delta += -10;
  }

  // TODO extend: Substitute <26% HP, hazards at max layers, force-switch with
  // no target behind, Belly Drum <51% HP, etc. (PKMoveScoring "Basic Flag").
  return delta;
}
