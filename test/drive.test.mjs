// Plan 3.8, A6: the coordinator as a script — no model tokens spent on coordination.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { callResult, drive, proofOf, promptFor, statusOf } from '../lib/drive.mjs';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('drive: the status word, the proof and the usage are read, not guessed', () => {
    assert.equal(statusOf('All slices green.\n\nDONE'), 'DONE');
    assert.equal(statusOf('Status: **BLOCKED** — the API is down'), 'BLOCKED');
    assert.equal(statusOf('I am not done yet'), null, 'a lowercase word is not a status');
    const p = proofOf('REWORK\n\n## Fixes\n1. slice-builder:false-green — the test asserts nothing\n2. `red-first-specifier:spec-gap` — …\nslice-builder: 6/10\n');
    assert.deepEqual(p, { verdict: 'REWORK', fixes: ['slice-builder:false-green', 'red-first-specifier:spec-gap'], scores: ['slice-builder=6'] });
    assert.equal(proofOf('# PASS\nall good').verdict, 'PASS');
    // the template: the verdict in its own section, scores in a table; its placeholder is no verdict
    const t = proofOf('# A — proof\n\n## Verdict\nREWORK\n\n## Scores\n| Agent | Score 0–10 | Why |\n|---|---|---|\n| slice-builder | 6 | a test asserts nothing |\n\n## Fixes\n1. slice-builder:false-green — x — npm test\n');
    assert.deepEqual([t.verdict, t.fixes, t.scores], ['REWORK', ['slice-builder:false-green'], ['slice-builder=6']]);
    assert.equal(proofOf('# A — proof\n\n## Verdict\nPASS | REWORK | NEEDS-USER\n').verdict, null);
    assert.deepEqual(callResult(JSON.stringify({ result: 'ok\nDONE', usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100 } })), { text: 'ok\nDONE', tokens: 115, error: null });
    assert.equal(callResult('plain text').tokens, null);
    const prompt = promptFor({ definition: '---\nname: x\n---\n# Builder\nBuild it.', item: 'A', step: 'build', mode: 'BUILD', rules: 'Do: one slice.' });
    assert.doesNotMatch(prompt, /name: x/, 'frontmatter is not the agent\'s business');
    assert.match(prompt, /Item A, step build, mode BUILD[\s\S]*## Rules for this step\nDo: one slice\.[\s\S]*DONE, BLOCKED or NEEDS-USER\.$/);
});

test('drive: the loop stops for a person, on the budget, and on a handoff refused twice', async () => {
    const calls = [];
    const facet = (args) => {
        calls.push(args.join(' '));
        return { code: args[1] === 'end' && args.includes('build') ? 1 : 0, out: args[1] === 'end' ? '  ✗ handoff: no ## Evidence' : 'ok' };
    };
    const read = (k) => (k.startsWith('definition:') ? '# agent' : null);
    const steps = [{ action: 'call', step: 'build', agent: 'slice-builder', model: 'sonnet' }];
    const r = await drive({ item: 'A', facet, read, next: () => steps[0], call: async () => ({ text: 'DONE', tokens: 50 }) });
    assert.equal(r.stop, 'stop');
    assert.match(r.why, /refused twice/);
    assert.equal(calls.filter((c) => c.startsWith('flow end')).length, 2, 'once back to the agent with exactly what to fix, then a person');
    assert.equal(r.tokens, 100);
    const ask = await drive({ item: 'A', facet, read, next: () => ({ action: 'ask', question: 'which colour?' }), call: async () => ({}) });
    assert.deepEqual([ask.stop, ask.why], ['person', 'which colour?']);
    let k = 0;
    const spent = await drive({ item: 'A', facet: () => ({ code: 0, out: '' }), read, budget: 120, next: () => ({ action: 'call', step: `s${k++}`, agent: 'a' }), call: async () => ({ text: 'DONE', tokens: 70 }) });
    assert.deepEqual([spent.stop, spent.steps.length], ['budget', 2]);
    const noDef = await drive({ item: 'A', facet: () => ({ code: 0, out: '' }), read: () => null, next: () => ({ action: 'call', step: 'x', agent: 'ghost' }), call: async () => ({}) });
    assert.match(noDef.why, /no definition of ghost/);
});

test('cli: drive runs the build of a fix headless, the tool judges it, and it stops at what is a person\'s', () => {
    const root = tmp();
    const tools = tmp('facetkit-agent-');
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { required: 1, checks: { unit: 'node check.mjs' } } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'check.mjs', "import { a } from './src/a.mjs'; process.exit(a === 2 ? 0 : 1);\n");
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    write(root, 'brief.md', '# Price shows 1\n## Where\nphone\n## Steps\n1. open the page\n## Expected\nthe price is 2\n## Actual\nthe price is 1\n');
    gitInit(root);
    const handoff = `# A — build report\n## Slices\n| Slice | Result | Evidence |\n|---|---|---|\n| a | green | unit |\n## Numbers\n1 → 2\n## Outside the map\n- none\n## Not verified\n- none\n## Commit message\nfix: a\n## Evidence\n$ node check.mjs → exit 0\n## Files changed\n- src/a.mjs\n`;
    // a stand-in for `claude -p`: it does the build the prompt asks for and reports usage as the real one does
    write(tools, 'agent.mjs', `import fs from 'node:fs';
const prompt = fs.readFileSync(process.argv[2], 'utf-8');
if (!/Item A, step build/.test(prompt)) { console.log(JSON.stringify({ result: 'wrong call', usage: {} })); process.exit(0); }
fs.writeFileSync('src/a.mjs', 'export const a = 2;\\n');
fs.mkdirSync('.work/A', { recursive: true });
fs.writeFileSync('.work/A/build.md', ${JSON.stringify(handoff)});
console.log(JSON.stringify({ result: 'one slice, green\\nDONE', usage: { input_tokens: 1200, output_tokens: 300 } }));
`);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--fix', '--brief', 'brief.md');
    f('flow', 'start', 'red');
    f('red', 'unit');
    f('flow', 'end', 'red', '--status', 'DONE', '--force');
    const r = f('drive', '--item', 'A', '--agent-cmd', `${JSON.stringify(process.execPath)} ${JSON.stringify(path.join(tools, 'agent.mjs'))} {prompt}`);
    assert.match(r.stdout, /build slice-builder: DONE · 1500 tok/);
    assert.match(r.stdout, /A: PASS/);
    assert.match(r.stdout, /ASK THE USER: commit with the message/, 'the commit is the person\'s');
    assert.match(r.stdout, /2 step\(s\), 1500 agent tokens, none spent on coordination/);
    const ev = readJournal(path.join(root, '.facet', 'journal'));
    assert.equal(ev.find((e) => e.kind === 'step.end' && e.step === 'build').tokens, 1500);
    assert.deepEqual(ev.filter((e) => e.kind === 'verdict').map((e) => e.verdict), ['PASS'], 'the tool judged; drive did not');
    assert.equal(ev.find((e) => e.kind === 'drive').tokens, 1500);
});

test('drive: the rules file the start printed replaces the role\'s usual rules', async () => {
    const prompts = [];
    let k = 0;
    const facet = (args) => ({ code: 0, out: args[1] === 'start' ? 'rules for this step (give the agent this file instead of its usual one): .work/A/rules-build.md\nA / build started' : '' });
    const read = (key) => ({ 'definition:slice-builder': '# builder', 'file:.work/A/rules-build.md': 'Do: the capped rules.', 'rules:slice-builder.build': 'Do: the usual rules.' })[key] ?? null;
    await drive({ item: 'A', facet, read, maxSteps: 1, next: () => (k++ ? { action: 'ask', question: 'x' } : { action: 'call', step: 'build', agent: 'slice-builder', phase: 'build' }), call: async ({ prompt }) => (prompts.push(prompt), { text: 'DONE', tokens: 1 }) });
    assert.match(prompts[0], /Do: the capped rules\./);
    assert.doesNotMatch(prompts[0], /the usual rules/);
});
