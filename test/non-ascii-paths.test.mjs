// File names as they are on disk: a letter outside ASCII, a space, a quote, a staged move. Before, git quoted
// "plik \305\274.md" and no handoff line, territory or check file could ever match it.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { changedAndNew, gitPaths } from '../lib/gitpaths.mjs';
import { changedSince, checkHandoff, filesForStep, workingChanges } from '../lib/handoff.mjs';
import { changedFiles } from '../lib/github-context.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const NAMES = ['docs/plik ż.md', 'docs/rzut łazienki.md', 'docs/план этажа.md', 'src/a b.mjs', ...(process.platform === 'win32' ? [] : ['src/cudzy"slowo.md'])];
const git = (root, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: root, encoding: 'utf-8' });

function repo() {
    const root = tmp();
    for (const n of NAMES) write(root, n, 'a\n');
    write(root, 'docs/stary.md', 'old\n');
    gitInit(root);
    return root;
}

test('paths: changed, new and listed names come back as they are on disk', () => {
    const root = repo();
    for (const n of NAMES) fs.appendFileSync(path.join(root, n), 'b\n');
    write(root, 'docs/nowy ś.md', 'new\n');
    const expected = [...NAMES, 'docs/nowy ś.md'].sort();
    assert.deepEqual(changedSince(root, 'HEAD'), expected);
    assert.deepEqual(changedAndNew(root, 'HEAD').sort(), expected);
    assert.deepEqual(changedFiles(root, 'HEAD'), expected);
    assert.deepEqual(workingChanges(root).sort(), expected);
    assert.ok(gitPaths(root, ['ls-files']).includes('docs/план этажа.md'));
});

test('paths: a staged move is the old path and the new one, neither cut', () => {
    const root = repo();
    git(root, 'mv', 'docs/stary.md', 'src/przeniesiony ż.md');
    assert.deepEqual(workingChanges(root).sort(), ['docs/stary.md', 'src/przeniesiony ż.md']);
    assert.deepEqual(changedSince(root, 'HEAD'), ['docs/stary.md', 'src/przeniesiony ż.md']);
});

test('handoff: a name with a Polish letter or a space is listed and accepted; NFD and NFC are one name', () => {
    const root = repo();
    fs.appendFileSync(path.join(root, 'docs/plik ż.md'), 'b\n');
    fs.appendFileSync(path.join(root, 'src/a b.mjs'), 'b\n');
    const changed = changedSince(root, 'HEAD');
    const tpl = '# X\n## Files changed\n';
    const ok = checkHandoff('# X\n## Files changed\n- docs/plik ż.md\n- `src/a b.mjs`\n', tpl, { changed });
    assert.deepEqual(ok.filter((p) => p.kind === 'unlisted-file'), []);
    const nfd = checkHandoff(`# X\n## Files changed\n- ${'docs/plik ż.md'.normalize('NFD')}\n- \`src/a b.mjs\`\n`, tpl, { changed });
    assert.deepEqual(nfd.filter((p) => p.kind === 'unlisted-file'), [], 'typed on another system, the same ż');
    const missing = checkHandoff('# X\n## Files changed\n- `src/a b.mjs`\n', tpl, { changed });
    assert.deepEqual(missing.filter((p) => p.kind === 'unlisted-file').map((p) => p.what), ['docs/plik ż.md'], 'and named as it is when it is missing');
    assert.deepEqual(filesForStep(changed, { claimedElsewhere: ['docs/plik ż.md'.normalize('NFD')] }), ['src/a b.mjs']);
});

test('handoff: the ways a file is listed keep working, and a bare name may hold spaces', async () => {
    const { listedFiles } = await import('../lib/handoff.mjs');
    const listed = listedFiles('# X\n## Files changed\n- src/a.mjs — the fix\n- src/b.mjs: a test\n- docs/plik ż.md\n- docs/rzut łazienki.md (new)\n- `src/c d.mjs:12`\n- src/e.mjs, src/f.mjs\n');
    for (const f of ['src/a.mjs', 'src/b.mjs', 'docs/plik ż.md', 'docs/rzut łazienki.md', 'src/c d.mjs', 'src/e.mjs']) assert.ok(listed.includes(f), f);
});
