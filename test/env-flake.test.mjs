// Field report 45: a failure the environment caused is told from one the product caused — only with evidence.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { anomalies } from '../lib/observe.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function project(check) {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { accept: { run: check, timeout: 2, settle: 2, quietWait: 0 } } } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    return { root, f, ev: () => readJournal(path.join(root, '.facet', 'journal')) };
}

test('a run cut off by its limit that then passes alone twice is the environment\'s, recorded, not waived', () => {
    // the first run hangs (a harness waiting for a browser); the next ones finish
    const { f, ev } = project(`node -e "const fs=require('fs'); if (!fs.existsSync('.ran')) { fs.writeFileSync('.ran',''); setTimeout(()=>{}, 60000) }"`);
    const r = f('check', 'accept');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /accept failed by its time limit — running it alone 2 time\(s\)[\s\S]*the failure was the environment's/);
    const all = ev();
    const flake = all.find((e) => e.kind === 'env.flake');
    assert.deepEqual([flake.check, flake.exit, flake.passes], ['accept', 124, 2]);
    assert.equal(all.filter((e) => e.kind === 'waiver').length, 0);
    assert.ok(anomalies(all, 'A').some((a) => a.kind === 'environment' && /by its time limit, passed alone 2/.test(a.why)));
});

test('a failure that is not cut off and not under load is the product\'s; one that fails alone too stays the product\'s', () => {
    const { f, ev } = project('node -e "process.exit(1)"');
    const r = f('check', 'accept');
    assert.equal(r.status, 1);
    assert.equal(ev().filter((e) => e.kind === 'env.flake').length, 0);
    const hang = project('node -e "setTimeout(()=>{}, 60000)"');
    assert.equal(hang.f('check', 'accept').status, 1, 'it hangs alone too');
    assert.equal(hang.ev().filter((e) => e.kind === 'env.flake').length, 0);
});
