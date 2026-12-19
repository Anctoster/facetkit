// What a step's token total is made of (field report, December, point 12: a harness said 56 k, facet 960 k — cache reads).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('flow end says and records the parts of the total: input, output, cache written, cache read; a typed total is said as typed', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', cost: { transcripts: 'transcripts' } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\ntranscripts/\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    f('flow', 'start', 'open');
    const now = new Date(Date.now() + 1000).toISOString();
    const line = (id, u) => JSON.stringify({ timestamp: now, isSidechain: true, message: { id, model: 'claude-sonnet', usage: u } });
    write(path.join(root, 'transcripts'), 's/subagents/agent-1.jsonl', `${line('m1', { input_tokens: 40, output_tokens: 16, cache_creation_input_tokens: 4000, cache_read_input_tokens: 450000 })}\n${line('m2', { input_tokens: 10, output_tokens: 6, cache_creation_input_tokens: 0, cache_read_input_tokens: 460000 })}\n`);
    const r = f('flow', 'end', 'open', '--status', 'DONE', '--force');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /tokens of open: 914072 from 2 model call\(s\) — input 50, output 22, cache written 4000, cache read 910000 \(4072 without the cache reads/);
    const end = readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'step.end').at(-1);
    assert.deepEqual(end.tokenParts, { input: 50, output: 22, cacheRead: 910000, cacheWrite: 4000 });
    f('flow', 'start', 'map');
    const typed = f('flow', 'end', 'map', '--status', 'DONE', '--force', '--tokens', '56000');
    assert.match(typed.stdout, /tokens of map: 56000 as reported — whether cache reads are in it is the reporter's/);
    assert.equal(readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'step.end').at(-1).tokenParts, undefined);
});
