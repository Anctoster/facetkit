// `facet red "<command>"` by itself: no item, no settings, and nothing left in the project.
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
const NODE = `"${process.execPath}"`;
function project(settings) {
    const root = tmp();
    write(root, 'red.mjs', "console.log('AssertionError: expected 90, got 100'); process.exit(1);\n");
    write(root, 'green.mjs', 'process.exit(0);\n');
    write(root, 'slow.mjs', 'setTimeout(() => {}, 60000);\n');
    if (settings) write(root, 'facet.json', JSON.stringify(settings));
    gitInit(root);
    return root;
}
const listing = (root) => fs.readdirSync(root, { recursive: true }).filter((f) => !String(f).startsWith('.git')).sort();

test('a command that fails is red, one that passes is not; the reason is shown and nothing is written', () => {
    const root = project();
    const before = listing(root);
    const red = facet(root, 'red', `${NODE} red.mjs`);
    assert.equal(red.status, 0, red.stderr);
    assert.match(red.stdout, /expected 90, got 100[\s\S]*red: FAILS \(exit 1\)[\s\S]*Nothing was recorded/);
    const green = facet(root, 'red', `${NODE} green.mjs`);
    assert.equal(green.status, 1);
    assert.match(green.stderr, /NOT SHOWN — it passes/);
    assert.deepEqual(listing(root), before);
});

test('out of time, a command that cannot run and an unquoted command are no red', () => {
    const root = project();
    const slow = facet(root, 'red', `${NODE} slow.mjs`, '--timeout', '1');
    assert.equal(slow.status, 2);
    assert.match(slow.stderr, /out of time after 1 s/);
    if (process.platform !== 'win32') assert.equal(facet(root, 'red', 'no-such-command-here --x').status, 2);
    const bare = facet(root, 'red', 'npm', 'test');
    assert.equal(bare.status, 2);
    assert.match(bare.stderr, /in quotes: facet red "npm test"/);
});

test('a registered check runs by its name without an item; in an open item it is still the receipt, and a command still records nothing', () => {
    const root = project({ journal: '.facet/journal', govern: { checks: { unit: `${NODE} red.mjs` } } });
    const before = listing(root);
    const r = facet(root, 'red', 'unit');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /red: FAILS/);
    assert.deepEqual(listing(root), before);
    assert.equal(facet(root, 'flow', 'open', 'A', '--route', '', '--force').status, 0);
    const journal = () => fs.readdirSync(path.join(root, '.facet/journal')).map((f) => fs.readFileSync(path.join(root, '.facet/journal', f), 'utf-8')).join('');
    const opened = journal();
    assert.equal(facet(root, 'red', `${NODE} red.mjs`).status, 0);
    assert.equal(journal(), opened, 'a command by itself is no evidence of the item');
    assert.match(facet(root, 'red', 'unit').stdout, /red receipt: unit fails before the fix/);
    assert.notEqual(journal(), opened);
});

test('FACET_ITEM=none: in a project with an open item the tools work by themselves and leave nothing; a command that needs an item says so', () => {
    const root = project({ journal: '.facet/journal', govern: { checks: { unit: `${NODE} red.mjs` } } });
    write(root, 'a.mjs', 'export const on = true;\n');
    assert.equal(facet(root, 'flow', 'open', 'A', '--route', '', '--force').status, 0);
    const before = listing(root);
    const sizes = () => listing(root).map((f) => fs.statSync(path.join(root, f))).filter((s) => s.isFile()).map((s) => s.size);
    const was = sizes();
    const none = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...env, FACET_ITEM: 'none' } });
    assert.match(none('red', 'unit').stdout, /red: FAILS/);
    assert.match(none('red', `${NODE} red.mjs`).stdout, /red: FAILS/);
    assert.match(none('mutate', '--files', 'a.mjs', '--test', `${NODE} green.mjs`).stdout, /survived 1/);
    assert.deepEqual(listing(root), before);
    assert.deepEqual(sizes(), was);
    const r = none('check', 'unit');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /FACET_ITEM=none says no item is meant/);
});
