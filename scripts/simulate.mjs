// scripts/simulate.mjs
//
// Per-matchup advisor: parse a Showdown-format box, look up a trainer in the
// frozen PK data, and print a grid of (your-mon × their-mon) outcomes.
//
//   node scripts/simulate.mjs "Leader Roark" boxes/roark.txt
//
// AI predictions use the live engine (basic/evalAtt/expert modules, scoped by
// the trainer's PK AI flags). Damage advice uses the placeholder calc in
// src/damage.mjs — exact rolls land when PKCalc.calculate() is bound (§6).

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { trainers, trainerFlags } from '../src/data/pk-data.mjs';
import { buildMon } from '../src/pkcalc.mjs';
import { predictMove } from '../src/predictor.mjs';
import { calc } from '../src/damage.mjs';

// --- Showdown paste parser ----------------------------------------------------

// Showdown format per mon:
//   Nickname (Species) (Gender) @ Item     ← or "Species @ Item" if no nickname
//   Ability: Foo
//   Level: NN
//   Bold Nature                            ← optional, "Hardy" if absent
//   IVs: NN HP / NN Atk / ...              ← omitted stats default to 0
//   EVs: ... (rare in trainer/wild)
//   - Move 1
//   ...
// Blank line separates mons.

function parseBox(text) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks.map(parseMon);
}

function parseMon(block) {
  const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
  const out = { moves: [], ivs: {}, evs: {}, nickname: null };

  // Header line: "Name (Species) (Gender) @ Item" or "Species @ Item"
  const head = lines.shift();
  const headRe = /^(?:(.+?)\s+)?\((.+?)\)(?:\s+\(([MF])\))?(?:\s+@\s+(.+))?$/;
  const noNickRe = /^(.+?)(?:\s+\(([MF])\))?(?:\s+@\s+(.+))?$/;
  let m = head.match(headRe);
  if (m) {
    out.nickname = m[1] || null;
    out.species = m[2];
    out.gender = m[3] || null;
    out.item = m[4] || null;
  } else {
    m = head.match(noNickRe);
    out.species = m[1];
    out.gender = m[2] || null;
    out.item = m[3] || null;
  }

  for (const line of lines) {
    if (line.startsWith('-')) { out.moves.push(line.replace(/^-\s*/, '')); continue; }
    if (/^Ability:\s*/i.test(line)) { out.ability = line.replace(/^Ability:\s*/i, ''); continue; }
    if (/^Level:\s*/i.test(line))   { out.level = parseInt(line.replace(/^Level:\s*/i, ''), 10); continue; }
    if (/Nature$/.test(line))       { out.nature = line.replace(/\s+Nature$/, ''); continue; }
    if (/^IVs:\s*/i.test(line))     { Object.assign(out.ivs, parseStats(line.replace(/^IVs:\s*/i, ''))); continue; }
    if (/^EVs:\s*/i.test(line))     { Object.assign(out.evs, parseStats(line.replace(/^EVs:\s*/i, ''))); continue; }
  }

  // Showdown omits 0 IV/EV stats. Default missing to 0.
  for (const stat of ['hp', 'atk', 'def', 'spa', 'spd', 'spe']) {
    if (!(stat in out.ivs)) out.ivs[stat] = 0;
    if (!(stat in out.evs)) out.evs[stat] = 0;
  }

  out.nature = out.nature || 'Hardy';
  return out;
}

const STAT_ALIAS = { hp: 'hp', atk: 'atk', def: 'def', spa: 'spa', spd: 'spd', spe: 'spe' };
function parseStats(s) {
  const out = {};
  for (const part of s.split('/').map((p) => p.trim())) {
    const m = part.match(/^(\d+)\s+(\w+)$/);
    if (!m) continue;
    const k = m[2].toLowerCase();
    const stat = STAT_ALIAS[k];
    if (stat) out[stat] = parseInt(m[1], 10);
  }
  return out;
}

// --- matchup runner -----------------------------------------------------------

const PAD = (s, n) => String(s).padEnd(n);

function dmgPct(dmg, defender) {
  return (dmg / defender.stats.hp) * 100;
}

function speedTag(you, them) {
  if (you.stats.spe > them.stats.spe) return '>';
  if (you.stats.spe < them.stats.spe) return '<';
  return '=';
}

function bestPlayerMove(you, them) {
  let best = null;
  for (const move of you.moves) {
    if (move.category === 'status') continue;
    const dmg = calc.realDamage(move, you, them);
    if (!best || dmg > best.dmg) best = { move: move.name, dmg };
  }
  return best;
}

function runMatchup(you, them, flags) {
  const pred = predictMove(them, you, { flags });
  const aiMove = them.moves.find((m) => m.name === pred.ranked[0].move);
  const aiDmg  = aiMove && aiMove.category !== 'status' ? calc.realDamage(aiMove, them, you) : 0;
  const aiPct  = dmgPct(aiDmg, you);
  const aiKO   = aiDmg >= you.cur.hp;

  const you2  = bestPlayerMove(you, them);
  const youPct = you2 ? dmgPct(you2.dmg, them) : 0;
  const youKO  = you2 ? you2.dmg >= them.cur.hp : false;

  return {
    you: you.name, them: them.name,
    youLv: you.level, themLv: them.level,
    speed: speedTag(you, them),
    aiMove: pred.ranked[0].move,
    aiTied: pred.tie,
    aiDmgPct: aiPct, aiKO,
    yourMove: you2?.move ?? '(none)',
    yourDmgPct: youPct, yourKO: youKO,
    aiScores: pred.ranked.slice(0, 3).map((r) => `${r.move} ${r.total.toFixed(1)}`).join(' / '),
  };
}

// --- formatter ----------------------------------------------------------------

function fmt(row) {
  const spd  = row.speed;
  const tie  = row.aiTied ? ' (tie)' : '';
  const koA  = row.aiKO ? ' KO' : '';
  const koY  = row.yourKO ? ' KO' : '';
  return [
    `${PAD(row.you, 11)} L${PAD(row.youLv, 2)}`,
    `${spd}`,
    `${PAD(row.them, 9)} L${PAD(row.themLv, 2)}`,
    `→ AI: ${PAD(row.aiMove + tie, 18)} (${row.aiDmgPct.toFixed(0)}%${koA})`,
    `you: ${PAD(row.yourMove, 14)} (${row.yourDmgPct.toFixed(0)}%${koY})`,
  ].join('  ');
}

// --- entry --------------------------------------------------------------------

const [, , trainerName, boxPath] = process.argv;
if (!trainerName || !boxPath) {
  console.error('usage: node scripts/simulate.mjs "<Trainer Name>" <box.txt>');
  process.exit(2);
}

const trainer = trainers[trainerName];
if (!trainer) {
  console.error(`unknown trainer (or team not extracted): ${trainerName}`);
  console.error(`available: ${Object.keys(trainers).join(', ')}`);
  process.exit(2);
}

const boxText = readFileSync(resolve(boxPath), 'utf8');
const parsed = parseBox(boxText);
const yourMons = parsed.map((p) => buildMon(p.species, {
  ability: p.ability, item: p.item, level: p.level, nature: p.nature,
  ivs: p.ivs, evs: p.evs, moves: p.moves,
}));

console.log(`\n${trainerName}  —  AI flags: ${trainer.flags.join(', ')}\n`);
for (const them of trainer.mons) {
  console.log(`vs ${them.name} L${them.level} (${them.types.join('/')}, ${them.ability}, ${them.item ?? 'no item'})`);
  console.log(`   moves: ${them.moves.map((m) => m.name).join(', ')}`);
  for (const you of yourMons) {
    const row = runMatchup(you, them, trainer.flags);
    console.log('   ' + fmt(row));
  }
  console.log('');
}
