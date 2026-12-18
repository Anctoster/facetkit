// Plan 3.5: what a project uses of the kit, kept locally as a command's name and a day — nothing else.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { agentSurface, usageFile, usageReport, useLine } from '../lib/surface.mjs';
import { tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('a use is the day and the command; a subcommand only for commands that have them, never an argument', () => {
    assert.deepEqual(useLine('flow', 'open', { day: '2026-12-05' }), { day: '2026-12-05', cmd: 'flow open' });
    assert.deepEqual(useLine('approve', 'check-files:build', { day: '2026-12-05' }), { day: '2026-12-05', cmd: 'approve' });
    assert.deepEqual(useLine('flow', 'A7', { day: 'd' }).cmd, 'flow', 'an item id is not a subcommand');
    assert.deepEqual(useLine('check', 'accept', { day: 'd' }).cmd, 'check');
});

test('the count lives in the user\'s data folder, one file per project, named by a hash — never by the project', () => {
    const linux = usageFile('/work/Client_Site', { env: {}, platform: 'linux', home: '/home/ann' });
    assert.equal(path.dirname(linux), path.join('/home/ann', '.local', 'share', 'facetkit', 'usage'));
    assert.match(path.basename(linux), /^[0-9a-f]{16}\.jsonl$/);
    assert.doesNotMatch(linux, /Client/);
    assert.equal(path.dirname(usageFile('/x', { env: { LOCALAPPDATA: 'C:\\Users\\ann\\AppData\\Local' }, platform: 'win32', home: 'C:\\Users\\ann' })), path.join('C:\\Users\\ann\\AppData\\Local', 'facetkit', 'usage'));
    assert.equal(path.dirname(usageFile('/x', { env: { FACETKIT_DATA: '/d' } })), path.join('/d', 'usage'));
    assert.notEqual(usageFile('/a', { env: {} }), usageFile('/b', { env: {} }));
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

test('cli: counted in the user\'s data folder without arguments — never in the tree; worktrees count together; usage: false keeps no count', () => {
    const root = tmp();
    const data = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    write(root, 'facet.items.json', '{}');
    spawnSync('git', ['init', '-q'], { cwd: root });
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'i'], { cwd: root });
    const env = { ...process.env, FACET_WRITER: 'ann', FACETKIT_DATA: data };
    delete env.CI;
    const f = (cwd, ...a) => spawnSync(process.execPath, [CLI, ...a], { cwd, encoding: 'utf-8', env });
    f(root, 'flow', 'open', 'SECRET-42', '--route', '', '--force');
    f(root, 'flow', 'status');
    const files = () => fs.readdirSync(path.join(data, 'usage'));
    assert.equal(files().length, 1);
    const file = path.join(data, 'usage', files()[0]);
    const text = fs.readFileSync(file, 'utf-8');
    assert.doesNotMatch(text, /SECRET|route|force/);
    assert.deepEqual(text.trim().split('\n').map((l) => JSON.parse(l).cmd), ['flow open', 'flow status']);
    assert.doesNotMatch(spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf-8' }).stdout, /usage/, 'nothing in the working tree');
    const wt = path.join(tmp(), 'wt');
    spawnSync('git', ['worktree', 'add', '-q', wt], { cwd: root });
    write(wt, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    f(wt, 'audit');
    assert.equal(files().length, 1, 'a worktree of the same repository counts in the same file');
    const s = f(root, 'surface');
    assert.equal(s.status, 0, s.stderr);
    assert.match(s.stdout, /flow open +1/);
    assert.match(s.stdout, /audit +1/);
    assert.match(s.stdout, /Never called \(\d+\)[\s\S]*flow judge/);
    const before = fs.readFileSync(file, 'utf-8');
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', usage: false }));
    f(root, 'flow', 'status');
    assert.equal(fs.readFileSync(file, 'utf-8'), before, 'usage: false, and surface itself, are not counted');
    const outside = tmp();
    f(outside, 'surface');
    f(outside, 'audit');
    assert.equal(files().length, 2, 'a folder without git is counted too, in its own file');
});
