// H2 by content (field report, items 8 and 9): an untracked file the snapshot holds and nobody touched is not a
// change of the checks; a restart of the step neither hides its own change nor burns a person's approval.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { approvalCovers, changedSince, contentHashes } from '../lib/handoff.mjs';
import { snapshot } from '../lib/evalx.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('changedSince compares content: an untracked file in the snapshot is unchanged until its content changes', () => {
    const root = tmp();
    write(root, 'src/a.mjs', 'a\n');
    gitInit(root);
    write(root, 'test/new.test.mjs', 'untracked, already there\n');
    write(root, 'notes.txt', 'untracked too\n');
    const snap = snapshot(root, { item: 'A', step: 'build', workDir: path.join(root, '.work') });
    assert.ok(snap.ok);
    assert.deepEqual(changedSince(root, snap.commit), [], 'nothing changed since the snapshot');
    write(root, 'test/new.test.mjs', 'changed\n');
    write(root, 'src/b.mjs', 'new\n');
    fs.rmSync(path.join(root, 'notes.txt'));
    assert.deepEqual(changedSince(root, snap.commit), ['notes.txt', 'src/b.mjs', 'test/new.test.mjs']);
    assert.deepEqual(changedSince(root, 'HEAD').includes('test/new.test.mjs'), true, 'against a commit without it, a new file is a change');
});

test('an approval covers the content the person saw, and nothing after it', () => {
    const root = tmp();
    write(root, 'test/a.test.mjs', 'v1\n');
    gitInit(root);
    const seen = contentHashes(root, ['test/a.test.mjs', 'test/gone.test.mjs']);
    assert.equal(seen['test/gone.test.mjs'], 'deleted');
    assert.equal(approvalCovers(seen, contentHashes(root, ['test/a.test.mjs', 'test/gone.test.mjs'])), true);
    write(root, 'test/a.test.mjs', 'v2\n');
    assert.equal(approvalCovers(seen, contentHashes(root, ['test/a.test.mjs'])), false);
    assert.equal(approvalCovers(undefined, {}), false);
});

function project({ snapshots = true } = {}) {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { unit: 'node -e 0' } }, ...(snapshots ? { eval: { snapshot: ['build'] } } : {}) }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    write(root, 'test/a.test.mjs', '// the test\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--force');
    }
    const handoff = (files) => `# A — build report\n## Slices\n| Slice | Result | Evidence |\n|---|---|---|\n| a | green | unit |\n## Numbers\n1 → 2\n## Outside the map\n- none\n## Not verified\n- none\n## Commit message\nfix: a\n## Evidence\n$ node -e 0 → exit 0\n## Files changed\n${files.map((x) => `- ${x}`).join('\n')}\n`;
    return { root, f, handoff };
}

test('cli: an untracked test that was there before the build and was not touched does not stop the build (item 8)', () => {
    const { root, f, handoff } = project();
    write(root, 'test/later.test.mjs', '// written by red, not committed yet\n');
    f('flow', 'start', 'build');
    write(root, 'src/a.mjs', 'export const a = 2;\n');
    write(root, '.work/A/build.md', handoff(['src/a.mjs']));
    const r = f('flow', 'end', 'build', '--status', 'DONE');
    assert.doesNotMatch(r.stderr, /\bH2\b/, r.stderr);
    assert.equal(r.status, 0, r.stderr);
});

test('cli: a restart keeps H2 on the change made before it, and keeps a person\'s approval of exactly that change (item 9)', () => {
    const { root, f, handoff } = project();
    f('flow', 'start', 'build');
    write(root, 'src/a.mjs', 'export const a = 2;\n');
    write(root, 'test/a.test.mjs', '// the test, changed\n');
    f('flow', 'end', 'build', '--status', 'BLOCKED', '--note', 'waiting');
    assert.equal(f('flow', 'start', 'build').status, 0);
    write(root, '.work/A/build.md', handoff(['src/a.mjs', 'test/a.test.mjs']));
    const hidden = f('flow', 'end', 'build', '--status', 'DONE');
    assert.match(hidden.stderr, /H2 build changed the checks it is judged by: test\/a\.test\.mjs/, 'the restart did not fold the change into its starting point');
    const ok = f('approve', 'check-files:build', '--item', 'A', '--by', 'lead', '--note', 'the test named the old value');
    assert.match(ok.stdout, /covers 1 check file/);
    f('flow', 'end', 'build', '--status', 'BLOCKED', '--note', 'one more thing');
    f('flow', 'start', 'build');
    const kept = f('flow', 'end', 'build', '--status', 'DONE');
    assert.doesNotMatch(kept.stderr, /\bH2\b/, 'the approval survived the restart');
    assert.equal(kept.status, 0, kept.stderr);
});

test('cli: a change of the checks after the approval needs a new one', () => {
    const { root, f, handoff } = project();
    f('flow', 'start', 'build');
    write(root, 'test/a.test.mjs', '// the test, changed\n');
    f('approve', 'check-files:build', '--item', 'A', '--by', 'lead', '--note', 'ok');
    write(root, 'test/a.test.mjs', '// the test, loosened after the approval\n');
    write(root, '.work/A/build.md', handoff(['test/a.test.mjs']));
    const r = f('flow', 'end', 'build', '--status', 'DONE');
    assert.match(r.stderr, /H2 build changed the checks/);
});

test('cli: without snapshots, files left uncommitted before the step started are not its change — no H2, nothing to list (field report, December)', () => {
    const { root, f, handoff } = project({ snapshots: false });
    write(root, 'test/later.test.mjs', '// written by red, not committed yet\n');
    write(root, 'docs/notes/a.md', 'present before the step\n');
    f('flow', 'start', 'build');
    write(root, 'src/a.mjs', 'export const a = 2;\n');
    write(root, '.work/A/build.md', handoff(['src/a.mjs']));
    const r = f('flow', 'end', 'build', '--status', 'DONE');
    assert.equal(r.status, 0, r.stderr);
    // but a change the step makes to such a file is its own
    f('flow', 'start', 'build', '--force');
    write(root, 'test/later.test.mjs', '// loosened by the build\n');
    const again = f('flow', 'end', 'build', '--status', 'DONE');
    assert.match(again.stderr, /H2 build changed the checks it is judged by: test\/later\.test\.mjs|unlisted-file\s+test\/later\.test\.mjs/);
});
