// The total of a mutation probe is printed by the kit: over several parts, each with its own tests, and with what did not count.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { renderTotal, totalOf } from '../lib/mutaprobe.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const env = { ...process.env };
delete env.FACET_ITEM;
const mutate = (root, ...a) => spawnSync(process.execPath, [CLI, 'mutate', ...a], { cwd: root, encoding: 'utf-8', env });
const NODE = `"${process.execPath}"`;
function project() {
    const root = tmp();
    write(root, 'a.mjs', 'export const a = true;\n');
    write(root, 'b.mjs', 'export const b = true;\n');
    write(root, 'ta.mjs', "import { a } from './a.mjs'; process.exit(a ? 0 : 1);\n");
    write(root, 'tb.mjs', "import './b.mjs';\n"); // notices nothing
    write(root, 'red.mjs', 'process.exit(1);\n');
    gitInit(root);
    return root;
}
const A = ['--files', 'a.mjs', '--test', `${NODE} ta.mjs`];
const B = ['--files', 'b.mjs', '--test', `${NODE} tb.mjs`];

test('two parts with their own tests give one total, one exit code, and nothing in the project', () => {
    const root = project();
    const r = mutate(root, ...A, ...B);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout, /SURVIVED b\.mjs:1[\s\S]*\nTOTAL: 1 of 2 noticed \(50 %\)\n$/);
    assert.equal(mutate(root, ...A, ...B, '--allow', '1').status, 0);
    assert.match(mutate(root, ...A).stdout, /TOTAL: 1 of 1 noticed \(100 %\)/);
    assert.equal(spawnSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf-8' }).stdout, '');
});

test('no total over a part whose tests are not green, a file counted twice, or parts without their tests', () => {
    const root = project();
    const red = mutate(root, ...A, '--files', 'b.mjs', '--test', `${NODE} red.mjs`);
    assert.equal(red.status, 2);
    assert.match(red.stderr, /no total is given/);
    assert.doesNotMatch(red.stdout, /TOTAL/);
    assert.match(mutate(root, ...A, ...A).stderr, /a\.mjs is in two parts/);
    assert.match(mutate(root, ...A, ...B, '--files', 'red.mjs').stderr, /3 --files and 2 --test/);
    // one test command for several --files stays one part
    assert.match(mutate(root, ...A, '--files', 'b.mjs').stdout, /TOTAL: 1 of 2 noticed/);
});

test('--out keeps its form for one part and holds the total and the parts for several', () => {
    const root = project();
    const out = path.join(tmp(), 'r.json');
    mutate(root, ...A, '--out', out);
    assert.equal(JSON.parse(fs.readFileSync(out, 'utf-8')).baseline, 'green');
    mutate(root, ...A, ...B, '--out', out);
    const j = JSON.parse(fs.readFileSync(out, 'utf-8'));
    assert.deepEqual([j.killed, j.ran, j.parts.length], [1, 2, 2]);
});

test('what did not count is named beside the share, never in it', () => {
    const one = (o) => ({ total: 0, planned: 0, killed: 0, survived: [], equivalent: [], invalid: [], notRun: 0, ...o });
    const t = totalOf([one({ total: 40, planned: 30, killed: 25, survived: [1, 2, 3], equivalent: [1, 2] }), one({ total: 24, planned: 24, killed: 17, survived: [1, 2, 3], invalid: [1, 2], notRun: 2 })]);
    assert.equal(renderTotal(t), 'TOTAL: 42 of 48 noticed (87 %) · not counted: 2 declared equivalent, 2 did not load, 2 not executed, time limit · a sample: 54 of 64 possible (--max)');
    assert.match(renderTotal(totalOf([one({})])), /no mutant ran — this says nothing/);
});

test('each of several parts is headed by its files and its tests and gives its own counts; one part has no heading', () => {
    const root = project();
    const two = mutate(root, ...A, ...B).stdout;
    assert.match(two, /\na\.mjs — .*ta\.mjs\nmutants: 1 of 1 possible · detected 1 · survived 0 [\s\S]*\nb\.mjs — .*tb\.mjs\nmutants: 1 of 1 possible · detected 0 · survived 1 /);
    assert.match(mutate(root, ...A).stdout, /^mutants: 1 of 1 possible/);
});

test('without files or without a test command nothing is run', () => {
    const root = project();
    for (const a of [['--files', 'a.mjs'], ['--test', 'true']]) assert.match(mutate(root, ...a).stderr, /^mutate: facet mutate --files/);
});

test('in an open item the evidence is good only when no more survived than allowed', () => {
    const root = project();
    assert.equal(spawnSync(process.execPath, [CLI, 'flow', 'open', 'A', '--route', '', '--force'], { cwd: root, env }).status, 0);
    const last = () => fs.readFileSync(path.join(root, '.work', 'journal.jsonl'), 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.kind === 'evidence' && e.name === 'mutate').at(-1);
    const said = (...a) => (mutate(root, ...a), [last().ok, last().value, last().detail]);
    assert.deepEqual(said(...A), [true, 1, '1/1 killed']);
    assert.deepEqual(said(...A, ...B), [false, 0.5, '1/2 killed']);
    assert.deepEqual(said(...A, ...B, '--allow', '1'), [true, 0.5, '1/2 killed']);
});
