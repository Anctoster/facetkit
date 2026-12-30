// handoff: the shape of a handoff is checked by a tool when the step ends, not by the inspector at
// the end of the item. On the first eight items of the project this kit grew up in, most rework
// rounds were about handoffs — a missing section, a file that was changed and not listed, an anchor
// that no longer pointed at the code it quoted. Each of those is found here in milliseconds, while
// the agent that wrote the handoff is still in the room, instead of an hour later by the inspector.
import { spawnSync } from 'node:child_process';
import { gitPaths } from './gitpaths.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { verify as verifyAnchors } from './capsule.mjs';

/** Which template a step's handoff follows. Bookkeeping steps write none. */
export const TEMPLATE_OF = { open: 'order', map: 'context', design: 'design', spec: 'verify', probe: 'verify', red: 'red', build: 'build', ops: 'ops', proof: 'proof' };

/** { maxLines, sections: [names] } from a template: `<!-- max-lines: N -->` and its `## ` headings. */
export function parseTemplate(text) {
    return { maxLines: Number(/max-lines:\s*(\d+)/.exec(text)?.[1] ?? 0) || null, sections: [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim()) };
}
const sectionsOf = (text) => {
    const out = new Map();
    let name = null;
    for (const line of text.split('\n')) {
        const h = /^## (.+)$/.exec(line);
        if (h) out.set((name = h[1].trim()), []);
        else if (name) out.get(name).push(line);
    }
    return out;
};
const PLACEHOLDER = /^\s*(-\s*)?(…|\.\.\.|<[^>]+>|TODO|TBD)?\s*$/;
// a path has an extension or is a dotfile (.gitignore, .env.example): the part before the dot may be empty
// a name with a space can be listed in backticks (`docs/plan roku.md`); a bare "- " item ends at the first space. Names are
// compared in NFC: the same ż typed on a Mac and on Windows can be two different byte sequences
const pathsIn = (l) => [
    ...[...l.matchAll(/`([^`]*?\.[A-Za-z0-9]+)(?::\d+(?:-\d+)?)?(?:#[0-9a-f]+)?`|^\s*-\s+([^\s`(]*\.[A-Za-z0-9]+)/g)].map((m) => m[1] ?? m[2]),
    // a bare item whose name holds spaces: the whole name up to the end of the line or to " — note", " (note)", ": note", ", next"
    ...[...l.matchAll(/^\s*-\s+([^`(\s][^`(]*?\.[A-Za-z0-9]+)(?=\s*$|\s+[—–-]\s|\s*\(|:\s|,)/g)].map((m) => m[1]),
];
const MAX_BRACES = 200;
/** `src/{a,b}.mjs` written out: each name in full. Shorthand for exact names, not a mask; anything else is left as it is. */
function braces(name) {
    let out = [name];
    for (let again = true; again;) {
        again = false;
        out = out.flatMap((n) => {
            const m = /^(.*?)\{([^{}]*,[^{}]*)\}(.*)$/.exec(n);
            if (!m) return [n];
            again = true;
            return m[2].split(',').map((x) => `${m[1]}${x.trim()}${m[3]}`);
        });
        if (out.length > MAX_BRACES) return [name];
    }
    return out;
}
/** One line of a list as the lines it stands for: shorthand in braces written out, and "a.mjs, b.mjs" as two items. */
function spelled(line) {
    const out = [];
    const rest = line.replace(/`([^`]*\{[^{}`]*,[^{}`]*\}[^`]*)`|(?<=^\s*-\s+|[\s,])((?:[^\s`{},]*\{[^{}\s`]*,[^{}\s`]*\})+[^\s`{},]*)/g, (whole, quoted, bare) => {
        const names = braces(quoted ?? bare);
        if (names.length < 2) return whole;
        out.push(...names.map((n) => `- \`${n}\``));
        return '';
    });
    out.unshift(rest);
    // only the names themselves, before any " — note", " (note)" or ": note": a file named in a note is not listed by it
    const names = /^\s*-\s+([^`]*?)(?=\s+[—–-]\s|\s*\(|:\s|$)/.exec(line)?.[1] ?? '';
    if (!names.includes('{')) for (const n of names.split(/,\s+/).slice(1)) out.push(`- ${n}`);
    return out;
}
const paths = (lines) => [...new Set(lines.flatMap(spelled).flatMap(pathsIn).map((p) => p.normalize('NFC')))];

/**
 * The patterns of generated files a project declares (facet.json "generated"): a step that changed many of them lists the
 * pattern once instead of every name. Only a declared pattern counts, written as it is declared — a mask of the agent's own
 * lists nothing. A pattern has to start with a folder named in full, or it could stand for the whole project.
 */
export function generatedPatterns(list = []) {
    const all = (Array.isArray(list) ? list : []).filter((g) => typeof g === 'string').map((g) => g.replace(/^\.\//, '').normalize('NFC'));
    const good = all.filter((g) => /^[^*/]+\//.test(g));
    return { patterns: good, refused: all.filter((g) => !good.includes(g)) };
}
/** The changed files each declared pattern stands for: [{ pattern, files, listed }]; a file belongs to the first pattern that holds it. */
export function generatedIn(text, changed, patterns = []) {
    const lines = sectionsOf(text).get('Files changed') ?? [];
    const res = patterns.map((g) => [g, globRe(g)]);
    const groups = new Map();
    for (const f of changed ?? []) {
        const hit = res.find(([, re]) => re.test(f.normalize('NFC')));
        if (hit) groups.set(hit[0], [...(groups.get(hit[0]) ?? []), f]);
    }
    const names = (l) => /^\s*-\s+(?:`([^`]+)`|(\S+))/.exec(l.normalize('NFC'));
    return [...groups].map(([pattern, files]) => ({ pattern, files, listed: lines.some((l) => { const m = names(l); return (m?.[1] ?? m?.[2])?.replace(/^\.\//, '').replace(/[,:;]$/, '') === pattern; }) }));
}

/**
 * What is wrong with a handoff, most serious first. `changed` (optional) are the files the working
 * tree changed during the step: each must appear under "Files changed".
 * Problems: { kind, what, fix } — kind is one of too-long, missing-section, empty-section,
 * no-evidence, stale-anchor, unlisted-file, unsealed (the last one is a warning).
 */
export function checkHandoff(text, template, { root = null, changed = null, generated = [] } = {}) {
    const t = parseTemplate(template);
    const lines = text.split('\n');
    const got = sectionsOf(text);
    const out = [];
    for (const s of t.sections) {
        if (!got.has(s)) out.push({ kind: 'missing-section', what: `## ${s}`, fix: `add the section "## ${s}" as in the template (write "none" when there is nothing to say)` });
        else if (got.get(s).every((l) => PLACEHOLDER.test(l))) out.push({ kind: 'empty-section', what: `## ${s}`, fix: `fill "## ${s}" or write "none"` });
    }
    if (t.maxLines && lines.filter((l) => l.trim()).length > t.maxLines) out.push({ kind: 'too-long', what: `${lines.filter((l) => l.trim()).length} lines, the limit is ${t.maxLines}`, fix: 'cut repetition; point to files instead of quoting them' });
    if (got.has('Evidence') && !got.get('Evidence').some((l) => /^\s*\$\s+\S.*→\s*exit\s+\d+/.test(l))) out.push({ kind: 'no-evidence', what: '## Evidence has no line "$ <command> → exit <code>"', fix: 'copy the command you ran and its exit code' });
    if (root) for (const a of verifyAnchors(text, root)) {
        if (a.state === 'drifted' || a.state === 'missing') out.push({ kind: 'stale-anchor', what: `${a.ref} ${a.state}`, fix: 'read the range again and run facet capsule seal on the handoff' });
        else if (a.state === 'moved') out.push({ kind: 'stale-anchor', what: `${a.ref} moved to ${a.to}`, fix: 'run facet capsule seal on the handoff' });
        else if (a.state === 'unsealed') out.push({ kind: 'unsealed', what: a.ref, fix: 'facet capsule seal <handoff>' });
    }
    if (changed && got.has('Files changed')) {
        const listed = new Set(paths(got.get('Files changed')));
        const none = got.get('Files changed').some((l) => /\bnone\b/i.test(l));
        const covered = coveredBy([...listed], changed);
        // generated files the project declared: one line for the pattern, or every name; one problem for all of them, not one each
        const groups = generatedIn(text, changed, generated);
        for (const g of groups) if (g.listed) for (const f of g.files) covered.add(f.normalize('NFC'));
        for (const g of groups) {
            const left = g.files.map((f) => f.normalize('NFC')).filter((f) => !covered.has(f));
            if (left.length < 2) continue;
            out.push({ kind: 'unlisted-file', what: `${left.length} generated files of ${g.pattern}`, fix: `list the pattern once under "## Files changed": - ${g.pattern}` });
            for (const f of left) covered.add(f);
        }
        for (const f of changed.map((x) => x.normalize('NFC'))) if (!covered.has(f)) out.push({ kind: 'unlisted-file', what: f, fix: `list ${f} under "## Files changed"${none ? ' (the section says none)' : ''}` });
    }
    const order = ['missing-section', 'unlisted-file', 'stale-anchor', 'no-evidence', 'empty-section', 'too-long', 'unsealed'];
    return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
export const blocking = (problems) => problems.filter((p) => p.kind !== 'unsealed');

/**
 * Which of `changed` a list of names accounts for. A name is the file's path; a shorter name counts for a file only
 * at a folder boundary (`a.js` for `lib/a.js`, never for `src/data.js`) and only when it fits exactly one changed file —
 * a bare `.md` or a name two files share accounts for none of them.
 */
export function coveredBy(names, changed) {
    const files = changed.map((f) => f.normalize('NFC'));
    const out = new Set();
    for (const raw of names) {
        const name = String(raw).normalize('NFC').split('\\').join('/').replace(/^\.\//, '');
        if (!name) continue;
        if (files.includes(name)) {
            out.add(name);
            continue;
        }
        const fits = files.filter((f) => f.endsWith(`/${name}`));
        if (fits.length === 1) out.add(fits[0]);
    }
    return out;
}

/** The files a handoff lists under "## Files changed". */
export const listedFiles = (text) => (sectionsOf(text).has('Files changed') ? paths(sectionsOf(text).get('Files changed')) : []);

/**
 * Which changed files this step must account for: not the ones another handoff of the item already
 * lists, and — with an ownership manifest — not the ones that belong to another agent. Without this,
 * a step that may not name another agent's files (its territory rule) could never end DONE.
 * `owners` is resolveOwners() output for `changed`; `agent` is the step's agent.
 */
export function filesForStep(changed, { claimedElsewhere = [], owners = null, agent = null } = {}) {
    const elsewhere = coveredBy(claimedElsewhere, changed);
    const ownerOf = new Map((owners ?? []).map((o) => [o.file, o.owner ?? null]));
    return changed.filter((f) => !elsewhere.has(f.normalize('NFC')) && !(agent && ownerOf.get(f) && ownerOf.get(f) !== agent));
}

/** Files the working tree changed since a set of hashes was taken: { before: Map, after: Map } → [paths]. */
export const changedBetween = (before, after) => [...new Set([...before.keys(), ...after.keys()])].filter((f) => before.get(f) !== after.get(f)).sort();
/** Files changed in the working tree against HEAD (tracked) plus untracked ones, each file of a new folder by name. */
export function workingChanges(root) {
    // -uall: without it git reports a new folder as one line "dir/", which no handoff can list as a file
    // --no-renames: a staged move is its old path and its new one, each a line of its own (with renames, the old
    // path came as a bare second field and lost its first three characters to the status column)
    return gitPaths(root, ['status', '--porcelain', '--no-renames', '-uall']).map((l) => l.slice(3));
}
export function findTemplate(dirs, name) {
    for (const d of dirs) if (d && fs.existsSync(path.join(d, `${name}.md`))) return fs.readFileSync(path.join(d, `${name}.md`), 'utf-8');
    return null;
}
export const renderHandoff = (file, problems) => (problems.length ? [`${file}: ${blocking(problems).length} problem(s)${problems.length > blocking(problems).length ? `, ${problems.length - blocking(problems).length} warning(s)` : ''}`, ...problems.map((p) => `  ${p.kind === 'unsealed' ? '·' : '✗'} ${p.kind.padEnd(15)} ${p.what} — ${p.fix}`)].join('\n') : `${file}: matches its template`);

// ---- gates against work declared done without being done (plan 2.10, strategic plan 9.5) -----------
//  H1 every OK a criterion rests on carries a receipt from the tool that measured it, and that tool is
//     the registered one (its command's hash is the one configured now)
//  H2 a working step does not change the checks it is judged by — tests, check scripts, thresholds,
//     the policy; only a record of another role (a person's approval) lifts it
//  H4 no placeholder where the work should be (TODO, FIXME, not implemented, an empty body)
//  H9 the handoff names every criterion of the step with done | blocked | partial, and a reason for the last two

/** Files that hold the checks a step is judged by, unless the project names its own (govern.checkFiles). */
export const CHECK_FILES = ['test/**', 'tests/**', '**/__tests__/**', '**/*.test.*', '**/*.spec.*', '**/test_*.py', '**/*_test.go', 'scripts/checks/**', 'benchmark/**', 'facet.json', '.facet/policy.json', 'domain.json', '**/domain.json'];
/** What a placeholder looks like in an added line, unless the project names its own (govern.placeholders). */
export const PLACEHOLDERS = ['\\bTODO\\b', '\\bFIXME\\b', '\\bXXX\\b', 'NotImplemented(Error)?\\b', "throw new Error\\(\\s*['\"`]not implemented", '\\bunimplemented!\\(', '\\btodo!\\(', '^\\s*pass\\s*(#.*)?$', '\\)\\s*(=>\\s*)?\\{\\s*\\}\\s*;?\\s*$'];
export const globRe = (g) => new RegExp(`^${g.replace(/[.+^$()|[\]\\{}]/g, '\\$&').replace(/\*\*\//g, '\u0001').replace(/\*\*/g, '\u0002').replace(/\*/g, '[^/]*').replaceAll('\u0001', '(?:.*/)?').replaceAll('\u0002', '.*')}$`);

/**
 * The files whose content in the working tree differs from `base` (a commit — often a snapshot that also
 * holds the untracked files of its moment): changed, added or deleted, tracked or new, not ignored.
 * Tracked files go through git's own diff (its stat cache keeps it fast on large trees); untracked ones are
 * hashed and compared with the blob `base` holds, so a file the snapshot holds and the index does not
 * (an untracked file nobody touched) is not reported as changed.
 */
export function changedSince(root, base) {
    const git = (args, input) => spawnSync('git', ['-c', 'core.autocrlf=false', ...args], { cwd: root, encoding: 'utf-8', input, maxBuffer: 64 * 1024 * 1024 }).stdout ?? '';
    const lines = (t) => t.split('\n').filter(Boolean);
    const untracked = gitPaths(root, ['ls-files', '-o', '--exclude-standard']);
    const loose = new Set(untracked);
    const blobs = new Map(gitPaths(root, ['ls-tree', '-r', base]).map((l) => { const tab = l.indexOf('\t'); return [l.slice(tab + 1), l.slice(0, tab).split(' ')[2]]; }));
    // what the index knows: git's diff; a path only the base holds is reported as deleted — decided below when it is still on disk
    const tracked = gitPaths(root, ['diff', '--name-only', '--no-renames', base]).filter((f) => !loose.has(f));
    // --stdin-paths reads one path per line: a name with a newline in it cannot go this way, and is reported as changed
    const plain = untracked.filter((f) => !f.includes('\n'));
    const hashes = plain.length ? lines(git(['hash-object', '--stdin-paths'], plain.join('\n'))) : [];
    const hashOf = new Map(plain.map((f, i) => [f, hashes[i]]));
    const fresh = untracked.filter((f) => blobs.get(f) !== hashOf.get(f));
    return [...new Set([...tracked, ...fresh])].sort();
}

/** What was already uncommitted when a step first started: each such file with the hash of its content ('deleted' when gone). */
export const dirtyAtStart = (root) => contentHashes(root, workingChanges(root));
/** The uncommitted files the step changed itself: those not left exactly as they were at its first start. */
export const changedSinceStart = (root, dirty = {}) => {
    const now = workingChanges(root);
    const hashes = contentHashes(root, now.filter((f) => f in dirty));
    return now.filter((f) => !(f in dirty) || dirty[f] !== hashes[f]).sort();
};

/** H2: what an approval of changed check files covers — each file with the hash of its content now ('deleted' when it is gone). */
export function contentHashes(root, files) {
    const present = files.filter((f) => fs.existsSync(path.join(root, f)));
    const out = spawnSync('git', ['hash-object', '--stdin-paths'], { cwd: root, encoding: 'utf-8', input: present.join('\n') }).stdout.split('\n').filter(Boolean);
    const hashes = Object.fromEntries(files.map((f) => [f, 'deleted']));
    present.forEach((f, i) => (hashes[f] = out[i] ?? 'unknown'));
    return hashes;
}

/** H2: an approval covers the changes when it names every changed check file with the content it has now. */
export const approvalCovers = (covers, hashes) => !!covers && Object.entries(hashes).every(([f, h]) => covers[f] === h);

/** H2: the changed files that hold checks. */

/**
 * What package.json says about the checks a step is judged by: the kit's own settings when they live there, and the scripts the
 * check commands reach (`npm test`, `npm run unit`, what those call, their pre and post scripts). The rest of the file — a
 * dependency, the version, a script no check runs — is ordinary work. null when it cannot be read as JSON.
 */
export function checkSettings(text, { commands = [], kit = true } = {}) {
    let pkg;
    try {
        pkg = JSON.parse(text);
    } catch {
        return null;
    }
    const scripts = pkg?.scripts ?? {};
    const reached = {};
    const queue = [...commands];
    while (queue.length) {
        for (const m of String(queue.shift()).matchAll(/\b(?:npm|pnpm|yarn|bun)\s+(?:--?[\w-]+(?:=\S+)?\s+)*(?:run(?:-script)?\s+)?(?:--?[\w-]+(?:=\S+)?\s+)*([\w:.@/-]+)/g)) {
            const name = m[1] === 't' || m[1] === 'tst' ? 'test' : m[1];
            for (const n of [`pre${name}`, name, `post${name}`]) {
                if (typeof scripts[n] !== 'string' || n in reached) continue;
                reached[n] = scripts[n];
                queue.push(scripts[n]);
            }
        }
    }
    return JSON.stringify({ kit: kit ? (pkg?.facetkit ?? null) : null, scripts: Object.keys(reached).sort().map((n) => [n, reached[n]]) });
}

export const checkFileChanges = (changed, patterns = CHECK_FILES) => changed.filter((f) => patterns.map(globRe).some((re) => re.test(f)));

/** H4: added lines that look like a placeholder: [{ file, line, text }]. `added` is { file: [lines added] }. */
export function placeholderLines(added, patterns = PLACEHOLDERS) {
    const res = patterns.map((p) => new RegExp(p, 'i'));
    const out = [];
    for (const [file, lines] of Object.entries(added)) lines.forEach((text, i) => res.some((re) => re.test(text)) && out.push({ file, line: i + 1, text: text.trim().slice(0, 100) }));
    return out;
}

/** The lines the working tree adds to each file against `base` (a commit; HEAD by default) — the whole of a file `base` does not have. */
export function addedLines(root, files, base = 'HEAD') {
    const out = {};
    for (const f of files) {
        const tracked = spawnSync('git', ['cat-file', '-e', `${base}:${f}`], { cwd: root, encoding: 'utf-8' }).status === 0;
        if (!tracked) {
            const abs = path.join(root, f);
            if (fs.existsSync(abs) && fs.statSync(abs).isFile() && fs.statSync(abs).size < 400000) out[f] = fs.readFileSync(abs, 'utf-8').split(/\r?\n/);
            continue;
        }
        const d = spawnSync('git', ['diff', '-U0', base, '--', f], { cwd: root, encoding: 'utf-8' }).stdout;
        out[f] = d.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1));
    }
    return out;
}

/** H9: the status the handoff gives each criterion: { id: { status, reason } }; problems for the missing and the unexplained. */
export function criteriaStatus(text, ids) {
    const found = {};
    const problems = [];
    for (const id of ids) {
        const m = new RegExp(`^\\s*[-*]?\\s*\`?${id}\`?\\s*[:—–-]\\s*(done|blocked|partial)\\b\\s*[:—–-]?\\s*(.*)$`, 'im').exec(text);
        if (!m) {
            problems.push({ kind: 'H9', what: `criterion ${id}`, fix: `say "${id}: done", or "${id}: blocked — <why>" / "${id}: partial — <what is left>"` });
            continue;
        }
        found[id] = { status: m[1].toLowerCase(), reason: m[2].trim() || null };
        if (found[id].status !== 'done' && !found[id].reason) problems.push({ kind: 'H9', what: `criterion ${id} is ${found[id].status}`, fix: 'give the reason on the same line' });
    }
    return { found, problems };
}

/**
 * H1: the OKs the criteria rest on, held to their receipts. `evidence`: the latest evidence per name;
 * `commands`: name → configured command (a receipt's `cmd` must be its hash); `builtin`: names facet
 * itself records (scan, trace, …) — measured by facet, they need no receipt.
 */
export function receiptProblems(criteria, evidence, { commands = {}, builtin = [], hash = null } = {}) {
    const out = [];
    for (const c of criteria) {
        const tool = String(c.check ?? '').trim().split(/\s+/)[0];
        if (!tool || tool.startsWith('[')) continue;
        const e = evidence[tool];
        if (!e || !e.ok || builtin.includes(tool)) continue;
        if (!e.receipt) out.push({ kind: 'H1', what: `${c.id}: the OK of ${tool} has no receipt`, fix: `run it with facet check ${tool} (or the domain's tool), which records the receipt` });
        else if (commands[tool] && hash && e.receipt.cmd && e.receipt.cmd !== hash(commands[tool])) out.push({ kind: 'H1', what: `${c.id}: the OK of ${tool} was measured by another command than the registered one`, fix: `run facet check ${tool} again` });
    }
    return out;
}
