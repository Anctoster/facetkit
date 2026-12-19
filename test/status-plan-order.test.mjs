// Field report, December, point 14: flow status of an id never opened says so; plan next puts the running work first
// and a parked (yielded) item last, as a note — even when the yield and the open carry different writers.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { plan, sessionPlan } from '../lib/schedule.mjs';
import { story, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('cli: flow status of an id that was never opened says so, with exit 2', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    write(root, 'facet.items.json', '{}');
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8' });
    f('flow', 'open', 'A', '--route', '', '--force');
    const r = f('flow', 'status', '--item', 'NOPE');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /NOPE is not opened: facet flow open NOPE \(open: A\)/);
    assert.doesNotMatch(r.stderr, /TypeError/);
});

test('plan next: running first, then what waits for the person, parked items last as a note', () => {
    const s = story();
    const steps = [{ id: 'build', agent: 'slice-builder' }];
    s.say({ kind: 'item.open', item: 'P', steps, w: 'ann' });
    // a yield written without the writer: the item stays open to the journal, but it is parked
    s.say({ kind: 'item.yield', item: 'P' });
    s.say({ kind: 'item.open', item: 'W', steps });
    s.say({ kind: 'step.start', item: 'W', step: 'build', agent: 'slice-builder' });
    s.say({ kind: 'step.end', item: 'W', step: 'build', agent: 'slice-builder', status: 'NEEDS-USER', question: '?' });
    s.say({ kind: 'item.open', item: 'R', steps });
    const items = { P: { tier: 'normal', version: 'v1' }, W: { tier: 'normal', version: 'v1' }, R: { tier: 'normal', version: 'v1' }, N: { tier: 'normal', version: 'v1' } };
    const lines = sessionPlan(plan(items, s.events, { start: '2026-12-21' }), items);
    assert.equal(lines[0], 'resume R first (facet flow next)');
    assert.equal(lines[1], 'waiting for you: W — answer its question, then it resumes');
    assert.match(lines.at(-1), /^parked \(released with facet flow yield\): P — facet flow open <id> takes one back$/);
    assert.ok(!lines.some((l) => /resume P/.test(l)));
});
