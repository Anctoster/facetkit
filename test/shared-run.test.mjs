// One long run for several fixes ("fixes": N on an owner action): a fix closes owing it, the Nth fix or a run between
// fixes does it for all of them, and what is owed is said until then — a run left for later is never silent.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { itemState } from '../lib/flow.mjs';
import { readJournal } from '../lib/journal.mjs';
import { owedRuns, splitActions } from '../lib/owed.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const BRIEF = '# Price\n## Where\nphone\n## Steps\n1. open\n## Expected\nmore\n## Actual\nless\n';
const ACTION = { id: 'full-run', before: 'proof', do: 'the full run', check: 'accept', fixes: 3 };

test('owed: a closed fix owes until a covering run after it closed; the Nth fix is asked; a feature always is', () => {
    const at = (n) => `2026-12-29T0${n}:00:00.000Z`;
    const fix = (item, n) => [{ kind: 'item.open', item, at: at(n), mode: 'fix', steps: [], deferred: [ACTION] }, { kind: 'item.close', item, at: at(n), commit: 'abc' }];
    const events = [...fix('A', 1), ...fix('B', 2)];
    assert.deepEqual(owedRuns(events).map((o) => o.item), ['A', 'B']);
    assert.deepEqual(splitActions([ACTION], fix('A', 1), { fix: true }).deferred.map((a) => a.id), ['full-run']);
    assert.deepEqual(splitActions([ACTION], events, { fix: true }).now[0].covers, ['A', 'B'], 'the third fix');
    assert.equal(splitActions([ACTION], [], { fix: false }).now.length, 1, 'a feature');
    const covered = [...events, { kind: 'owner.covered', check: 'accept', covers: ['A'], at: at(3) }];
    assert.deepEqual(owedRuns(covered).map((o) => o.item), ['B']);
    assert.deepEqual(owedRuns([...covered, ...fix('A', 4)]).map((o) => o.item), ['B', 'A'], 'opened and closed again: owed again');
});

test('a fix that outgrows its limits is asked for the run itself and owes nothing', () => {
    const steps = [{ id: 'build', agent: 'b' }, { id: 'proof', agent: 'facet', verdict: true, auto: true }];
    const events = [{ kind: 'item.open', item: 'A', at: '1', mode: 'fix', steps, deferred: [ACTION] }, { kind: 'route.adapt', item: 'A', at: '2', op: 'judge', step: 'proof', agent: 'proof-inspector', why: 'big' }];
    assert.deepEqual([itemState(events, 'A').owner.map((a) => a.id), itemState(events, 'A').deferred], [['full-run'], []]);
    assert.deepEqual(owedRuns([...events, { kind: 'item.close', item: 'A', at: '3' }]), []);
});

function project(over = {}) {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({
        journal: '.facet/journal',
        govern: { required: 1, ...over, checks: { unit: 'node -e 0', item: 'node item.mjs {item}', accept: { run: 'node accept.mjs', long: true, outputs: ['e2e/baseline.json'] } } },
        owner: [ACTION],
    }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\nran.txt\nbroken\n');
    write(root, 'item.mjs', "import fs from 'node:fs'; process.exit(fs.existsSync(`src/${process.argv[2]}.mjs`) ? 0 : 1);\n");
    write(root, 'accept.mjs', "import fs from 'node:fs'; fs.appendFileSync('ran.txt', 'x'); if (fs.existsSync('broken')) process.exit(1); fs.writeFileSync('e2e/baseline.json', JSON.stringify(fs.readdirSync('src')));\n");
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    write(root, 'e2e/baseline.json', '[]');
    write(root, 'brief.md', BRIEF);
    gitInit(root);
    const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: root, encoding: 'utf-8' });
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    const must = (...a) => {
        const r = f(...a);
        assert.equal(r.status, 0, `${a.join(' ')}\n${r.stdout}${r.stderr}`);
        return r.stdout;
    };
    const commit = (m) => {
        git('add', '-A');
        git('commit', '-q', '-m', m);
    };
    const start = (id) => {
        const out = must('flow', 'open', id, '--fix', '--brief', 'brief.md');
        must('flow', 'start', 'red', '--item', id);
        must('red', 'item', '--item', id);
        must('flow', 'end', 'red', '--item', id, '--status', 'DONE', '--force');
        must('flow', 'start', 'build', '--item', id);
        write(root, `src/${id}.mjs`, 'export const b = 1;\n');
        must('flow', 'end', 'build', '--item', id, '--status', 'DONE', '--force');
        return out;
    };
    const finish = (id) => {
        const judged = must('flow', 'judge', '--item', id);
        must('flow', 'start', 'commit', '--item', id);
        commit(id);
        must('flow', 'end', 'commit', '--item', id, '--status', 'DONE', '--force');
        return { judged, closed: must('flow', 'close', '--item', id) };
    };
    const runs = () => (fs.existsSync(path.join(root, 'ran.txt')) ? fs.readFileSync(path.join(root, 'ran.txt'), 'utf-8').length : 0);
    return { root, f, must, git, commit, start, finish, runs, journal: () => readJournal(path.join(root, '.facet', 'journal')) };
}

test('cli: three fixes, one long run — owed after the first two, asked in the third, covering all', () => {
    const { f, must, start, finish, runs } = project();
    assert.match(start('F1'), /full-run \(accept\) is not asked in this fix: one run for up to 3 fixes/);
    assert.match(must('check', '--item', 'F1'), /– accept: not run in this fix — owed/, 'nor by a bare check');
    const one = finish('F1');
    assert.match(one.judged, /– accept: not run in this fix — owed[\s\S]*F1: PASS/);
    assert.match(one.closed, /closed at L1[\s\S]*accept: owed by F1/);
    assert.equal(f('owner', 'owed', '--check').status, 1);
    start('F2');
    finish('F2');
    assert.equal(runs(), 0);
    assert.match(start('F3'), /full-run is due in this fix, for F1, F2, F3 together/);
    assert.match(must('owner', 'run', 'full-run', '--item', 'F3', '--by', 'ann'), /this run also covers F1, F2/);
    assert.doesNotMatch(finish('F3').closed, /owed/);
    assert.equal(runs(), 1);
    assert.match(must('owner', 'owed', '--check'), /nothing is owed/);
    assert.deepEqual(JSON.parse(must('pilot', 'report', '--json')).metrics.sharedRuns, { passed: 0, failed: 0, owed: 0 });
});

test('cli: a run between fixes — committed tree only, a failure clears nothing, a fix not in the tree stays owed', () => {
    const { root, f, must, git, commit, start, finish, journal } = project();
    start('F1');
    finish('F1');
    const batch = (...a) => f('owner', 'run', 'full-run', '--batch', '--by', 'ann', ...a);
    write(root, 'src/a.mjs', 'export const a = 3;\n');
    assert.match(batch().stderr, /uncommitted changes \(src\/a\.mjs\)/);
    git('checkout', '-q', '--', 'src/a.mjs');
    assert.match(f('owner', 'run', 'full-run', '--batch', '--by', 'slice-builder').stderr, /not an agent/);

    write(root, 'broken', '');
    const bad = batch();
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /accept exit 1 — recorded; the fixes still owe it/);
    fs.rmSync(path.join(root, 'broken'));
    assert.equal(f('owner', 'owed', '--check').status, 1);

    // the fix's commit replaced by another one, as a squash does
    git('reset', '-q', '--soft', 'HEAD~1');
    commit('squashed');
    assert.match(batch().stderr, /no fix that owes the run is in this tree/);
    const ok = batch('--covers', 'F1');
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /accept wrote its own output \(e2e\/baseline\.json\): commit it[\s\S]*nothing is owed any more/);
    const e = journal().filter((x) => x.kind === 'owner.covered').at(-1);
    assert.deepEqual([e.covers, e.declared, e.by, e.isolation, e.exit], [['F1'], ['F1'], 'ann', 'declared:ann', 0]);
    assert.match(e.commit, /^[0-9a-f]{40}$/);
    assert.match(batch().stderr, /no closed fix owes accept/);
    assert.deepEqual(JSON.parse(must('pilot', 'report', '--json')).metrics.sharedRuns, { passed: 1, failed: 1, owed: 0 });
    assert.equal(f('journal').status, 0);
});

test('cli: a project that requires level 2 shares nothing; "fixes" without a check is refused', () => {
    const strict = project({ required: 2 });
    assert.match(strict.must('flow', 'open', 'F1', '--fix', '--brief', 'brief.md'), /before proof: the full run/);
    const { root, f } = project();
    const conf = JSON.parse(fs.readFileSync(path.join(root, 'facet.json'), 'utf-8'));
    conf.owner[0].check = undefined;
    write(root, 'facet.json', JSON.stringify(conf));
    assert.match(f('flow', 'open', 'F1', '--fix', '--brief', 'brief.md').stderr, /"fixes" is a whole number of at least 2, of an action that names a "check"/);
});

test('cli: a level of their own for fixes — owed and closed at L1 while features need L2; what is no fix needs L2 too', () => {
    const { root, f, must, commit, start, finish, journal } = project({ required: 2, requiredFix: 1 });
    assert.match(start('F1'), /full-run \(accept\) is not asked in this fix/);
    const one = finish('F1');
    assert.match(one.closed, /F1 closed at L1[\s\S]*accept: owed by F1/);
    assert.equal(journal().filter((e) => e.kind === 'item.close').at(-1).required, 1, 'the record says which level it closed under');
    // the release: the level is no reason to stop, the run it owes is
    const stop = f('qa', 'readiness').stdout;
    assert.match(stop, /NO-GO[\s\S]*F1 owes accept: facet owner run full-run --batch/);
    assert.doesNotMatch(stop, /F1 closed at L1/);

    // made bigger after the verdict of the tool: the size is measured again at the close
    start('F2');
    must('flow', 'judge', '--item', 'F2');
    write(root, 'src/F2.mjs', `${Array.from({ length: 90 }, (_, i) => `export const x${i} = ${i};`).join('\n')}\n`);
    must('flow', 'start', 'commit', '--item', 'F2');
    commit('F2');
    must('flow', 'end', 'commit', '--item', 'F2', '--status', 'DONE', '--force');
    const big = f('flow', 'close', '--item', 'F2');
    assert.equal(big.status, 1);
    assert.match(big.stderr, /gate \(needs L2\): DENY[\s\S]*more than a fix, so it closes at the level of any item \(L2\): \d+ changed lines/);
    f('flow', 'yield', '--item', 'F2');

    must('flow', 'open', 'N1', '--route', '', '--force');
    assert.match(f('assure', '--item', 'N1').stdout, /needs L2/, 'a feature');
});

test('cli: a security file or a visual zone in a fix asks for the long run and the level of any item; requiredFix 0 is refused', () => {
    for (const file of ['src/auth/session.mjs', 'src/ui/sheet.css']) {
        const { root, f, must } = project({ required: 2, requiredFix: 1 });
        const conf = JSON.parse(fs.readFileSync(path.join(root, 'facet.json'), 'utf-8'));
        conf.fix = { visual: ['src/ui/**'] };
        write(root, 'facet.json', JSON.stringify(conf));
        spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qam', 'conf'], { cwd: root });
        must('flow', 'open', 'F1', '--fix', '--brief', 'brief.md');
        must('flow', 'start', 'red', '--item', 'F1');
        must('red', 'item', '--item', 'F1');
        must('flow', 'end', 'red', '--item', 'F1', '--status', 'DONE', '--force');
        must('flow', 'start', 'build', '--item', 'F1');
        write(root, file, 'x');
        must('flow', 'end', 'build', '--item', 'F1', '--status', 'DONE', '--force');
        const state = itemState(readJournal(path.join(root, '.facet', 'journal')), 'F1');
        assert.deepEqual([state.owner.map((a) => a.id), state.deferred], [['full-run'], []], file);
        assert.match(f('assure', '--item', 'F1').stdout, /needs L2/, file);
    }
    const { f } = project({ required: 2, requiredFix: 0 });
    assert.match(f('flow', 'open', 'F1', '--fix', '--brief', 'brief.md').stderr, /requiredFix: a whole number from 1 to 4/);
});

test('cli: a fix changed after its verdict does not close at the lower level on checks of the old content', () => {
    const { root, f, must, commit, start } = project({ required: 2, requiredFix: 1 });
    start('F1');
    must('flow', 'judge', '--item', 'F1');
    write(root, 'src/F1.mjs', 'export const b = 2; // after the verdict\n');
    must('flow', 'start', 'commit', '--item', 'F1');
    commit('F1');
    must('flow', 'end', 'commit', '--item', 'F1', '--status', 'DONE', '--force');
    const r = f('flow', 'close', '--item', 'F1');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /unit ran before src\/F1\.mjs changed; item ran before src\/F1\.mjs changed — run what the change touches/);
    must('check', '--stale', '--item', 'F1');
    // the baseline recorded with the commit is a check's own output, not a change of the fix
    write(root, 'e2e/baseline.json', '["F1"]');
    must('flow', 'close', '--item', 'F1');
});

test('cli: closing a fix at the lower level names each check that does not stand: never run, failing, of unknown or lost content', () => {
    const { root, f, must, commit, start } = project({ required: 2, requiredFix: 1 });
    start('F1');
    must('flow', 'judge', '--item', 'F1');
    must('flow', 'start', 'commit', '--item', 'F1');
    commit('F1');
    must('flow', 'end', 'commit', '--item', 'F1', '--status', 'DONE', '--force');
    const conf = JSON.parse(fs.readFileSync(path.join(root, 'facet.json'), 'utf-8'));
    const close = () => f('flow', 'close', '--item', 'F1');
    // a check registered later was never run on this fix
    conf.fix = { maxFiles: 9 };
    conf.govern.checks.late = 'node -e 0';
    write(root, 'facet.json', JSON.stringify(conf));
    commit('conf');
    assert.match(close().stderr, /late was not run/);
    // and one that fails is not a check that stands
    conf.govern.checks.late = 'node -e "process.exit(1)"';
    write(root, 'facet.json', JSON.stringify(conf));
    commit('conf 2');
    f('check', 'late', '--item', 'F1');
    assert.match(close().stderr, /late fails/);
    conf.govern.checks.late = 'node -e 0';
    write(root, 'facet.json', JSON.stringify(conf));
    commit('conf 3');
    must('check', '--item', 'F1');
    // the record of what the checks ran on is gone and the content moved on
    fs.rmSync(path.join(root, '.work', 'F1', 'states'), { recursive: true, force: true });
    write(root, 'src/a.mjs', 'export const a = 5;\n');
    commit('more');
    assert.match(close().stderr, /ran on another state of the sources/);
    must('check', '--item', 'F1');
    // four changed files are named three at a time
    for (const n of [1, 2, 3, 4]) write(root, `src/n${n}.mjs`, `export const n = ${n};\n`);
    commit('four more');
    assert.match(close().stderr, /ran before src\/n1\.mjs, src\/n2\.mjs, src\/n3\.mjs and 1 more changed/);
});

test('cli: the size of a fix counts removed lines and new files; a baseline its check wrote is not part of it, one the build wrote is', () => {
    const sized = (prepare, change) => {
        const { root, f, must, commit } = project({ required: 2, requiredFix: 1 });
        prepare(root);
        commit('prepared');
        must('flow', 'open', 'F1', '--fix', '--brief', 'brief.md');
        must('flow', 'start', 'red', '--item', 'F1');
        must('red', 'item', '--item', 'F1');
        must('flow', 'end', 'red', '--item', 'F1', '--status', 'DONE', '--force');
        const outside = change(root, 'before');
        must('flow', 'start', 'build', '--item', 'F1');
        if (!outside) change(root, 'build');
        must('flow', 'end', 'build', '--item', 'F1', '--status', 'DONE', '--force');
        return /needs (L\d)/.exec(f('assure', '--item', 'F1').stdout)[1];
    };
    const lines = (n) => Array.from({ length: n }, (_, i) => `export const v${i} = ${i};`).join('\n');
    const long = (root) => write(root, 'src/long.mjs', `${lines(70)}\n`);
    assert.equal(sized(long, (root) => void write(root, 'src/long.mjs', '\n')), 'L2', '70 lines removed');
    assert.equal(sized(long, (root) => void write(root, 'src/long.mjs', `${lines(69)}\n`)), 'L1', 'one line removed from a long file');
    assert.equal(sized(() => {}, (root) => void write(root, 'src/new.mjs', `${lines(70)}\n`)), 'L2', 'a new file of 70 lines');
    const baseline = (root) => write(root, 'e2e/baseline.json', JSON.stringify(Array.from({ length: 90 }, (_, i) => i), null, 1));
    assert.equal(sized(() => {}, (root, when) => {
        if (when === 'before') baseline(root);
        else write(root, 'src/F1.mjs', 'export const b = 1;\n');
        return false;
    }), 'L1', 'recorded before the build');
    assert.equal(sized(() => {}, (root, when) => void (when === 'build' && baseline(root))), 'L2', 'the build wrote it');
});

test('cli: without "required" in the settings an item needs L1', () => {
    const { f, must } = project({ required: undefined });
    must('flow', 'open', 'N1', '--route', '', '--force');
    assert.match(f('assure', '--item', 'N1').stdout, /needs L1/);
});

test('cli: a fix that grew while it ran keeps the level of any item, though it shrank again', () => {
    const { root, f, must, start } = project({ required: 2, requiredFix: 1 });
    start('F1');
    write(root, 'src/F1.mjs', `${Array.from({ length: 90 }, (_, i) => `export const v${i} = ${i};`).join('\n')}\n`);
    must('flow', 'next', '--item', 'F1');
    write(root, 'src/F1.mjs', 'export const b = 1;\n');
    assert.match(f('assure', '--item', 'F1').stdout, /needs L2/);
});
