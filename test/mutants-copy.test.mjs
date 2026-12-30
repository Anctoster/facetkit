// Mutants run in a copy of the project: what a broken line makes the tests write does not reach the project, and one mutant is
// not judged on what the one before it left.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { probe } from '../lib/mutaprobe.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const TEST = `"${process.execPath}" check.mjs`;
// other test files run at the same time and make copies of their own: only those of this project count, by its folder's name
const copies = (root) => fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith('facet-mutants-') && fs.existsSync(path.join(os.tmpdir(), f, path.basename(root))));

// `where()` names the folder the check writes to: broken, it names the folder with the sources
function project() {
    const root = tmp();
    write(root, 'where.mjs', 'export const safe = true;\nexport const n = 1;\n');
    write(root, 'check.mjs', [
        "import fs from 'node:fs';",
        "import { dep } from 'dep';",
        "import { n, safe } from './where.mjs';",
        "if (!fs.existsSync('dist/built.txt') || dep !== 7) process.exit(9);", // an ignored build and a dependency are there
        "for (const f of fs.readdirSync('data')) if (fs.readFileSync(`data/${f}`, 'utf-8') !== 'mine') process.exit(8);",
        "if (!safe) for (const f of fs.readdirSync('data')) fs.writeFileSync(`data/${f}`, 'overwritten');",
        "if (!safe) fs.writeFileSync('new.txt', 'x');",
        'process.exit(0);',
    ].join('\n'));
    for (let i = 0; i < 5; i++) write(root, `data/${i}.txt`, 'mine');
    write(root, 'dist/built.txt', 'x');
    write(root, 'node_modules/dep/package.json', '{"name":"dep","type":"module","main":"i.js"}');
    write(root, 'node_modules/dep/i.js', 'export const dep = 7;\n');
    write(root, '.gitignore', 'dist/\nnode_modules/\n.work/\n.facet/\n');
    gitInit(root);
    return root;
}
const status = (root) => spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf-8' }).stdout;

test('a mutant that makes the tests rewrite files does it in the copy; the next one starts clean; nothing is left behind', () => {
    const root = project();
    const r = probe({ cwd: root, files: ['where.mjs'], test: TEST, max: 10 });
    assert.equal(status(root), '', 'the project is as it was');
    assert.deepEqual(copies(root), [], 'and the copy is gone');
    // both survive: were the files of the first mutant still overwritten, the second would look detected
    assert.deepEqual([r.planned, r.killed, r.survived.length], [2, 0, 2]);
    assert.equal(r.rewrote.length, 1);
    assert.deepEqual([r.rewrote[0].line, r.rewrote[0].files], [1, 6]);
    assert.equal(r.outside, undefined);
});

test('--in-place works on the project itself; the default says what the mutants did', () => {
    const root = project();
    const f = (...a) => spawnSync(process.execPath, [CLI, 'mutate', '--files', 'where.mjs', '--test', TEST, '--allow', '9', ...a], { cwd: root, encoding: 'utf-8' });
    const safe = f();
    assert.equal(safe.status, 0, safe.stderr);
    assert.match(safe.stdout, /note: with where\.mjs:1 \[boolean\] broken the tests rewrote 6 file\(s\) \(data\/0\.txt, .*your files are untouched/);
    assert.equal(status(root), '');
    f('--in-place');
    assert.match(status(root), /data\/0\.txt/);
});

test('a test that writes to the project by its absolute path is named; tests that are red in a copy say why', () => {
    const root = project();
    const check = fs.readFileSync(path.join(root, 'check.mjs'), 'utf-8');
    write(root, 'check.mjs', check.replace("if (!safe) fs.writeFileSync('new.txt', 'x');", `if (!safe) fs.writeFileSync(${JSON.stringify(path.join(root, 'data', '0.txt'))}, 'reached');`));
    assert.deepEqual(probe({ cwd: root, files: ['where.mjs'], test: TEST, max: 10 }).outside, ['data/0.txt']);
    write(root, 'data/0.txt', 'mine');
    write(root, 'check.mjs', `process.exit(process.cwd() === ${JSON.stringify(fs.realpathSync(root))} ? 0 : 1);`);
    const red = probe({ cwd: root, files: ['where.mjs'], test: TEST });
    assert.equal(red.baseline, 'red');
    assert.match(red.message, /not green in a copy of the project[\s\S]*--in-place/);
});
