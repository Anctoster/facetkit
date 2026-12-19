// Which step changed which file: the marks at every start, end and owner action (field report, December, point 1).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { markNow, marksOf, stepFiles } from '../lib/segments.mjs';
import { tmp } from './helpers.mjs';

function repo() {
    const root = tmp();
    const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf-8' });
    git('init', '-q');
    git('config', 'user.email', 't@example.com');
    git('config', 'user.name', 't');
    git('config', 'core.autocrlf', 'false');
    fs.writeFileSync(path.join(root, 'base.txt'), 'base\n');
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    const events = [];
    const put = (f, text) => {
        fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
        fs.writeFileSync(path.join(root, f), text);
    };
    // every recorded event carries the mark the kit would record with it
    const say = (e) => events.push({ ...e, mark: markNow(root, events) ?? undefined });
    const start = (item, step, extra = {}) => say({ kind: 'step.start', item, step, ...extra });
    const end = (item, step, status = 'DONE') => say({ kind: 'step.end', item, step, status });
    const files = (item, step) => stepFiles(root, events, item, step);
    return { root, git, events, put, say, start, end, files };
}

test('design gets its own start: its files are its own, and build is charged only with what changed while it ran', () => {
    const r = repo();
    r.start('I1', 'design');
    r.put('docs/design.md', 'plan\n');
    r.end('I1', 'design');
    r.start('I1', 'build');
    r.put('src/a.mjs', 'export const a = 1;\n');
    assert.deepEqual(r.files('I1', 'design'), { complete: true, files: ['docs/design.md'] });
    assert.deepEqual(r.files('I1', 'build'), { complete: true, files: ['src/a.mjs'] });
});

test('an assist is charged with its own work, not the step it helps; the host keeps its runs before and after', () => {
    const r = repo();
    r.start('I1', 'build');
    r.put('src/a.mjs', 'a\n');
    r.end('I1', 'build', 'NEEDS-USER');
    r.start('I1', 'red', { assist: 'build' });
    r.put('test/a.test.mjs', 'test\n');
    r.end('I1', 'red');
    r.start('I1', 'build');
    r.put('src/b.mjs', 'b\n');
    assert.deepEqual(r.files('I1', 'build').files, ['src/a.mjs', 'src/b.mjs']);
    assert.deepEqual(r.files('I1', 'red').files, ['test/a.test.mjs']);
});

test('what happens before a step first starts, or for an owner action, is not that step\'s', () => {
    const r = repo();
    r.start('I1', 'red');
    r.put('test/a.test.mjs', 'test\n');
    r.end('I1', 'red');
    r.put('notes/seen.txt', 'seen red\n');
    r.say({ kind: 'owner.done', item: 'I1', action: 'seen-red', by: 'ann' });
    r.put('tmp/between.txt', 'x\n');
    r.start('I1', 'build');
    r.put('src/a.mjs', 'a\n');
    assert.deepEqual(r.files('I1', 'build').files, ['src/a.mjs']);
    assert.deepEqual(r.files('I1', 'red').files, ['test/a.test.mjs']);
});

test('an early commit changes nobody\'s files: the content counts, not whether it is committed', () => {
    const r = repo();
    r.start('I1', 'red');
    r.put('test/a.test.mjs', 'test\n');
    r.end('I1', 'red');
    // the owner commits red's test early; build then changes its own file and commits part of it too
    r.git('add', 'test/a.test.mjs');
    r.git('commit', '-q', '-m', 'early');
    r.start('I1', 'build');
    r.put('src/a.mjs', 'a\n');
    r.put('src/b.mjs', 'b\n');
    r.git('add', 'src/b.mjs');
    r.git('commit', '-q', '-m', 'in the step');
    assert.deepEqual(r.files('I1', 'build').files, ['src/a.mjs', 'src/b.mjs'], 'a file committed while the step ran is still its change');
    assert.deepEqual(r.files('I1', 'red').files, ['test/a.test.mjs'], 'and the early commit does not take red\'s file from it');
});

test('a change the step undid is not its own; a change by a later step does not move to it', () => {
    const r = repo();
    r.start('I1', 'build');
    r.put('base.txt', 'changed\n');
    r.put('src/a.mjs', 'a\n');
    r.end('I1', 'build', 'BLOCKED');
    r.start('I1', 'build');
    r.put('base.txt', 'base\n');
    r.end('I1', 'build');
    r.start('I1', 'probe');
    r.put('src/p.mjs', 'p\n');
    assert.deepEqual(r.files('I1', 'build').files, ['src/a.mjs']);
    assert.deepEqual(r.files('I1', 'probe').files, ['src/p.mjs']);
});

test('between two runs of a step, a change stays the step\'s unless a person recorded it as an owner action', () => {
    const r = repo();
    r.start('I1', 'build');
    r.put('src/a.mjs', 'a\n');
    r.end('I1', 'build', 'NEEDS-USER');
    r.put('src/meanwhile.mjs', 'by whom?\n');
    r.start('I1', 'build');
    assert.deepEqual(r.files('I1', 'build').files, ['src/a.mjs', 'src/meanwhile.mjs'], 'nobody said who: as before marks');
    r.end('I1', 'build', 'NEEDS-USER');
    r.put('deploy/run.sh', 'by the person\n');
    r.say({ kind: 'owner.done', item: 'I1', action: 'deploy', by: 'ann' });
    r.start('I1', 'build');
    assert.deepEqual(r.files('I1', 'build').files, ['src/a.mjs', 'src/meanwhile.mjs']);
    // an owner action recorded while the step runs takes nothing from it
    r.put('src/during.mjs', 'd\n');
    r.say({ kind: 'owner.done', item: 'I1', action: 'deploy', by: 'ann' });
    assert.deepEqual(r.files('I1', 'build').files, ['src/a.mjs', 'src/during.mjs', 'src/meanwhile.mjs']);
});

test('a deleted file is a change of the step that deleted it', () => {
    const r = repo();
    r.start('I1', 'build');
    fs.rmSync(path.join(r.root, 'base.txt'));
    assert.deepEqual(r.files('I1', 'build').files, ['base.txt']);
});

test('items in turn: a step of another item started later is charged with what changed while it ran', () => {
    const r = repo();
    r.start('I1', 'build');
    r.put('src/a.mjs', 'a\n');
    r.start('I2', 'build');
    r.put('src/b.mjs', 'b\n');
    r.end('I2', 'build');
    r.put('src/c.mjs', 'c\n');
    assert.deepEqual(r.files('I1', 'build').files, ['src/a.mjs', 'src/c.mjs']);
    assert.deepEqual(r.files('I2', 'build').files, ['src/b.mjs']);
});

test('a run started without a mark — a journal from before marks — is not decided here: the older rule decides', () => {
    const r = repo();
    r.events.push({ kind: 'step.start', item: 'I1', step: 'build', dirty: {} });
    r.put('src/a.mjs', 'a\n');
    r.end('I1', 'build', 'BLOCKED');
    r.start('I1', 'build');
    assert.equal(r.files('I1', 'build').complete, false);
});

test('marks are stored as changes; the first holds the whole state, and the folded state is what the tree held', () => {
    const r = repo();
    r.put('a.txt', 'a\n');
    r.start('I1', 'build');
    r.put('b.txt', 'b\n');
    fs.rmSync(path.join(r.root, 'a.txt'));
    r.end('I1', 'build');
    assert.equal(r.events[0].mark.full, true);
    assert.deepEqual(Object.keys(r.events[0].mark.set), ['a.txt']);
    assert.deepEqual(Object.keys(r.events[1].mark.set), ['b.txt']);
    assert.deepEqual(r.events[1].mark.gone, ['a.txt']);
    assert.deepEqual(Object.keys(marksOf(r.events).at(-1).files), ['b.txt']);
    assert.equal(r.events[1].mark.full, undefined, 'a change, not the whole state again');
});

test('after a mark too large to write, attribution falls back until a step starts after the next whole state', () => {
    const r = repo();
    r.start('I1', 'build');
    r.events.push({ kind: 'step.end', item: 'I1', step: 'build', status: 'BLOCKED', mark: { head: r.events[0].mark.head, lost: true } });
    r.start('I1', 'build');
    assert.equal(r.events.at(-1).mark.full, true, 'the mark after a lost one holds the whole state');
    r.put('src/a.mjs', 'a\n');
    assert.equal(r.files('I1', 'build').complete, false, 'the run before the lost mark cannot be told');
    r.start('I1', 'probe');
    r.put('src/p.mjs', 'p\n');
    assert.deepEqual(r.files('I1', 'probe'), { complete: true, files: ['src/p.mjs'] });
});

test('cli: what the person did for an owner action while build waited is not build\'s — no territory refusal, nothing to list', async () => {
    const { gitInit, write } = await import('./helpers.mjs');
    const { fileURLToPath } = await import('node:url');
    const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', territories: 'territories.json', owner: [{ id: 'deploy', do: 'set the deploy script', before: 'close' }], govern: { territory: 'enforce', checks: { unit: 'node -e 0' } } }));
    write(root, 'territories.json', JSON.stringify({ 'slice-builder': { paths: ['src/**'] }, pilot: { paths: ['deploy/**'] } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    for (const f of ['src/a.mjs', 'deploy/run.sh']) write(root, f, 'x\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--force');
    }
    const handoff = (files) => `# A — build report\n## Slices\n| Slice | Result | Evidence |\n|---|---|---|\n| a | green | unit |\n## Numbers\n1 → 2\n## Outside the map\n- none\n## Not verified\n- none\n## Commit message\nfix: a\n## Evidence\n$ node -e 0 → exit 0\n## Question\nwhich?\n## Files changed\n${files.map((x) => `- ${x}`).join('\n')}\n`;
    assert.equal(f('flow', 'start', 'build').status, 0);
    write(root, 'src/a.mjs', 'one\n');
    write(root, '.work/A/build.md', handoff(['src/a.mjs']));
    const asked = f('flow', 'end', 'build', '--status', 'NEEDS-USER');
    assert.equal(asked.status, 0, asked.stderr);
    // the person changes a file of another territory for an owner action, leaves it uncommitted, and answers
    write(root, 'deploy/run.sh', 'by the person\n');
    assert.equal(f('flow', 'did', 'deploy', '--by', 'ann').status, 0);
    f('flow', 'answer', 'build', '--text', 'this one');
    assert.equal(f('flow', 'start', 'build').status, 0);
    write(root, 'src/a.mjs', 'two\n');
    const ok = f('flow', 'end', 'build', '--status', 'DONE');
    assert.equal(ok.status, 0, ok.stderr);
    const { readJournal } = await import('../lib/journal.mjs');
    const starts = readJournal(path.join(root, '.facet/journal')).filter((e) => e.kind === 'step.start' && e.step === 'build');
    assert.ok(starts.every((e) => /^[0-9a-f]{40}$/.test(e.mark?.head)), 'every start carries a mark');
});
