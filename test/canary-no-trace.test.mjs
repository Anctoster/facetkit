// `facet canary run` outside an item leaves nothing in the project; --record and an open item keep the result.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const env = { ...process.env };
delete env.FACET_ITEM;
const facet = (root, ...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env });
const run = (root, ...a) => facet(root, 'canary', 'run', '--files', 'a.mjs', '--test', `"${process.execPath}" t.mjs`, ...a);
const status = (root) => spawnSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf-8' }).stdout;
function project() {
    const root = tmp();
    write(root, 'a.mjs', 'export const on = true;\n');
    write(root, 't.mjs', "import './a.mjs';\n"); // notices nothing
    gitInit(root);
    return root;
}
const canaries = (root) => {
    const dir = path.join(root, '.work');
    return fs.existsSync(dir) ? fs.readFileSync(path.join(dir, 'journal.jsonl'), 'utf-8').split('\n').filter((l) => l.includes('"canary"')).length : 0;
};

test('outside an item canary run says what was missed and leaves nothing', () => {
    const root = project();
    const r = run(root);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout, /caught 0, missed 1[\s\S]*MISSED a\.mjs:1[\s\S]*nothing recorded/);
    assert.equal(status(root), '');
});

test('the exit code says whether a planted defect was missed', () => {
    const root = project();
    write(root, 't.mjs', "import { on } from './a.mjs'; process.exit(on ? 0 : 1);\n");
    const r = run(root);
    assert.match(r.stdout, /caught 1, missed 0/);
    assert.equal(r.status, 0);
    assert.equal(run(root, '--record').status, 0);
    write(root, 't.mjs', "import './a.mjs';\n");
    assert.equal(run(root, '--record').status, 1);
});

test('--record keeps the result; so does an open item', () => {
    const root = project();
    assert.doesNotMatch(run(root, '--record').stdout, /nothing recorded/);
    assert.equal(canaries(root), 1);
    assert.equal(facet(root, 'flow', 'open', 'A', '--route', '', '--force').status, 0);
    run(root);
    assert.equal(canaries(root), 2);
});
