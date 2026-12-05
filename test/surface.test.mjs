// Plan 3.5: what a project uses of the kit, kept locally as a command's name and a day — nothing else.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { agentSurface, usageReport, useLine } from '../lib/surface.mjs';
import { tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('a use is the day and the command; a subcommand only for commands that have them, never an argument', () => {
    assert.deepEqual(useLine('flow', 'open', { day: '2026-12-05' }), { day: '2026-12-05', cmd: 'flow open' });
    assert.deepEqual(useLine('approve', 'check-files:build', { day: '2026-12-05' }), { day: '2026-12-05', cmd: 'approve' });
    assert.deepEqual(useLine('flow', 'P03i', { day: 'd' }).cmd, 'flow', 'an item id is not a subcommand');
    assert.deepEqual(useLine('check', 'accept', { day: 'd' }).cmd, 'check');
});

test('calls per command, and the known commands never called', () => {
    const uses = [{ day: '2026-12-01', cmd: 'flow next' }, { day: '2026-12-02', cmd: 'flow next' }, { day: '2026-12-02', cmd: 'check' }, { day: '2026-01-01', cmd: 'hypo' }];
    const r = usageReport(uses, ['check', 'flow', 'flow next', 'flow open', 'hypo', 'trust'], { since: '2026-11-01' });
    assert.deepEqual(r.used, [{ cmd: 'flow next', calls: 2, last: '2026-12-02' }, { cmd: 'check', calls: 1, last: '2026-12-02' }]);
    assert.deepEqual(r.unused, ['flow open', 'hypo', 'trust'], 'flow is used through its subcommands; an old use is outside the window');
    assert.equal(r.days, 2);
});

test('what an agent reads: its definition and its rules, with the words in rules the record calls weak', () => {
    const a = agentSurface({ agent: 'slice-builder', phase: 'build', definition: 'one two three', rules: [{ ref: 'thrift-loop:hard-caps', words: 40 }, { ref: 'slice-seams:seam-map', words: 60 }], verdicts: new Map([['thrift-loop:hard-caps', 'ignored'], ['slice-seams:seam-map', 'followed; effect unknown']]) });
    assert.deepEqual([a.total, a.definition, a.rules, a.weakWords, a.weak.map((w) => w.ref)], [103, 3, 100, 40, ['thrift-loop:hard-caps']]);
});

test('cli: commands are counted in the git folder, without their arguments, never in the working tree; usage: false keeps no count', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    write(root, 'facet.items.json', '{}');
    spawnSync('git', ['init', '-q'], { cwd: root });
    const env = { ...process.env, FACET_WRITER: 'ann' };
    delete env.CI;
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env });
    f('flow', 'open', 'SECRET-42', '--route', '', '--force');
    f('flow', 'status');
    const text = fs.readFileSync(path.join(root, '.git', 'facet', 'usage.jsonl'), 'utf-8');
    assert.doesNotMatch(text, /SECRET|route|force/);
    assert.deepEqual(text.trim().split('\n').map((l) => JSON.parse(l).cmd), ['flow open', 'flow status']);
    assert.equal(spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf-8' }).stdout.includes('usage'), false, 'not in the working tree');
    const s = f('surface');
    assert.equal(s.status, 0, s.stderr);
    assert.match(s.stdout, /flow open +1/);
    assert.match(s.stdout, /Never called \(\d+\)[\s\S]*flow judge/);
    assert.equal(fs.readFileSync(path.join(root, '.git', 'facet', 'usage.jsonl'), 'utf-8'), text, 'surface itself is not counted');
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', usage: false }));
    f('flow', 'status');
    assert.equal(fs.readFileSync(path.join(root, '.git', 'facet', 'usage.jsonl'), 'utf-8'), text);
});
