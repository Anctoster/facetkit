// drive: the coordinator as a script (plan 3.8, A6). It reads the journal, starts the one step the flow names,
// runs that agent headless, ends the step through the same gates a person would pass, and goes on — until
// something needs a person, the budget is spent, or a step does not end cleanly. It decides nothing itself:
// the order is the flow's, the verdict the inspector's or the tool's, every refusal the gates'.
//
// The model tokens of coordination are the reason (field report VIS, December: the orchestrating session
// spent about 95 % of the tokens of an item). A script spends none.

/** The status word an agent ends with: the last DONE, BLOCKED or NEEDS-USER it printed on a line of its own or as the last word. */
export function statusOf(text) {
    const words = [...String(text ?? '').matchAll(/(?:^|\s|\*\*|`)(DONE|BLOCKED|NEEDS-USER)(?=$|[\s.*`:])/gm)].map((m) => m[1]);
    return words.at(-1) ?? null;
}

/** The inspector's proof: its first line is the verdict; fixes are `agent:cause` items, `agent:cause:step` when one step's document is meant; scores `agent=n`. */
export function proofOf(text) {
    const all = String(text ?? '');
    const lines = all.split('\n');
    // the template's "## Verdict" section first; else the first line (a proof written before the template had it)
    const at = lines.findIndex((l) => /^##\s*Verdict\b/i.test(l));
    const rest = at >= 0 ? lines.slice(at + 1) : [];
    const next = rest.findIndex((l) => /^##\s/.test(l));
    const section = next >= 0 ? rest.slice(0, next) : rest;
    const word = (l) => {
        const t = (l ?? '').replace(/[#*`]/g, '').trim();
        // the template's own "PASS | REWORK | NEEDS-USER" is no verdict: one word is
        if (t.includes('|')) return null;
        return ['PASS', 'REWORK', 'NEEDS-USER'].find((v) => t.toUpperCase().startsWith(v)) ?? null;
    };
    const verdict = (at >= 0 ? word(section.find((l) => l.trim())) : null) ?? word(lines.find((l) => l.trim()));
    const fixes = [...new Set([...all.matchAll(/^\s*(?:\d+[.)]|[-*])\s*`?([a-z][a-z0-9-]*):([a-z][a-z-]*)(?::([a-z][a-z-]*))?`?/gm)].map((m) => [m[1], m[2], m[3]].filter(Boolean).join(':')))];
    // "agent: 8/10" in prose, or a row of the template's Scores table: | agent | 8 | … |
    const scores = [
        ...[...all.matchAll(/\b([a-z][a-z0-9-]*)\s*[=:]\s*(\d{1,2})\s*\/\s*10\b/g)].map((m) => `${m[1]}=${m[2]}`),
        ...[...all.matchAll(/^\|\s*`?([a-z][a-z0-9-]*)`?\s*\|\s*(\d{1,2})\s*\|/gm)].filter((m) => Number(m[2]) <= 10).map((m) => `${m[1]}=${m[2]}`),
    ];
    return { verdict, fixes, scores: [...new Set(scores)] };
}

/** Tokens of a headless call: `claude -p --output-format json` reports usage; anything else reports none. */
export function callResult(stdout) {
    try {
        const j = JSON.parse(stdout);
        const u = j.usage ?? {};
        const tokens = ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'].reduce((s, k) => s + (Number(u[k]) || 0), 0);
        return { text: String(j.result ?? ''), tokens: tokens || null, error: j.is_error ? String(j.result ?? 'error') : null };
    } catch {
        return { text: String(stdout ?? ''), tokens: null, error: null };
    }
}

/** What the agent is given: its own definition, the call, and the rules of its step. Nothing of the coordinator's context. */
export function promptFor({ definition, item, step, mode, model, rules = null, card = null, fixOnly = null }) {
    const body = String(definition ?? '').replace(/^---\n[\s\S]*?\n---\n/, '').trim();
    return [
        body,
        '',
        '## This call',
        `Item ${item}, step ${step}${mode ? `, mode ${mode}` : ''}${model ? `, model ${model}` : ''}.`,
        'The flow commands are run by the coordinator: do not run `facet flow start`, `facet flow end` or `facet flow verdict` yourself.',
        card ? `\nResume from this card instead of starting over:\n\n${card}` : null,
        fixOnly ? `\nYour handoff was refused. Fix only these, nothing else:\n${fixOnly}` : null,
        rules ? `\n## Rules for this step\n${rules}` : null,
        '\nEnd your reply with one line holding only your status: DONE, BLOCKED or NEEDS-USER.',
    ].filter((l) => l !== null).join('\n');
}

/**
 * The loop. `facet(args)` runs the kit's own CLI and returns { code, out }; `call({ agent, model, prompt })` runs one agent
 * and returns { text, tokens, error }; `read(name)` gives the files it needs (`definition:<agent>`, `rules:<agent>.<phase>`, `proof:<item>`).
 * Returns { steps, tokens, stop, why }.
 */
export async function drive({ item, facet, call, read, next, budget = null, maxSteps = 20, log = () => {} }) {
    let tokens = 0;
    let stepRules = null;
    const steps = [];
    const at = ['--item', item];
    const stop = (why, kind = 'stop') => ({ steps, tokens, stop: kind, why });
    for (let i = 0; i < maxSteps; i++) {
        const n = next();
        if (!n) return stop('no open item');
        if (n.action === 'complete') return stop(`${item} is closed`, 'done');
        if (n.action === 'close') return stop(`every step is done: close it — facet flow close --item ${item} (the close needs a person's look at the proof)`, 'close');
        if (['ask', 'owner', 'manual', 'open'].includes(n.action)) return stop(n.question ?? (n.actions ? n.actions.map((a) => `${a.id}: ${a.do}`).join('; ') : n.what ?? n.action), 'person');
        if (n.action === 'gates') return stop(`step ${n.step} runs gates in parallel (${n.agents.join(', ')}): call them yourself — drive runs one agent at a time`, 'person');
        if (budget !== null && tokens >= budget) return stop(`budget of ${budget} tokens spent (${tokens})`, 'budget');
        if (n.action === 'judge') {
            const r = facet(['flow', 'judge', ...at]);
            log(r.out.trim());
            steps.push({ step: n.step, agent: null, status: r.code === 0 ? 'judged' : 'refused' });
            if (r.code !== 0) return stop(`flow judge refused: ${r.out.trim().split('\n').at(-1)}`);
            continue;
        }
        // call or resume: one agent, its step started and ended by the gates
        const resume = n.action === 'resume';
        if (!resume) {
            const s = facet(['flow', 'start', n.step, ...at, ...(n.assist ? ['--assist', n.assist] : [])]);
            if (s.code !== 0) return stop(`flow start refused: ${s.out.trim().split('\n').at(-1)}`);
            // the start may write this step's own rules (an experiment, a lesson, a cap): those replace the role's usual ones
            stepRules = /rules for this step[^:]*: (.+)$/m.exec(s.out)?.[1]?.trim() ?? null;
        }
        const definition = read(`definition:${n.agent}`);
        if (!definition) return stop(`no definition of ${n.agent} (agents/${n.agent}.md): drive does not guess an agent`);
        const card = resume ? facet(['flow', 'resume', n.step, ...at]).out : null;
        const rules = (stepRules ? read(`file:${stepRules}`) : null) ?? (n.phase ? read(`rules:${n.agent}.${n.phase}`) : null);
        stepRules = null;
        let fixOnly = null;
        for (let attempt = 0; attempt < 2; attempt++) {
            const r = await call({ agent: n.agent, model: n.model ?? null, prompt: promptFor({ definition, item, step: n.step, mode: n.mode, model: n.model, rules, card, fixOnly }) });
            tokens += r.tokens ?? 0;
            if (r.error) return stop(`${n.agent} failed: ${r.error.slice(0, 200)} — the step stays open; facet flow resume shows where it stands`);
            const status = statusOf(r.text);
            if (!status) return stop(`${n.agent} ended without a status word — the step stays open; read its reply and end the step yourself`);
            const end = facet(['flow', 'end', n.step, ...at, '--status', status, ...(r.tokens ? ['--tokens', String(r.tokens)] : []), ...(status === 'NEEDS-USER' && r.text.trim().split('\n').slice(-6, -1).join(' ').trim() ? ['--question', r.text.trim().split('\n').slice(-6, -1).join(' ').slice(0, 300)] : [])]);
            if (end.code === 0) {
                steps.push({ step: n.step, agent: n.agent, model: n.model ?? null, status, tokens: r.tokens });
                log(`${n.step} ${n.agent}: ${status}${r.tokens ? ` · ${r.tokens} tok` : ''}`);
                if (status !== 'DONE') return stop(`${n.agent} reported ${status}`, status === 'NEEDS-USER' ? 'person' : 'stop');
                fixOnly = null;
                break;
            }
            // the handoff was refused: once back to the same agent with exactly what to fix, then a person
            if (attempt === 1) return stop(`flow end refused twice:\n${end.out.trim()}`);
            fixOnly = end.out.trim();
        }
        // a judging step: its verdict comes from the proof it wrote, recorded through the same command a person uses
        if (n.verdict) {
            const proof = proofOf(read(`proof:${item}`));
            if (!proof.verdict) return stop(`${n.agent} left no verdict on the first line of its proof`);
            if (proof.verdict === 'NEEDS-USER') return stop(`${n.agent}: NEEDS-USER — read the proof`, 'person');
            const v = facet(['flow', 'verdict', proof.verdict, ...at, ...(proof.fixes.length ? ['--fix', proof.fixes.join(',')] : []), ...(proof.scores.length ? ['--score', proof.scores.join(',')] : [])]);
            log(v.out.trim().split('\n')[0]);
            if (v.code !== 0) return stop(`flow verdict refused: ${v.out.trim().split('\n').at(-1)}`);
        }
    }
    return stop(`${maxSteps} steps without an end: stopped`);
}
