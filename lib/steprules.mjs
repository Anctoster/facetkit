// steprules: the rules of one step (plan 3.8, A4). Not every rule of the role: at most N, the ones that guard
// against what this agent is actually sent back for first, and one worked case from the project's own incidents —
// an example moves behaviour more reliably than another rule. Off until `rules.max` is set: which works better,
// the rule or the example, is settled by replaying the incidents (facet evolve replay), not by this module.
import { closedItems } from './journal.mjs';

/** How often each cause was traced to this agent over the last `window` closed items: origins (not judged) first, else the verdict's fixes. */
export function causesOf(events, agent, { window = 30 } = {}) {
    const recent = new Set(closedItems(events).slice(-window));
    const traced = new Set(events.filter((e) => e.kind === 'origin' && e.method !== 'judged' && recent.has(e.item)).map((e) => e.item));
    const count = new Map();
    const add = (mode) => mode && mode !== 'other' && count.set(mode, (count.get(mode) ?? 0) + 1);
    for (const e of events) {
        if (!recent.has(e.item)) continue;
        if (e.kind === 'verdict' && !traced.has(e.item)) for (const f of e.fixes ?? []) if (f.agent === agent) add(f.mode);
        if (e.kind === 'origin' && e.method !== 'judged' && e.agent === agent) {
            const fix = events.find((v) => v.kind === 'verdict' && v.item === e.item && (v.fixes ?? []).some((f) => f.agent === agent && f.mode));
            add(fix?.fixes.find((f) => f.agent === agent && f.mode)?.mode ?? e.cause);
        }
        if (e.kind === 'escape' && e.agent === agent) add(e.mode);
    }
    return count;
}

/**
 * At most `max` rules: those under test are kept whatever happens (an experiment's arm is not the cap's to change),
 * then the ones guarding the agent's frequent causes, most frequent first, then the loadout's own order.
 */
export function pickRules(facets, { max = null, causes = new Map(), keep = new Set() } = {}) {
    if (!max || facets.length <= max) return { picked: facets, left: [] };
    const weight = (f) => Math.max(0, ...(f.guards ?? []).map((g) => causes.get(g) ?? 0));
    const order = facets.map((f, i) => ({ f, i, kept: keep.has(f.ref), w: weight(f) })).sort((a, b) => Number(b.kept) - Number(a.kept) || b.w - a.w || a.i - b.i);
    const chosen = new Set(order.slice(0, Math.max(max, [...keep].length)).map((x) => x.f.ref));
    return { picked: facets.filter((f) => chosen.has(f.ref)), left: facets.filter((f) => !chosen.has(f.ref)).map((f) => f.ref) };
}

/** One worked case for this agent: its latest incident (not a control) whose cause is among its frequent ones, else its latest. */
export function exampleFor(incidents, agent, causes = new Map()) {
    const mine = incidents.filter((i) => i.agent === agent && !i.control);
    if (!mine.length) return null;
    const top = [...causes.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
    const inc = mine.filter((i) => top.includes(i.cause)).at(-1) ?? mine.at(-1);
    return [
        `## A worked case from this project (${inc.item}, step ${inc.step})`,
        '',
        `The task: ${inc.excerpt ?? `criterion ${inc.criterion} had to hold`}`,
        `Where it went wrong: the step ended, and criterion ${inc.criterion ?? '?'} did not hold — ${inc.method === 'chain' ? 'a link of its chain differed from the one before it' : 'the check measured it'} (cause: ${inc.cause}).`,
        `How it is done right: run ${inc.check ? `\`${inc.check}\`` : 'the criterion\'s check'} yourself before you report DONE, and report DONE only when it holds.`,
        '',
    ].join('\n');
}
