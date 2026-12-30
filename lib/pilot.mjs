// Pilot metrics and release gates (principle P1: a version leaves only when its field data says so).
//
// pilotMetrics: the numbers a pilot report needs, computed from a project's journal — nothing typed by hand,
// nothing that names the project. checkGates: a version's conditions (release-gates.json) against a report.
import { itemState } from './flow.mjs';
import { closedItems, ofItem } from './journal.mjs';
import { PAPER } from './flow.mjs';
import { owedRuns } from './owed.mjs';

const median = (xs) => {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const round = (x, d = 2) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);

/** Why an item stopped, one cause per stop, the first that applies in this order (the sum equals the unplanned stops). */
export const STOP_CAUSES = ['territory', 'checks', 'files', 'handoff', 'gates', 'question', 'blocked'];

/**
 * The hours some step of the item was running: the union of its steps' runs, start to end (a run without an end
 * lasts until the step starts again or the item closes). What is left of the calendar hours is waiting — for an
 * answer, for the next session, for a person to start the next step.
 */
export function activeHours(mine, closeAt) {
    const runs = [];
    mine.forEach((e, i) => {
        if (e.kind !== 'step.start' || !e.at) return;
        const stop = mine.slice(i + 1).find((x) => x.step === e.step && (x.kind === 'step.end' || x.kind === 'step.start'));
        const from = Date.parse(e.at);
        const to = Date.parse(stop?.at ?? closeAt);
        if (Number.isFinite(from) && Number.isFinite(to) && to > from) runs.push([from, to]);
    });
    runs.sort((a, b) => a[0] - b[0]);
    let ms = 0;
    let end = -Infinity;
    for (const [a, b] of runs) {
        if (b <= end) continue;
        ms += b - Math.max(a, end);
        end = b;
    }
    return ms / 3600000;
}

/**
 * The cause of one unplanned stop: the checks that refused the step's end since the step last started and did not
 * pass afterwards (a refused `flow end` writes evidence and no end, so the stop that follows is that refusal), else
 * the agent's own question (NEEDS-USER) or block (BLOCKED).
 */
export function stopCause(mine, endIndex) {
    const end = mine[endIndex];
    let from = 0;
    for (let i = endIndex - 1; i >= 0; i--) if (mine[i].kind === 'step.start' && mine[i].step === end.step) { from = i; break; }
    const last = new Map();
    for (const e of mine.slice(from, endIndex)) if (e.kind === 'evidence' && e.step === end.step && ['handoff', 'gates'].includes(e.name)) last.set(e.name, e);
    const kinds = new Set();
    for (const e of last.values()) {
        if (e.ok !== false) continue;
        const parts = String(e.detail ?? '').split(';').map((p) => p.trim().split(/\s+/)[0]).filter(Boolean);
        if (!parts.length) kinds.add(e.name === 'handoff' ? 'handoff' : 'gates');
        for (const k of parts) {
            if (k === 'territory' || k === 'forbidden') kinds.add('territory');
            else if (k === 'H2') kinds.add('checks');
            else if (k === 'unlisted-file') kinds.add('files');
            else kinds.add(e.name === 'handoff' ? 'handoff' : 'gates');
        }
    }
    return STOP_CAUSES.find((c) => kinds.has(c)) ?? (end.status === 'NEEDS-USER' ? 'question' : 'blocked');
}

/** REWORK verdicts of the inspector in the closed items of the period; `paper`: about what was written only, by its causes. */
export function returnsOf(events, { since = '', until = '\uffff' } = {}) {
    const closed = closedItems(events).map((id) => ofItem(events, id)).filter((mine) => {
        const at = mine.filter((e) => e.kind === 'item.close').at(-1)?.at ?? '';
        return at >= since && at < until;
    });
    const back = closed.map((mine) => mine.filter((e) => e.kind === 'verdict' && e.verdict === 'REWORK' && !e.returned));
    const paper = (e) => (e.fixes ?? []).length > 0 && e.fixes.every((f) => PAPER.includes(f.mode));
    return { items: back.filter((b) => b.length).length, all: back.flat().length, paper: back.flat().filter(paper).length };
}

/**
 * Over the items closed in [since, until): how many, how long (calendar hours, open → close, and of them the hours a
 * step ran apart from the waiting), how many stops (steps ended BLOCKED or NEEDS-USER; unplanned ones apart, each with
 * its cause — the judge's question about a [user] criterion is planned), stalls recorded by the watch, forced steps, waivers, the share accepted
 * without a return, tokens per item — for all items and for the fixes (`--fix`) apart.
 */
export function pilotMetrics(events, { since = '', until = '￿' } = {}) {
    const rows = [];
    for (const item of [...new Set(closedItems(events))]) {
        const mine = ofItem(events, item);
        const open = mine.find((e) => e.kind === 'item.open');
        const close = mine.filter((e) => e.kind === 'item.close').at(-1);
        if (!open?.at || !close?.at || close.at < since || close.at >= until) continue;
        const state = itemState(events, item);
        const hours = (Date.parse(close.at) - Date.parse(open.at)) / 3600000;
        const active = Math.min(activeHours(mine, close.at), hours);
        const causes = Object.fromEntries(STOP_CAUSES.map((c) => [c, 0]));
        mine.forEach((e, i) => {
            if (e.kind === 'step.end' && ['BLOCKED', 'NEEDS-USER'].includes(e.status) && e.agent !== 'facet') causes[stopCause(mine, i)]++;
        });
        rows.push({
            fix: open.mode === 'fix',
            hours,
            active,
            causes,
            stops: mine.filter((e) => e.kind === 'step.end' && ['BLOCKED', 'NEEDS-USER'].includes(e.status)).length,
            // planned: the one question the tool asks by design — a criterion only a person can judge, at the verdict of a fix.
            // Counting it as a failure would reward lists without such criteria, the very gap of field report 46
            unplanned: mine.filter((e) => e.kind === 'step.end' && ['BLOCKED', 'NEEDS-USER'].includes(e.status) && e.agent !== 'facet').length,
            stalls: mine.filter((e) => e.kind === 'step.stall').length,
            forced: mine.filter((e) => (e.kind === 'step.start' || e.kind === 'verdict') && e.forced).length,
            waivers: mine.filter((e) => e.kind === 'waiver').length,
            firstPass: (state?.cycles ?? 0) === 0,
            tokens: mine.filter((e) => e.kind === 'step.end' && Number.isFinite(e.tokens)).reduce((n, e) => n + e.tokens, 0),
            starts: mine.filter((e) => e.kind === 'step.start').length,
        });
    }
    const of = (list) => ({
        items: list.length,
        hoursMedian: round(median(list.map((r) => r.hours))),
        // calendar hours apart: the hours a step ran, and the rest — waiting for an answer or for someone to go on
        activeHoursMedian: round(median(list.map((r) => r.active))),
        waitHoursMedian: round(median(list.map((r) => r.hours - r.active))),
        stopsPerItem: list.length ? round(list.reduce((n, r) => n + r.stops, 0) / list.length) : null,
        stopsMedian: round(median(list.map((r) => r.stops))),
        unplannedPerItem: list.length ? round(list.reduce((n, r) => n + r.unplanned, 0) / list.length) : null,
        unplannedMedian: round(median(list.map((r) => r.unplanned))),
        // what the unplanned stops were, one cause each: which fix would take the most of them away
        stopCauses: Object.fromEntries(STOP_CAUSES.map((c) => [c, list.reduce((n, r) => n + r.causes[c], 0)])),
        // the tail a median hides: the share of items that stopped unplanned three times or more
        manyStopsShare: list.length ? round(list.filter((r) => r.unplanned >= 3).length / list.length) : null,
        startsPerItem: list.length ? round(list.reduce((n, r) => n + r.starts, 0) / list.length) : null,
        stalls: list.reduce((n, r) => n + r.stalls, 0),
        forcedPerItem: list.length ? round(list.reduce((n, r) => n + r.forced, 0) / list.length) : null,
        waiversPerItem: list.length ? round(list.reduce((n, r) => n + r.waivers, 0) / list.length) : null,
        firstPass: list.length ? round(list.filter((r) => r.firstPass).length / list.length) : null,
        tokensMedian: round(median(list.map((r) => r.tokens)), 0),
    });
    // fixes set aside because the defect did not show: no fix was made, so they are in none of the numbers above — but what
    // the search cost is said
    const aside = [...new Set(events.filter((e) => e.kind === 'item.yield' && e.outcome === 'not-reproduced' && e.at >= since && e.at < until).map((e) => e.item))].filter((id) => itemState(events, id)?.outcome === 'not-reproduced');
    const spent = aside.map((id) => ofItem(events, id).filter((e) => e.kind === 'step.end' && Number.isFinite(e.tokens)).reduce((n, e) => n + e.tokens, 0));
    return { since: since || null, until: until === '￿' ? null : until, all: of(rows), fix: of(rows.filter((r) => r.fix)), notReproduced: { items: aside.length, tokensMedian: round(median(spent), 0) },
        // returns by an inspector in the closed items: about the work, or about its papers only (lib/flow.mjs PAPER)
        returns: returnsOf(events, { since, until }),
        // long runs shared by several fixes ("fixes": N): done, failed, and still owed — a fast fix whose check never ran is not a fast fix
        sharedRuns: { passed: events.filter((e) => e.kind === 'owner.covered' && !e.item && e.at >= since && e.at < until).length, failed: events.filter((e) => e.kind === 'owner.failed' && e.at >= since && e.at < until).length, owed: owedRuns(events).filter((o) => o.closedAt >= since && o.closedAt < until).length } };
}

const OPS = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b, '=': (a, b) => a === b };
const pick = (report, metric) => metric.split('.').reduce((o, k) => (o == null ? undefined : o[k]), report?.metrics ?? report);

/**
 * A version's conditions against a report. gates: { "<version>": { "status": "approved"|"proposed", "by", "conditions":
 * [ { "metric": "fix.hoursMedian", "op": "<=", "value": 1, "why": "…" } ] } }. A version without conditions passes;
 * proposed conditions are reported but do not block until a person approves them; a metric the report lacks fails.
 */
export function checkGates(gates, version, report) {
    const g = gates?.[version];
    if (!g) return { gated: false, ok: true, rows: [] };
    const rows = (g.conditions ?? []).map((c) => {
        const got = pick(report, c.metric);
        const pass = got !== undefined && got !== null && OPS[c.op] ? OPS[c.op](got, c.value) : false;
        return { ...c, got: got ?? null, pass };
    });
    const binding = g.status === 'approved';
    return { gated: true, binding, status: g.status ?? 'proposed', by: g.by ?? null, ok: !binding || rows.every((r) => r.pass), rows };
}

export const renderGates = (version, r) => (!r.gated ? `${version}: no release conditions` : [
    `${version}: release conditions ${r.status}${r.by ? ` by ${r.by}` : ''}${r.binding ? '' : ' — not binding until a person approves them'}`,
    ...r.rows.map((x) => `  ${x.pass ? '✓' : '✗'} ${x.metric} ${x.op} ${x.value} — got ${x.got ?? 'nothing'}${x.why ? ` (${x.why})` : ''}`),
].join('\n'));
