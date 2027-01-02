// mutaprobe: a small, bounded mutation probe. After tests are green it breaks the code under test
// one line at a time and re-runs the tests. A mutant the tests do not notice ("survivor") is
// evidence of a false positive: the tests pass without checking that behaviour.
// Bounded on purpose: changed lines first, a fixed number of mutants, a wall-clock limit.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gitPaths } from './gitpaths.mjs';
import { langOf } from './lang.mjs';
import { safeEnv } from './shell.mjs';

/** Replaces string contents and line comments with spaces so operators are found in code only. */
export function maskNonCode(line, lang = langOf('x.js')) {
    let out = '';
    let quote = null;
    for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (quote) {
            if (c === '\\') {
                out += '  ';
                i++;
                continue;
            }
            if (c === quote) {
                quote = null;
                out += c;
            } else out += ' ';
        } else if (lang.quotes.includes(c)) {
            quote = c;
            out += c;
        } else if (line.startsWith(lang.comment, i)) {
            out += ' '.repeat(line.length - i);
            break;
        } else out += c;
    }
    return out;
}

const swap = (pairs) => (m) => pairs[m];
const COMPARE = { '===': '!==', '!==': '===', '==': '!=', '!=': '==', '<': '>=', '>': '<=', '<=': '>', '>=': '<' };
export const OPERATORS = [
    { id: 'compare', re: / (===|!==|==|!=|<=|>=|<|>) /, to: (m) => ` ${swap(COMPARE)(m.trim())} ` },
    { id: 'logic', re: /&&|\|\|/, to: swap({ '&&': '||', '||': '&&' }) },
    { id: 'py-logic', re: / (and|or) /, to: (m) => ` ${swap({ and: 'or', or: 'and' })(m.trim())} ` },
    { id: 'boolean', re: /\b(true|false)\b/, to: swap({ true: 'false', false: 'true' }) },
    { id: 'py-boolean', re: /\b(True|False)\b/, to: swap({ True: 'False', False: 'True' }) },
    { id: 'arith', re: / (\+|-|\*) (?!=)/, to: (m) => ` ${swap({ '+': '-', '-': '+', '*': '/' })(m.trim())} ` },
    // typed languages: leave `+` alone on lines with a string (concatenation) and never turn `*` into `/` on integers' behalf
    { id: 'arith-safe', re: / (\+|-) (?!=)/, to: (m) => ` ${swap({ '+': '-', '-': '+' })(m.trim())} `, unless: /["'`]/ },
    { id: 'number', re: /(?<![\w.$])\d+(?![\w.])/, to: (m) => String(Number(m) + 1) },
    { id: 'negate', re: /!(?=[\w(])/, to: () => '' },
    { id: 'py-negate', re: /\bnot /, to: () => '' },
    { id: 'return', re: /\breturn\s+[^;]+;/, to: () => 'return undefined;' },
    { id: 'py-return', re: /\breturn\s+\S.*$/, to: () => 'return None' },
    { id: 'statement', re: /^\s*(?:await\s+)?[\w.$]+\([^;]*\);\s*$/, to: () => ';' },
];

/** Every single-edit mutant of one line, with the operators of the file's language. */
export function mutateLine(line, file = 'x.js') {
    const lang = langOf(file) ?? langOf('x.js');
    if (lang.skipLine.test(line)) return [];
    const masked = maskNonCode(line, lang);
    const out = [];
    for (const op of OPERATORS.filter((o) => lang.operators.includes(o.id))) {
        const m = op.re.exec(masked);
        if (!m || (op.unless && op.unless.test(line))) continue;
        const after = line.slice(0, m.index) + op.to(m[0]) + line.slice(m.index + m[0].length);
        if (after !== line) out.push({ op: op.id.replace(/^py-|-safe$/g, ''), after });
    }
    return out;
}

/** Line numbers (1-based) added or changed in `file` relative to `ref`; null when git cannot tell. */
export function changedLines(cwd, ref, file) {
    const r = spawnSync('git', ['diff', '-U0', ref, '--', file], { cwd, encoding: 'utf-8' });
    if (r.status !== 0) return null;
    const lines = new Set();
    for (const m of r.stdout.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
        const start = Number(m[1]);
        const count = m[2] === undefined ? 1 : Number(m[2]);
        for (let i = 0; i < count; i++) lines.add(start + i);
    }
    return lines;
}

/** Candidate mutants of the given files, changed lines first, operators interleaved, at most `max`. */
export function planMutants(cwd, files, { ref, max = 12 } = {}) {
    const all = [];
    for (const file of files) {
        const lines = fs.readFileSync(path.join(cwd, file), 'utf-8').split('\n');
        const changed = ref ? changedLines(cwd, ref, file) : null;
        lines.forEach((line, i) => {
            if (changed && changed.size && !changed.has(i + 1)) return;
            for (const m of mutateLine(line, file)) all.push({ file, line: i + 1, before: line.trim(), ...m, after: m.after.trim(), raw: m.after });
        });
    }
    // interleave operators so a small sample still covers different kinds of mistakes
    const byOp = new Map();
    for (const m of all) byOp.set(m.op, [...(byOp.get(m.op) ?? []), m]);
    const picked = [];
    for (let round = 0; picked.length < max; round++) {
        let took = false;
        for (const list of byOp.values()) {
            if (list[round] && picked.length < max) {
                picked.push(list[round]);
                took = true;
            }
        }
        if (!took) break;
    }
    return { picked, total: all.length };
}

const COPY = { recursive: true, preserveTimestamps: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE };
const inGit = (cwd) => spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd, encoding: 'utf-8' }).stdout?.trim() === 'true';
const contentOf = (file) => {
    try {
        return fs.readFileSync(file);
    } catch {
        return null;
    }
};

/**
 * The project in a folder of its own, for tests that run on broken code: what a mutant makes them write stays there. The
 * dependencies are linked, not copied (every node_modules); everything else is a copy, ignored files too — a build in dist/
 * is what some tests read. A .git that is a file (a worktree, a submodule) points into the real repository: left out.
 */
function copyProject(cwd) {
    const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'facet-mutants-')));
    const dir = path.join(home, path.basename(cwd) || 'project');
    const links = [];
    const drop = () => {
        try {
            fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
        } catch {
            // a test process that outlived its time limit still writes there: the system clears its temporary folder
        }
    };
    fs.cpSync(cwd, dir, {
        ...COPY,
        filter: (given) => {
            const from = given.replace(/^\\\\\?\\/, ''); // Windows: Node hands the path over as \\?\C:\…
            const name = path.basename(from);
            if (from === cwd) return true;
            if (name === 'node_modules') {
                links.push(path.relative(cwd, from));
                return false;
            }
            const st = fs.lstatSync(from);
            if (!st.isFile() && !st.isDirectory() && !st.isSymbolicLink()) return false; // a socket, as git's file monitor keeps one
            return !(name === '.git' && st.isFile());
        },
    });
    for (const l of links) fs.symlinkSync(fs.realpathSync(path.join(cwd, l)), path.join(dir, l), 'junction');
    return { dir, drop };
}

/** The files of a project the tests are not expected to write: tracked and new ones, not the ignored. null: not in git. */
const watched = (cwd) => (inGit(cwd) ? [...new Set([...gitPaths(cwd, ['ls-files']), ...gitPaths(cwd, ['ls-files', '--others', '--exclude-standard'])])] : null);
const stamps = (cwd, files) => new Map(files.map((f) => {
    const st = fs.lstatSync(path.join(cwd, f), { throwIfNoEntry: false });
    return [f, st?.isFile() ? `${st.size}:${st.mtimeMs}` : 'absent'];
}));

/**
 * Runs the probe. `test` is a shell command that exits 0 when the tests pass.
 * Result: { baseline, killed, survived[], equivalent[], invalid[], notRun, total, score } — files are always restored.
 * Five outcomes, never merged: detected (a test failed), survived (no test noticed), equivalent (declared
 * beforehand in `equivalents`: the change cannot alter behaviour), invalid (the mutant does not even load,
 * so its "failure" says nothing about the tests), not executed (the time budget ran out).
 *
 * The mutants live in a copy of the project (`inPlace: true`: in the project itself, for a throw-away checkout). A broken line
 * can send what the tests write anywhere — in the field a mutant rewrote 130 files of a project, twice. `rewrote` names such
 * mutants; between two of them the copy is put back, so none is judged on what the one before it left. `outside`: files of the
 * project itself that changed meanwhile — a test that writes to an absolute path, or somebody at work.
 */
export function probe({ cwd: home = process.cwd(), files, test, ref, max = 12, timeoutSec = 120, maxMinutes = 10, log = () => {}, equivalents = [], env = safeEnv(), inPlace = false }) {
    const copy = inPlace ? null : copyProject(path.resolve(home));
    const cwd = copy?.dir ?? home;
    const mine = copy ? watched(home) : null;
    const before = mine ? stamps(home, mine) : null;
    try {
        const r = run({ cwd, files, test, ref, max, timeoutSec, maxMinutes, log, equivalents, env, home: copy ? path.resolve(home) : null, drop: copy?.drop });
        if (before) {
            const outside = [...stamps(home, mine)].filter(([f, v]) => v !== before.get(f)).map(([f]) => f);
            if (outside.length) r.outside = outside;
        }
        if (copy && r.baseline === 'red') r.message = 'tests are not green in a copy of the project, before any mutation — if they are green in the project itself, they depend on its place (an absolute path, a linked .git): --in-place, on a tree you can throw away';
        return r;
    } finally {
        copy?.drop();
    }
}

/** Seconds one mutant gets: three times the unbroken run, at least 120, never more than the limit — one that never ends must not take the whole budget. */
export const mutantLimit = (baselineMs, timeoutSec) => Math.min(timeoutSec, Math.max(120, Math.ceil((3 * baselineMs) / 1000)));

function run({ cwd, files, test, ref, max, timeoutSec, maxMinutes, log, equivalents, env, home, drop }) {
    const declared = new Set(equivalents.map((e) => `${e.file}:${e.line}:${e.op}`));
    const loads = (file) => !/\.(mjs|cjs|js)$/.test(file) || spawnSync(process.execPath, ['--check', path.join(cwd, file)], { encoding: 'utf-8' }).status === 0;
    const equivalent = [];
    const invalid = [];
    let limit = timeoutSec;
    const runTests = () => spawnSync(test, { cwd, shell: true, encoding: 'utf-8', timeout: limit * 1000, stdio: ['ignore', 'pipe', 'pipe'], env });
    const files0 = home ? watched(cwd) : null;
    const untouched = files0 ? stamps(cwd, files0) : null;
    const began = Date.now();
    const baseline = runTests();
    // cut off is not red: nothing is known about the tests, and the remedy is another one
    if (baseline.error?.code === 'ETIMEDOUT') return { baseline: 'timeout', message: `the tests did not finish within ${timeoutSec} s before any mutation — give them more time (--timeout S) or a narrower test command` };
    if (baseline.status !== 0) return { baseline: 'red', message: 'tests are not green before mutation — nothing to probe' };

    limit = mutantLimit(Date.now() - began, timeoutSec);
    const { picked, total } = planMutants(home ?? cwd, files, { ref, max });
    const started = Date.now();
    const originals = new Map(files.map((f) => [f, fs.readFileSync(path.join(cwd, f), 'utf-8')]));
    const restore = () => originals.forEach((text, f) => fs.writeFileSync(path.join(cwd, f), text));
    const onSignal = () => {
        restore();
        drop?.();
        process.exit(130);
    };
    process.once('SIGINT', onSignal);
    process.once('SIGTERM', onSignal);
    // what the tests leave in the copy is put back from the project before the next mutant; ignored files (builds, caches) are
    // theirs to write and stay
    const clean = files0 ? stamps(cwd, files0) : null;
    const usual = new Set(files0?.filter((f) => clean.get(f) !== untouched.get(f)) ?? []); // the unbroken code writes them too
    const rewrote = [];
    const putBack = (m) => {
        if (!home || !clean) return;
        const now = watched(cwd);
        const at = stamps(cwd, [...new Set([...files0, ...now])]);
        const moved = [...at].filter(([f, v]) => f !== m.file && v !== (clean.get(f) ?? 'absent')).map(([f]) => f);
        let n = 0;
        for (const f of moved) {
            const [here, there] = [path.join(cwd, f), path.join(home, f)];
            const was = clean.has(f) && clean.get(f) !== 'absent' ? contentOf(there) : null;
            if (was && contentOf(here)?.equals(was)) {
                clean.set(f, at.get(f));
                continue;
            }
            if (!usual.has(f)) n++;
            if (was) {
                fs.mkdirSync(path.dirname(here), { recursive: true });
                fs.writeFileSync(here, was);
                clean.set(f, stamps(cwd, [f]).get(f));
            } else fs.rmSync(here, { force: true });
        }
        if (n) rewrote.push({ file: m.file, line: m.line, op: m.op, files: n, first: moved.slice(0, 3) });
    };
    const survived = [];
    let killed = 0;
    let notRun = 0;
    try {
        for (const m of picked) {
            if ((Date.now() - started) / 60000 > maxMinutes) {
                notRun++;
                continue;
            }
            if (declared.has(`${m.file}:${m.line}:${m.op}`)) {
                equivalent.push({ file: m.file, line: m.line, op: m.op });
                continue;
            }
            const lines = originals.get(m.file).split('\n');
            lines[m.line - 1] = m.raw;
            fs.writeFileSync(path.join(cwd, m.file), lines.join('\n'));
            if (!loads(m.file)) {
                fs.writeFileSync(path.join(cwd, m.file), originals.get(m.file));
                invalid.push({ file: m.file, line: m.line, op: m.op });
                log(`invalid   ${m.file}:${m.line} ${m.op}`);
                continue;
            }
            const r = runTests();
            fs.writeFileSync(path.join(cwd, m.file), originals.get(m.file));
            putBack(m);
            if (r.status === 0) survived.push({ file: m.file, line: m.line, op: m.op, before: m.before, after: m.after });
            else killed++;
            log(`${r.status === 0 ? 'SURVIVED' : 'killed  '} ${m.file}:${m.line} ${m.op}`);
        }
    } finally {
        restore();
        process.removeListener('SIGINT', onSignal);
        process.removeListener('SIGTERM', onSignal);
    }
    const ran = killed + survived.length;
    return { baseline: 'green', total, planned: picked.length, killed, survived, equivalent, invalid, notRun, rewrote: rewrote.length ? rewrote : undefined, outcomes: { detected: killed, survived: survived.length, equivalent: equivalent.length, invalid: invalid.length, notExecuted: notRun }, score: ran ? killed / ran : null, minutes: +((Date.now() - started) / 60000).toFixed(2) };
}

/** Several probes as one: the counts are added here, so that nobody adds them by hand. */
export function totalOf(results) {
    const sum = (f) => results.reduce((n, r) => n + f(r), 0);
    const killed = sum((r) => r.killed);
    const survived = results.flatMap((r) => r.survived);
    const ran = killed + survived.length;
    return { total: sum((r) => r.total), planned: sum((r) => r.planned), killed, survived, equivalent: sum((r) => r.equivalent.length), invalid: sum((r) => r.invalid.length), notRun: sum((r) => r.notRun), ran, score: ran ? killed / ran : null };
}

/** The line to copy into a report: the share is of the mutants that ran, and what did not count is said, not dropped. */
export function renderTotal(t) {
    const left = [[t.equivalent, 'declared equivalent'], [t.invalid, 'did not load'], [t.notRun, 'not executed, time limit']].filter(([n]) => n).map(([n, why]) => `${n} ${why}`);
    const aside = left.length ? ` · not counted: ${left.join(', ')}` : '';
    if (!t.ran) return `TOTAL: no mutant ran — this says nothing about the tests${aside}`;
    return `TOTAL: ${t.killed} of ${t.ran} noticed (${Math.floor((t.killed / t.ran) * 100)} %)${aside}${t.total > t.planned ? ` · a sample: ${t.planned} of ${t.total} possible (--max)` : ''}`;
}
