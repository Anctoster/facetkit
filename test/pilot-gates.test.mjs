// Principle P1: a version leaves only when its field data says so.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { activeHours, checkGates, pilotMetrics, stopCause } from '../lib/pilot.mjs';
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

test('calendar hours apart: the hours a step ran, and the waiting; overlapping runs counted once', () => {
    const at = (h) => new Date(Date.parse('2026-12-10T08:00:00.000Z') + h * 3600000).toISOString();
    const mine = [
        { kind: 'item.open', item: 'F1', steps: [{ id: 'red' }, { id: 'build' }, { id: 'proof' }], at: at(0) },
        { kind: 'step.start', item: 'F1', step: 'red', at: at(0) },
        { kind: 'step.end', item: 'F1', step: 'red', status: 'DONE', at: at(1) },
        { kind: 'step.start', item: 'F1', step: 'build', at: at(0.5) },
        { kind: 'step.end', item: 'F1', step: 'build', status: 'NEEDS-USER', at: at(2) },
        // the answer came a day later
        { kind: 'step.start', item: 'F1', step: 'build', at: at(26) },
        // a run without an end lasts until the step starts again or the item closes
        { kind: 'step.start', item: 'F1', step: 'proof', at: at(27) },
        { kind: 'item.close', item: 'F1', at: at(28) },
    ];
    assert.equal(activeHours(mine, at(28)), 2 + 2, 'red and build 0→2 h once, build 26→28 h (no end, ran until the close), proof inside it');
    const m = pilotMetrics(mine);
    assert.deepEqual([m.all.hoursMedian, m.all.activeHoursMedian, m.all.waitHoursMedian], [28, 4, 24]);
});

test('every unplanned stop has one cause: the refusal before it, else the agent\'s own question or block', () => {
    const s = story();
    s.say({ kind: 'item.open', item: 'F1', mode: 'fix', steps: [{ id: 'build', agent: 'slice-builder' }] });
    const stop = (evidence, status = 'NEEDS-USER') => {
        s.say({ kind: 'step.start', item: 'F1', step: 'build', agent: 'slice-builder' });
        for (const e of evidence) s.say({ kind: 'evidence', item: 'F1', step: 'build', ...e });
        s.say({ kind: 'step.end', item: 'F1', step: 'build', agent: 'slice-builder', status });
    };
    stop([{ name: 'gates', ok: false, detail: 'H2 build changed the checks it is judged by; territory a.txt may be changed by other' }]);
    stop([{ name: 'gates', ok: false, detail: 'H2 build changed the checks it is judged by' }]);
    stop([{ name: 'handoff', ok: false, detail: 'unlisted-file src/a.mjs; missing-section ## Evidence' }]);
    stop([{ name: 'handoff', ok: false, detail: 'missing-section ## Evidence' }], 'BLOCKED');
    // a refusal fixed before the stop is not its cause
    stop([{ name: 'gates', ok: false, detail: 'H4 a placeholder' }, { name: 'gates', ok: true }]);
    stop([], 'BLOCKED');
    s.say({ kind: 'step.start', item: 'F1', step: 'build', agent: 'slice-builder' });
    s.say({ kind: 'step.end', item: 'F1', step: 'build', agent: 'slice-builder', status: 'DONE' });
    s.say({ kind: 'item.close', item: 'F1' });
    const m = pilotMetrics(s.events);
    assert.deepEqual(m.fix.stopCauses, { territory: 1, checks: 1, files: 1, handoff: 1, gates: 0, question: 1, blocked: 1 });
    assert.equal(Object.values(m.fix.stopCauses).reduce((a, b) => a + b, 0), m.fix.unplannedPerItem, 'one cause per stop');
    const mine = s.events;
    assert.equal(stopCause(mine, mine.findIndex((e) => e.kind === 'step.end')), 'territory');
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
