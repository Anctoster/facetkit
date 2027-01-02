// Tests that pass and notice too little: the report of ci-verify does not look green.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { probeCheck } from '../lib/ci-verify.mjs';
import { renderPrReport } from '../lib/explain-pr.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GITHUB_') && k !== 'FACET_ITEM'));
function verify(body, more = {}, extra = []) {
    const root = tmp();
    write(root, 'src/price.mjs', 'export const total = (a, b) => a + b;\n');
    write(root, 't.mjs', `import { total } from './src/price.mjs';\n${body}\n`);
    gitInit(root);
    write(root, 'src/price.mjs', 'export const total = (a, b) => a * b;\n');
    return spawnSync(process.execPath, [CLI, 'ci-verify', '--base', 'HEAD', '--test-cmd', `"${process.execPath}" t.mjs`, '--out', path.join(tmp(), 'r.json'), ...extra], { cwd: root, encoding: 'utf-8', env: { ...env, ...more } });
}
const WEAK = 'total(2, 3);';
const STRONG = 'process.exit(total(2, 3) === 6 ? 0 : 1);';

test('tests that notice nothing pass at L2, and the heading says what they are worth', () => {
    const r = verify(WEAK);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /### ⚠️ FacetKit — the tests pass but notice too little · level \*\*L2\*\*/);
    assert.match(r.stdout, /0 % of mutants noticed \(0\/1\)/);
    assert.doesNotMatch(r.stdout, /### ✅|::warning/);
    assert.match(verify(STRONG).stdout, /### ✅ FacetKit — level \*\*L3\*\*/);
});

test('a run on GitHub stays green at L2, so it carries a warning; strong tests and a failed run carry none', () => {
    const on = { GITHUB_ACTIONS: 'true' };
    assert.match(verify(WEAK, on).stdout, /\n::warning title=FacetKit::The tests pass but notice too little/);
    assert.doesNotMatch(verify(STRONG, on).stdout, /::warning/);
    const failed = verify(WEAK, on, ['--min-level', 'L3']);
    assert.equal(failed.status, 1);
    assert.match(failed.stdout, /### ❌ FacetKit — level \*\*L2\*\* \(required: L3\)/);
    assert.doesNotMatch(failed.stdout, /::warning/);
});

test('the share is of the mutants that ran; when none ran nothing is said about the tests', () => {
    const r = (o) => probeCheck({ planned: 10, killed: 0, survived: [], equivalent: [], ...o });
    const lost = (n) => Array.from({ length: n }, (_, i) => ({ file: 'a.js', line: i + 1 }));
    assert.deepEqual(r({ killed: 4, survived: lost(1), equivalent: [1] }), { enough: true, check: { status: 'PASS', details: '80 % of mutants noticed (4/5) · 4 not run · survived: a.js:1' } });
    assert.deepEqual(r({ killed: 7, survived: lost(3) }).check, { status: 'WARN', details: '70 % of mutants noticed (7/10) · survived: a.js:1, a.js:2, a.js:3' });
    assert.equal(r({ planned: 200, killed: 159, survived: lost(41) }).enough, false, '79.5 % is not 80 %');
    for (const [o, why] of [[{}, /none of 10 mutants ran/], [{ planned: 0 }, /no line of the change/]]) {
        assert.equal(r(o).enough, false);
        assert.equal(r(o).check.status, 'SKIPPED');
        assert.match(r(o).check.details, why);
    }
    const md = (mutate) => renderPrReport({ itemId: 'A', level: 'L2', minLevel: 'L2', passed: true, mode: 'stateless', checks: { mutate } });
    assert.match(md({ status: 'SKIPPED', details: 'none of 3 mutants ran' }), /### ✅ .*L2/);
    assert.match(md({ status: 'WARN', details: '' }), /### ⚠️/);
    // a level from the journal is judged by the journal's own rules
    assert.match(renderPrReport({ itemId: 'A', level: 'L2', minLevel: 'L2', passed: true, mode: 'journal', checks: { mutate: { status: 'WARN' } } }), /### ✅/);
});
