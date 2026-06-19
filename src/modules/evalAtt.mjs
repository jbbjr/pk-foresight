// modules/evalAtt.mjs
// Philosophy: maximize raw damage and take a KO when available.
// This module is compact and is the single biggest driver of what the AI
// actually clicks, so it is implemented close to fully (see PKMoveScoring
// "Evaluate Attack Flag").

import { ev } from '../util.mjs';

export function evalAtt(ctx) {
  const { move, attacker, defender, calc, allMoves } = ctx;
  let delta = 0;

  const dmg = calc.aiDamage(move, attacker, defender);
  const kills = move.category !== 'status' && dmg >= defender.cur.hp;

  // 1. If this move's (AI-view) damage KOs, reward it by effect class.
  if (kills) {
    if (move.effect === 'selfdestruct') {
      /* no additional scoring */
    } else if (['focuspunch', 'suckerpunch', 'futuresight'].includes(move.effect)) {
      delta += ev(0.336, 4);
    } else if (move.priority >= 1) {
      delta += 6;
    } else {
      delta += 4;
    }
  }

  // 2. If this isn't the highest-damage move available against the target: -1.
  const maxDmg = Math.max(...allMoves.map((m) => calc.aiDamage(m, attacker, defender)));
  if (dmg < maxDmg) delta += -1;

  // 3. Risky self-damaging effects: ~80% chance of -2.
  if (['selfdestruct', 'focuspunch', 'suckerpunch'].includes(move.effect)) {
    delta += ev(0.8, -2);
  }

  // 4. Quad-effective move: 31.25% chance of +2.
  if (move.category !== 'status' && calc.aiEffectiveness(move.type, defender) >= 4) {
    delta += ev(0.3125, 2);
  }

  return delta;
}
