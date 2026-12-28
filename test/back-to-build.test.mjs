// A normal way back to build (field report, December, point 8): a defect found by the gates or by a full run sends the
// item back in turn, nothing forced; a helper's answer goes to the helper; form and waiting do not call a stronger model.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { itemState, next } from '../lib/flow.mjs';
import { readJournal } from '../lib/journal.mjs';
import { story, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function project() {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ routing: 'routing.json', govern: { checks: { full: 'node full.js' } }, owner: [{ id: 'full-run', before: 'close', do: 'the full run', check: 'full' }, { id: 'caps', before: 'close', do: 'raise caps' }] }));
    write(root, 'routing.json', JSON.stringify({ items: { A: { deps: [], route: [], gates: ['code-reviewer'], tier: 'normal' } } }));
    write(root, 'full.js', 'process.exit(0)\n');
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8' });
    const step = (id, status = 'DONE', ...more) => {
        const s = f('flow', 'start', id);
        assert.equal(s.status, 0, `${id}: ${s.stderr}`);
        return f('flow', 'end', id, '--status', status, '--tokens', '1', ...more);
    };
    assert.equal(f('flow', 'open', 'A').status, 0);
    for (const s of ['open', 'map', 'red', 'build']) step(s);
    const journal = () => readJournal(path.join(root, '.work', 'journal.jsonl'));
    return { root, f, step, journal, state: () => itemState(journal(), 'A') };
}
const status = (st, id) => st.steps.find((s) => s.id === id).status;

test('gates that found a defect: the card says send back; build runs again in turn, then the gates and the proof', () => {
    const { f, step, journal, state } = project();
    const g = step('gates', 'BLOCKED', '--question', 'the total is rounded twice');
    assert.match(g.stdout, /SEND BACK \(A \/ gates\): the total is rounded twice\n.*facet flow back build --item A --reason/);
    const b = f('flow', 'back', 'build', '--reason', 'the total is rounded twice');
    assert.equal(b.status, 0, b.stderr);
    assert.match(b.stdout, /A: back to build \(slice-builder\) — gates BLOCKED: the total is rounded twice/);
    assert.match(b.stdout, /CALL slice-builder/);
    const v = journal().filter((e) => e.kind === 'verdict').at(-1);
    assert.deepEqual([v.verdict, v.returned.to, v.returned.grounds, v.fixes[0].agent, v.fixes[0].mode], ['REWORK', 'build', ['gates BLOCKED'], 'slice-builder', 'regression']);
    step('build');
    assert.equal(state().cycles, 1, 'a return is a rework, not a pass at first');
    assert.match(f('flow', 'next').stdout, /CALL IN PARALLEL \(A \/ gates\)/);
    assert.ok(!journal().some((e) => e.kind === 'step.start' && e.forced), 'nothing was forced');
});

test('a full run that fails after a PASS: proof, green and the commit are done again, and the old proof is no verdict', () => {
    const { root, f, step, journal, state } = project();
    step('gates');
    f('flow', 'start', 'proof');
    write(root, '.work/A/proof.md', '# A — proof\n\n## Verdict\nPASS\n\n## Done-criteria\n| Criterion | Result | Evidence |\n|---|---|---|\n\n## Assurance\nnone\n\n## Scores\n| Agent | Score 0–10 | Why below 10 |\n|---|---|---|\n| slice-builder | 9 | — |\n\n## Fixes\n- none\n\n## Evidence\n$ facet check --item A → exit 0\n\n## Files changed\n- none\n');
    f('flow', 'end', 'proof', '--status', 'DONE', '--tokens', '1');
    assert.equal(state().verdict, 'PASS');
    step('green');
    step('commit');
    f('flow', 'did', 'full-run', '--by', 'ann');
    f('flow', 'did', 'caps', '--by', 'ann');
    write(root, 'full.js', 'process.exit(1)\n');
    f('check', 'full', '--item', 'A');
    const refused = f('flow', 'start', 'build');
    assert.match(refused.stderr, /facet flow back build --item A --reason/);
    const b = f('flow', 'back', '--reason', 'the full run fails on the narrow screen');
    assert.equal(b.status, 0, b.stderr);
    assert.match(b.stdout, /full fails/);
    const st = state();
    assert.deepEqual(['map', 'red', 'build', 'gates', 'proof', 'green', 'commit'].map((s) => status(st, s)), ['done', 'done', 'pending', 'pending', 'pending', 'pending', 'pending']);
    assert.deepEqual(st.owner.map((a) => [a.id, a.done]), [['full-run', false], ['caps', true]], 'a run of the old product is asked again; a thing done is not');
    step('build');
    step('gates');
    // the inspector did not write its proof again: the PASS of the last round must not be taken for this one
    const past = new Date(Date.now() - 3600000);
    fs.utimesSync(path.join(root, '.work/A/proof.md'), past, past);
    const p = step('proof');
    assert.match(p.stdout, /was not written in this run/);
    assert.equal(journal().filter((e) => e.kind === 'verdict').at(-1).verdict, 'REWORK');
});

test('an agent does not send work back on its word: something must show the defect, or a person says so; the limit holds', () => {
    const { f, step } = project();
    assert.match(f('flow', 'back', 'build', '--reason', 'I would like another try').stderr, /nothing recorded since build ended shows a defect/);
    assert.match(f('flow', 'back', 'build').stderr, /--reason/);
    assert.match(f('flow', 'back', 'build', '--reason', 'x', '--by', 'slice-builder').stderr, /not an agent/);
    assert.match(f('flow', 'back', 'proof', '--reason', 'x', '--by', 'ann').stderr, /not a step an agent reworks/);
    for (let i = 0; i < 2; i++) {
        step('gates', 'BLOCKED', '--question', 'q');
        assert.equal(f('flow', 'back', 'build', '--reason', 'r').status, 0);
        assert.match(f('flow', 'back', 'build', '--reason', 'r').stderr, /build is pending, not done/);
        step('build');
    }
    const third = step('gates', 'BLOCKED', '--question', 'q');
    assert.match(third.stdout, /ASK THE USER/);
    assert.match(f('flow', 'back', 'build', '--reason', 'r').stderr, /the limit is 2 — a person decides/);
    const ann = f('flow', 'back', 'build', '--reason', 'r', '--by', 'ann');
    assert.equal(ann.status, 0, ann.stderr);
    assert.match(ann.stdout, /CALL slice-builder/, 'the person decided: the flow goes on');
});

test('answer --redo goes to the helper that asked; without it the helped step runs, as before', () => {
    const steps = [{ id: 'red', agent: 'tester' }, { id: 'build', agent: 'builder' }];
    const play = (answer) => {
        const s = story();
        s.say({ kind: 'item.open', item: 'A', steps });
        s.run('A', 'red', 'tester');
        s.run('A', 'build', 'builder', { status: 'BLOCKED', for: 'tester' });
        s.say({ kind: 'step.start', item: 'A', step: 'red', agent: 'tester', assist: 'build' });
        s.say({ kind: 'step.end', item: 'A', step: 'red', agent: 'tester', status: 'NEEDS-USER', question: 'which width?' });
        s.say({ kind: 'answer', item: 'A', step: 'build', ...answer });
        return next(itemState(s.events, 'A'));
    };
    const redo = play({ redo: true, text: '390' });
    assert.deepEqual([redo.action, redo.step, redo.assist], ['call', 'red', 'build']);
    assert.match(redo.why, /answered: 390/);
    assert.deepEqual([play({}).step, play({}).assist], ['build', undefined]);
    const { f } = project();
    assert.match(f('flow', 'answer', 'gates', '--redo').stderr, /not waiting on a helper's question/);
});

test('a stronger model is for work that failed: waiting and a refused form do not count, a refused gate does', () => {
    const loadouts = { roles: { builder: { model: { default: 'sonnet' } } } };
    const model = (...ends) => {
        const s = story();
        s.say({ kind: 'item.open', item: 'A', steps: [{ id: 'build', agent: 'builder' }] });
        for (const [status, refusals = [], extra = {}] of ends) {
            s.say({ kind: 'step.start', item: 'A', step: 'build', agent: 'builder' });
            for (const name of refusals) s.say({ kind: 'evidence', item: 'A', step: 'build', name, ok: false });
            s.say({ kind: 'step.end', item: 'A', step: 'build', agent: 'builder', status, ...extra });
            if (status !== 'INTERRUPTED') s.say({ kind: 'answer', item: 'A', step: 'build' });
        }
        return next(itemState(s.events, 'A'), { loadouts }).model;
    };
    assert.equal(model(['NEEDS-USER'], ['NEEDS-USER'], ['NEEDS-USER']), 'sonnet');
    assert.equal(model(['BLOCKED', [], { for: 'tester' }], ['INTERRUPTED', ['handoff']]), 'sonnet');
    assert.equal(model(['BLOCKED', ['gates']], ['BLOCKED', ['handoff', 'gates']]), 'opus');
    assert.equal(model(['INTERRUPTED'], ['INTERRUPTED']), 'opus', 'as before');
});
