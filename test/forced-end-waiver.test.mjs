// A person who forces a step's end over a refusal, by name, waives it as they would a forced start (field report, December, point 9).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function toBuild() {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { unit: 'node -e 0' } } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'test/a.test.mjs', 'x\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE');
    }
    f('flow', 'start', 'build');
    write(root, 'test/a.test.mjs', 'changed by the build\n');
    return { root, f, journal: () => readJournal(path.join(root, '.facet', 'journal')) };
}

test('flow end --force --by NAME over a refusal is recorded as that person\'s waiver of no-forced-steps', () => {
    const { f, journal } = toBuild();
    const r = f('flow', 'end', 'build', '--status', 'DONE', '--force', '--by', 'ann', '--reason', 'the test was wrong');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /recorded as ann's waiver of no-forced-steps \(1 forced step\(s\) so far\)/);
    const w = journal().filter((e) => e.kind === 'waiver').at(-1);
    assert.deepEqual([w.rule, w.by, w.saw], ['no-forced-steps', 'ann', 1]);
    assert.match(w.reason, /build ended DONE over 1 refusal\(s\): the test was wrong/);
});

test('without --by, a forced end is no waiver: it counts against the item', () => {
    const { f, journal } = toBuild();
    assert.equal(f('flow', 'end', 'build', '--status', 'DONE', '--force', '--reason', 'x').status, 0);
    assert.equal(journal().filter((e) => e.kind === 'waiver').length, 0);
    assert.ok(journal().filter((e) => e.kind === 'step.end').at(-1).overrode.some((o) => /H2/.test(o)));
});
