// A person is asked something they can answer (field report, December, point 6): NEEDS-USER needs a question; a question
// left in the handoff by an earlier run does not beat the one given now; a wrong question is said again without a new run.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function project() {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    write(root, 'facet.items.json', '{}');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    const ends = () => readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'step.end');
    return { root, f, ends };
}

test('NEEDS-USER without a question is refused, and the step keeps running; with one it ends', () => {
    const { f, ends } = project();
    f('flow', 'start', 'open');
    const bare = f('flow', 'end', 'open', '--status', 'NEEDS-USER');
    assert.notEqual(bare.status, 0);
    assert.match(bare.stderr, /NEEDS-USER needs the question for the person: "## Question" in \.work[\\/]A[\\/]order\.md written in this run, or --question/);
    assert.equal(ends().length, 0);
    assert.equal(f('flow', 'end', 'open', '--status', 'NEEDS-USER', '--question', 'which phone?').status, 0);
    assert.match(f('flow', 'next').stdout, /ASK THE USER \(A \/ open\): which phone\?/);
});

test('a question left in the handoff by an earlier run does not beat the --question given now', () => {
    const { root, f, ends } = project();
    f('flow', 'start', 'open');
    write(root, '.work/A/order.md', '# A\n## Question\nthe old question\n');
    f('flow', 'end', 'open', '--status', 'NEEDS-USER');
    assert.equal(ends().at(-1).question, 'the old question', 'the handoff written in the run is the agent\'s own words');
    f('flow', 'answer', 'open', '--text', 'answered');
    // the handoff is older than the next run
    const past = new Date(Date.now() - 3600000);
    fs.utimesSync(path.join(root, '.work/A/order.md'), past, past);
    f('flow', 'start', 'open');
    const again = f('flow', 'end', 'open', '--status', 'NEEDS-USER');
    assert.match(again.stderr, /is from before this run of the step/, 'a stale question alone is no question');
    assert.equal(f('flow', 'end', 'open', '--status', 'NEEDS-USER', '--question', 'the new question').status, 0);
    assert.equal(ends().at(-1).question, 'the new question');
    assert.equal(ends().at(-1).retold, undefined);
});

test('flow ask says again what a waiting step asks, without a new run of the agent', () => {
    const { root, f } = project();
    f('flow', 'start', 'open');
    assert.match(f('flow', 'ask', 'open', '--question', 'too early').stderr, /is not waiting for an answer/);
    f('flow', 'end', 'open', '--status', 'NEEDS-USER', '--question', 'see the handoff');
    assert.equal(f('flow', 'ask', 'open', '--question', 'Which screen width breaks the label: 360 or 390?', '--by', 'ann').status, 0);
    assert.match(f('flow', 'next').stdout, /ASK THE USER \(A \/ open\): Which screen width breaks the label: 360 or 390\?/);
    const q = readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'question').at(-1);
    assert.deepEqual([q.text, q.was, q.by], ['Which screen width breaks the label: 360 or 390?', 'see the handoff', 'ann']);
});
