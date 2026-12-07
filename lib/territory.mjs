// territory: which agents may change a path. Not ownership. Ownership (owners.json, `owners` in the project
// settings) gives a file exactly one owner, the most specific pattern winning. A territories file says what each
// agent may change, and a path may be allowed to several: the receipts every agent writes, a guide two agents
// edit. Read as ownership, the agent written first in the file kept a shared path and the others were refused
// it — which agent depended on the order of keys in JSON. Here every agent whose own patterns match a file may
// change it, whatever the order and however the patterns nest.
//
//   { "<agent>": { "paths": ["src/**", "docs/receipts/**"] }, …, "forbidden": ["deploy/secrets/**"] }
//
// One set of rules serves every caller — the territory gate of `flow end`, what a step must list in its
// handoff, the notice about other agents' files, `facet territories` and `facet audit` — so they cannot drift.

const glob = (pattern) => new RegExp(`^${String(pattern).replace(/[.+^$()|[\]\\{}]/g, '\\$&').replace(/\*\*/g, '§§').replace(/\*/g, '[^/]*').replaceAll('§§', '.*')}$`);
const norm = (file) => String(file).split('\\').join('/').normalize('NFC');

/** The territories file as rules: agents with their patterns, in the file's order, and the forbidden patterns. */
export function readTerritories(file = {}) {
    const agents = Object.entries(file ?? {})
        .filter(([name, v]) => name !== 'forbidden' && v && Array.isArray(v.paths))
        .map(([agent, v]) => ({ agent, patterns: v.paths.map(String), res: v.paths.map((p) => glob(norm(p))) }));
    const forbidden = Array.isArray(file?.forbidden) ? file.forbidden.map(String) : [];
    return { agents, forbidden };
}

/** Every agent whose own patterns match the file, sorted by name: the order in the file decides nothing. */
export function allowedAgents(file, terr) {
    const f = norm(file);
    return terr.agents.filter((a) => a.res.some((re) => re.test(f))).map((a) => a.agent).sort();
}

const forbiddenBy = (file, patterns) => patterns.find((p) => glob(norm(p)).test(norm(file))) ?? null;
const approvedFor = (agent, approvals) => approvals.map((a) => /^territory:([^:]+):(.+)$/.exec(a)).filter((m) => m && m[1] === agent).map((m) => glob(norm(m[2])));

/**
 * What one agent may not have changed, file by file: { file, why: 'forbidden'|'other'|'nobody', pattern?, agents? }.
 * The order of precedence: a forbidden path is refused whatever the territories and approvals say (removing one is
 * allowed, as the scanner allows it); then the agent's own patterns; then a person's approval `territory:<agent>:<glob>`.
 * `exists(file)` tells a removal from a change.
 */
export function refusals(files, terr, { agent, approvals = [], forbidden = [], exists = () => true } = {}) {
    const allowed = approvedFor(agent, approvals);
    const out = [];
    for (const file of files.map(norm)) {
        const ban = forbiddenBy(file, [...forbidden, ...terr.forbidden]);
        if (ban && exists(file)) {
            out.push({ file, why: 'forbidden', pattern: ban });
            continue;
        }
        const agents = allowedAgents(file, terr);
        if (agents.includes(agent) || allowed.some((re) => re.test(file))) continue;
        out.push(agents.length ? { file, why: 'other', agents } : { file, why: 'nobody' });
    }
    return out;
}

/**
 * The files a step must list in its handoff: everything it changed, except a file its agent may not change and
 * another agent may — that one is the other agent's to list. A file allowed to several agents stays on every
 * agent that changed it; a file allowed to nobody stays too.
 */
export function mustList(files, terr, { agent }) {
    return files.filter((f) => {
        const agents = allowedAgents(f, terr);
        return !agents.length || agents.includes(agent);
    });
}

/** The files the step changed that only other agents may change, grouped by those agents: for a notice, never a refusal. */
export function othersFiles(files, terr, { agent }) {
    const groups = new Map();
    for (const f of files) {
        const agents = allowedAgents(f, terr);
        if (!agents.length || agents.includes(agent)) continue;
        const key = agents.join(', ');
        groups.set(key, [...(groups.get(key) ?? []), norm(f)]);
    }
    return [...groups].map(([agents, list]) => ({ agents: agents.split(', '), files: list }));
}

/**
 * Overlaps, for `facet audit`: the same pattern under several agents, and files of the project several agents may
 * change. Information, not an error — a shared path is how agents work together. Patterns that overlap only for
 * files that do not exist yet are not found: finding none does not prove there are none.
 */
export function overlaps(terr, files = []) {
    const byPattern = new Map();
    for (const a of terr.agents) for (const p of a.patterns) byPattern.set(p, [...new Set([...(byPattern.get(p) ?? []), a.agent])]);
    const samePattern = [...byPattern].filter(([, agents]) => agents.length > 1).map(([pattern, agents]) => ({ pattern, agents: agents.sort() }));
    const byAgents = new Map();
    for (const f of files) {
        const agents = allowedAgents(f, terr);
        if (agents.length > 1) byAgents.set(agents.join(', '), [...(byAgents.get(agents.join(', ')) ?? []), norm(f)]);
    }
    const sharedFiles = [...byAgents].map(([agents, list]) => ({ agents: agents.split(', '), files: list }));
    return { samePattern, sharedFiles };
}

/** One file as `facet territories` shows it: who may change it, who must list it, what enforce would do for an agent. */
export function explain(file, terr, { agents: asked = null, approvals = [], forbidden = [], exists = () => true } = {}) {
    const f = norm(file);
    const allowed = allowedAgents(f, terr);
    const ban = forbiddenBy(f, [...forbidden, ...terr.forbidden]);
    const who = asked ?? terr.agents.map((a) => a.agent).sort();
    return {
        file: f,
        allowed,
        forbidden: ban,
        agents: who.map((agent) => {
            const r = refusals([f], terr, { agent, approvals, forbidden, exists })[0] ?? null;
            return { agent, list: mustList([f], terr, { agent }).length > 0, enforce: r ? r.why : 'allowed' };
        }),
    };
}

/** The territory part of `facet audit`: what is in use, and where agents share paths. Information only, never an error. */
export function auditLines({ owners = null, territoriesFile = null, territories = null, files = [] }) {
    if (!territoriesFile) return [];
    if (owners) return [
        `- INFO the territories file ${territoriesFile} is not used: "owners" in facet.json takes precedence. Ignored: every agent's paths and its "forbidden" list; no territory is enforced from it.`,
    ];
    if (!territories) return [`- INFO the territories file ${territoriesFile} could not be read`];
    const o = overlaps(territories, files);
    return [
        `- INFO territories from ${territoriesFile}: ${territories.agents.length} agent(s)${territories.forbidden.length ? `, ${territories.forbidden.length} forbidden pattern(s) (refused only with govern.territory "enforce")` : ''}`,
        ...o.samePattern.map((s) => `- INFO shared path ${s.pattern}: ${s.agents.join(', ')} — any of them may change it and lists it when it does`),
        ...o.sharedFiles.map((s) => `- INFO ${s.files.length} file(s) several agents may change (${s.agents.join(', ')}): ${s.files.slice(0, 4).join(', ')}${s.files.length > 4 ? ', …' : ''}`),
        '- INFO shared paths are information, not an error. Only existing files are compared: patterns that overlap only for files not yet written are not found.',
    ];
}
