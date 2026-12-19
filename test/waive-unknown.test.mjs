// A waiver accepts a failure a person saw; an UNKNOWN rule has nothing to accept (field report, December, point 11).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { tmp } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('waive refuses a rule that is UNKNOWN for the item and records nothing; a measured failure is waived as before', () => {
    const root = tmp();
    fs.writeFileSync(path.join(root, 'routing.json'), JSON.stringify({ items: { A: { deps: [], route: [], gates: [] } } }));
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8' });
    f('flow', 'open', 'A');
    // no verdict yet: the rule "verdict" is unknown, not failed
    const r = f('waive', 'verdict', '--reason', 'trust me', '--by', 'lead');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /waive: verdict is UNKNOWN for A — nothing was measured to accept; establish it first/);
    const waivers = () => readJournal(path.join(root, '.work', 'journal.jsonl')).filter((e) => e.kind === 'waiver');
    assert.equal(waivers().length, 0);
    assert.equal(f('waive', 'specified', '--reason', 'docs only', '--by', 'lead').status, 0, 'no evidence is a known failure');
    assert.equal(waivers().length, 1);
});
