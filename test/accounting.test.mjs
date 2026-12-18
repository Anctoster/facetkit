// Field report 42 and 45: a step's tokens come from the agents' own transcripts, not from a number typed by
// hand; every run records the machine's load, so a failure under load can be told from one of the product.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { transcriptDir, transcriptFiles } from '../lib/cost.mjs';
import { readJournal } from '../lib/journal.mjs';
import { readLedger, run } from '../lib/thrift.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('the transcripts of a folder are where Claude Code keeps them; the agents\' own are under subagents/', () => {
    // every character that is not a letter or a digit becomes "-" (on Windows the drive too: C:\x → C--x)
    const as = (p) => path.resolve(p).replace(/[^A-Za-z0-9]/g, '-');
    assert.equal(transcriptDir('/home/ann/client_site.web', { home: '/h', env: {} }), path.join('/h', '.claude', 'projects', as('/home/ann/client_site.web')));
    assert.match(as('/home/ann/client_site.web'), /-home-ann-client-site-web$/);
    assert.equal(transcriptDir('/x', { home: '/h', env: { CLAUDE_CONFIG_DIR: '/cfg' } }), path.join('/cfg', 'projects', as('/x')));
    const dir = tmp();
    write(dir, 's1.jsonl', '{}\n');
    write(dir, 's1/subagents/agent-a.jsonl', '{}\n');
    assert.deepEqual(transcriptFiles(dir).map((f) => path.relative(dir, f).split(path.sep).join('/')), ['s1.jsonl', 's1/subagents/agent-a.jsonl']);
    assert.deepEqual(transcriptFiles(dir, { subagents: true }).map((f) => path.basename(f)), ['agent-a.jsonl']);
});

test('cli: flow end without --tokens sums the step\'s runs from the agents\' transcripts', () => {
    const root = tmp();
    const tdir = path.join(root, 'transcripts');
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', cost: { transcripts: 'transcripts' } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\ntranscripts/\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    f('flow', 'start', 'open');
    const now = new Date(Date.now() + 1000).toISOString();
    const line = (id, input, output) => JSON.stringify({ timestamp: now, isSidechain: true, message: { id, model: 'claude-haiku', usage: { input_tokens: input, output_tokens: output, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } });
    // two runs of the step (a first try and an assist), and an old one that is not this step's
    write(tdir, 'sess/subagents/agent-1.jsonl', `${line('m1', 1000, 200)}\n${line('m1', 1000, 200)}\n${line('m2', 500, 100)}\n`);
    write(tdir, 'sess/subagents/agent-2.jsonl', `${line('m3', 300, 50)}\n${JSON.stringify({ timestamp: '2020-01-01T00:00:00.000Z', isSidechain: true, message: { id: 'old', usage: { input_tokens: 99999 } } })}\n`);
    const r = f('flow', 'end', 'open', '--status', 'DONE', '--force');
    assert.equal(r.status, 0, r.stderr);
    const end = readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'step.end').at(-1);
    assert.equal(end.tokens, 2150, 'm1 once, m2, m3; not the old run');
    assert.match(end.tokensFrom, /transcripts \(3 model calls\)/);
    assert.ok(fs.readdirSync(path.join(root, '.facet', 'journal')).some((x) => x.endsWith('.usage')), 'and they are in the cost store');
    f('flow', 'start', 'map');
    const typed = f('flow', 'end', 'map', '--status', 'DONE', '--force', '--tokens', '777');
    assert.equal(typed.status, 0);
    assert.equal(readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'step.end').at(-1).tokens, 777, 'a typed number still wins');
});

test('every run records the machine\'s load where the system tells it', { skip: process.platform === 'win32' ? 'Windows has no load average' : false }, async () => {
    const dir = tmp();
    const ledger = path.join(dir, 'ledger.jsonl');
    const r = await run('node -e 0', { cwd: dir, ledger });
    assert.match(r.text, /load \d+(\.\d+)?→\d+(\.\d+)? on \d+ cpu/);
    const e = readLedger(ledger).find((x) => x.kind === 'run');
    assert.equal(typeof e.load.start, 'number');
    assert.ok(e.load.cpus >= 1);
});
