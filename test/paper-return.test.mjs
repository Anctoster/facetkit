// A return for the papers: only the named step runs again, and the gates stand while the sources are what they were at the verdict.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { proofOf } from '../lib/drive.mjs';
import { gatesToKeep, itemState } from '../lib/flow.mjs';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('proof: a fix may name the step it means', () => {
    assert.deepEqual(proofOf('# A\n## Verdict\nREWORK\n## Fixes\n1. spec-falsifier:stale-handoff:spec — x\n2. slice-builder:regression — y\n').fixes, ['spec-falsifier:stale-handoff:spec', 'slice-builder:regression']);
});

const STEPS = [
    { id: 'spec', agent: 'spec-falsifier' }, { id: 'build', agent: 'slice-builder' }, { id: 'probe', agent: 'spec-falsifier' },
    { id: 'gates', gates: true, agents: ['ux'] }, { id: 'proof', agent: 'proof-inspector', verdict: true },
];
const journal = (verdict, more = []) => {
    let t = 0;
    const at = () => new Date(1e12 + t++ * 6e4).toISOString();
    return [
        { kind: 'item.open', item: 'A', at: at(), steps: STEPS, rerun: ['gates', 'proof'] },
        ...STEPS.flatMap((s) => [{ kind: 'step.start', item: 'A', step: s.id, agent: s.agent, at: at() }, { kind: 'step.end', item: 'A', step: s.id, status: 'DONE', at: at() }]),
        { kind: 'verdict', item: 'A', verdict: 'REWORK', at: at(), ...verdict },
        ...more.map((e) => ({ item: 'A', at: at(), ...e })),
    ];
};
const back = (events) => itemState(events, 'A').steps.filter((s) => s.rework).map((s) => s.id);
const redo = (step) => [{ kind: 'step.start', step }, { kind: 'step.end', step, status: 'DONE' }];

test('the step a fix names is returned, not every step of its agent; without a name all of them, as before', () => {
    assert.deepEqual(back(journal({ fixes: [{ agent: 'spec-falsifier', mode: 'stale-handoff', step: 'spec' }] })), ['spec', 'gates', 'proof']);
    assert.deepEqual(back(journal({ fixes: [{ agent: 'spec-falsifier', mode: 'stale-handoff' }] })), ['spec', 'probe', 'gates', 'proof']);
});

test('gates are kept only for a return about papers, once the returned steps are done, on the same sources', () => {
    const paper = { fixes: [{ agent: 'spec-falsifier', mode: 'stale-handoff', step: 'spec' }], paper: true, state: 'S1' };
    const keep = (events, source = 'S1') => gatesToKeep(itemState(events, 'A'), events, { source })?.id ?? null;
    assert.equal(keep(journal(paper)), null, 'the spec is not corrected yet');
    assert.equal(keep(journal(paper, redo('spec'))), 'gates');
    assert.equal(keep(journal(paper, redo('spec')), 'S2'), null, 'a source changed');
    assert.equal(keep(journal(paper, redo('spec')), null), null, 'nothing says what the sources are');
    assert.equal(keep(journal({ ...paper, paper: undefined }, redo('spec'))), null, 'a return about the work');
    assert.equal(keep(journal({ ...paper, returned: { to: 'spec' } }, redo('spec'))), null, 'sent back by a person or a failing check');
    const after = journal(paper, [...redo('spec'), { kind: 'step.kept', step: 'gates' }]);
    const state = itemState(after, 'A');
    assert.deepEqual(state.steps.filter((s) => s.status !== 'done').map((s) => s.id), ['proof'], 'the proof is never kept');
    assert.equal(state.cycles, 1, 'it still counts as a return');
    // kept is not a way to finish a step that was not returned
    assert.equal(itemState([...journal(paper).slice(0, 7), { kind: 'step.kept', item: 'A', step: 'gates', at: '2030' }], 'A').steps[3].status, 'pending');
});

function project() {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', adapt: false, govern: { checks: { unit: 'node -e 0' } }, flow: 'flow.json' }));
    write(root, 'flow.json', JSON.stringify({ steps: STEPS, rework: { max: 2, rerun: ['gates', 'proof'] } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    const ok = (...a) => {
        const r = f(...a);
        assert.equal(r.status, 0, `${a.join(' ')}\n${r.stdout}${r.stderr}`);
        return r.stdout;
    };
    const step = (id) => {
        ok('flow', 'start', id);
        return ok('flow', 'end', id, '--status', 'DONE', '--force');
    };
    ok('flow', 'open', 'A', '--route', '', '--gates', 'ux', '--force');
    for (const s of STEPS) step(s.id);
    return { root, f, ok, step, events: () => readJournal(path.join(root, '.facet', 'journal')) };
}

test('cli: papers only — the named step, then straight to the proof; a changed source brings the gates back', () => {
    const { root, f, ok, step, events } = project();
    assert.match(f('flow', 'verdict', 'REWORK', '--fix', 'spec-falsifier:stale-handoff:build').stderr, /spec-falsifier has no step "build" on this route \(its steps: spec, probe\)/);
    ok('flow', 'verdict', 'REWORK', '--fix', 'spec-falsifier:stale-handoff:spec');
    assert.equal(events().filter((e) => e.kind === 'verdict').at(-1).paper, true);
    const next = step('spec');
    assert.match(next, /gates: not run again — the return was about the papers[\s\S]*A \/ proof/);
    step('proof');

    ok('flow', 'verdict', 'REWORK', '--fix', 'spec-falsifier:stale-handoff:spec');
    ok('flow', 'start', 'spec');
    write(root, 'src/a.mjs', 'export const a = 2;\n');
    assert.match(ok('flow', 'end', 'spec', '--status', 'DONE', '--force'), /A \/ gates/, 'said to be about papers, and a source moved');
    const { returns } = JSON.parse(ok('pilot', 'report', '--json')).metrics;
    assert.deepEqual(returns, { items: 0, all: 0, paper: 0 }, 'counted when the item closes');
});

test('cli: a return about the work runs the gates again even when nothing changed', () => {
    const { ok, step } = project();
    ok('flow', 'verdict', 'REWORK', '--fix', 'spec-falsifier:spec-gap:spec');
    assert.match(step('spec'), /A \/ gates/);
});
