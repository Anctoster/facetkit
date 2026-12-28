// planned: where a design puts its files, held against the territories while the design can still move them (field
// report, December, point 15: files in folders no agent may write were found at the fourth attempt of the build).
//
// The design lists every file the item creates or changes, one line each, with the agent that writes it:
//
//   ## Planned files
//   - src/price/round.mjs — slice-builder
//   - test/price/round.test.mjs — spec-falsifier
//
// Pure functions: the caller says who may write what, by the same rules `flow end` enforces later.

/** The planned files of a design: [{ file, agent }] (agent null when the line names none), or null without the section. */
export function plannedFiles(text) {
    const lines = String(text ?? '').split(/\r?\n/);
    const at = lines.findIndex((l) => /^##\s+Planned files\s*$/i.test(l));
    if (at < 0) return null;
    const out = new Map();
    for (const l of lines.slice(at + 1)) {
        if (/^##\s/.test(l)) break;
        const item = /^\s*[-*]\s+(.+?)\s*$/.exec(l)?.[1];
        if (!item) continue;
        // `path` in backticks, else everything up to " — agent": a name may hold spaces and any letters
        const m = /^`([^`]+)`(.*)$/.exec(item) ?? /^(.+?)((?:\s+[—–-]\s.*)?)$/.exec(item);
        const file = m[1].trim().split('\\').join('/').replace(/^\.\//, '').normalize('NFC');
        // "none", the template's own "<path>" and prose are no files: a file has an extension, or is one word with a folder
        if (/^none\b/i.test(file) || /[<>]/.test(file) || !(/\.[A-Za-z0-9]+$/.test(file) || /^\S+\/\S+$/.test(file))) continue;
        out.set(file, /[—–-]\s*`?([a-z][a-z0-9-]*)`?\s*(?:\(.*\))?\s*$/.exec(m[2])?.[1] ?? null);
    }
    return [...out].map(([file, agent]) => ({ file, agent }));
}

/**
 * What stands in the way of the planned files. `may(agent, file)`: may the agent write it (its territory, or a person's
 * approval); `who(file)`: every agent whose territory holds it; `banned(file)`: the forbidden pattern that holds it, or
 * null; `route`: the agents that still work after the design; `optional`: the steps of the flow this item goes without
 * that may still be put on its route. Returns { problems: [{ file, why, agents?, agent?, pattern? }], add: [{ step, agent, files }] }:
 * a file only an agent off the route may write brings that agent's step onto it, when the flow has one.
 */
export function placement(files, { may, who, banned = () => null, route, optional = [] }) {
    const problems = [];
    const add = new Map();
    for (const { file, agent: named } of files) {
        const pattern = banned(file);
        if (pattern) {
            problems.push({ file, why: 'forbidden', pattern });
            continue;
        }
        const all = [...new Set([...route, ...who(file)])].filter((a) => may(a, file));
        if (!all.length) problems.push({ file, why: 'nobody' });
        // a name that is an agent of this team but may not write the file: the build would be refused it
        else if (named && !all.includes(named) && (route.includes(named) || optional.some((s) => s.agent === named))) problems.push({ file, why: 'other', agent: named, agents: all });
        else {
            const wanted = named && all.includes(named) ? [named] : all;
            if (wanted.some((a) => route.includes(a))) continue;
            const step = optional.find((s) => wanted.includes(s.agent));
            if (step) add.set(step.id, { step, agent: step.agent, files: [...(add.get(step.id)?.files ?? []), file] });
            else problems.push({ file, why: 'off-route', agents: wanted });
        }
    }
    return { problems, add: [...add.values()] };
}
