// Field report item 44: a long check keeps its time limit, says how far it got when it is cut off, and a run
// a person made outside the agents' budget can be brought in — on the state it was made on, under that person's name.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { run } from '../lib/thrift.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('the time limit holds even when a process that left the group keeps the output open', { skip: process.platform === 'win32' || spawnSync('setsid', ['true']).error ? 'needs setsid' : false }, async () => {
    const t = Date.now();
    const r = await run('setsid sleep 40 & sleep 40', { cwd: tmp(), timeoutSec: 1 });
    assert.equal(r.exit, 124);
    assert.ok(Date.now() - t < 15000, `returned after ${Date.now() - t} ms`);
});

function project(checks) {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    return { root, f, ev: () => readJournal(path.join(root, '.facet', 'journal')) };
}

test('a check cut off by its time limit records how far it got, and is not a pass', () => {
    const slow = `node -e "console.log('✓ one'); console.log('✓ two'); console.log('✗ three'); setTimeout(() => {}, 60000)"`;
    const { f, ev } = project({ accept: { run: slow, timeout: 2, progress: { pass: '^✓', fail: '^✗' } } });
    const r = f('check', 'accept');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /accept \(timed out after 2 s: 2 passed, 1 failed so far\)/);
    const e = ev().filter((x) => x.kind === 'evidence' && x.name === 'accept').at(-1);
    assert.deepEqual([e.ok, e.partial], [false, { passed: 2, failed: 1, limit: 2 }]);
});

test('a person\'s run comes in under their name, as declared, on the state it was made on — never an agent\'s, never of another state', () => {
    const { root, f, ev } = project({ accept: 'npm run accept' });
    // the state the run is made on, printed before it; the log is kept outside the sources
    const state = f('state').stdout.trim();
    assert.match(state, /^[0-9a-f]{16,}$/);
    write(root, '.work/full.log', '28 scenarios (28 passed)\n');
    assert.match(f('evidence', 'import', 'accept', '--log', '.work/full.log', '--exit', '0', '--by', 'slice-builder', '--state', state).stderr, /names the person who ran it/);
    assert.match(f('evidence', 'import', 'accept', '--log', '.work/full.log', '--exit', '0', '--by', 'ann').stderr, /--state HASH — the state of the sources the run was made on/);
    assert.match(f('evidence', 'import', 'accept', '--log', '.work/full.log', '--exit', '0', '--by', 'ann', '--state', 'deadbeefdeadbeef').stderr, /a log of another state proves nothing here/);
    // uncommitted work is fine: the run is tied to its content
    write(root, 'src/a.mjs', 'export const a = 2;\n');
    const onDirty = f('state').stdout.trim();
    assert.notEqual(onDirty, state);
    assert.match(f('evidence', 'import', 'accept', '--log', '.work/full.log', '--exit', '0', '--by', 'ann', '--state', state).stderr, /the sources are at state/);
    // a log inside the sources is part of the state
    write(root, 'full.log', '28 scenarios (28 passed)\n');
    assert.match(f('evidence', 'import', 'accept', '--log', 'full.log', '--exit', '0', '--by', 'ann', '--state', onDirty).stderr, /a log kept inside the project is part of the state/);
    fs.rmSync(path.join(root, 'full.log'));
    const ok = f('evidence', 'import', 'accept', '--log', '.work/full.log', '--exit', '0', '--by', 'ann', '--state', onDirty.slice(0, 16), '--note', 'full run, idle machine');
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /with uncommitted changes\) — recorded as declared by a person, not as an independent witness/);
    const e = ev().filter((x) => x.kind === 'evidence' && x.name === 'accept').at(-1);
    assert.deepEqual([e.ok, e.isolation, e.imported.by, e.imported.state, e.imported.uncommitted, e.state], [true, 'declared:ann', 'ann', onDirty, true, onDirty]);
    assert.match(e.imported.commit, /^[0-9a-f]{40}$/, 'the commit is kept as where it came from');
    assert.ok(e.receipt.log && e.receipt.cmd, 'the receipt binds the log and the registered command');
});
