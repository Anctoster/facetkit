// Field report items 39–41: a step stays in its agent's territory unless a person allows a pattern —
// masks work as in the owners manifest; the item's own handoffs are always the agent's; flow end says
// everything that keeps the step from DONE at once.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { outsideTerritory } from '../lib/ownership.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const MANIFEST = { owners: { 'src/**': 'slice-builder', 'acceptance/**': 'red-first-specifier' }, shared: ['package.json'] };

test('outside the territory: another agent\'s file or nobody\'s; shared is fine; an approved mask covers its subfolders', () => {
    const files = ['src/a.ts', 'acceptance/lib/x/langchecks.mjs', 'docs/a.md', 'package.json'];
    assert.deepEqual(outsideTerritory(files, MANIFEST, { agent: 'slice-builder' }), [
        { file: 'acceptance/lib/x/langchecks.mjs', owner: 'red-first-specifier', conflict: null },
        { file: 'docs/a.md', owner: null, conflict: null },
    ]);
    const approved = outsideTerritory(files, MANIFEST, { agent: 'slice-builder', approvals: ['territory:slice-builder:acceptance/lib/**', 'territory:spec-falsifier:docs/**'] });
    assert.deepEqual(approved.map((o) => o.file), ['docs/a.md'], 'a mask approved for another agent does not count');
});

test('cli: a build outside its territory is told everything at once — the territory and the handoff — and a person\'s mask lets it through', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', owners: MANIFEST, govern: { territory: 'enforce', checks: { unit: 'node -e 0' } } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    write(root, 'acceptance/lib/x/langchecks.mjs', 'export const wait = 0;\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--force');
    }
    f('flow', 'start', 'build');
    write(root, 'src/a.mjs', 'export const a = 2;\n');
    write(root, 'acceptance/lib/x/langchecks.mjs', 'export const wait = 500;\n');
    const handoff = (files) => `# A — build report\n## Slices\n| Slice | Result | Evidence |\n|---|---|---|\n| a | green | unit |\n## Numbers\n1 → 2\n## Outside the map\n- none\n## Not verified\n- none\n## Commit message\nfix: a\n## Evidence\n$ node -e 0 → exit 0\n## Files changed\n${files.map((x) => `- ${x}`).join('\n')}\n`;
    write(root, '.work/A/build.md', handoff(['src/a.mjs']).replace('## Numbers\n1 → 2\n', ''));
    const r = f('flow', 'end', 'build', '--status', 'DONE');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /missing-section/, 'the handoff problem');
    assert.match(r.stderr, /territory acceptance\/lib\/x\/langchecks\.mjs is red-first-specifier's, not slice-builder's — .*facet approve territory:slice-builder:acceptance\/lib\/x\/langchecks\.mjs /, 'and the territory, in the same answer — the approval offered is the file itself');
    assert.doesNotMatch(r.stderr, /\.work\/A\/build\.md is/, 'its own handoff is never outside');
    assert.equal(f('approve', 'territory:slice-builder', '--by', 'lead').status === 0, false, 'an approval without a pattern is refused');
    assert.equal(f('approve', 'territory:slice-builder:acceptance/lib/**', '--by', 'lead').status, 0);
    write(root, '.work/A/build.md', handoff(['src/a.mjs', 'acceptance/lib/x/langchecks.mjs']));
    const ok = f('flow', 'end', 'build', '--status', 'DONE');
    assert.equal(ok.status, 0, ok.stderr);
});
