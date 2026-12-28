// One reading of "Files changed" (field report, December, point 7): shorthand for exact names is read, generated files are
// listed by the pattern the project declared, and `facet handoff check` says before the end what `flow end` will say.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkHandoff, generatedPatterns, listedFiles } from '../lib/handoff.mjs';
import { readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const list = (body) => listedFiles(`## Files changed\n${body}\n`).sort();
const unlisted = (body, changed, generated) => checkHandoff(`## Files changed\n${body}\n`, '## Files changed\n', { changed, generated }).filter((p) => p.kind === 'unlisted-file');

test('shorthand in braces and comma lists are exact names, written out; a note names nothing', () => {
    assert.deepEqual(list('- src/{a,b}.mjs'), ['src/a.mjs', 'src/b.mjs']);
    assert.deepEqual(list('- `src/{a.mjs, ui/b.css}` — both'), ['src/a.mjs', 'src/ui/b.css']);
    assert.deepEqual(list('- src/{x,y}/{a,b}.ts'), ['src/x/a.ts', 'src/x/b.ts', 'src/y/a.ts', 'src/y/b.ts']);
    assert.ok(['src/a.mjs', 'lib/b.mjs', 'c.css'].every((f) => list('- src/a.mjs, lib/b.mjs, c.css — three').includes(f)));
    assert.deepEqual(list('- src/a.mjs — works with src/b.mjs, src/c.mjs'), ['src/a.mjs']);
    assert.deepEqual(list('- src/a.mjs — exports {one, two}'), ['src/a.mjs']);
    assert.equal(unlisted('- src/*.mjs', ['src/a.mjs']).length, 1, 'a mask of the agent\'s own lists nothing');
    assert.equal(list(`- src/{${Array.from({ length: 300 }, (_, i) => `f${i}`).join(',')}}.mjs`).length, 1, 'no unbounded expansion');
});

test('generated files: one line for a declared pattern, one problem when it is missing; other files are still named', () => {
    const shots = Array.from({ length: 240 }, (_, i) => `public/shots/s${i}.png`);
    const g = ['public/shots/**'];
    assert.deepEqual(unlisted('- public/shots/** (240 files)\n- src/a.mjs', [...shots, 'src/a.mjs'], g), []);
    assert.deepEqual(unlisted('- `public/shots/**`', shots, g), []);
    const missing = unlisted('- src/a.mjs', [...shots, 'src/a.mjs', 'src/b.mjs'], g);
    assert.deepEqual(missing.map((p) => p.what), ['240 generated files of public/shots/**', 'src/b.mjs']);
    assert.match(missing[0].fix, /list the pattern once .*- public\/shots\/\*\*/);
    assert.equal(unlisted('- public/shots/**', shots, []).length, 240, 'not declared: no name, no cover');
    assert.equal(unlisted('- public/**', shots, g).length, 1, 'a wider mask than the declared one does not count');
    assert.deepEqual(generatedPatterns(['public/shots/**', '**', '*.png', '**/x.png']), { patterns: ['public/shots/**'], refused: ['**', '*.png', '**/x.png'] });
});

test('cli: handoff check says before the end what flow end says; the end records how many files a pattern stood for', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', generated: ['public/shots/**'] }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'left.txt', 'x\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--force');
    }
    write(root, 'left.txt', 'left by somebody before the build\n');
    f('flow', 'start', 'build');
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    for (let i = 0; i < 5; i++) write(root, `public/shots/${i}.svg`, `<svg id="${i}"/>\n`);
    const handoff = (files) => write(root, '.work/A/build.md', `# A — build report\n## Slices\n| Slice | Result | Evidence |\n|---|---|---|\n| a | green | unit |\n## Numbers\n1 → 2\n## Outside the map\n- none\n## Not verified\n- none\n## Commit message\nfix: a\n## Evidence\n$ node -e 0 → exit 0\n## Files changed\n${files.map((x) => `- ${x}`).join('\n')}\n`);
    const lines = (text) => text.split('\n').filter((l) => /unlisted-file/.test(l)).map((l) => l.trim().replace(/\s+/g, ' '));
    handoff(['src/a.mjs']);
    const check = f('handoff', 'check', 'build', '--item', 'A');
    const end = f('flow', 'end', 'build', '--status', 'DONE');
    assert.equal(check.status, 1);
    assert.notEqual(end.status, 0);
    assert.equal(lines(check.stdout).length, 1);
    assert.deepEqual(lines(check.stdout), lines(end.stderr), 'the same words');
    assert.match(check.stdout, /5 generated files of public\/shots\/\*\*/);
    assert.doesNotMatch(check.stdout, /left\.txt/, 'not what was there before the step');
    handoff(['src/a.mjs', 'public/shots/**']);
    assert.equal(f('handoff', 'check', 'build', '--item', 'A').status, 0);
    assert.deepEqual(JSON.parse(f('handoff', 'files', 'build', '--item', 'A', '--json').stdout), { files: ['src/a.mjs'], generated: ['public/shots/**'] });
    const ok = f('flow', 'end', 'build', '--status', 'DONE');
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /generated files listed by their pattern: public\/shots\/\*\* \(5\)/);
    assert.deepEqual(readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'step.end').at(-1).generated, [{ pattern: 'public/shots/**', files: 5 }]);
});
