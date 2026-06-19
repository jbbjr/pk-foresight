# Platinum Kaizo Assistant — Implementation Plan

> Brief for building a consultative battle assistant for Pokémon Platinum Kaizo.
> Doubles as the spec to hand to Claude Code. Keep it lean; resist scope creep.

## 0. Sources Claude Code needs

| Source | Role | Location |
| --- | --- | --- |
| **PKCalc** | Damage calc to bind to (`§6`) **and** the PK trainer sets + dex (the data in `§3`). `calc/` is a fork of `@smogon/calc`; trainer sets and dex live in its data files. | `git clone https://git.anastarawneh.com/anas/PKCalc` — self-hosted Forgejo, **not** on npm/GitHub, so clone by URL. Live UI: https://pkcalc.anastarawneh.com |
| **PKMoveScoring** | Authoritative, PK-specific AI move-scoring spec. The rulebook for filling in the Basic / Eval Att / Expert modules and adding the rest. | https://bparkpk.github.io/PKMoveScoring/ |
| **Gen-4 trainer AI doc (Lhea)** | The decomp-sourced reference the PK site is adapted from. Cross-reference for module logic and the AI knowledge / damage-view quirks. | https://gist.github.com/lhearachel/ff61af1f58c84c96592b0b8184dba096 |
| **pokeplatinum decomp (pret)** | Ground-truth game logic. Where per-trainer AI flags and exact scoring live **if** PKCalc doesn't expose them (see `§9`). | https://github.com/pret/pokeplatinum |

Note: PKCalc is the one source on a self-hosted host, so confirm your environment
can reach `git.anastarawneh.com`. The other three are public GitHub / Pages.

## 1. Goal & scope

A tool that answers questions about a specific fight: *what will the enemy
likely click this turn, do I survive it, do I outspeed, do I KO, what should I
lead.* It surfaces options; the human decides. It is **not** an oracle that
plays the game, and it targets **only** Platinum Kaizo for now.

The value lives almost entirely in one component — a faithful, executable
model of the Gen-4/PK trainer move-scoring AI. Everything else is wiring.

## 2. Architecture — one engine, two front doors

```
deterministic engine (calc adapter + AI predictor + PK data)
        |                                   |
   artifact (ship first)            local MCP (later, on demand)
```

- The **engine** is plain JavaScript with no UI and no model dependency.
- **Front door 1 (now):** a published AI-powered artifact. Zero install, zero
  hosting, runs on each user's own Claude. Manual / paste team entry.
- **Front door 2 (later):** wrap the *same* engine in a local MCP for power
  users who want save-reading or a local model. Build only when asked.

## 3. Build order

1. Extract PK data — trainer sets + per-trainer AI flags from PKCalc.
2. Build the predictor — Basic, Eval Att, Expert modules (the three that decide
   most fights).
3. Validate against real fights — golden-test harness. **This is the gate.**
   Iterate modules until predictions match the game.
4. Bundle the engine into an artifact + wire the built-in Claude call.
5. Publish & share the link.
6. (Later) wrap the engine in a local MCP.

## 4. Data shapes

```
Mon      { name, level, types[], ability, item, status, boosts{},
           stats{ hp, atk, def, spa, spd, spe }, cur{ hp }, moves[] }
Move     { name, type, power, category('phys'|'spec'|'status'),
           priority, effect }   // effect tag drives scoring
Field    { weather, trickRoom, screens, ... }   // minimal for v1
Knowledge{ knowsItem, knowsHp, knownMoves[], guessedAbility }  // AI's view of you
MoveScore{ move, total, breakdown{ basic, evalAtt, expert } }  // per enemy move
```

## 5. Predictor design

- Modules run independently and **stack additively** onto a base of 0
  (PKMoveScoring convention; the game uses 100, same ordering).
- A module may `terminate` its own routine early; terminate is **within** a
  module only, never across modules.
- Probabilistic rules ("60.9% chance of +1") are stored as `{ prob, delta }`
  and applied as **expected value** in v1 (`prob * delta`). A later Monte-Carlo
  mode can sample for full distributions.
- `predictMove` scores every selectable enemy move and returns them ranked,
  flagging ties (the game breaks ties randomly).
- Keep each scoring module in its own file so extending to all 11 modules is
  additive, not a rewrite.

## 6. Calc seam (PKCalc binding)

Two damage views, both behind one adapter:

- `realDamage` — normal calc with STAB, type effectiveness, rolls. Used to
  advise **you** ("do I survive / KO").
- `aiDamage` — the AI's view. Strip the output multipliers the AI ignores
  (crit, STAB, type effectiveness, random, Life Orb/Metronome, damage berries,
  Filter/Solid Rock, Expert Belt, Tinted Lens), then multiply raw damage by the
  AI's own effectiveness multiplier with the STAB step omitted. Used for
  **prediction**.

The scaffold ships a placeholder calc implementing both views so tests run end
to end. Replace it with a binding to PKCalc's `calculate()` — that is the only
external dependency.

## 7. Fidelity strategy (the moat)

A predictor that is quietly wrong is worse than none. Build the golden-test
corpus from day one: real fights where the AI's actual choice is confirmed.
Treat green tests as the gate before expanding modules or building any front
door. This corpus is the real asset.

## 8. Out of scope for v1

Save-reading, all 11 scoring modules, switching AI, multi-ROM abstraction, and
the autopilot/oracle. Stay consultative, stay single-ROM, ship small.

## 9. Open decisions

- ~~Confirm whether per-trainer AI flags live in PKCalc's data; if not, source
  them from the `pokeplatinum` decomp.~~ **Resolved (2026-06-19):** PKCalc
  owns them at `src/js/data/trainer_flags.js` — 485 trainers, 11 flag fields
  each (Basic, EvaluateAttack, Expert, Setup, Risky, DamagePriority, BatonPass,
  TagStrategy, CheckHP, Weather, Harassment). Extracted into
  `src/data/pk-data.mjs` as `trainerFlags`; pass via `{ flags: trainerFlags[<id>] }`.
- Decide how golden cases get generated/recorded (manual logging vs. scripted).