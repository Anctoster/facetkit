// A waiver accepts the failure a person saw. Before: one waiver of a rule covered every later failure of it
// in the item — a forced step taken after the waiver, by anyone, was covered too.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluate } from '../lib/govern.mjs';
import { story } from './helpers.mjs';

function forced(n, waiver) {
    const s = story();
    s.open('A', [{ id: 'build', agent: 'slice-builder', phase: 'build' }]);
    for (let i = 0; i < n; i++) s.say({ kind: 'step.start', item: 'A', step: 'build', agent: 'slice-builder', forced: true });
    if (waiver) s.say({ kind: 'waiver', item: 'A', rule: 'no-forced-steps', reason: 'the owner restarted it', by: 'ann', ...waiver });
    return s;
}
const rule = (e) => e.results.find((r) => r.id === 'no-forced-steps');

test('a waiver that recorded what it saw covers that much and no more', () => {
    const s = forced(2, { saw: 2 });
    assert.equal(rule(evaluate(s.events, 'A')).waived, 'the owner restarted it');
    s.say({ kind: 'step.start', item: 'A', step: 'build', agent: 'slice-builder', forced: true });
    const r = rule(evaluate(s.events, 'A'));
    assert.equal(r.waived, null, 'a third forced step, after the waiver, is not covered');
    assert.equal(r.outgrown, 'waived at 2, now 3');
});

test('a waiver written before it recorded what it saw keeps its old meaning', () => {
    const s = forced(2, {});
    s.say({ kind: 'step.start', item: 'A', step: 'build', agent: 'slice-builder', forced: true });
    assert.equal(rule(evaluate(s.events, 'A')).waived, 'the owner restarted it');
});

test('cli: facet waive records what the person saw', async () => {
    const { spawnSync } = await import('node:child_process');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const { readJournal } = await import('../lib/journal.mjs');
    const { gitInit, tmp, write } = await import('./helpers.mjs');
    const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    write(root, 'facet.items.json', '{}');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    f('flow', 'start', 'map', '--force', '--reason', 'skipped open');
    assert.equal(f('waive', 'no-forced-steps', '--reason', 'my decision', '--by', 'ann').status, 0);
    const w = readJournal(path.join(root, '.facet', 'journal')).find((e) => e.kind === 'waiver');
    assert.equal(w.saw, 1);
});
