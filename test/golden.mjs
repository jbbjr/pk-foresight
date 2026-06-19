// test/golden.mjs — the fidelity gate.
// Each case asserts what the AI actually does in a known matchup. In the real
// tool these come from confirmed in-game observations. Run: `node test/golden.mjs`.

import { predictMove, scoreMove } from '../src/predictor.mjs';
import * as M from '../src/sample-data.mjs';

// --- tiny assertion helpers ---------------------------------------------------
const assertions = {
  expectTop: (pred, name) => ({
    pass: pred.ranked[0].move === name && !pred.tie,
    msg: `top should be ${name}, got ${pred.ranked[0].move}${pred.tie ? ' (tie)' : ''}`,
  }),
  expectNotTop: (pred, name) => ({
    pass: pred.ranked[0].move !== name,
    msg: `${name} should not be top`,
  }),
  expectScoreBelow: (pred, name, threshold) => {
    const s = pred.ranked.find((r) => r.move === name);
    return { pass: s && s.total < threshold, msg: `${name} score ${s?.total} should be < ${threshold}` };
  },
};

// --- cases --------------------------------------------------------------------
const CASES = [
  {
    name: 'Gyarados clicks the 4x KO move into a weakened Garchomp',
    enemy: M.gyarados, you: M.garchomp,
    checks: [['expectTop', 'Ice Fang']],
  },
  {
    name: 'Donphan avoids Earthquake into a Levitate Gengar',
    enemy: M.donphan, you: M.gengar,
    checks: [['expectTop', 'Rock Slide'], ['expectScoreBelow', 'Earthquake', -9]],
  },
  {
    name: 'Snorlax at full HP does not waste a turn on Rest',
    enemy: M.snorlax, you: M.blissey,
    checks: [['expectTop', 'Body Slam'], ['expectScoreBelow', 'Rest', -8]],
  },
];

// --- runner -------------------------------------------------------------------
let failures = 0;
for (const c of CASES) {
  const pred = predictMove(c.enemy, c.you);
  const results = c.checks.map(([kind, ...args]) => assertions[kind](pred, ...args));
  const ok = results.every((r) => r.pass);
  if (!ok) failures++;

  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name}`);
  console.log(`      predicted: ${pred.likely.join(' / ')}`);
  console.log('      scores:    ' + pred.ranked.map((r) => `${r.move} ${r.total.toFixed(2)}`).join('  |  '));
  for (const r of results) if (!r.pass) console.log(`      ✗ ${r.msg}`);
  console.log('');
}

console.log(failures === 0 ? `All ${CASES.length} cases green.` : `${failures} case(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
