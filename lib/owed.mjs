// One long run of a check for several fixes (0.9.x). An owner action with "fixes": N is not asked in every fix: a fix
// closes without it and owes it; the Nth fix, or a run between fixes, does it once for all of them. What is owed is
// computed from the journal and is said until a passing run covers it — a skipped run is never silent.
import { ofItem } from './journal.mjs';

/** Actions of the project that may wait for the Nth fix: they name a check, and N is a whole number of at least 2. */
export const sharedActions = (actions = []) => actions.filter((a) => a?.id && typeof a.check === 'string' && Number.isInteger(a.fixes) && a.fixes >= 2);

/** The runs closed fixes owe: [{ item, action, check, closedAt, commit }], oldest first. */
export function owedRuns(events, { check = null } = {}) {
    const covered = new Map(); // `${check}\n${item}` → when a passing run last covered it
    for (const e of events) if (e.kind === 'owner.covered' && Array.isArray(e.covers)) for (const id of e.covers) covered.set(`${e.check}\n${id}`, e.at);
    const out = [];
    for (const item of new Set(events.filter((e) => e.kind === 'item.open' && e.deferred?.length).map((e) => e.item))) {
        const mine = ofItem(events, item);
        const close = mine.filter((e) => e.kind === 'item.close').at(-1);
        if (!close) continue;
        // a fix that grew out of its limits was asked for the run itself (lib/flow.mjs): it owes nothing
        if (mine.some((e) => e.kind === 'route.adapt' && e.op === 'judge')) continue;
        for (const d of mine.filter((e) => e.kind === 'item.open').at(-1).deferred ?? []) {
            if (check && d.check !== check) continue;
            if ((covered.get(`${d.check}\n${item}`) ?? '') >= close.at) continue;
            out.push({ item, action: d.id, check: d.check, closedAt: close.at, commit: close.commit ?? null });
        }
    }
    return out.sort((a, b) => a.closedAt.localeCompare(b.closedAt));
}

/** Of the project's owner actions on this route: which are asked in the item, which it closes owing. */
export function splitActions(actions, events, { fix = false } = {}) {
    const shared = new Set(fix ? sharedActions(actions).map((a) => a.id) : []);
    const now = [];
    const deferred = [];
    for (const a of actions) {
        const owed = shared.has(a.id) ? owedRuns(events, { check: a.check }) : [];
        if (shared.has(a.id) && owed.length + 1 < a.fixes) deferred.push(a);
        else now.push(owed.length ? { ...a, covers: owed.map((o) => o.item) } : a);
    }
    return { now, deferred };
}

export const renderOwed = (list, now = Date.now()) => list.map((o) => `  ${o.check}: owed by ${o.item}, closed ${o.closedAt.slice(0, 16).replace('T', ' ')} (${Math.max(0, Math.round((now - Date.parse(o.closedAt)) / 3600000))} h ago)${o.commit ? `, commit ${String(o.commit).slice(0, 10)}` : ''}`).join('\n');
