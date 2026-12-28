// A person's passing run of a long check on this exact state is reused, not run again — and recorded as reused, never as
// an independent run (0.9.x, п. 2в).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function project(check = { run: 'node full.js', long: true }) {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { accept: check } } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'full.js', "require('fs').appendFileSync('.work/ran.txt', 'x'); console.log('28 passed')");
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    const ran = () => (fs.existsSync(path.join(root, '.work/ran.txt')) ? fs.readFileSync(path.join(root, '.work/ran.txt'), 'utf-8').length : 0);
    const imported = (exit = 0) => {
        write(root, '.work/full.log', '28 passed\n');
        return f('evidence', 'import', 'accept', '--log', '.work/full.log', '--exit', String(exit), '--by', 'ann', '--state', f('state').stdout.trim());
    };
    const evs = () => readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'evidence' && e.name === 'accept');
    return { root, f, ran, imported, evs };
}

test('a fresh passing person\'s run of a long check is reused: not run, recorded as reused with its source, isolation kept', () => {
    const { f, ran, imported, evs } = project();
    assert.equal(imported().status, 0);
    const r = f('check', 'accept', '--item', 'A');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /↺ accept: not run again — ann's run .* is reused; recorded as reused, not as an independent run \(facet check accept --rerun runs it\)/);
    assert.equal(ran(), 0, 'nothing ran');
    const [src, re] = evs().slice(-2);
    assert.deepEqual([re.ok, re.reused.from, re.reused.by, re.isolation, re.imported], [true, src.at, 'ann', 'declared:ann', undefined]);
    // and again: a reuse of a reuse still points at the person's run
    f('check', 'accept', '--item', 'A');
    assert.equal(evs().at(-1).reused.from, src.at);
    assert.equal(ran(), 0);
    // --rerun runs it independently
    assert.equal(f('check', 'accept', '--item', 'A', '--rerun').status, 0);
    assert.equal(ran(), 1);
    assert.equal(evs().at(-1).reused, undefined);
});

test('nothing is reused for another state, a failed run, another command, or a check not marked long', () => {
    const changed = project();
    changed.imported();
    write(changed.root, 'src/a.mjs', 'export const a = 2;\n');
    changed.f('check', 'accept', '--item', 'A');
    assert.equal(changed.ran(), 1, 'the state moved');

    const failed = project();
    failed.imported(1);
    failed.f('check', 'accept', '--item', 'A');
    assert.equal(failed.ran(), 1, 'a failed run is no result to reuse');

    const other = project();
    other.imported();
    write(other.root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { accept: { run: 'node full.js --all', long: true } } } }));
    other.f('check', 'accept', '--item', 'A');
    assert.equal(other.ran(), 1, 'another command, or the declaration changed the state');

    const short = project({ run: 'node full.js' });
    short.imported();
    short.f('check', 'accept', '--item', 'A');
    assert.equal(short.ran(), 1, 'a check not marked long is always run');
});
