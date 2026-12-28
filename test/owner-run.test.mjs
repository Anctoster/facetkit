// What the person is asked to do comes as commands they can paste (field report, December, point 3): this item's id,
// their name, and a check run through `facet owner run` — the output shown and kept, the exit code recorded.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function project(full = "console.log('42 passed'); process.exit(0)") {
    const root = tmp();
    write(root, 'full.js', `require('fs').writeFileSync('ran.txt', 'x'); ${full}`);
    write(root, 'facet.json', JSON.stringify({
        journal: '.facet/journal',
        govern: { checks: { full: 'node full.js' } },
        owner: [
            { id: 'full-run', before: 'build', do: 'the full acceptance run for <item>', check: 'full' },
            { id: 'caps', before: 'build', do: 'raise caps of <ITEM> if needed' },
        ],
    }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\nran.txt\n');
    gitInit(root);
    spawnSync('git', ['config', 'user.name', 'ann'], { cwd: root });
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--force');
    }
    const journal = () => readJournal(path.join(root, '.facet', 'journal'));
    return { root, f, journal };
}

test('the person is asked in commands to paste: this item, their name, a check through facet owner run', () => {
    const { f } = project();
    const ask = f('flow', 'next').stdout;
    assert.match(ask, /full-run: the full acceptance run for A\n {4}run: facet owner run full-run --item A --by ann\n/);
    assert.match(ask, /caps: raise caps of A if needed\n {4}when done: facet flow did caps --item A --by ann/);
    assert.doesNotMatch(ask, /<id>|<name>|<item>|<ITEM>/);
});

test('owner run: the check runs in the person\'s terminal; output kept, exit recorded as theirs, the action done', () => {
    const { root, f, journal } = project();
    const r = f('owner', 'run', 'full-run', '--item', 'A', '--by', 'ann');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /42 passed/, 'the output is shown');
    const ev = journal().filter((e) => e.kind === 'evidence' && e.name === 'full').at(-1);
    assert.deepEqual([ev.ok, ev.imported.by, ev.isolation, ev.receipt.exit], [true, 'ann', 'declared:ann', 0]);
    assert.match(fs.readFileSync(path.join(root, ev.imported.log), 'utf-8'), /42 passed/, 'and kept');
    const done = journal().find((e) => e.kind === 'owner.done' && e.action === 'full-run' && e.by === 'ann');
    assert.match(done.mark?.head ?? '', /^[0-9a-f]{40}$/, 'the action carries a mark, as flow did does');
    assert.doesNotMatch(f('flow', 'next').stdout, /full-run:/, 'no longer asked');
});

test('owner run: a failing run is recorded and the action stays open; nothing runs for an agent or on a dirty tree', () => {
    const failing = project("console.log('3 failed'); process.exit(3)");
    const r = failing.f('owner', 'run', 'full-run', '--item', 'A', '--by', 'ann');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /full exit 3 — recorded; full-run is not marked done/);
    assert.equal(failing.journal().filter((e) => e.kind === 'evidence' && e.name === 'full').at(-1).ok, false);
    assert.ok(!failing.journal().some((e) => e.kind === 'owner.done'));

    const { root, f } = project();
    assert.match(f('owner', 'run', 'full-run', '--item', 'A', '--by', 'slice-builder').stderr, /names the person who ran it/);
    // uncommitted work is fine — the run is tied to the content; a file changed while it runs makes it no record
    write(root, 'full.js', "require('fs').writeFileSync('src.txt', String(Date.now())); console.log('ran')");
    const moving = f('owner', 'run', 'full-run', '--item', 'A', '--by', 'ann');
    assert.equal(moving.status, 1);
    assert.match(moving.stderr, /the sources changed while full ran \(src\.txt\) — the log is not of one state, nothing is recorded/);
    assert.ok(!readJournal(path.join(root, '.facet', 'journal')).some((e) => e.kind === 'evidence' && e.name === 'full'));
    write(root, 'full.js', "console.log('on an uncommitted tree'); process.exit(0)");
    const dirty = f('owner', 'run', 'full-run', '--item', 'A', '--by', 'ann');
    assert.equal(dirty.status, 0, dirty.stderr);
    assert.match(dirty.stdout, /with uncommitted changes/);
    assert.match(f('owner', 'run', 'caps', '--item', 'A', '--by', 'ann').stderr, /caps names no check to run — do it yourself, then: facet flow did caps --item A --by NAME/);
});

test('owner run: a check that writes its own declared output as it passes is recorded, and stands; anything else moved is refused', () => {
    const writes = (extra = '', exit = 0) => `require('fs').writeFileSync('e2e/baseline.json', JSON.stringify({ at: process.hrtime.bigint().toString() })); ${extra} process.exit(${exit})`;
    const { root, f, journal } = project();
    write(root, 'e2e/baseline.json', '{}\n');
    write(root, 'src.txt', 'one');
    const conf = JSON.parse(fs.readFileSync(path.join(root, 'facet.json'), 'utf-8'));
    conf.govern.checks = { quick: 'node -e 0', full: { run: 'node full.js', long: true, outputs: ['e2e/baseline.json'] } };
    write(root, 'facet.json', JSON.stringify(conf));
    const run = () => f('owner', 'run', 'full-run', '--item', 'A', '--by', 'ann');
    const recorded = () => journal().filter((e) => e.kind === 'evidence' && e.name === 'full');

    write(root, 'full.js', writes('', 3));
    const failed = run();
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /exit 3, and it rewrote its own output \(e2e\/baseline\.json\) — a run that failed must leave its baseline as it was/);
    write(root, 'full.js', writes("require('fs').writeFileSync('src.txt', 'two');"));
    assert.match(run().stderr, /the sources changed while full ran \(src\.txt\)/, 'only the foreign file is named');
    assert.equal(recorded().length, 0);
    assert.ok(!journal().some((e) => e.kind === 'owner.done'));

    write(root, 'full.js', writes());
    const ok = run();
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /full wrote its own output \(e2e\/baseline\.json\): recorded with this run/);
    const ev = recorded().at(-1);
    assert.deepEqual(ev.imported.wrote, ['e2e/baseline.json']);
    assert.notEqual(ev.imported.before, ev.imported.state);
    assert.ok(!f('check', '--stale', '--item', 'A').stdout.match(/touch: .*full/), 'the run stands on the state it left');
    assert.match(f('check', 'full', '--item', 'A').stdout, /↺ full: not run again/);

    // the tool's own run of it, after another check already read the state
    assert.equal(f('check', 'quick', 'full', '--item', 'A', '--rerun').status, 0);
    assert.doesNotMatch(f('check', '--stale', '--item', 'A').stdout, /touch: .*full/);
    write(root, 'e2e/baseline.json', '{"by":"hand"}\n');
    assert.match(f('check', '--stale', '--item', 'A').stdout, /touch: .*full/, 'a later change by hand counts');
});

test('the baseline a person\'s run wrote adds no step to the route; the same file changed by hand does', () => {
    const root = tmp();
    write(root, 'full.js', "require('fs').writeFileSync('e2e/baseline.json', '{\"n\":2}')");
    write(root, 'e2e/baseline.json', '{"n":1}');
    write(root, 'src/a.js', 'exports.a = 1;\n');
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { full: { run: 'node full.js', outputs: ['e2e/baseline.json'] } } }, owner: [{ id: 'full-run', before: 'open', do: 'x', check: 'full' }] }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    const added = () => readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'route.adapt');
    f('flow', 'open', 'A', '--route', '', '--force');
    write(root, 'src/a.js', 'exports.a = 2;\n');
    f('flow', 'next');
    assert.equal(added().length, 0, 'the change of one source file asks for nothing');
    assert.equal(f('owner', 'run', 'full-run', '--item', 'A', '--by', 'ann').status, 0);
    f('flow', 'next');
    assert.equal(added().length, 0, 'nor does the run\'s own result');
    write(root, 'e2e/baseline.json', '{"n":3}');
    f('flow', 'next');
    assert.ok(added().length > 0, 'by hand it is a changed configuration');
});
