// Everything that keeps a step from DONE is said at once (field report, December, point 5): the missing echo with the
// other refusals, not before them; and one approval of a change of the checks covers both H2 and their territory.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const handoff = (files) => `# A — build report\n## Slices\n| Slice | Result | Evidence |\n|---|---|---|\n| a | green | unit |\n## Numbers\n1 → 2\n## Outside the map\n- none\n## Not verified\n- none\n## Commit message\nfix: a\n## Evidence\n$ node -e 0 → exit 0\n## Files changed\n${files.map((x) => `- ${x}`).join('\n')}\n`;

function project(extra = {}) {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', territories: 'territories.json', govern: { territory: 'enforce', checks: { unit: 'node -e 0' } }, ...extra }));
    write(root, 'territories.json', JSON.stringify({ 'slice-builder': { paths: ['src/**'] }, 'red-first-specifier': { paths: ['test/**'] } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    for (const f of ['src/a.mjs', 'test/a.test.mjs']) write(root, f, 'x\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    return { root, f };
}
const toBuild = (f) => {
    f('flow', 'open', 'A', '--route', '', '--force');
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--force');
    }
    f('flow', 'start', 'build');
};

test('the missing echo is said with the handoff and the gates, in one refusal', () => {
    const { root, f } = project();
    const criteria = [{ id: 'A1', text: 'a passes', by: 'build', check: 'unit' }];
    f('flow', 'open', 'A', '--route', '', '--force');
    write(root, '.work/A/order.md', `# A\n## Done when\n\`\`\`criteria\n${JSON.stringify(criteria)}\n\`\`\`\n`);
    assert.equal(f('criteria', 'approve', '--item', 'A', '--by', 'ann').status, 0);
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--force');
    }
    f('flow', 'start', 'build');
    write(root, 'test/a.test.mjs', 'changed by the build\n');
    write(root, '.work/A/build.md', handoff([]));
    const r = f('flow', 'end', 'build', '--status', 'DONE');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /build owns criteria A1 and has no echo that passed/);
    assert.match(r.stderr, /H2 build changed the checks it is judged by: test\/a\.test\.mjs/);
    assert.match(r.stderr, /territory test\/a\.test\.mjs may be changed by red-first-specifier, not by slice-builder/);
});

test('one approval of the changed checks covers H2 and their territory — for the content approved, never beyond it', () => {
    const { root, f } = project();
    toBuild(f);
    write(root, 'src/a.mjs', 'built\n');
    write(root, 'test/a.test.mjs', 'the test, corrected\n');
    write(root, '.work/A/build.md', handoff(['src/a.mjs']));
    const first = f('flow', 'end', 'build', '--status', 'DONE');
    assert.match(first.stderr, /H2 build changed the checks .* \(the same approval lets slice-builder change these files under the territories\)/);
    assert.match(first.stderr, /territory test\/a\.test\.mjs .* or, as a change of the checks, facet approve check-files:build --item A --by <name> \(covers H2 and this territory\)/);
    assert.equal(f('approve', 'check-files:build', '--item', 'A', '--by', 'ann', '--note', 'the test was wrong').status, 0);
    const ok = f('flow', 'end', 'build', '--status', 'DONE');
    assert.equal(ok.status, 0, ok.stderr);

    // a change after the approval is not covered by it
    const again = project();
    toBuild(again.f);
    write(again.root, 'src/a.mjs', 'built\n');
    write(again.root, 'test/a.test.mjs', 'seen by ann\n');
    write(again.root, '.work/A/build.md', handoff(['src/a.mjs']));
    again.f('approve', 'check-files:build', '--item', 'A', '--by', 'ann', '--note', 'ok');
    write(again.root, 'test/a.test.mjs', 'changed after ann saw it\n');
    const r = again.f('flow', 'end', 'build', '--status', 'DONE');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /H2 build changed the checks/);
    assert.match(r.stderr, /territory test\/a\.test\.mjs may be changed by red-first-specifier/);
});
