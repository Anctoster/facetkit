// A fix whose red never fails has an end (field report, December, point 17): two passing runs, a finding with its
// evidence, one decision of the person — and it counts as no fix made.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { itemState } from '../lib/flow.mjs';
import { readJournal, closedItems } from '../lib/journal.mjs';
import { pilotMetrics } from '../lib/pilot.mjs';
import { plan, sessionPlan } from '../lib/schedule.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const BRIEF = '# x\n## Where\nphone\n## Steps\nopen the page\n## Expected\na is 2\n## Actual\na is 1\n';

function project({ value = 2, fix } = {}) {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', fix, govern: { checks: { unit: 'node check.mjs' } } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'check.mjs', "import { a } from './src/a.mjs'; process.exit(a === 2 ? 0 : 1);\n");
    write(root, 'src/a.mjs', `export const a = ${value};\n`);
    write(root, 'brief.md', BRIEF);
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    assert.equal(f('flow', 'open', 'A', '--fix', '--brief', 'brief.md').status, 0);
    f('flow', 'start', 'red');
    const journal = () => readJournal(path.join(root, '.facet', 'journal'));
    return { root, f, journal, state: () => itemState(journal(), 'A') };
}

test('two passing runs, then stop; red is not DONE without a failure seen; the finding is asked once', () => {
    const { f, state } = project();
    assert.match(f('flow', 'end', 'red', '--outcome', 'not-reproduced').stderr, /nothing on record shows/, 'a finding needs a run');
    assert.equal(f('red', 'unit').status, 1);
    assert.equal(f('red', 'unit').status, 1);
    const third = f('red', 'unit');
    assert.equal(third.status, 3, 'exit 3: stop and report');
    assert.match(third.stderr, /2 run\(s\) passed \(unit\) — the defect does not show/);
    const done = f('flow', 'end', 'red', '--status', 'DONE');
    assert.notEqual(done.status, 0);
    assert.match(done.stderr, /no check was seen failing before the fix — unit passes[\s\S]*--outcome not-reproduced/);
    const end = f('flow', 'end', 'red', '--outcome', 'not-reproduced', '--tokens', '900');
    assert.equal(end.status, 0, end.stderr);
    assert.match(end.stdout, /ASK THE USER \(A \/ red\): the defect does not show: unit passes on the version it was reported for \(2 run\(s\)\)\nit does happen.*facet flow answer red --item A --text "…"\nit does not.*facet flow close --item A --outcome not-reproduced --by /);
    assert.equal(state().steps[0].status, 'needs-user');
});

test('a person sets it aside: released, counted as no closed item and no fix, out of the plan, its cost said; it can be taken up again', () => {
    const { root, f, journal, state } = project();
    assert.match(f('flow', 'close', '--outcome', 'not-reproduced', '--by', 'ann').stderr, /did not end red as not reproduced/);
    f('red', 'unit');
    write(root, 'test/guard.test.mjs', '// the scenario\n');
    f('flow', 'end', 'red', '--outcome', 'not-reproduced', '--tokens', '900');
    assert.match(f('flow', 'close', '--outcome', 'not-reproduced').stderr, /--by names the person/);
    assert.match(f('flow', 'close', '--outcome', 'not-reproduced', '--by', 'red-first-specifier').stderr, /not an agent/);
    const c = f('flow', 'close', '--outcome', 'not-reproduced', '--by', 'ann');
    assert.equal(c.status, 0, c.stderr);
    assert.match(c.stdout, /A set aside by ann: not reproduced\. It counts as no closed item and no fix\.\nleft in the tree by red: test\/guard\.test\.mjs/);
    assert.deepEqual([closedItems(journal()), state().outcome, state().closed], [[], 'not-reproduced', false]);
    const m = pilotMetrics(journal());
    assert.deepEqual([m.all.items, m.fix.items, m.notReproduced], [0, 0, { items: 1, tokensMedian: 900 }]);
    const items = { A: { tier: 'normal', version: 'v1' }, B: { tier: 'normal', version: 'v1' } };
    const p = plan(items, journal(), { start: '2026-12-28' });
    assert.deepEqual([p.remaining, p.open, p.parked, p.notReproduced], [1, [], [], ['A']]);
    assert.match(sessionPlan(p, items).join('\n'), /not reproduced, set aside: A/);
    // with a better brief: red looks again, its runs counted anew
    const again = f('flow', 'open', 'A', '--fix', '--brief', 'brief.md');
    assert.equal(again.status, 0, again.stderr);
    assert.match(again.stdout, /CALL red-first-specifier/);
    f('flow', 'start', 'red');
    assert.equal(f('red', 'unit').status, 1);
    assert.equal(f('red', 'unit').status, 1, 'the first search does not count against this one');
    assert.equal(pilotMetrics(journal()).notReproduced.items, 0);
});

test('the person\'s answer with more to go on gives red new runs; a defect that shows is no "not reproduced"', () => {
    const { root, f } = project();
    f('red', 'unit');
    f('red', 'unit');
    f('flow', 'end', 'red', '--outcome', 'not-reproduced', '--tokens', '1');
    f('flow', 'answer', 'red', '--text', 'only on the old phone');
    assert.equal(f('flow', 'start', 'red').status, 0);
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    assert.equal(f('red', 'unit').status, 0, 'seen failing now');
    assert.match(f('flow', 'end', 'red', '--outcome', 'not-reproduced').stderr, /unit was seen failing — the defect shows/);

    const free = project({ fix: { redMisses: 0 } });
    for (let i = 0; i < 3; i++) assert.equal(free.f('red', 'unit').status, 1, '0: no limit');
});
