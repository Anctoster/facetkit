// Plan 3.6: the quality loop, part 2 — culprits from origins, incidents, replay, person-only states, probation, word budget.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { patterns } from '../lib/evolve.mjs';
import { budgetCheck, incidentOf, mayMove, probation, replaySummary, replayVerdict, replaysOf, revertProposal } from '../lib/incidents.mjs';
import { story, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

/** n items where the inspector returns to the implementer, but the origin traces the break to the specifier. */
function returned(n, { method = 'measured', prefix = 'M' } = {}) {
    const s = story();
    for (let i = 0; i < n; i++) {
        const item = `${prefix}${i}`;
        s.open(item, [{ id: 'red', agent: 'specifier' }, { id: 'build', agent: 'implementer' }, { id: 'proof', agent: 'inspector', verdict: true }]);
        s.say({ kind: 'verdict', item, verdict: 'REWORK', fixes: [{ agent: 'implementer', mode: 'false-green' }] });
        s.say({ kind: 'origin', item, criterion: 'C1', from: 'return', step: 'red', agent: 'specifier', method, cause: 'not-done', charged: true });
        s.say({ kind: 'verdict', item, verdict: 'PASS', fixes: [] });
        s.say({ kind: 'item.close', item });
    }
    return s.events;
}

test('patterns: the culprit is the step the origin measured, not the addressee of the return', () => {
    const found = patterns(returned(3));
    assert.equal(found.length, 1);
    assert.deepEqual([found[0].mode, found[0].agent, found[0].items.length], ['false-green', 'specifier', 3]);
    assert.ok(found[0].incidents.every((i) => i.by === 'origin' && i.step === 'red'));
});

test('patterns: a judged origin is the reviewer\'s word — the item keeps the verdict\'s addressee', () => {
    const found = patterns(returned(3, { method: 'judged' }));
    assert.deepEqual([found[0].agent, found[0].incidents[0].by], ['implementer', 'verdict']);
});

test('incidents: only a measured or chained origin with a snapshot and a command is replayable', () => {
    const o = { item: 'F1', criterion: 'C1', step: 'build', agent: 'implementer', method: 'measured', cause: 'regression', charged: true };
    const inc = incidentOf(o, { criterion: { text: 'login returns 401', check: 'tests' }, command: 'npm test', snapshot: 'abc' });
    assert.deepEqual([inc.id, inc.command, inc.excerpt, inc.snapshot], ['F1-C1-build', 'npm test', 'login returns 401', 'abc']);
    assert.equal(incidentOf({ ...o, method: 'judged' }, { command: 'x', snapshot: 'y' }), null);
    assert.equal(incidentOf({ ...o, charged: false }, { command: 'x', snapshot: 'y' }), null);
    assert.equal(incidentOf(o, { command: 'x', snapshot: null }), null);
});

test('replay: fixed only when both runs pass', () => {
    assert.equal(replayVerdict([{ passed: true }, { passed: true }]).fixed, true);
    assert.equal(replayVerdict([{ passed: true }, { passed: false }]).fixed, false);
    assert.equal(replayVerdict([{ passed: true }]).fixed, false, 'one run is not two');
});

test('replay summary: a broken control rejects the candidate even when it fixes the incident', () => {
    assert.deepEqual([replaySummary([{ id: 'i', fixed: true }], [{ id: 'c', fixed: true }]).fixed, replaySummary([{ id: 'i', fixed: true }], [{ id: 'c', fixed: true }]).broke], [true, false]);
    const v = replaySummary([{ id: 'i', fixed: true }], [{ id: 'c', fixed: false }]);
    assert.deepEqual([v.fixed, v.broke], [false, true]);
    assert.match(v.why, /breaks 1 of 1 control\(s\): c/);
});

test('states: conditional and later are a person\'s record, and conditional needs a fixed replay', () => {
    const p = { id: 'EVO-1', kind: 'reword', status: 'proposed' };
    assert.match(mayMove(p, 'conditional', { by: 'ann' }).why, /no fixed replay/);
    const replayed = { ...p, status: 'replayed', replay: { fixed: true } };
    assert.match(mayMove(replayed, 'conditional').why, /person's decision/);
    assert.equal(mayMove(replayed, 'conditional', { by: 'ann' }).ok, true);
    assert.equal(mayMove({ ...replayed, status: 'conditional' }, 'confirmed', { by: 'ann' }).ok, true);
    assert.match(mayMove(p, 'confirmed', { by: 'ann' }).why, /cannot become confirmed/);
    assert.equal(mayMove({ ...p, kind: 'load' }, 'conditional', { by: 'ann' }).ok, true, 'a configuration change needs no replay');
});

test('probation: the same cause twice after the change went in proposes its revert, once', () => {
    const before = returned(3);
    const since = '2026-03-01T00:00:00.000Z';
    const p = { id: 'EVO-1', status: 'conditional', conditionalAt: since, mode: 'false-green', agent: 'specifier', facet: 'x:y' };
    const later = story('2026-03-02T09:00:00.000Z');
    for (const i of [0, 1]) {
        later.open(`N${i}`, [{ id: 'red', agent: 'specifier' }, { id: 'proof', agent: 'inspector', verdict: true }]);
        later.say({ kind: 'verdict', item: `N${i}`, verdict: 'REWORK', fixes: [{ agent: 'specifier', mode: 'false-green' }] });
        later.say({ kind: 'origin', item: `N${i}`, criterion: 'C1', step: 'red', agent: 'specifier', method: 'measured', cause: 'not-done', charged: true });
        later.say({ kind: 'item.close', item: `N${i}` });
    }
    assert.equal(probation(p, before, { patternsOf: patterns }).revert, false);
    const pr = probation(p, [...before, ...later.events], { patternsOf: (ev) => patterns(ev, { limits: { minIncidents: 1, window: 30 } }) });
    assert.deepEqual([pr.revert, pr.items], [true, ['N0', 'N1']]);
    const r = revertProposal(p, pr.items, [p]);
    assert.deepEqual([r.kind, r.of], ['revert', 'EVO-1']);
    assert.equal(revertProposal(p, pr.items, [p, r]), null, 'never twice');
});

test('word budget: a new rule only by retiring one; a longer wording likewise', () => {
    assert.equal(budgetCheck({ kind: 'create' }).ok, false);
    assert.equal(budgetCheck({ kind: 'create', retire: ['a:b'] }).ok, true);
    assert.equal(budgetCheck({ kind: 'reword', current: 'one two three', candidate: 'one two three four' }).ok, false);
    assert.equal(budgetCheck({ kind: 'reword', current: 'one two three', candidate: 'one two' }).ok, true);
    assert.equal(budgetCheck({ kind: 'load' }).ok, true);
});

test('cli: evolve replay runs the candidate twice from the snapshot and judges the criterion', () => {
    const root = tmp();
    const check = `${JSON.stringify(process.execPath)} -e "process.exit(require('fs').existsSync('fixed.txt') ? 0 : 1)"`;
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { made: check } } }));
    write(root, 'facet.items.json', '{}');
    write(root, 'src.txt', 'before\n');
    const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: root, encoding: 'utf-8' });
    git('init', '-q');
    git('add', '-A');
    git('commit', '-qm', 'base');
    git('update-ref', 'refs/facet/snap/F1/build', 'HEAD');
    const agent = (body) => `${JSON.stringify(process.execPath)} -e "${body}"`;
    write(root, '.facet/incidents/F1-C1-build/incident.json', JSON.stringify({ id: 'F1-C1-build', item: 'F1', step: 'build', agent: 'implementer', criterion: 'C1', check: 'made', command: 'exit 0', cause: 'regression', method: 'measured', excerpt: 'fixed.txt exists', snapshot: 'x' }));
    write(root, 'cand.md', '## rule\nDo: write fixed.txt.\n');
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8' });

    assert.match(f('evolve', 'incidents').stdout, /F1-C1-build {2}implementer at F1\/build/);
    const good = f('evolve', 'replay', 'F1-C1-build', '--loadout', 'cand.md', '--agent-cmd', agent("require('fs').writeFileSync('fixed.txt','y')"));
    assert.equal(good.status, 0, good.stderr);
    assert.match(good.stdout, /^fixed — 1 incident\(s\) fixed in every run/m);
    const bad = f('evolve', 'replay', 'F1-C1-build', '--loadout', 'cand.md', '--agent-cmd', agent('0'));
    assert.match(bad.stdout, /not fixed — 0 of 1 incident\(s\) fixed — F1-C1-build: 0 of 2 runs/);
    const journal = fs.readdirSync(path.join(root, '.facet', 'journal')).flatMap((x) => fs.readFileSync(path.join(root, '.facet', 'journal', x), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
    assert.equal(replaysOf(journal).length, 1, 'one incident, one loadout');
    assert.equal(replaysOf(journal)[0].runs.length, 4);
    assert.equal(fs.existsSync(path.join(root, 'fixed.txt')), false, 'the replay never touches the working tree');
    assert.equal(git('worktree', 'list').stdout.trim().split('\n').length, 1, 'replay worktrees are removed');
    // the command stored in the incident is never run: the check is resolved by name from facet.json
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    assert.match(f('evolve', 'replay', 'F1-C1-build', '--loadout', 'cand.md', '--agent-cmd', agent('0')).stderr, /not a configured check/);

    // a control that the candidate breaks rejects the proposal, even though the incident is fixed
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { made: check, kept: `${JSON.stringify(process.execPath)} -e "process.exit(require('fs').existsSync('src.txt') ? 0 : 1)"` } } }));
    write(root, '.facet/incidents/control-F1-C2-build/incident.json', JSON.stringify({ id: 'control-F1-C2-build', control: true, item: 'F1', step: 'build', agent: 'implementer', criterion: 'C2', check: 'kept', method: 'control', snapshot: 'x' }));
    write(root, 'trials/proposals/EVO-001.json', JSON.stringify({ id: 'EVO-001', key: 'k', status: 'proposed', kind: 'reword', mode: 'regression', agent: 'implementer', facet: null, items: ['F1'] }));
    const greedy = f('evolve', 'replay', 'F1-C1-build', '--controls', 'control-F1-C2-build', '--proposal', 'EVO-001', '--loadout', 'cand.md', '--agent-cmd', agent("const fs=require('fs');fs.writeFileSync('fixed.txt','y');fs.rmSync('src.txt')"));
    assert.equal(greedy.status, 0, greedy.stderr);
    assert.match(greedy.stdout, /breaks 1 of 1 control\(s\)/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'trials/proposals/EVO-001.json'), 'utf-8')).status, 'rejected');
    const careful = f('evolve', 'replay', 'F1-C1-build', '--controls', 'control-F1-C2-build', '--loadout', 'cand.md', '--agent-cmd', agent("require('fs').writeFileSync('fixed.txt','y')"));
    assert.match(careful.stdout, /1 incident\(s\) fixed in every run, 1 control\(s\) kept/);
});
