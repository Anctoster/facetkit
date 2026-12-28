// A check's own outputs (a baseline), rewritten by green after it passed, keep it fresh (0.9.x, п. 2б) — only that
// check, only green's rewrite, only while the file holds exactly what green wrote.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function project() {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { accept: { run: 'node -e 0', outputs: ['e2e/baseline.json'] }, reader: 'node -e 0' } } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    write(root, 'e2e/baseline.json', '{"shots":1}\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    assert.equal(f('check', 'accept', 'reader', '--item', 'A').status, 0);
    const stale = () => f('check', '--stale', '--item', 'A').stdout;
    const green = (change) => {
        f('flow', 'start', 'green', '--force', '--by', 'ann', '--reason', 'test');
        change();
        return f('flow', 'end', 'green', '--status', 'DONE', '--force', '--by', 'ann', '--reason', 'test');
    };
    return { root, f, stale, green, journal: () => readJournal(path.join(root, '.facet', 'journal')) };
}

test('green rewriting the baseline of a passing check keeps that check fresh; a check that reads the file goes stale', () => {
    const { root, stale, green, journal } = project();
    assert.match(stale(), /every check still stands/);
    const end = green(() => write(root, 'e2e/baseline.json', '{"shots":2}\n'));
    assert.match(end.stdout, /green rewrote the outputs of accept \(e2e\/baseline\.json\): recorded/);
    const ev = journal().filter((e) => e.kind === 'evidence' && e.name === 'accept').at(-1);
    assert.ok(ev.outputs['e2e/baseline.json'], 'the evidence keeps the hash of its outputs');
    const p = journal().filter((e) => e.kind === 'step.end' && e.step === 'green').at(-1).produced;
    assert.deepEqual(p.map((x) => [x.check, x.file, x.evidence]), [['accept', 'e2e/baseline.json', ev.at]]);
    // accept stands; reader covers the same file and did not write it
    assert.match(stale(), /running only what changed sources touch: reader$/m);
});

test('a later change of the output by hand, or a change outside green, makes the check stale', () => {
    const byHand = project();
    byHand.green(() => write(byHand.root, 'e2e/baseline.json', '{"shots":2}\n'));
    write(byHand.root, 'e2e/baseline.json', '{"shots":3}\n');
    assert.match(byHand.stale(), /running only what changed sources touch: accept, reader/);

    const outside = project();
    // changed before green ran (as in build): green records nothing for it
    write(outside.root, 'e2e/baseline.json', '{"shots":9}\n');
    const end = outside.green(() => {});
    assert.doesNotMatch(end.stdout, /green rewrote the outputs/);
    assert.match(outside.stale(), /running only what changed sources touch: accept, reader/);

    const other = project();
    // green changing a source file is no output: stale as before
    other.green(() => write(other.root, 'src/a.mjs', 'export const a = 2;\n'));
    assert.match(other.stale(), /running only what changed sources touch: accept, reader/);
});
