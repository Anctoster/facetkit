// A test suite slower than the limit is out of time, not red — and ci-verify gives it the time of the whole run.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { mutantLimit, probe } from '../lib/mutaprobe.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const NODE = `"${process.execPath}"`;
function project(ms) {
    const root = tmp();
    write(root, 'a.mjs', 'export const on = true;\n');
    write(root, 'slow.mjs', `setTimeout(() => process.exit(0), ${ms});\n`);
    write(root, 'red.mjs', 'process.exit(1);\n');
    gitInit(root);
    return root;
}

test('tests cut off by the limit are said to be out of time; failing ones are red', () => {
    const r = probe({ cwd: project(8000), files: ['a.mjs'], test: `${NODE} slow.mjs`, timeoutSec: 1 });
    assert.equal(r.baseline, 'timeout');
    assert.match(r.message, /did not finish within 1 s[\s\S]*--timeout/);
    assert.equal(probe({ cwd: project(0), files: ['a.mjs'], test: `${NODE} red.mjs` }).baseline, 'red');
});

test('with time enough the same tests are green and the mutants run', () => {
    const r = probe({ cwd: project(300), files: ['a.mjs'], test: `${NODE} slow.mjs`, timeoutSec: 600 });
    assert.deepEqual([r.baseline, r.planned, r.survived.length], ['green', 1, 1]);
});

test('ci-verify gives the tests the minutes of its run, not the 120 s of one mutant', () => {
    const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'ci-verify.mjs'), 'utf-8');
    assert.match(src, /probe\(\{[^}]*timeoutSec: maxMinutes \* 60/);
});

test('a mutant gets three times the unbroken run, at least 120 s, never more than the limit', () => {
    assert.deepEqual([[1000, 600], [100000, 600], [300000, 600], [1000, 30]].map(([ms, max]) => mutantLimit(ms, max)), [120, 300, 600, 30]);
});
