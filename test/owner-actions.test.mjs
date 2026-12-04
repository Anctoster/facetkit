// Field report items 26, 28, 43: what only the person can do is said at the open and asked when due, all at
// once; the question is the agent's own words; a helper's question is not lost when it cannot finish either.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { itemState, next } from '../lib/flow.mjs';
import { readJournal } from '../lib/journal.mjs';
import { story, tmp, write, gitInit } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('a helper that cannot finish hands its question up; the helped step waits for the person, it is not restarted', () => {
    const s = story();
    s.open('A', [{ id: 'red', agent: 'red-first-specifier', phase: 'red' }, { id: 'build', agent: 'slice-builder', phase: 'build' }]);
    s.say({ kind: 'step.start', item: 'A', step: 'red', agent: 'red-first-specifier' });
    s.say({ kind: 'step.end', item: 'A', step: 'red', agent: 'red-first-specifier', status: 'DONE' });
    s.say({ kind: 'step.start', item: 'A', step: 'build', agent: 'slice-builder' });
    s.say({ kind: 'step.end', item: 'A', step: 'build', agent: 'slice-builder', status: 'BLOCKED', for: 'red-first-specifier' });
    assert.equal(next(itemState(s.events, 'A')).assist, 'build');
    s.say({ kind: 'step.start', item: 'A', step: 'red', agent: 'red-first-specifier', assist: 'build' });
    s.say({ kind: 'step.end', item: 'A', step: 'red', agent: 'red-first-specifier', status: 'NEEDS-USER', question: 'may the build edit acceptance/lib?' });
    const n = next(itemState(s.events, 'A'));
    assert.deepEqual([n.action, n.step, n.question], ['ask', 'build', 'may the build edit acceptance/lib?']);
});

test('cli: the person\'s actions are listed at the open, asked when due, all at once, and recorded by name', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', owner: [{ id: 'baseline', before: 'green', do: 'npm run accept -- --write-baseline', why: 'only the owner writes the baseline' }, { id: 'caps', before: 'build', do: 'raise caps if the full run needs it' }, { id: 'nowhere', before: 'design', do: 'not on this route' }] }));
    write(root, 'facet.items.json', '{}');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    const open = f('flow', 'open', 'A', '--route', '', '--force');
    assert.match(open.stdout, /what this item will need from you, asked when due:\n {2}· before green: npm run accept -- --write-baseline\n {2}· before build: raise caps[\s\S]*commit: commit with the message/);
    assert.doesNotMatch(open.stdout, /not on this route/);
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--force');
    }
    const due = f('flow', 'next');
    assert.match(due.stdout, /ASK THE USER — yours to do before build \(A\), all at once:\n {2}caps: raise caps/);
    assert.match(f('flow', 'did', 'caps', '--by', 'slice-builder').stderr, /names the person/);
    assert.match(f('flow', 'did', 'caps', '--by', 'ann').stdout, /CALL slice-builder/);
});

test('cli: a NEEDS-USER question comes from the handoff word for word; the retelling is kept beside it', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    write(root, 'facet.items.json', '{}');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    f('flow', 'start', 'open');
    write(root, '.work/A/order.md', '# A\n## Question\nOn which device and at which text size was "Do porównania" cut off? At 360×780 with default text it is not.\n');
    f('flow', 'end', 'open', '--status', 'NEEDS-USER', '--question', 'which phone?');
    const ask = f('flow', 'next').stdout;
    assert.match(ask, /ASK THE USER \(A \/ open\): On which device and at which text size was "Do porównania" cut off\? At 360×780/);
    const end = readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'step.end').at(-1);
    assert.equal(end.retold, 'which phone?');
});
