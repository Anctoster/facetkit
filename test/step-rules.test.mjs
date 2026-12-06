// Plan 3.8, A4: the rules of a step — at most N, the agent's frequent causes first, and one worked case.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { causesOf, exampleFor, pickRules } from '../lib/steprules.mjs';
import { story } from './helpers.mjs';

const f = (ref, guards = []) => ({ ref, guards });

test('pickRules: the cap keeps the rules guarding what the agent is sent back for, and never one under test', () => {
    const facets = [f('a:one'), f('a:two', ['scope-creep']), f('a:three', ['false-green']), f('a:four')];
    const causes = new Map([['false-green', 3], ['scope-creep', 1]]);
    assert.deepEqual(pickRules(facets, { max: 2, causes }).picked.map((x) => x.ref), ['a:two', 'a:three'], 'the loadout order is kept among those picked');
    assert.deepEqual(pickRules(facets, { max: 2, causes, keep: new Set(['a:four']) }).picked.map((x) => x.ref), ['a:three', 'a:four']);
    assert.deepEqual(pickRules(facets, { max: 2 }).picked.map((x) => x.ref), ['a:one', 'a:two'], 'no record: the loadout order');
    assert.equal(pickRules(facets, {}).picked.length, 4, 'off without a cap');
});

test('causesOf: what was traced to this agent, origin over the addressee', () => {
    const s = story();
    for (const item of ['A', 'B']) {
        s.open(item, [{ id: 'build', agent: 'builder' }]);
        s.say({ kind: 'verdict', item, verdict: 'REWORK', fixes: [{ agent: 'builder', mode: 'false-green' }] });
        s.say({ kind: 'item.close', item });
    }
    s.open('C', [{ id: 'red', agent: 'specifier' }]);
    s.say({ kind: 'verdict', item: 'C', verdict: 'REWORK', fixes: [{ agent: 'builder', mode: 'scope-creep' }] });
    s.say({ kind: 'origin', item: 'C', step: 'red', agent: 'specifier', method: 'measured', cause: 'not-done' });
    s.say({ kind: 'item.close', item: 'C' });
    assert.deepEqual([...causesOf(s.events, 'builder')], [['false-green', 2]], 'C was traced to the specifier');
    assert.deepEqual([...causesOf(s.events, 'specifier')], [['not-done', 1]]);
});

test('exampleFor: the agent\'s own latest incident of a frequent cause, never a control', () => {
    const incidents = [
        { id: 'i1', agent: 'builder', item: 'A', step: 'build', criterion: 'C1', check: 'unit', cause: 'regression', method: 'measured', excerpt: 'login returns 401' },
        { id: 'i2', agent: 'builder', item: 'B', step: 'build', criterion: 'C2', check: 'e2e', cause: 'not-done', method: 'measured', excerpt: 'the page loads' },
        { id: 'c1', agent: 'builder', item: 'D', step: 'build', control: true, cause: null },
    ];
    const text = exampleFor(incidents, 'builder', new Map([['regression', 2]]));
    assert.match(text, /## A worked case from this project \(A, step build\)/);
    assert.match(text, /The task: login returns 401[\s\S]*cause: regression[\s\S]*run `unit` yourself before you report DONE/);
    assert.match(exampleFor(incidents, 'builder'), /\(B, step build\)/, 'no frequent cause: the latest');
    assert.equal(exampleFor(incidents, 'inspector'), null);
});

test('cli: with rules.max and rules.example the step gets fewer rules and one worked case; the start records both', async () => {
    const { spawnSync } = await import('node:child_process');
    const path = await import('node:path');
    const fs = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { gitInit, tmp, write } = await import('./helpers.mjs');
    const { readJournal } = await import('../lib/journal.mjs');
    const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', rules: { max: 2, example: true } }));
    write(root, '.facet/incidents/A0-C1-build/incident.json', JSON.stringify({ id: 'A0-C1-build', item: 'A0', step: 'build', agent: 'slice-builder', criterion: 'C1', check: 'unit', cause: 'regression', method: 'measured', excerpt: 'the price is 2' }));
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A');
    assert.match(f('flow', 'start', 'build', '--force', '--by', 'ann', '--reason', 'test').stdout, /rules for this step .*rules-build\.md/);
    const rules = fs.readFileSync(path.join(root, '.work', 'A', 'rules-build.md'), 'utf-8');
    assert.match(rules, /^# Loadout — slice-builder \/ build \(2 facets/);
    assert.match(rules, /## A worked case from this project \(A0, step build\)\n\nThe task: the price is 2/);
    const start = readJournal(path.join(root, '.facet', 'journal')).find((e) => e.kind === 'step.start' && e.step === 'build');
    assert.equal(start.facets.length, 2);
    assert.ok(start.left.length >= 1, 'what the cap left out is recorded, so the effect can be measured');
    assert.equal(start.example, true);
});
