// flow: orchestration as a pure function of the journal. The orchestrator does not plan, remember
// or decide: it asks `next`, does exactly that, and reports the end of the step. The same call
// resumes an interrupted item, because an interrupted step is simply a start without an end.
import { applyAdaptations } from './adapt.mjs';
import { minutesBetween, ofItem } from './journal.mjs';

export const DEFAULT_FLOW = {
    steps: [
        { id: 'open', agent: 'route-conductor', mode: 'OPEN', phase: 'open' },
        { id: 'map', agent: 'context-cartographer', phase: 'map' },
        { id: 'design', agent: 'blueprint-architect', phase: 'design', optional: true },
        { id: 'spec', agent: 'spec-falsifier', mode: 'SPEC', phase: 'red', optional: true },
        { id: 'red', agent: 'red-first-specifier', mode: 'RED', phase: 'red' },
        { id: 'build', agent: 'slice-builder', phase: 'build' },
        { id: 'probe', agent: 'spec-falsifier', mode: 'PROBE', phase: 'probe', optional: true },
        { id: 'ops', agent: 'release-pilot', phase: 'ops', optional: true },
        { id: 'gates', gates: true },
        { id: 'proof', agent: 'proof-inspector', phase: 'proof', verdict: true },
        { id: 'green', agent: 'red-first-specifier', mode: 'GREEN', phase: 'green', bookkeeping: true },
        { id: 'commit', manual: 'commit with the message from the build handoff; do not push' },
        { id: 'close', agent: 'route-conductor', mode: 'CLOSE', phase: 'close', bookkeeping: true },
    ],
    rework: { max: 2, rerun: ['gates', 'proof'] },
    ladder: ['haiku', 'sonnet', 'opus'],
    tiers: { hard: { 'context-cartographer': 'sonnet' } },
    escalateAfter: 2,
};

/** The concrete steps of one item: optional steps only when their agent is on the route. */
export function planSteps(flow, { route = [], gates = [] } = {}) {
    return flow.steps
        .filter((s) => !s.optional || route.includes(s.agent))
        .filter((s) => !s.gates || gates.length)
        .map((s) => (s.gates ? { ...s, agents: gates } : { ...s }));
}

/**
 * The route of a fix (plan 3.4a, field report VIS 03.12): the agents that do the work, the checks the
 * project already runs, and a verdict the tool reaches itself by re-running them. No map, design, spec
 * or probe agent: the measured size of the change brings them back (lib/adapt.mjs, escalateFix), and the
 * gates a plan locks stay. The judge is the tool, so it did not produce the work; what only a person can
 * judge ([user] criteria) is asked once, at the verdict.
 */
export function fixSteps(flow, { gates = [] } = {}) {
    const pick = (id) => {
        const s = flow.steps.find((x) => x.id === id);
        return s ? { ...s } : null;
    };
    return [
        pick('red'),
        pick('build'),
        gates.length ? { ...(pick('gates') ?? { id: 'gates', gates: true }), agents: gates } : null,
        { id: 'proof', agent: 'facet', phase: 'proof', verdict: true, auto: true },
        pick('commit'),
    ].filter(Boolean);
}

/** The sections a fix's brief needs before any agent works (field report VIS 03.12: the questions came from briefs that lacked them). */
export const FIX_BRIEF = ['Where', 'Steps', 'Expected', 'Actual'];
/**
 * Causes of a return that lie in what was written about the work, not in the work: the handoff is stale, its claim has no
 * evidence, its form or the documentation is off. Whether the work really stayed as it was, the state of the files says.
 */
export const PAPER = ['stale-handoff', 'unverified-claim', 'doc-drift', 'handoff-format'];

/**
 * The gates that need not run again after a return for its papers only: every other step that was returned is done, the gates
 * had passed before the verdict, and the sources are what they were at it. null when there is nothing to keep.
 */
export function gatesToKeep(state, events, { source = null } = {}) {
    if (!state || state.closed || state.verdict !== 'REWORK') return null;
    const last = events.filter((e) => e.kind === 'verdict' && e.item === state.item).at(-1);
    if (!last?.paper || last.returned || !last.state || !source || last.state !== source) return null;
    const at = state.steps.findIndex((s) => s.status !== 'done');
    const step = state.steps[at];
    return step?.gates && step.rework && step.status === 'pending' ? step : null;
}

/** What a fix's brief lacks: a section missing or empty. `sections` may name others (facet.json fix.brief). */
export function fixBriefProblems(text, sections = FIX_BRIEF) {
    const body = (name) => {
        const m = new RegExp(`^#{1,6}\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^\\n]*\\n([\\s\\S]*?)(?=^#{1,6}\\s|$(?![\\s\\S]))`, 'mi').exec(text);
        return m ? m[1].replace(/<!--[\s\S]*?-->/g, '').trim() : null;
    };
    return sections.flatMap((name) => {
        const b = body(name);
        if (b === null) return [`no section "## ${name}"`];
        return b ? [] : [`section "## ${name}" is empty`];
    });
}

/** Where an item stands, from its events alone. */
export function itemState(events, item) {
    const mine = ofItem(events, item);
    const opened = mine.find((e) => e.kind === 'item.open');
    if (!opened) return null;
    let steps = opened.steps.map((s) => ({ ...s, status: 'pending', attempts: 0, excused: 0, notes: [] }));
    const byId = (id) => state.steps.find((s) => s.id === id);
    const state = { item, mode: opened.mode ?? 'full', tier: opened.tier ?? 'normal', openedAt: opened.at, steps, cycles: 0, verdict: null, closed: false, question: null, owner: (opened.owner ?? []).map((a) => ({ ...a, done: false })), deferred: opened.deferred ?? [] };
    for (const e of mine) {
        if (e.kind === 'route.adapt') { // the route grew while the item ran (lib/adapt.mjs): later events address the new steps
            steps = applyAdaptations(steps, [e]);
            state.steps = steps;
            // more than a fix: what a fix may leave for one run shared with others is asked in this item again
            if (e.op === 'judge' && state.deferred.length) {
                state.owner.push(...state.deferred.map((a) => ({ ...a, done: false })));
                state.deferred = [];
            }
            continue;
        }
        const step = e.step ? byId(e.step) : null;
        if (e.kind === 'step.start' && step) {
            if (step.status === 'running') {
                step.resumes = (step.resumes ?? 0) + 1; // a second start of a running step is a resume: checkpoints are kept
                continue;
            }
            // an assist helps another step; it is not a run of the helper's own step, whose status it must not change
            if (e.assist) Object.assign(step, { assisting: e.assist, statusBeforeAssist: step.status });
            else step.attempts++;
            Object.assign(step, { status: 'running', startedAt: e.at, model: e.model ?? step.model, notes: [], endedAt: undefined, refused: {}, relay: undefined, relayed: undefined });
        } else if (e.kind === 'evidence' && step?.status === 'running' && ['handoff', 'gates'].includes(e.name)) step.refused = { ...step.refused, [e.name]: e.ok === false };
        else if (e.kind === 'note' && step) step.notes.push({ at: e.at, text: e.text });
        else if (e.kind === 'step.end' && step) {
            step.endedAt = e.at;
            step.outcome = e.outcome ?? undefined;
            step.tokens = (step.tokens ?? 0) + (e.tokens ?? 0);
            // a stronger model is for work that failed. Waiting is not failing (an answer, another agent's help), and neither is a
            // run that ended with nothing refused but the form of its handoff: such a run does not count towards a stronger model
            // (field report, December, point 8: opus called for a missing section)
            if (!step.assisting && e.status !== 'DONE' && (e.status === 'NEEDS-USER' || (e.status === 'BLOCKED' && e.for) || (step.refused?.handoff && !step.refused.gates))) step.excused = (step.excused ?? 0) + 1;
            if (step.assisting) {
                const helped = byId(step.assisting);
                // a helper that cannot finish either hands its question up: the helped step waits on it, it is not restarted (field report 43)
                if (helped && e.status === 'NEEDS-USER') Object.assign(helped, { status: 'needs-user', assisted: true, question: e.question ?? `${step.agent}, helping ${helped.id}, needs an answer — see its handoff` });
                else if (helped && e.status === 'BLOCKED') Object.assign(helped, { status: 'blocked', assisted: true, question: e.question ?? `${step.agent} could not unblock ${helped.id} — see its handoff` });
                else if (helped) Object.assign(helped, { status: 'pending', assisted: true });
                Object.assign(step, { assisting: undefined, status: step.statusBeforeAssist ?? 'done', statusBeforeAssist: undefined });
            } else if (e.status === 'DONE') step.status = 'done';
            else if (e.status === 'BLOCKED') Object.assign(step, { status: 'blocked', blockedFor: e.for ?? null, question: e.question ?? null });
            else if (e.status === 'NEEDS-USER') Object.assign(step, { status: 'needs-user', question: e.question ?? null });
            else Object.assign(step, { status: 'pending', interrupted: true });
        } else if (e.kind === 'answer' && step) {
            // --redo: the answer is for the helper that asked — it goes back to it, and the step it helps keeps waiting
            // --for: the answer is work for another agent of the route first — it helps, then the step runs again
            if (e.for) Object.assign(step, { status: 'blocked', blockedFor: e.for, assisted: false, question: null, relay: e.text ?? true, relayed: true });
            else if (e.redo && step.assisted && step.blockedFor) Object.assign(step, { status: 'blocked', assisted: false, question: null, relay: e.text ?? true });
            else Object.assign(step, { status: 'pending', assisted: false, question: null });
        }
        // the question of a waiting step, said again (facet flow ask): the journal is fixed without running the agent again
        else if (e.kind === 'question' && step && ['needs-user', 'blocked'].includes(step.status)) step.question = e.text;
        else if (e.kind === 'verdict') {
            state.verdict = e.verdict;
            state.returnedBy = e.returned ? (e.by ?? null) : null;
            if (e.verdict === 'REWORK') {
                state.cycles++;
                for (const s of steps) {
                    // sent back from a later step (flow back): that step waits again, and what was already recorded of the
                    // product after it was built — green, the commit — is done again on the corrected one
                    if (e.returned) {
                        if (s.id === e.returned.to) Object.assign(s, { status: 'pending', rework: true });
                        else if (steps.indexOf(s) > steps.findIndex((x) => x.id === e.returned.to) && s.status !== 'pending' && ((opened.rerun ?? []).includes(s.id) || s.gates || s.verdict || s.bookkeeping || s.manual)) Object.assign(s, { status: 'pending', rework: true, question: null, assisted: false });
                        continue;
                    }
                    if (s.status !== 'done') continue;
                    // the agent's steps, or the one step the fix names (agent:cause:step): two steps of one agent are two documents
                    const named = (e.fixes ?? []).some((f) => f.agent === s.agent && (!f.step || f.step === s.id));
                    if ((named && !s.bookkeeping && !s.verdict) || (opened.rerun ?? []).includes(s.id)) Object.assign(s, { status: 'pending', rework: true });
                }
                // a person's run of a check was of the product as it was: it is asked again where it is due after the return
                if (e.returned) for (const a of state.owner) if (a.check && (a.before === 'close' || steps.findIndex((s) => s.id === a.before) > steps.findIndex((s) => s.id === e.returned.to))) a.done = false;
            }
        } else if (e.kind === 'step.kept' && step && step.rework && step.status === 'pending') Object.assign(step, { status: 'done', rework: false, kept: true });
        else if (e.kind === 'owner.done') {
            const a = state.owner.find((x) => x.id === (e.action ?? e.id));
            if (a) a.done = true;
        } else if (e.kind === 'item.close') state.closed = true;
        // a fix whose defect did not show: set aside by a person, not closed — nothing was fixed, so nothing counts it as done
        else if (e.kind === 'item.yield' && e.outcome) state.outcome = e.outcome;
        else if (e.kind === 'item.open' && state.outcome) { // taken up again, with a better brief: red looks for it anew
            state.outcome = null;
            for (const s of steps) if (s.outcome) Object.assign(s, { status: 'pending', question: null, outcome: undefined });
        }
    }
    return state;
}

/** Why a verdict may not be recorded now, or null: the judging step and every step before it must be done. */
export function verdictBlocker(state) {
    if (!state) return 'the item is not open';
    const judge = state.steps.findIndex((s) => s.verdict);
    if (judge < 0) return null;
    const notDone = state.steps.slice(0, judge + 1).filter((s) => s.status !== 'done');
    return notDone.length ? `steps not done yet: ${notDone.map((s) => `${s.id} (${s.status})`).join(', ')} — a verdict comes after the ${state.steps[judge].id} step of this round` : null;
}

/** The model of a step: the role's phase model, the tier override, one step up after repeated failure. */
export function modelFor(step, { loadouts = {}, flow = DEFAULT_FLOW, tier = 'normal' } = {}) {
    const role = loadouts.roles?.[step.agent];
    let model = flow.tiers?.[tier]?.[step.agent] ?? role?.model?.[step.phase] ?? role?.model?.default ?? null;
    if (!model) return { model: null, escalated: false };
    const ladder = flow.ladder ?? [];
    const escalated = step.attempts - (step.excused ?? 0) >= (flow.escalateAfter ?? 2) && ladder.indexOf(model) >= 0 && ladder.indexOf(model) < ladder.length - 1;
    if (escalated) model = ladder[ladder.indexOf(model) + 1];
    return { model, escalated };
}

/** The one thing to do now. Never more than one. */
export function next(state, { loadouts = {}, flow = DEFAULT_FLOW } = {}) {
    if (!state) return { action: 'open' };
    if (state.closed) return { action: 'complete', item: state.item };
    if (state.outcome) return { action: 'complete', item: state.item, outcome: state.outcome };
    const { steps } = state;
    const running = steps.find((s) => s.status === 'running');
    if (running) return { action: 'resume', item: state.item, step: running.id, agent: running.agent, agents: running.gates ? running.agents : undefined, mode: running.mode, model: running.model ?? null };
    const waiting = steps.find((s) => s.status === 'needs-user');
    if (waiting) return { action: 'ask', item: state.item, step: waiting.id, agent: waiting.agent, question: waiting.question ?? 'see the handoff of this step', outcome: waiting.outcome };
    const blocked = steps.find((s) => s.status === 'blocked');
    if (blocked) {
        // the agent's working step, not its bookkeeping one: the specifier helps as red, never as the green after the verdict
        const theirs = [...steps].reverse().filter((s) => s.agent === blocked.blockedFor && s.id !== blocked.id);
        const helper = blocked.blockedFor && !blocked.assisted ? (theirs.find((s) => !s.bookkeeping) ?? theirs[0] ?? null) : null;
        const who = blocked.agent ?? (blocked.gates ? `the gates (${blocked.agents.join(', ')})` : `step ${blocked.id}`);
        if (!helper) return { action: 'ask', item: state.item, step: blocked.id, agent: blocked.agent, question: blocked.question ?? `${who} ${blocked.agent ? 'is' : 'are'} blocked and nobody on the route can unblock it — see the gate reports` };
        return { action: 'call', item: state.item, step: helper.id, agent: helper.agent, mode: helper.mode, assist: blocked.id, ...modelFor(helper, { loadouts, flow, tier: state.tier }), phase: helper.phase, why: blocked.relayed ? `the person's answer for ${blocked.id} is your work first${typeof blocked.relay === 'string' ? `: ${blocked.relay}` : ''}` : blocked.relay ? `your question about ${blocked.id} is answered${typeof blocked.relay === 'string' ? `: ${blocked.relay}` : ''} — finish the help you were giving` : `${blocked.agent} is blocked: read the note addressed to you in its handoff` };
    }
    if (state.verdict === 'REWORK' && state.cycles > (flow.rework?.max ?? 2) && !state.returnedBy) return { action: 'ask', item: state.item, step: 'proof', question: `rework cycle ${state.cycles} exceeds the limit of ${flow.rework?.max ?? 2}: read the proof and decide` };
    const step = steps.find((s) => s.status === 'pending');
    // what only the person can do is asked when it is due, all of it at once, before the step that needs it (field report 26)
    const due = (state.owner ?? []).filter((a) => !a.done && (step ? a.before === step.id : a.before === 'close'));
    if (due.length) return { action: 'owner', item: state.item, step: step?.id ?? 'close', actions: due };
    if (!step) return { action: 'close', item: state.item };
    if (step.manual) return { action: 'manual', item: state.item, step: step.id, what: step.manual };
    if (step.gates) return { action: 'gates', item: state.item, step: step.id, agents: step.agents };
    if (step.auto) return { action: 'judge', item: state.item, step: step.id, attempt: step.attempts + 1 };
    return { action: 'call', item: state.item, step: step.id, agent: step.agent, mode: step.rework ? 'REWORK' : step.mode, phase: step.rework && step.agent ? (loadouts.roles?.[step.agent]?.phases?.rework ? 'rework' : step.phase) : step.phase, attempt: step.attempts + 1, interrupted: !!step.interrupted, verdict: step.verdict || undefined, ...modelFor(step, { loadouts, flow, tier: state.tier }) };
}

/** What a fresh agent needs to continue an interrupted step — instead of the whole context. */
export function resumeCard(state, stepId, { runs = [], changed = [] } = {}) {
    const step = state.steps.find((s) => s.id === stepId);
    if (!step) return `no step "${stepId}" in ${state.item}`;
    const since = runs.filter((r) => !step.startedAt || r.at >= step.startedAt);
    const failed = since.filter((r) => r.kind === 'run' && r.exit !== 0);
    const lines = [
        `RESUME ${state.item} / ${step.id} — ${step.agent}${step.mode ? ` (${step.mode})` : ''}, attempt ${step.attempts}, started ${step.startedAt ?? '—'}`,
        `Done before this step: ${state.steps.filter((s) => s.status === 'done').map((s) => s.id).join(', ') || 'nothing'}`,
        step.notes.length ? 'Checkpoints of this step (oldest first):' : 'No checkpoints were written in this step: assume nothing is finished, verify before continuing.',
        ...step.notes.slice(-6).map((n) => `  ${n.at.slice(11, 16)}  ${n.text}`),
        `Commands since the step started: ${since.filter((r) => r.kind === 'run').length} (${failed.length} failed)`,
        ...failed.slice(-2).map((r) => `  failed: $ ${r.cmd} → exit ${r.exit}`),
        `Files changed in the working tree: ${changed.length}${changed.length ? ` — ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? ', …' : ''}` : ''}`,
        'Continue from the last checkpoint. Do not redo what a checkpoint lists as done; verify it with one command instead. Do not re-read handoffs you can verify with `facet capsule verify`.',
    ];
    return lines.join('\n');
}

/** One line per step for humans: what happened, how long, on which model. */
export function statusLines(state) {
    const mark = { done: '✓', running: '▶', pending: '·', blocked: '✗', 'needs-user': '?' };
    return state.steps.map((s) => {
        const took = s.startedAt && s.endedAt ? ` ${minutesBetween(s.startedAt, s.endedAt)} min` : '';
        return `${mark[s.status] ?? ' '} ${s.id.padEnd(7)} ${(s.agent ?? (s.gates ? s.agents.join('+') : 'you')).padEnd(22)} ${s.status}${s.attempts > 1 ? ` ×${s.attempts}` : ''}${s.model ? ` · ${s.model}` : ''}${took}${s.tokens ? ` · ${s.tokens} tok` : ''}${s.rework ? ' · rework' : ''}${s.interrupted && s.status === 'pending' ? ' · interrupted' : ''}`;
    });
}
