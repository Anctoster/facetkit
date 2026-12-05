// The watch over a running step: measured by commands, events and files, not by the agent's notes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { medians, watchStep } from '../lib/watch.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const T0 = Date.parse('2026-12-05T10:00:00.000Z');
const at = (min) => new Date(T0 + min * 60000).toISOString();
const step = { id: 'build', status: 'running', startedAt: at(0) };

test('silence of 30 minutes is a stall; a command, an event or a file change is activity', () => {
    assert.equal(watchStep(step, { now: T0 + 47 * 60000 }).state, 'stalled');
    assert.match(watchStep(step, { now: T0 + 47 * 60000 }).why, /no command, event or file change for 47 min/);
    assert.equal(watchStep(step, { now: T0 + 47 * 60000, events: [{ kind: 'note', at: at(30) }] }).state, 'ok');
    assert.equal(watchStep(step, { now: T0 + 47 * 60000, ledger: [{ kind: 'run', at: at(25), cmd: 'npm test' }] }).state, 'ok');
    assert.equal(watchStep(step, { now: T0 + 47 * 60000, fileTimes: [T0 + 40 * 60000] }).state, 'ok');
    assert.equal(watchStep(step, { now: T0 + 47 * 60000, events: [{ kind: 'step.stall', at: at(31) }] }).state, 'stalled', 'the watch\'s own record is not activity');
    assert.equal(watchStep({ ...step, status: 'done' }, { now: T0 }), null);
});

test('a long command inside its limit, with its process alive, is running — not silence; a dead one is a stall', () => {
    const ledger = [{ kind: 'start', at: at(2), cmd: 'npm run accept', pid: 4242, limit: 2400 }];
    const live = watchStep(step, { now: T0 + 35 * 60000, ledger, isAlive: () => true });
    assert.equal(live.state, 'ok');
    assert.match(live.why, /running npm run accept \(33 of 40 min\)/);
    const dead = watchStep(step, { now: T0 + 35 * 60000, ledger, isAlive: () => false });
    assert.equal(dead.state, 'stalled');
    assert.match(dead.why, /"npm run accept" started and never finished, its process is gone/);
    assert.equal(watchStep(step, { now: T0 + 75 * 60000, ledger, isAlive: () => true }).state, 'stalled', 'past its limit the command no longer counts');
});

test('a step open far beyond its usual time is long; the usual time needs enough samples', () => {
    const done = (min) => ({ steps: [{ id: 'build', startedAt: at(0), endedAt: at(min) }] });
    assert.deepEqual(medians([done(4), done(6), done(8), done(10), done(12)]), { build: 8 });
    assert.deepEqual(medians([done(4), done(6)]), {}, 'two samples say nothing');
    const w = watchStep(step, { now: T0 + 30 * 60000, events: [{ kind: 'note', at: at(29) }], median: 8 });
    assert.equal(w.state, 'long');
    assert.match(w.why, /open 30 min, 3\.8× the usual 8 min/);
});

test('cli: flow watch reports a stall, exits 3, and the stall is recorded once', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', watch: { silentMin: 0 } }));
    write(root, 'facet.items.json', '{}');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    f('flow', 'start', 'open');
    const w = f('flow', 'watch');
    assert.equal(w.status, 3, w.stderr);
    assert.match(w.stdout, /A \/ open \(route-conductor\): ✗ STALLED — no command, event or file change/);
    assert.match(f('flow', 'status').stdout, /✗ STALLED open \(route-conductor\)/);
    const stalls = readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'step.stall');
    assert.equal(stalls.length, 1, 'recorded once per run of the step');
});
