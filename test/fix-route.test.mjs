// Plan 3.4a: the route of a fix — a brief that is enough, a red receipt, the build, a verdict the tool reaches
// by re-running the checks; a change that turns out bigger than a fix gets back the steps it went without.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { escalateFix } from '../lib/adapt.mjs';
import { DEFAULT_FLOW, fixBriefProblems, fixSteps, itemState, next } from '../lib/flow.mjs';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const BRIEF = '# Price shows 1\n## Where\nphone, portrait\n## Steps\n1. open the page\n## Expected\nthe price is 2\n## Actual\nthe price is 1\n';

test('a fix runs red → build → a verdict by the tool → commit; no map, design, spec, probe or gate agents', () => {
    const steps = fixSteps(DEFAULT_FLOW);
    assert.deepEqual(steps.map((s) => s.id), ['red', 'build', 'proof', 'commit']);
    assert.deepEqual(steps.find((s) => s.id === 'proof'), { id: 'proof', agent: 'facet', phase: 'proof', verdict: true, auto: true });
    assert.deepEqual(fixSteps(DEFAULT_FLOW, { gates: ['security-auditor'] }).map((s) => s.id), ['red', 'build', 'gates', 'proof', 'commit'], 'a locked gate stays');
});

test('the brief of a fix says where, how, what was expected and what happened', () => {
    assert.deepEqual(fixBriefProblems(BRIEF), []);
    assert.deepEqual(fixBriefProblems('# x\n## Where\n<!-- device -->\n## Steps\n1. a\n'), ['section "## Where" is empty', 'no section "## Expected"', 'no section "## Actual"']);
});

test('a fix that turns out bigger, riskier or visual gets the probe and the inspector back; a small one does not', () => {
    const state = { item: 'A', mode: 'fix', steps: [{ id: 'red', status: 'done' }, { id: 'build', status: 'done', attempts: 1 }, { id: 'proof', agent: 'facet', verdict: true, auto: true, status: 'pending' }] };
    const limits = { maxLines: 60, maxFiles: 5, visual: ['src/**/*.css'] };
    assert.deepEqual(escalateFix({ state, flow: DEFAULT_FLOW, measured: { lines: 10, files: ['src/a.ts'], risk: 'low' }, limits }), []);
    const big = escalateFix({ state, flow: DEFAULT_FLOW, measured: { lines: 120, files: ['src/a.ts'], risk: 'low' }, limits });
    assert.deepEqual(big.map((a) => `${a.op}:${a.step}`), ['insert:probe', 'judge:proof']);
    assert.match(big[0].why, /120 changed lines/);
    const visual = escalateFix({ state, flow: DEFAULT_FLOW, measured: { lines: 4, files: ['src/ui/sheet.css'], risk: 'low' }, limits });
    assert.deepEqual(visual.map((a) => `${a.op}:${a.step}`), ['judge:proof'], 'a visual change is judged by the inspector, not by the tool');
    assert.deepEqual(escalateFix({ state: { ...state, mode: 'full' }, flow: DEFAULT_FLOW, measured: { lines: 999, files: [], risk: 'high' }, limits }), [], 'only fixes');
});

function fixProject() {
    const root = tmp();
    // the check reads the value: it fails while a is 1 and passes when a is 2
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { required: 1, checks: { unit: 'node check.mjs' } } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'check.mjs', "import { a } from './src/a.mjs'; process.exit(a === 2 ? 0 : 1);\n");
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    write(root, 'brief.md', BRIEF);
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    const handoff = `# A — build report\n## Slices\n| Slice | Result | Evidence |\n|---|---|---|\n| a | green | unit |\n## Numbers\n1 → 2\n## Outside the map\n- none\n## Not verified\n- none\n## Commit message\nfix: a\n## Evidence\n$ node check.mjs → exit 0\n## Files changed\n- src/a.mjs\n`;
    return { root, f, handoff };
}

test('cli: a fix from brief to close — one agent writes red, one fixes, the tool judges', () => {
    const { root, f, handoff } = fixProject();
    write(root, 'thin.md', '# x\n## Where\nphone\n');
    const thin = f('flow', 'open', 'A', '--fix', '--brief', 'thin.md');
    assert.notEqual(thin.status, 0);
    assert.match(thin.stderr, /the brief is not enough to start[\s\S]*no section "## Steps"/);
    const open = f('flow', 'open', 'A', '--fix', '--brief', 'brief.md');
    assert.equal(open.status, 0, open.stderr);
    assert.match(open.stdout, /A opened with 4 steps: red → build → proof → commit/);
    f('flow', 'start', 'red');
    const red = f('red', 'unit');
    assert.equal(red.status, 0, red.stderr);
    assert.match(red.stdout, /red receipt: unit fails before the fix/);
    f('flow', 'end', 'red', '--status', 'DONE', '--force');
    f('flow', 'start', 'build');
    assert.notEqual(f('red', 'unit').status, 0, 'a red taken after the build started is refused');
    write(root, 'src/a.mjs', 'export const a = 2;\n');
    write(root, '.work/A/build.md', handoff);
    const end = f('flow', 'end', 'build', '--status', 'DONE');
    assert.equal(end.status, 0, end.stderr);
    assert.match(f('flow', 'next').stdout, /JUDGE \(A \/ proof\): facet flow judge/);
    const judged = f('flow', 'judge');
    assert.equal(judged.status, 0, judged.stderr);
    assert.match(judged.stdout, /✓ unit \(exit 0\)[\s\S]*A: PASS/);
    f('flow', 'start', 'commit');
    f('flow', 'end', 'commit', '--status', 'DONE');
    const closed = f('flow', 'close');
    assert.equal(closed.status, 0, closed.stderr);
    assert.match(closed.stdout, /A closed at L1/);
    const ev = readJournal(path.join(root, '.facet', 'journal'));
    assert.equal(ev.filter((e) => e.kind === 'step.start' && e.agent && e.agent !== 'facet').length, 2, 'two agent calls');
});

test('cli: the judge sends a build that did not fix it back to the builder', () => {
    const { root, f, handoff } = fixProject();
    f('flow', 'open', 'A', '--fix', '--brief', 'brief.md');
    f('flow', 'start', 'red');
    f('red', 'unit');
    f('flow', 'end', 'red', '--status', 'DONE', '--force');
    f('flow', 'start', 'build');
    write(root, 'src/a.mjs', 'export const a = 1; // still 1\n');
    write(root, '.work/A/build.md', handoff);
    f('flow', 'end', 'build', '--status', 'DONE');
    const judged = f('flow', 'judge');
    assert.match(judged.stdout, /A: REWORK — back to slice-builder \(false-green\)/);
    const state = itemState(readJournal(path.join(root, '.facet', 'journal')), 'A');
    assert.equal(next(state).step, 'build');
});

test('cli: a fix that grew beyond a fix gets the probe and the inspector before its verdict', () => {
    const { root, f, handoff } = fixProject();
    f('flow', 'open', 'A', '--fix', '--brief', 'brief.md');
    f('flow', 'start', 'red');
    f('red', 'unit');
    f('flow', 'end', 'red', '--status', 'DONE', '--force');
    f('flow', 'start', 'build');
    write(root, 'src/a.mjs', `export const a = 2;\n${Array.from({ length: 80 }, (_, i) => `export const x${i} = ${i};`).join('\n')}\n`);
    write(root, '.work/A/build.md', handoff);
    const end = f('flow', 'end', 'build', '--status', 'DONE');
    assert.match(end.stdout, /the route of A changed:[\s\S]*\+ step probe[\s\S]*proof: judged by proof-inspector/);
    assert.match(f('flow', 'next').stdout, /CALL spec-falsifier · mode PROBE/);
    const state = itemState(readJournal(path.join(root, '.facet', 'journal')), 'A');
    assert.deepEqual(state.steps.map((s) => `${s.id}:${s.agent ?? ''}`), ['red:red-first-specifier', 'build:slice-builder', 'probe:spec-falsifier', 'proof:proof-inspector', 'commit:']);
});

test('cli: a [user] criterion is asked once, before the checks run, and the approval lets the judge go on', () => {
    const { root, f, handoff } = fixProject();
    f('flow', 'open', 'A', '--fix', '--brief', 'brief.md');
    write(root, '.work/A/order.md', `# A\n\`\`\`criteria\n${JSON.stringify([{ id: 'C1', text: 'the price looks right on the phone', check: '[user]', by: 'build' }, { id: 'C2', text: 'a is 2', check: 'unit', by: 'build' }])}\n\`\`\`\n`);
    assert.equal(f('criteria', 'approve', '--item', 'A', '--by', 'ann').status, 0);
    f('flow', 'start', 'red');
    f('red', 'unit');
    f('flow', 'end', 'red', '--status', 'DONE', '--force');
    f('flow', 'start', 'build');
    write(root, '.work/A/echo.json', JSON.stringify({ step: 'build', criteria: [{ id: 'C1', value: 'looks right', action: 'show it', check: '[user]' }, { id: 'C2', value: 'a is 2', action: 'set it', check: 'unit' }], fixed: [] }));
    f('echo', 'check', 'build', '--item', 'A');
    write(root, 'src/a.mjs', 'export const a = 2;\n');
    f('check', 'unit');
    write(root, '.work/A/build.md', `${handoff}## Criteria\n- C1: done\n- C2: done\n`);
    const end = f('flow', 'end', 'build', '--status', 'DONE');
    assert.equal(end.status, 0, end.stderr);
    const ask = f('flow', 'judge');
    assert.match(ask.stdout, /ASK THE USER \(A \/ proof\): only a person can judge C1/);
    assert.doesNotMatch(ask.stdout, /✓ red/, 'no check ran before the person answered');
    f('approve', 'criterion:C1', '--by', 'ann');
    f('flow', 'answer', 'proof');
    assert.match(f('flow', 'judge').stdout, /A: PASS/);
});

test('cli: a fix of two code files and a scenario stays short; the same change in a feature gets the specification', () => {
    const { root, f, handoff } = fixProject();
    write(root, 'src/b.mjs', "import { a } from './a.mjs'; export const b = a;\n");
    write(root, 'data/baseline.json', '{}');
    spawnSync('git', ['add', '-A'], { cwd: root });
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'more'], { cwd: root });
    const change = () => {
        write(root, 'src/a.mjs', 'export const a = 2;\n');
        write(root, 'src/b.mjs', "import { a } from './a.mjs'; export const b = a + 0;\n");
        write(root, 'data/baseline.json', '{"A":"failed"}');
        write(root, 'e2e/a.feature', '@A\nScenario: a\n');
    };
    f('flow', 'open', 'A', '--fix', '--brief', 'brief.md');
    f('flow', 'start', 'red');
    f('red', 'unit');
    f('flow', 'end', 'red', '--status', 'DONE', '--force');
    f('flow', 'start', 'build');
    change();
    write(root, '.work/A/build.md', handoff);
    f('flow', 'end', 'build', '--status', 'DONE', '--force');
    const adapts = (item) => readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'route.adapt' && e.item === item).map((e) => e.step);
    assert.deepEqual(adapts('A'), []);
    assert.match(f('flow', 'next').stdout, /JUDGE \(A \/ proof\)/);
    f('flow', 'yield', '--item', 'A');
    spawnSync('git', ['checkout', '-q', '--', '.'], { cwd: root });

    f('flow', 'open', 'B', '--route', '', '--force');
    change();
    f('flow', 'next', '--item', 'B');
    assert.ok(adapts('B').includes('spec'), 'a feature is measured as before');
});
