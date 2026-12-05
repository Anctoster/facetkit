// Surface (plan 3.5): what a project uses of the kit, and what each agent reads on every call.
// The kit grew a command or a rule each time something went wrong; nothing tells which of them are used.
// Local only: a command's name and the day — no arguments, no paths, no item, nothing about the project.
// Nothing is removed here: an unused command is marked experimental and removed later (principle P3);
// a rule the agents ignore is changed by a person, after a trial (3.6) — this only shows where to look.

/** The line of a use: the day and the command (with its subcommand for the commands that have them). */
export function useLine(command, sub, { day = new Date().toISOString().slice(0, 10), subcommands = SUBCOMMANDS } = {}) {
    const cmd = subcommands.includes(command) && /^[a-z][a-z-]{0,30}$/.test(sub ?? '') ? `${command} ${sub}` : command;
    return { day, cmd };
}

/** Commands whose first word is a subcommand worth telling apart. */
export const SUBCOMMANDS = ['flow', 'proof', 'cost', 'criteria', 'evidence', 'tension', 'domain', 'retro', 'key', 'echo', 'origin', 'canary', 'skills'];

/** Calls per command over the uses since `since` (YYYY-MM-DD), and the known commands never called. */
export function usageReport(uses, known, { since = '0000-00-00' } = {}) {
    const rows = new Map();
    for (const u of uses) {
        if (!u?.cmd || u.day < since) continue;
        const r = rows.get(u.cmd) ?? { cmd: u.cmd, calls: 0, last: '' };
        r.calls++;
        if (u.day > r.last) r.last = u.day;
        rows.set(u.cmd, r);
    }
    const used = [...rows.values()].sort((a, b) => b.calls - a.calls || a.cmd.localeCompare(b.cmd));
    const seen = new Set(used.map((r) => r.cmd));
    const top = new Set(used.map((r) => r.cmd.split(' ')[0]));
    const unused = known.filter((c) => !seen.has(c) && !(c.includes(' ') ? false : top.has(c))).sort();
    return { used, unused, days: new Set(uses.filter((u) => u?.day >= since).map((u) => u.day)).size };
}

const words = (text) => (String(text ?? '').match(/\S+/g) ?? []).length;

/**
 * What an agent reads on each call of a phase: its definition and the rules composed for it, in words,
 * with the rules the record calls ignored or without effect (verdicts of the skills diagnosis).
 */
export function agentSurface({ agent, phase, definition, rules = [], verdicts = new Map() }) {
    const weak = rules.filter((r) => /ignored|no measurable effect/.test(verdicts.get(r.ref) ?? ''));
    const def = words(definition);
    const ruleWords = rules.reduce((n, r) => n + (r.words ?? 0), 0);
    return { agent, phase, definition: def, rules: ruleWords, total: def + ruleWords, weak: weak.map((r) => ({ ref: r.ref, words: r.words ?? 0, verdict: verdicts.get(r.ref) })), weakWords: weak.reduce((n, r) => n + (r.words ?? 0), 0) };
}

export function renderSurface({ usage, agents, since }) {
    const out = [`Commands since ${since} (${usage.days} day(s) with any use):`];
    out.push(...(usage.used.length ? usage.used.map((r) => `  ${r.cmd.padEnd(28)} ${String(r.calls).padStart(5)}  last ${r.last}`) : ['  none recorded yet']));
    out.push(`Never called (${usage.unused.length}) — candidates for "experimental" in the README, removal only in 2.5 (P3):`);
    out.push(usage.unused.length ? `  ${usage.unused.join(', ')}` : '  none');
    if (agents.length) {
        out.push('What an agent reads on every call (words: definition + rules):');
        for (const a of agents) out.push(`  ${`${a.agent} · ${a.phase}`.padEnd(40)} ${String(a.total).padStart(5)} = ${a.definition} + ${a.rules}${a.weak.length ? `   ${a.weakWords} in rules the record calls ignored or without effect: ${a.weak.map((w) => w.ref).join(', ')}` : ''}`);
        out.push('A weak rule is changed by a person after a trial (facet skills, plan 3.6), not removed here.');
    }
    return out.join('\n');
}
