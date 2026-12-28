// Where a design puts its files is held against the territories at the design, not at the fourth build (field report,
// December, point 15); an answer that is another agent's work goes to that agent first.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { itemState } from '../lib/flow.mjs';
import { readJournal } from '../lib/journal.mjs';
import { plannedFiles } from '../lib/planned.mjs';
import { gitInit, story, tmp, write } from './helpers.mjs';
import { modelFor } from '../lib/flow.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const design = (planned) => `# A — blueprint\n\n## Decision\none\n\n## Contracts\nf()\n\n## Slices\n1. a\n${planned === null ? '' : `\n## Planned files\n${planned.map((l) => `- ${l}`).join('\n')}\n`}\n## Data and rollback\nnone\n\n## Risks\n- none\n\n## Open questions\n- none\n\n## Evidence\n$ facet capsule verify x → exit 0\n\n## Files changed\n- none\n`;

function project(territory = 'enforce') {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', routing: 'routing.json', territories: 'territories.json', govern: { territory } }));
    write(root, 'routing.json', JSON.stringify({ items: { A: { deps: [], route: ['blueprint-architect'], gates: [], tier: 'normal' } } }));
    write(root, 'territories.json', JSON.stringify({ 'slice-builder': { paths: ['src/**'] }, 'spec-falsifier': { paths: ['test/**'] }, 'red-first-specifier': { paths: ['e2e/**'] }, 'release-pilot': { paths: ['deploy/**'] }, painter: { paths: ['art/**'] }, forbidden: ['src/keys/**'] }));
    write(root, '.gitignore', '.facet/\n.work/\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A');
    for (const s of ['open', 'map']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--tokens', '1');
    }
    assert.equal(f('flow', 'start', 'design').status, 0);
    const end = (planned) => {
        write(root, '.work/A/design.md', design(planned));
        return f('flow', 'end', 'design', '--status', 'DONE', '--tokens', '1');
    };
    const state = () => itemState(readJournal(path.join(root, '.facet', 'journal')), 'A');
    return { root, f, end, state };
}

test('planned files are read with their agent; names with spaces and other alphabets too; none and prose are no files', () => {
    assert.deepEqual(plannedFiles('## Planned files\n- src/a.mjs — slice-builder\n- `src/b.mjs` - slice-builder (new)\n- docs/План дома.md — writer\n- src/no-agent.mjs\n- none\n- nothing else is changed\n- <path> — <agent that writes it>\n\n## Risks\n- src/x.mjs\n'), [
        { file: 'src/a.mjs', agent: 'slice-builder' }, { file: 'src/b.mjs', agent: 'slice-builder' }, { file: 'docs/План дома.md', agent: 'writer' }, { file: 'src/no-agent.mjs', agent: null },
    ]);
    assert.equal(plannedFiles('# no section'), null);
});

test('enforce: every file the item cannot write is refused at the design, all at once, with the territories to use', () => {
    const { f, end, state } = project();
    const r = end(['src/a.mjs — slice-builder', 'tools/gen.mjs — slice-builder', 'src/keys/k.mjs — slice-builder', 'e2e/a.feature — slice-builder', 'art/logo.svg — painter']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /4 planned file\(s\) the item cannot write as planned/);
    assert.match(r.stderr, /✗ tools\/gen\.mjs is in no agent's territory/);
    assert.match(r.stderr, /✗ src\/keys\/k\.mjs is a forbidden path \(src\/keys\/\*\*\)/);
    assert.match(r.stderr, /✗ e2e\/a\.feature may be written by red-first-specifier, not by slice-builder/);
    assert.match(r.stderr, /✗ art\/logo\.svg may be written only by painter, and no step of this item is theirs/);
    assert.match(r.stderr, /slice-builder: src\/\*\*/);
    // a person allows one as planned; the others move
    assert.equal(f('approve', 'territory:slice-builder:tools/gen.mjs', '--item', 'A', '--by', 'ann').status, 0);
    const ok = end(['src/a.mjs — slice-builder', 'tools/gen.mjs — slice-builder', 'e2e/a.feature — red-first-specifier']);
    assert.equal(ok.status, 0, ok.stderr);
    assert.deepEqual(state().steps.map((s) => s.id).filter((s) => ['spec', 'ops', 'probe'].includes(s)), [], 'nothing added that was not needed');
});

test('a planned file only an optional agent may write brings its step onto the route, before the work reaches it', () => {
    const { f, end, state } = project();
    const r = end(['src/a.mjs — slice-builder', 'test/a.test.mjs — spec-falsifier']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /the route of A changed: \+ step spec \(spec-falsifier\) before red — the design plans test\/a\.test\.mjs/);
    assert.deepEqual(state().steps.slice(2, 6).map((s) => s.id), ['design', 'spec', 'red', 'build']);
    assert.match(f('flow', 'next').stdout, /CALL spec-falsifier/);
});

test('without enforce it is a note and the route stays; a design without the section is not refused for it', () => {
    const { end, state } = project('warn');
    const r = end(['tools/gen.mjs — slice-builder', 'test/a.test.mjs — spec-falsifier']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /note: .*1 planned file\(s\)[\s\S]*tools\/gen\.mjs is in no agent's territory/);
    assert.ok(!state().steps.some((s) => s.id === 'spec'));
    const old = project();
    write(old.root, '.facet/templates/design.md', '<!-- max-lines: 80 -->\n# <ITEM>\n\n## Decision\n');
    const n = old.end(null);
    assert.equal(n.status, 0, n.stderr);
    assert.match(n.stdout, /note: the design has no "## Planned files"/);
});

test('an answer that is another agent\'s work: said when it names that agent\'s file, and with --for the agent goes first', () => {
    const { f, end } = project();
    end(['src/a.mjs — slice-builder', 'e2e/a.feature — red-first-specifier']);
    f('flow', 'start', 'red');
    f('flow', 'end', 'red', '--status', 'DONE', '--tokens', '1', '--force');
    f('flow', 'start', 'build');
    f('flow', 'end', 'build', '--status', 'NEEDS-USER', '--question', 'the scenario expects 3, the brief says 2');
    const a = f('flow', 'answer', 'build', '--text', 'correct e2e/a.feature to 2');
    assert.match(a.stdout, /note: e2e\/a\.feature is red-first-specifier's to write, not slice-builder's\. .*--for red-first-specifier/);
    assert.match(f('flow', 'answer', 'build', '--for', 'painter').stderr, /no other step of A is painter's/);
    const b = f('flow', 'answer', 'build', '--for', 'red-first-specifier', '--text', 'correct e2e/a.feature to 2');
    assert.equal(b.status, 0, b.stderr);
    assert.match(b.stdout, /CALL red-first-specifier · mode RED/, 'as red, not as the green after the verdict');
    assert.equal(f('flow', 'start', 'red', '--assist', 'build').status, 0);
    f('flow', 'end', 'red', '--status', 'DONE', '--tokens', '1', '--force');
    assert.match(f('flow', 'next').stdout, /CALL slice-builder/);
});

test('a step put on the route while the item ran still gets a stronger model after repeated failure', () => {
    const s = story();
    s.say({ kind: 'item.open', item: 'A', steps: [{ id: 'proof', agent: 'inspector', verdict: true }] });
    s.say({ kind: 'route.adapt', item: 'A', op: 'insert', step: 'spec', before: 'proof', def: { id: 'spec', agent: 'tester' }, why: 'x' });
    for (const status of ['NEEDS-USER', 'INTERRUPTED', 'INTERRUPTED']) {
        s.say({ kind: 'step.start', item: 'A', step: 'spec', agent: 'tester' });
        s.say({ kind: 'step.end', item: 'A', step: 'spec', agent: 'tester', status });
        if (status === 'NEEDS-USER') s.say({ kind: 'answer', item: 'A', step: 'spec' });
    }
    const step = itemState(s.events, 'A').steps.find((x) => x.id === 'spec');
    assert.equal(modelFor(step, { loadouts: { roles: { tester: { model: { default: 'sonnet' } } } } }).model, 'opus');
});
