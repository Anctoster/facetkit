// The public repository's guard against project data: a private list, never printed.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { changeSources, findTerms, termsFrom } from '../.github/scripts/private-terms.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.github', 'scripts', 'private-terms.mjs');
const git = (root, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: root, encoding: 'utf-8' });

test('terms: one per line, comments and blanks skipped; case and Unicode form do not matter', () => {
    const terms = termsFrom('# client names\nOsiedle Zielone\n\nŁąkowa 7\n');
    assert.deepEqual(terms, ['Osiedle Zielone', 'Łąkowa 7']);
    const found = findTerms([{ where: 'a.md', text: 'x\nsee OSIEDLE zielone\n' }, { where: 'b.md', text: 'łąkowa 7'.normalize('NFD') }], terms);
    assert.deepEqual(found, [{ where: 'a.md:2', term: 1 }, { where: 'b.md', term: 2 }]);
});

test('a change: its added lines, its file names and its commit messages are read; removed lines are not', () => {
    const root = tmp();
    write(root, 'old.md', 'Osiedle Zielone was here\n');
    gitInit(root);
    const base = git(root, 'rev-parse', 'HEAD').stdout.trim();
    write(root, 'old.md', 'nothing\n');
    write(root, 'docs/zielone-notes.md', 'a\nthe Łąkowa 7 site\n');
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'notes from Osiedle Zielone');
    const found = findTerms(changeSources(base, root), ['Osiedle Zielone', 'Łąkowa 7', 'zielone-notes']);
    assert.deepEqual(found.map((f) => f.where.replace(/commit [0-9a-f]+/, 'commit')).sort(), ['commit', 'docs/zielone-notes.md:2', 'file name docs/zielone-notes.md'].sort());
});

test('cli: fails with where and the term\'s number — the term itself is never in the log', () => {
    const root = tmp();
    write(root, 'a.md', 'x\n');
    gitInit(root);
    const base = git(root, 'rev-parse', 'HEAD').stdout.trim();
    write(root, 'a.md', 'x\nbuilt for Osiedle Zielone\n');
    git(root, 'commit', '-qam', 'change');
    const run = (env) => spawnSync(process.execPath, [SCRIPT, base], { cwd: root, encoding: 'utf-8', env: { ...process.env, ...env } });
    const r = run({ PRIVATE_TERMS: 'Osiedle Zielone', PR_TITLE: 'a change', PR_BODY: '' });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /a\.md:2 holds private term #1/);
    assert.doesNotMatch(r.stdout + r.stderr, /Zielone/i);
    assert.equal(run({ PRIVATE_TERMS: '' }).status, 0, 'no list: nothing to check');
    assert.match(run({ PRIVATE_TERMS: 'Osiedle Zielone', PR_TITLE: 'fix for osiedle zielone' }).stdout, /pull request title holds private term #1/);
});
