// modules/expert.mjs
// Philosophy: smarter, per-move-effect adjustments.
// The real Expert flag is huge. The right structure is a REGISTRY keyed by move
// effect -> routine, so extending = adding one entry. Each routine may
// `terminate` (stop further Expert scoring for THIS move only). A few
// representative effects are implemented; add the rest from PKMoveScoring
// "Expert Flag".

import { ev, hpPct, atFullHp, isFaster } from '../util.mjs';

// Each routine returns { delta, terminate? }.
const ROUTINES = {
  // Recovery (Recover/Roost/Synthesis/Swallow). Good example of terminate.
  recovery(ctx) {
    const { attacker, defender } = ctx;
    if (atFullHp(attacker)) return { delta: -3, terminate: true };
    if (isFaster(attacker, defender)) return { delta: -8, terminate: true };
    if (hpPct(attacker) >= 70) return { delta: ev(0.883, -3), terminate: true };
    return { delta: ev(0.922, 2) }; // assume opponent lacks Snatch in scaffold
  },

  // Paralysis-inducing status (Thunder Wave etc.).
  paralysis(ctx) {
    const { attacker, defender } = ctx;
    let delta = 0;
    if (!isFaster(attacker, defender)) delta += ev(0.922, 3); // slower wants para
    if (hpPct(attacker) <= 70) delta += -1;
    return { delta };
  },

  // High critical-hit-rate damaging moves (Slash/Cross Poison etc.).
  highcrit(ctx) {
    const { move, defender, calc } = ctx;
    const e = calc.aiEffectiveness(move.type, defender);
    if (e >= 2) return { delta: ev(0.5, 1) };
    if (e === 1) return { delta: ev(0.25, 1) };
    return { delta: 0 };
  },

  // TODO extend: draining moves, stat-boost routines, Toxic/Leech Seed,
  // Protect, Substitute, Counter/Mirror Coat, weather, U-turn, etc.
};

export function expert(ctx) {
  const routine = ROUTINES[ctx.move.effect];
  if (!routine) return 0; // effects without an Expert routine score 0 here
  const { delta } = routine(ctx); // terminate is intra-module; nothing follows
  return delta;
}
