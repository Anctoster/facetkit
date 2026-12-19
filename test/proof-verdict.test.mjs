// The judging step's verdict is its own proof's Verdict section, recorded when the step ends (field report, December, point 10).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { tmp, write } from './helpers.mjs';

const proof = (verdict, { fixes = '- none', scores = '' } = {}) => `# A — proof\n\n## Verdict\n${verdict}\n\n## Done-criteria\n| Criterion | Result | Evidence |\n|---|---|---|\n\n## Assurance\nnone\n\n## Scores\n| Agent | Score 0–10 | Why below 10 |\n|---|---|---|\n${scores}\n\n## Fixes\n${fixes}\n\n## Evidence\n$ facet check --item A → exit 0\n\n## Files changed\n- none\n`;
const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function toProof() {
    const root = tmp();
    fs.writeFileSync(path.join(root, 'routing.json'), JSON.stringify({ items: { A: { deps: [], route: [], gates: [], tier: 'normal' } } }));
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8' });
    f('flow', 'open', 'A');
    for (const s of ['open', 'map', 'red', 'build']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--tokens', '100');
    }
    f('flow', 'start', 'proof');
    const verdicts = () => readJournal(path.join(root, '.work', 'journal.jsonl')).filter((e) => e.kind === 'verdict');
    return { root, f, verdicts };
}

test('PASS in the proof\'s Verdict section is recorded when the step ends, once — the coordinator copies nothing', () => {
    const { root, f, verdicts } = toProof();
    write(root, '.work/A/proof.md', proof('PASS', { scores: '| slice-builder | 9 | — |' }));
    const end = f('flow', 'end', 'proof', '--status', 'DONE', '--tokens', '100');
    assert.equal(end.status, 0, end.stderr);
    assert.match(end.stdout, /verdict from \.work[\\/]A[\\/]proof\.md:/);
    assert.deepEqual(verdicts().map((v) => [v.verdict, v.fromProof, v.scores['slice-builder']]), [['PASS', true, 9]]);
    assert.match(f('flow', 'verdict', 'PASS').stdout, /PASS is already recorded from the proof of proof/);
    assert.equal(verdicts().length, 1);
});

test('REWORK with its fixes is recorded from the proof; NEEDS-USER is not a DONE; no proof leaves the verdict to the person', () => {
    const rework = toProof();
    write(rework.root, '.work/A/proof.md', proof('REWORK', { fixes: '1. slice-builder:other — the button is cut off — npm test' }));
    assert.equal(rework.f('flow', 'end', 'proof', '--status', 'DONE', '--tokens', '100').status, 0);
    assert.deepEqual(rework.verdicts().map((v) => [v.verdict, v.fixes.map((x) => x.agent)]), [['REWORK', ['slice-builder']]]);

    const asks = toProof();
    write(asks.root, '.work/A/proof.md', proof('NEEDS-USER'));
    const r = asks.f('flow', 'end', 'proof', '--status', 'DONE');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /proof\.md says NEEDS-USER: end the step --status NEEDS-USER/);

    const none = toProof();
    const n = none.f('flow', 'end', 'proof', '--status', 'DONE', '--tokens', '100');
    assert.equal(n.status, 0);
    assert.match(n.stdout, /note: \.work[\\/]A[\\/]proof\.md does not exist — nothing to record/);
    assert.equal(none.verdicts().length, 0);

    // the template's own placeholder is no verdict
    const blank = toProof();
    write(blank.root, '.work/A/proof.md', proof('PASS | REWORK | NEEDS-USER'));
    assert.match(blank.f('flow', 'end', 'proof', '--status', 'DONE', '--tokens', '100').stdout, /has no verdict in its "## Verdict" section/);
    assert.equal(blank.verdicts().length, 0);
});
