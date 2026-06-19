// predictor.mjs — stacks the scoring modules and ranks an enemy's moves.

import { calc } from './damage.mjs';
import { basic } from './modules/basic.mjs';
import { evalAtt } from './modules/evalAtt.mjs';
import { expert } from './modules/expert.mjs';

// Registered modules. Adding a module (Setup First Turn, Risky, ...) = one line.
const MODULES = { basic, evalAtt, expert };

// Which modules a trainer runs is driven by its AI flags. Default to the three
// core flags when a trainer doesn't specify.
const DEFAULT_FLAGS = ['basic', 'evalAtt', 'expert'];

// Score a single enemy move against the player's active mon.
export function scoreMove(move, attacker, defender, opts = {}) {
  const flags = opts.flags || DEFAULT_FLAGS;
  const ctx = { move, attacker, defender, calc, allMoves: attacker.moves, field: opts.field || {}, knowledge: opts.knowledge || {} };

  const breakdown = {};
  let total = 0;
  for (const flag of flags) {
    const d = MODULES[flag] ? MODULES[flag](ctx) : 0;
    breakdown[flag] = d;
    total += d;
  }
  return { move: move.name, total, breakdown };
}

// Rank all of the enemy's moves. `attacker` is the enemy; `defender` is your mon.
export function predictMove(attacker, defender, opts = {}) {
  const scored = attacker.moves
    .map((m) => scoreMove(m, attacker, defender, opts))
    .sort((a, b) => b.total - a.total);

  const top = scored[0].total;
  const tied = scored.filter((s) => Math.abs(s.total - top) < 1e-9).map((s) => s.move);

  return {
    ranked: scored,
    likely: tied,                 // game breaks ties at random
    tie: tied.length > 1,
  };
}
