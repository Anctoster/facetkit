// Field report item 44: a long check keeps its time limit, says how far it got when it is cut off, and a run
// a person made outside the agents' budget can be brought in — on this commit, under that person's name.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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

test('a person\'s run comes in on this commit, under their name, as declared — never an agent\'s, never of another state', () => {
    const { root, f, ev } = project({ accept: 'npm run accept' });
    write(root, 'full.log', '28 scenarios (28 passed)\n');
    assert.match(f('evidence', 'import', 'accept', '--log', 'full.log', '--exit', '0', '--by', 'slice-builder').stderr, /names the person who ran it/);
    assert.match(f('evidence', 'import', 'accept', '--log', 'full.log', '--exit', '0', '--by', 'ann', '--commit', 'deadbeef').stderr, /a log of another state proves nothing here/);
    write(root, 'src/a.mjs', 'export const a = 2;\n');
    assert.match(f('evidence', 'import', 'accept', '--log', 'full.log', '--exit', '0', '--by', 'ann').stderr, /differ from .* commit first/);
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'fix'], { cwd: root });
    const ok = f('evidence', 'import', 'accept', '--log', 'full.log', '--exit', '0', '--by', 'ann', '--note', 'full run, idle machine');
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /recorded as declared by a person, not as an independent witness/);
    const e = ev().filter((x) => x.kind === 'evidence' && x.name === 'accept').at(-1);
    assert.equal(e.ok, true);
    assert.equal(e.isolation, 'declared:ann');
    assert.equal(e.imported.by, 'ann');
    assert.ok(e.receipt.log && e.receipt.cmd, 'the receipt binds the log and the registered command');
});
