// Plan 3.8, A3: the inspector measures before it reads the producers' handoffs; at high risk it judges on another model.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function project(govern = {}, items = {}) {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { unit: 'node -e "process.exit(0)"' }, ...govern } }));
    write(root, 'facet.items.json', JSON.stringify({ items }));
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'a.txt', 'a\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    return { root, f };
}
/** Open an item whose only steps are the build and the inspector's proof, and run the build. */
const by = ['--force', '--by', 'ann', '--reason', 'test'];
const toProof = (f) => {
    f('flow', 'open', 'A');
    return f('flow', 'start', 'proof', ...by);
};

test('cli: measured needs something measured in this run; a verdict without it is marked, or refused when the policy says on', () => {
    const { root, f } = project();
    toProof(f);
    assert.match(f('flow', 'measured').stderr, /nothing was measured in this run of proof/);
    f('check', 'unit', '--item', 'A');
    assert.match(f('flow', 'measured').stdout, /A\/proof: measured \(unit\)/);
    f('flow', 'end', 'proof', '--status', 'DONE', ...by);
    const v = f('flow', 'verdict', 'PASS', ...by);
    assert.doesNotMatch(v.stdout, /unmeasured/);
    const ev = readJournal(path.join(root, '.facet', 'journal'));
    assert.equal(ev.find((e) => e.kind === 'verdict').unmeasured, undefined);

    const strict = project({ measureFirst: 'on' });
    toProof(strict.f);
    strict.f('flow', 'end', 'proof', '--status', 'DONE', ...by);
    assert.match(strict.f('flow', 'verdict', 'PASS', '--by', 'ann').stderr, /recorded no measurement before its verdict/);

    const lax = project();
    toProof(lax.f);
    lax.f('flow', 'end', 'proof', '--status', 'DONE', ...by);
    assert.match(lax.f('flow', 'verdict', 'PASS', ...by).stdout, /recorded as unmeasured/);
    assert.equal(readJournal(path.join(lax.root, '.facet', 'journal')).find((e) => e.kind === 'verdict').unmeasured, true);
});

test('cli: at high risk the inspector does not run on the model the work was done on', () => {
    const started = (routing) => {
        const { root, f } = project();
        if (routing) write(root, 'routing.json', JSON.stringify(routing));
        f('flow', 'open', 'A');
        f('flow', 'start', 'build', ...by);
        f('flow', 'end', 'build', '--status', 'DONE', ...by);
        return f('flow', 'start', 'proof', ...by).stdout;
    };
    assert.match(started(null), /A \/ proof started \(proof-inspector, sonnet\)/);
    assert.match(started({ items: { A: { risk: 'high' } } }), /A \/ proof started \(proof-inspector, opus\)/);
});
