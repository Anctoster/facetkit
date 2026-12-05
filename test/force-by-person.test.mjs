// Field report 21: a forced step a person decided and named is their waiver — of that step, not of later ones.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function project() {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    write(root, 'facet.items.json', '{}');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    return { f, ev: () => readJournal(path.join(root, '.facet', 'journal')), rule: () => f('assure', '--item', 'A').stdout.split('\n').find((l) => l.includes('no-forced-steps')) };
}

test('cli: --force --by a person records their waiver of exactly the forced steps so far', () => {
    const { f, ev, rule } = project();
    assert.match(f('flow', 'start', 'map', '--force', '--by', 'slice-builder', '--reason', 'x').stderr, /not an agent/);
    assert.match(f('flow', 'start', 'map', '--force', '--by', 'ann').stderr, /needs --reason/);
    const r = f('flow', 'start', 'map', '--force', '--by', 'ann', '--reason', 'open was done by hand');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /recorded as ann's waiver of no-forced-steps \(1 forced step\(s\) so far\)/);
    const w = ev().find((e) => e.kind === 'waiver');
    assert.deepEqual([w.by, w.saw, w.reason], ['ann', 1, 'map started out of turn: open was done by hand']);
    assert.match(rule(), /~ L1 no-forced-steps/);
    // a later force by an agent, with nobody's name, is not covered
    f('flow', 'end', 'map', '--status', 'DONE', '--force');
    f('flow', 'start', 'build', '--force', '--reason', 'agent hurry');
    assert.match(rule(), /✗ L1 no-forced-steps .*the waiver no longer covers it: waived at 1, now 2/);
});

test('cli: a person\'s force after an unwaived one is not quietly made into a waiver of both', () => {
    const { f, ev } = project();
    f('flow', 'start', 'map', '--force', '--reason', 'nobody named');
    f('flow', 'end', 'map', '--status', 'DONE', '--force');
    const r = f('flow', 'start', 'build', '--force', '--by', 'ann', '--reason', 'mine');
    assert.match(r.stdout, /1 earlier forced step\(s\) of A are not waived/);
    assert.equal(ev().filter((e) => e.kind === 'waiver').length, 0);
});
