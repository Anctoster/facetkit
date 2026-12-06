// router: the model of a step is chosen from the team's own results, not from a table of
// opinions. Start from the configured model of the role; go cheaper only where a cheaper model
// has shown, with enough observations, that it holds the line; try a cheaper model on probation
// now and then so the evidence can exist at all; never explore on hard tiers.
//
// Plan 3.4b: the record that decides is the agent's record on this kind of task (its class), when
// there is enough of it, and the bar it must clear rises with the item's risk. A model that keeps
// failing at this kind of task on the configured model is moved one up. The router chooses models
// only: it never removes a step, and at high risk a judging step never goes cheaper than configured.
export const DEFAULT_ROUTING = { minN: 5, minLow: 0.7, exploreEvery: 0, exploreTiers: ['normal'], riskBar: { low: -0.1, normal: 0, high: 0.15 } };

/** The bar a cheaper model's lower bound of clean steps must clear at this risk. */
export const barFor = (risk, o = DEFAULT_ROUTING) => +Math.min(0.99, Math.max(0, o.minLow + ((o.riskBar ?? DEFAULT_ROUTING.riskBar)[risk] ?? 0))).toFixed(2);

/**
 * `rows` is the agent × model matrix over every task (see evalx.matrix); `classRows` the same matrix over
 * this task class only. Returns { model, reason }. `seen` is the number of closed items this agent has
 * worked on (drives exploration).
 */
export function route({ agent, base, tier = 'normal', rows = [], classRows = [], taskClass = null, risk = 'normal', verdict = false, ladder = ['haiku', 'sonnet', 'opus'], seen = 0, options = {} }) {
    const o = { ...DEFAULT_ROUTING, ...options };
    const rank = (m) => ladder.findIndex((l) => String(m).includes(l));
    if (!base || rank(base) < 0) return { model: base ?? null, reason: 'configured' };
    const bar = barFor(risk ?? 'normal', o);
    // per model: the record on this class when it is long enough, otherwise the record over every task
    const record = (model) => {
        const own = classRows.find((r) => r.agent === agent && rank(r.model) === rank(model));
        if (taskClass && own && own.n >= o.minN) return { ...own, scope: `on "${taskClass}"` };
        const all = rows.find((r) => r.agent === agent && rank(r.model) === rank(model));
        return all ? { ...all, scope: 'over all tasks' } : null;
    };
    // the configured model keeps failing at this kind of task: one model up
    const here = record(base);
    if (here && here.n >= o.minN && here.high < bar && rank(base) < ladder.length - 1) return { model: ladder[rank(base) + 1], reason: `evidence: ${here.n} items on ${base} ${here.scope}, clean steps at most ${here.high} < ${bar} for risk "${risk}" — one model up`, up: true };
    const holdHere = verdict && risk === 'high';
    const cheaper = holdHere ? [] : ladder.slice(0, rank(base)).map(record).filter((r) => r && r.n >= o.minN && r.low >= bar);
    if (cheaper.length) {
        const best = cheaper[0];
        return { model: ladder[rank(best.model)], reason: `evidence: ${best.n} items on ${best.model} ${best.scope}, clean steps at least ${best.low} ≥ ${bar} for risk "${risk}"` };
    }
    const below = rank(base) > 0 ? record(ladder[rank(base) - 1]) : null;
    const failed = below && below.n >= o.minN && below.high < bar ? below : null;
    if (!failed && !holdHere && risk !== 'high' && o.exploreEvery > 0 && o.exploreTiers.includes(tier) && rank(base) > 0 && seen % o.exploreEvery === o.exploreEvery - 1) return { model: ladder[rank(base) - 1], reason: `probation: every ${o.exploreEvery}th item tries one step cheaper to gather evidence`, probation: true };
    return { model: base, reason: holdHere ? 'configured: a judging step at high risk never goes cheaper' : failed ? `configured: ${failed.model} was tried ${failed.scope} and fell short (${failed.low}–${failed.high})` : 'configured' };
}

/**
 * The old route against the new one on finished items (plan 3.4b): for every observed agent and item, the model it ran on
 * and the model the record would choose now, priced by the median tokens of each agent × model. An estimate, not a replay.
 */
export function compareRoutes(obs, { rows, classRowsOf = () => [], ladder, options = {}, base = (o) => o.model } = {}) {
    const tokensOf = (agent, model) => rows.find((r) => r.agent === agent && r.model === model)?.tokens ?? null;
    const lines = obs.map((x) => {
        const r = route({ agent: x.agent, base: base(x), tier: x.tier, rows, classRows: classRowsOf(x.taskClass), taskClass: x.taskClass, risk: x.risk ?? 'normal', ladder, options });
        return { item: x.item, agent: x.agent, taskClass: x.taskClass, was: x.model, now: r.model, reason: r.reason, before: x.tokens, after: r.model === x.model ? x.tokens : tokensOf(x.agent, r.model) };
    });
    const priced = lines.filter((l) => l.before && l.after);
    return { lines, changed: lines.filter((l) => l.was !== l.now).length, before: priced.reduce((s, l) => s + l.before, 0), after: priced.reduce((s, l) => s + l.after, 0), unpriced: lines.length - priced.length };
}
