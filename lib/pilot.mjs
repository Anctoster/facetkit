// Pilot metrics and release gates (principle P1: a version leaves only when its field data says so).
//
// pilotMetrics: the numbers a pilot report needs, computed from a project's journal — nothing typed by hand,
// nothing that names the project. checkGates: a version's conditions (release-gates.json) against a report.
import { itemState } from './flow.mjs';
import { closedItems, ofItem } from './journal.mjs';

const median = (xs) => {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const round = (x, d = 2) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);

/**
 * Over the items closed in [since, until): how many, how long (calendar hours, open → close), how many stops
 * (steps ended BLOCKED or NEEDS-USER; unplanned ones apart — the judge's question about a [user] criterion is planned), stalls recorded by the watch, forced steps, waivers, the share accepted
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
        rows.push({
            fix: open.mode === 'fix',
            hours: (Date.parse(close.at) - Date.parse(open.at)) / 3600000,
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
        stopsPerItem: list.length ? round(list.reduce((n, r) => n + r.stops, 0) / list.length) : null,
        stopsMedian: round(median(list.map((r) => r.stops))),
        unplannedPerItem: list.length ? round(list.reduce((n, r) => n + r.unplanned, 0) / list.length) : null,
        unplannedMedian: round(median(list.map((r) => r.unplanned))),
        // the tail a median hides: the share of items that stopped unplanned three times or more
        manyStopsShare: list.length ? round(list.filter((r) => r.unplanned >= 3).length / list.length) : null,
        startsPerItem: list.length ? round(list.reduce((n, r) => n + r.starts, 0) / list.length) : null,
        stalls: list.reduce((n, r) => n + r.stalls, 0),
        forcedPerItem: list.length ? round(list.reduce((n, r) => n + r.forced, 0) / list.length) : null,
        waiversPerItem: list.length ? round(list.reduce((n, r) => n + r.waivers, 0) / list.length) : null,
        firstPass: list.length ? round(list.filter((r) => r.firstPass).length / list.length) : null,
        tokensMedian: round(median(list.map((r) => r.tokens)), 0),
    });
    return { since: since || null, until: until === '￿' ? null : until, all: of(rows), fix: of(rows.filter((r) => r.fix)) };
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
