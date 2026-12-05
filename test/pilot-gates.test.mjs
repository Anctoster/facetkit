// Principle P1: a version leaves only when its field data says so.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkGates, pilotMetrics } from '../lib/pilot.mjs';
import { story, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function item(s, id, { fix = false, hours = 1, stops = 0, rework = false, at = '2026-12-10T08:00:00.000Z' } = {}) {
    const t0 = Date.parse(at);
    s.say({ kind: 'item.open', item: id, mode: fix ? 'fix' : undefined, steps: [{ id: 'build', agent: 'slice-builder', phase: 'build' }, { id: 'proof', agent: 'proof-inspector', phase: 'proof', verdict: true }], at: new Date(t0).toISOString() });
    s.say({ kind: 'step.start', item: id, step: 'build', agent: 'slice-builder' });
    for (let i = 0; i < stops; i++) s.say({ kind: 'step.end', item: id, step: 'build', agent: 'slice-builder', status: 'NEEDS-USER', question: '?' });
    s.say({ kind: 'step.end', item: id, step: 'build', agent: 'slice-builder', status: 'DONE', tokens: 1000 });
    if (rework) s.say({ kind: 'verdict', item: id, verdict: 'REWORK', fixes: [{ agent: 'slice-builder', mode: 'other' }] });
    s.say({ kind: 'verdict', item: id, verdict: 'PASS', fixes: [] });
    s.say({ kind: 'item.close', item: id, at: new Date(t0 + hours * 3600000).toISOString() });
}

test('pilot metrics come from the journal: hours, stops, first pass, tokens — for all items and for fixes apart', () => {
    const s = story();
    item(s, 'F1', { fix: true, hours: 0.5, stops: 0 });
    item(s, 'F2', { fix: true, hours: 1.5, stops: 2 });
    item(s, 'P1', { hours: 12, stops: 6, rework: true });
    item(s, 'OLD', { hours: 99, at: '2026-11-01T08:00:00.000Z' });
    const m = pilotMetrics(s.events, { since: '2026-12-01' });
    assert.deepEqual([m.all.items, m.fix.items], [3, 2]);
    assert.deepEqual([m.fix.hoursMedian, m.fix.stopsMedian, m.fix.stopsPerItem], [1, 1, 1]);
    assert.equal(m.all.stopsPerItem, 2.67);
    assert.equal(m.all.firstPass, 0.67);
    assert.equal(m.fix.tokensMedian, 1000);
    assert.equal(m.all.manyStopsShare, 0.33, 'P1 stopped six times');
});

test('the judge\'s question about a [user] criterion is a planned stop, not counted against the item', () => {
    const s = story();
    item(s, 'F1', { fix: true, hours: 0.5 });
    s.say({ kind: 'step.end', item: 'F1', step: 'proof', agent: 'facet', status: 'NEEDS-USER', question: 'only a person can judge C1' });
    const m = pilotMetrics(s.events);
    assert.deepEqual([m.fix.stopsPerItem, m.fix.unplannedPerItem], [1, 0]);
});

test('conditions bind only once a person approves them; a metric the report lacks fails', () => {
    const gates = { '0.9.0': { status: 'proposed', conditions: [{ metric: 'fix.hoursMedian', op: '<=', value: 1 }, { metric: 'fix.items', op: '>=', value: 3 }] } };
    const report = { metrics: { fix: { hoursMedian: 2, items: 3 } } };
    const proposed = checkGates(gates, '0.9.0', report);
    assert.deepEqual([proposed.gated, proposed.binding, proposed.ok, proposed.rows.map((r) => r.pass)], [true, false, true, [false, true]]);
    const approved = checkGates({ '0.9.0': { ...gates['0.9.0'], status: 'approved', by: 'ann' } }, '0.9.0', report);
    assert.equal(approved.ok, false);
    assert.equal(checkGates({ '0.9.0': { status: 'approved', conditions: [{ metric: 'all.items', op: '>=', value: 10 }] } }, '0.9.0', null).ok, false, 'no report, no release');
    assert.deepEqual(checkGates(gates, '0.8.1', report), { gated: false, ok: true, rows: [] });
});

test('cli: pilot report writes the numbers; release check reads them against release-gates.json', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    write(root, 'facet.items.json', '{}');
    spawnSync('git', ['init', '-q'], { cwd: root });
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    const r = f('pilot', 'report', '--json', '--out', 'pilots/9.9.9.json');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).metrics.all.items, 0);
    write(root, 'release-gates.json', JSON.stringify({ '9.9.9': { status: 'approved', by: 'ann', conditions: [{ metric: 'all.items', op: '>=', value: 10, why: 'enough items' }] } }));
    const c = f('release', 'check', '9.9.9');
    assert.equal(c.status, 1);
    assert.match(c.stdout, /9\.9\.9: release conditions approved by ann\n {2}✗ all\.items >= 10 — got 0 \(enough items\)/);
    assert.equal(f('release', 'check', '9.9.8').status, 0);
});
