// incidents: the quality loop's test set (plan 3.6). Every measured return becomes an incident — the state
// before the step that caused it, the criterion it broke, the command that checks it — so a proposed rule can
// be tried on the very mistakes it claims to prevent before anyone adopts it.
//
//   incident     .facet/incidents/<id>/incident.json: { id, item, step, agent, criterion, check, command, cause, excerpt, snapshot }
//   replay       the source step re-run from its snapshot with the candidate rules, twice; "fixed" only when both runs pass
//   states       proposed → replayed (the tool, after a fixed replay) → conditional → confirmed | reverted (a person, each)
//   probation    a conditional or adopted change that sees its cause twice more is proposed for revert
//   budget       a new rule is adopted only by retiring or merging an old one
//
// A judged origin is the reviewer's word: it makes no incident, because nothing can be replayed against it.
import fs from 'node:fs';
import path from 'node:path';
import { closedItems } from './journal.mjs';

export const incidentsDir = (root) => path.join(root, '.facet', 'incidents');
export const incidentId = (o) => `${o.item}-${o.criterion ?? 'x'}-${o.step}`.replace(/[^A-Za-z0-9._-]+/g, '-');

/** The incident an origin event makes, or null when it cannot be replayed (judged, not charged, no snapshot or no command). */
export function incidentOf(origin, { criterion = null, command = null, snapshot = null } = {}) {
    if (!origin || origin.method === 'judged' || origin.charged === false || !origin.step || !origin.agent) return null;
    if (!snapshot || !command) return null;
    return {
        id: incidentId(origin), item: origin.item, step: origin.step, agent: origin.agent, model: origin.model ?? null,
        criterion: origin.criterion ?? null, check: criterion?.check ?? null, command, cause: origin.cause, method: origin.method,
        excerpt: criterion?.text ? String(criterion.text).slice(0, 400) : null, snapshot,
    };
}
export function saveIncident(root, incident) {
    const dir = path.join(incidentsDir(root), incident.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'incident.json'), `${JSON.stringify(incident, null, 2)}\n`);
    return dir;
}
export function loadIncidents(root) {
    const dir = incidentsDir(root);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).sort().map((d) => path.join(dir, d, 'incident.json')).filter((f) => fs.existsSync(f)).map((f) => JSON.parse(fs.readFileSync(f, 'utf-8')));
}

/** The instruction an agent gets in a replay: the candidate rules, then what the step had to make true. */
export const replayPrompt = (incident, rules) => [
    rules.trim(),
    '',
    `## Task`,
    `You are ${incident.agent}, doing step "${incident.step}" of ${incident.item} again from the state it started in.`,
    incident.excerpt ? `What must be true when you finish (criterion ${incident.criterion}): ${incident.excerpt}` : `Criterion ${incident.criterion} must hold when you finish.`,
    incident.check ? `It is checked by: ${incident.check}` : '',
    'Make the change in this working tree. Do not edit the check.',
].filter((l) => l !== '').join('\n');

/** The verdict of a replay: fixed only when every run passed and there were at least `need` runs. */
export function replayVerdict(runs, { need = 2 } = {}) {
    const passed = runs.filter((r) => r.passed).length;
    if (runs.length < need) return { fixed: false, why: `${runs.length} of ${need} runs` };
    return passed === runs.length ? { fixed: true, why: `${passed} of ${runs.length} runs pass the criterion` } : { fixed: false, why: `${passed} of ${runs.length} runs pass: not fixed` };
}

/** The verdict over a candidate's replays: every incident fixed and every control kept; a broken control rejects it. */
export function replaySummary(fixed, kept = []) {
    const broken = kept.filter((k) => !k.fixed);
    const open = fixed.filter((f) => !f.fixed);
    if (broken.length) return { fixed: false, broke: true, why: `the candidate breaks ${broken.length} of ${kept.length} control(s): ${broken.map((k) => k.id).join(', ')}` };
    if (open.length) return { fixed: false, broke: false, why: `${fixed.length - open.length} of ${fixed.length} incident(s) fixed — ${open.map((f) => `${f.id}: ${f.why}`).join('; ')}` };
    return { fixed: true, broke: false, why: `${fixed.length} incident(s) fixed in every run${kept.length ? `, ${kept.length} control(s) kept` : ''}` };
}

/** Replays on the journal, per incident and loadout: { incident, loadout, runs: [{ run, passed }] }. */
export function replaysOf(events, { incident = null, loadout = null } = {}) {
    const by = new Map();
    for (const e of events) if (e.kind === 'replay' && (!incident || e.incident === incident) && (!loadout || e.loadout === loadout)) {
        const key = `${e.incident}|${e.loadout}`;
        if (!by.has(key)) by.set(key, { incident: e.incident, loadout: e.loadout, proposal: e.proposal ?? null, runs: [] });
        by.get(key).runs.push({ run: e.run, passed: e.passed });
    }
    return [...by.values()];
}

// proposal states: what the tool may set, and what only a person may
export const STATES = ['proposed', 'testing', 'replayed', 'conditional', 'confirmed', 'adopted', 'reverted', 'rejected'];
const PERSON = new Set(['conditional', 'confirmed', 'reverted', 'rejected', 'adopted']);
const NEXT = { proposed: ['testing', 'replayed', 'rejected', 'conditional', 'adopted'], testing: ['replayed', 'rejected', 'adopted', 'conditional'], replayed: ['conditional', 'rejected', 'testing'], conditional: ['confirmed', 'reverted'], confirmed: ['reverted'], adopted: ['reverted'], reverted: [], rejected: [] };

/** May a proposal move from its status to `to`, and by whom? A person's states need `by`. */
export function mayMove(proposal, to, { by = null } = {}) {
    const from = proposal.status ?? 'proposed';
    if (!STATES.includes(to)) return { ok: false, why: `unknown state "${to}"` };
    if (!(NEXT[from] ?? []).includes(to)) return { ok: false, why: `${proposal.id} is ${from}: it cannot become ${to} (from ${from}: ${(NEXT[from] ?? []).join(', ') || 'nothing'})` };
    if (PERSON.has(to) && !by) return { ok: false, why: `${to} is a person's decision: --by NAME` };
    if (to === 'conditional' && !['load', 'instrument'].includes(proposal.kind) && !proposal.replay?.fixed) return { ok: false, why: `${proposal.id} has no fixed replay: replay it on its incidents first (facet evolve replay)` };
    return { ok: true };
}

/** Probation: incidents of the same cause and agent in items closed after the change went in. */
export function probation(proposal, events, { limit = 2, patternsOf } = {}) {
    const since = proposal.conditionalAt ?? proposal.adoptedAt;
    if (!since || !['conditional', 'adopted', 'confirmed'].includes(proposal.status)) return null;
    const after = new Set(closedItems(events.filter((e) => e.at >= since)));
    const seen = patternsOf(events).flatMap((p) => (p.mode === proposal.mode && (p.agent ?? null) === (proposal.agent ?? null) ? p.incidents : [])).filter((i) => after.has(i.item));
    const items = [...new Set(seen.map((i) => i.item))];
    return { items, revert: items.length >= limit };
}

/** The revert proposal probation makes: one per change, never twice. */
export function revertProposal(proposal, items, existing, { now = new Date().toISOString() } = {}) {
    const key = `revert|${proposal.id}`;
    if (existing.some((p) => p.key === key)) return null;
    return { id: `EVO-${String(existing.length + 1).padStart(3, '0')}`, key, status: 'proposed', kind: 'revert', of: proposal.id, mode: proposal.mode, agent: proposal.agent, facet: proposal.facet, items, why: `"${proposal.mode}" by ${proposal.agent ?? 'the team'} happened again in ${items.length} item(s) after ${proposal.id} went in: ${items.join(', ')}`, change: `revert ${proposal.id}${proposal.facet ? ` (${proposal.facet})` : ''}`, design: null, createdAt: now };
}

/** Words of a rule's text, as the loadout counts them. */
export const wordsOf = (text) => (String(text ?? '').match(/\S+/g) ?? []).length;

/**
 * The word budget (plan 3.6): adopting a new rule, or a longer wording, without retiring or merging an old one
 * is refused — rules accumulate faster than anyone reads them.
 */
export function budgetCheck({ kind, current = null, candidate = null, retire = [] }) {
    if (retire.length) return { ok: true, why: `retires ${retire.join(', ')}` };
    if (kind === 'create') return { ok: false, why: 'a new rule goes in only when an old one goes out: --retire <skill:facet> (or --merge <skill:facet>)' };
    if (['reword', 'change'].includes(kind) && candidate !== null && current !== null && wordsOf(candidate) > wordsOf(current)) return { ok: false, why: `the candidate has ${wordsOf(candidate)} words against ${wordsOf(current)}: shorten it, or --retire another rule` };
    return { ok: true, why: 'within the words it replaces' };
}
