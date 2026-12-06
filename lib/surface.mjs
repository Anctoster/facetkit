// Surface (plan 3.5): what a project uses of the kit, and what each agent reads on every call.
// The kit grew a command or a rule each time something went wrong; nothing tells which of them are used.
// Local only: a command's name and the day — no arguments, no paths, no item, nothing about the project.
// Nothing is removed here: an unused command is marked experimental and removed later (principle P3);
// a rule the agents ignore is changed by a person, after a trial (3.6) — this only shows where to look.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * A project's place as one string, however it was reached: the real path (Windows short names such as RUNNER~1
 * and links resolved), lower case on Windows, where case does not tell paths apart. The domain engines do the same.
 */
export function placeOf(root, platform = process.platform) {
    let p = path.resolve(root);
    try {
        p = fs.realpathSync.native(p);
    } catch { /* not there yet: as given */ }
    return platform === 'win32' ? p.toLowerCase() : p;
}

/**
 * Where the count lives: in the user's data folder, one file per project — outside every working tree,
 * with or without git (the domains' folders often have none), kept across clones; the file is named by a
 * hash of the project's place, so no project name is written. FACETKIT_DATA names another folder.
 */
export function usageFile(projectRoot, { env = process.env, platform = process.platform, home = os.homedir() } = {}) {
    const base = env.FACETKIT_DATA ?? (platform === 'win32' ? path.join(env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local'), 'facetkit') : path.join(env.XDG_DATA_HOME ?? path.join(home, '.local', 'share'), 'facetkit'));
    const key = crypto.createHash('sha256').update(placeOf(projectRoot, platform)).digest('hex').slice(0, 16);
    return path.join(base, 'usage', `${key}.jsonl`);
}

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

export function renderSurface({ usage, agents, since, file }) {
    const out = [`Commands since ${since} (${usage.days} day(s) with any use)${file ? ` — counted in ${file}` : ''}:`];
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
