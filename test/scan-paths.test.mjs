// The scanner and the proof's source state see a file by the name it has on disk: a Polish or Cyrillic letter,
// a quote, a staged move. Before, git quoted the name and the scanner skipped the file's content.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { sourceState } from '../lib/proof.mjs';
import { changedSince, scan, unquotePath } from '../lib/secscan.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const KEY = ['gh', 'p_', 'A'.repeat(36)].join(''); // shaped like a GitHub token, built so that no scanner sees it in this file
const git = (root, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: root, encoding: 'utf-8' });

test('scan: a secret added to a file named with a Polish or Cyrillic letter is found, on its line', () => {
    const root = tmp();
    write(root, 'docs/plik ż.md', 'start\n');
    write(root, 'README.md', 'start\n');
    gitInit(root);
    fs.appendFileSync(path.join(root, 'docs/plik ż.md'), `token ${KEY}\n`);
    write(root, 'docs/план.md', `token ${KEY}\n`);
    const r = scan(root);
    assert.deepEqual(r.findings.filter((f) => f.kind === 'secret').map((f) => f.where).sort(), ['docs/plik ż.md:2', 'docs/план.md:1']);
    assert.deepEqual([...changedSince(root).keys()].sort(), ['docs/plik ż.md', 'docs/план.md']);
});

test('scan: a forbidden path named with a Polish letter is a forbidden path', () => {
    const root = tmp();
    write(root, 'README.md', 'start\n');
    gitInit(root);
    write(root, 'tajne/hasło.env', 'x\n');
    assert.deepEqual(scan(root, { forbidden: ['tajne/**'] }).findings.filter((f) => f.kind === 'forbidden-path').map((f) => f.where), ['tajne/hasło.env']);
});

test('scan: a file moved with git mv is scanned at its new path, and its content counts as added there', () => {
    const root = tmp();
    write(root, 'a.md', `token ${KEY}\n`);
    gitInit(root);
    fs.mkdirSync(path.join(root, 'docs'));
    git(root, 'mv', 'a.md', 'docs/przeniesiony ż.md');
    assert.deepEqual(scan(root).findings.filter((f) => f.kind === 'secret').map((f) => f.where), ['docs/przeniesiony ż.md:1']);
});

test('unquotePath: a C-quoted name from git is the name on disk', () => {
    assert.equal(unquotePath('"b/plik \\305\\274.md"'), 'b/plik ż.md');
    assert.equal(unquotePath('"b/a\\"b\\\\c.md"'), 'b/a"b\\c.md');
    assert.equal(unquotePath('b/x.md'), 'b/x.md');
});

test('proof: the source state lists a staged move as both paths, whole', () => {
    const root = tmp();
    write(root, 'docs/stary.md', 'old\n');
    gitInit(root);
    fs.mkdirSync(path.join(root, 'src'));
    git(root, 'mv', 'docs/stary.md', 'src/nowy ż.md');
    assert.deepEqual(sourceState(root).dirty.map((d) => d.path).sort(), ['docs/stary.md', 'src/nowy ż.md']);
});
