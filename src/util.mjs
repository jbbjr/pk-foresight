// util.mjs — shared scoring helpers.

// Expected-value application of a probabilistic rule (plan §5).
// In v1 we collapse "p% chance of +d" to its mean. A later Monte-Carlo mode
// can sample instead.
export const ev = (prob, delta) => prob * delta;

// AI HP percentage: floor(cur * 100 / max). The game rounds down, which matters
// for threshold checks (e.g. 361/362 reads as 99%).
export const hpPct = (mon) => Math.floor((mon.cur.hp * 100) / mon.stats.hp);

export const atFullHp = (mon) => mon.cur.hp >= mon.stats.hp;

// Speed comparison (scaffold ignores paralysis / items / Trick Room).
export const isFaster = (a, b) => a.stats.spe > b.stats.spe;
