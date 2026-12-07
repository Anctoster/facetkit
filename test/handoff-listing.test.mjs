// A handoff line accounts for the file it names — not for every file whose path ends with the same letters.
// Before, `a.js` covered src/data.js and a bare `.md` covered every changed markdown file.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkHandoff, coveredBy, filesForStep } from '../lib/handoff.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const TPL = '# X\n## Files changed\n';
const unlisted = (body, changed) => checkHandoff(`# X\n## Files changed\n${body}\n`, TPL, { changed }).filter((p) => p.kind === 'unlisted-file').map((p) => p.what);

test('a short name counts only at a folder boundary and only for one file', () => {
    assert.deepEqual(unlisted('- a.js', ['src/data.js', 'lib/a.js']), ['src/data.js']);
    assert.deepEqual(unlisted('- `.md`', ['docs/x.md', 'y.md']), ['docs/x.md', 'y.md'], 'a bare extension accounts for nothing');
    assert.deepEqual(unlisted('- index.js', ['src/index.js', 'lib/index.js']), ['src/index.js', 'lib/index.js'], 'a name two files share accounts for neither');
    assert.deepEqual(unlisted('- src/index.js\n- lib/index.js', ['src/index.js', 'lib/index.js']), []);
});

test('the ways a path is written still count: full path, ./ in front, backslashes', () => {
    assert.deepEqual([...coveredBy(['./src/a.js', 'lib\\b.js', 'docs/c.md'], ['src/a.js', 'lib/b.js', 'docs/c.md'])].sort(), ['docs/c.md', 'lib/b.js', 'src/a.js']);
});

test('a file another handoff names by a suffix of letters is still this step\'s to list', () => {
    assert.deepEqual(filesForStep(['src/data.js', 'lib/a.js'], { claimedElsewhere: ['a.js'] }), ['src/data.js']);
    assert.deepEqual(filesForStep(['src/data.js'], { claimedElsewhere: ['.js'] }), ['src/data.js']);
});

function project() {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { unit: 'node -e 0' } } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'src/a.mjs', 'x\n');
    gitInit(root);
    return { root, f: (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } }) };
}

test('cli: a folder whose name begins like .work is the step\'s own change, not the kit\'s', () => {
    const { root, f } = project();
    f('flow', 'open', 'A', '--route', '', '--force');
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--force');
    }
    f('flow', 'start', 'build');
    write(root, 'src/a.mjs', 'y\n');
    write(root, '.workshop/notes.md', 'n\n');
    write(root, '.work/A/build.md', '# A — build report\n## Slices\n| Slice | Result | Evidence |\n|---|---|---|\n| a | green | unit |\n## Numbers\n1 → 2\n## Outside the map\n- none\n## Not verified\n- none\n## Commit message\nfix: a\n## Evidence\n$ node -e 0 → exit 0\n## Files changed\n- src/a.mjs\n');
    const r = f('flow', 'end', 'build', '--status', 'DONE');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /\.workshop\/notes\.md/);
    assert.doesNotMatch(r.stderr, /unlisted-file +\.work\//, 'the handoff itself is the kit\'s');
});

test('cli: a key at the root of the repository is a forbidden path by default', () => {
    const { root, f } = project();
    write(root, 'key.pem', 'k\n');
    write(root, 'id_rsa', 'k\n');
    write(root, 'deep/server.pem', 'k\n');
    const out = f('scan').stdout + f('scan').stderr;
    for (const file of ['key.pem', 'id_rsa', 'deep/server.pem']) assert.match(out, new RegExp(`forbidden-path[^\\n]*${file.replace('.', '\\.')}|${file.replace('.', '\\.')}[^\\n]*forbidden`), file);
});
