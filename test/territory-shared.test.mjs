// Territories shared by several agents (defect of 1b, #115): a territories file is not read as one owner per path.
// Any agent whose own patterns match a file may change it and lists it in its handoff; the order of the file decides
// nothing; a forbidden path is refused under enforce whatever territories and approvals say.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readJournal } from '../lib/journal.mjs';
import { allowedAgents, auditLines, explain, mustList, othersFiles, overlaps, readTerritories, refusals } from '../lib/territory.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const FILE = {
    architect: { paths: ['docs/adr/**', 'docs/receipts/**'] },
    builder: { paths: ['src/**', 'docs/guide*.md', 'docs/receipts/**'] },
    pilot: { paths: ['deploy/**', 'docs/guide*.md', 'docs/receipts/**'] },
    forbidden: ['deploy/secrets/**'],
};
const swapped = Object.fromEntries(Object.entries(FILE).reverse());

test('one pattern under three agents: all three may change the file, whatever the order of the file', () => {
    for (const file of [FILE, swapped]) {
        const t = readTerritories(file);
        assert.deepEqual(allowedAgents('docs/receipts/p1.json', t), ['architect', 'builder', 'pilot']);
        assert.deepEqual(allowedAgents('docs/guide.md', t), ['builder', 'pilot']);
        for (const agent of ['architect', 'builder', 'pilot']) assert.deepEqual(refusals(['docs/receipts/p1.json'], t, { agent }), []);
        assert.deepEqual(refusals(['docs/guide.md', 'src/a.ts'], t, { agent: 'pilot' }), [{ file: 'src/a.ts', why: 'other', agents: ['builder'] }]);
    }
});

test('nested patterns: both agents may change a file the narrower pattern also matches', () => {
    const t = readTerritories({ wide: { paths: ['docs/**'] }, narrow: { paths: ['docs/guide*.md'] } });
    assert.deepEqual(refusals(['docs/guide.md'], t, { agent: 'wide' }), []);
    assert.deepEqual(refusals(['docs/guide.md'], t, { agent: 'narrow' }), []);
    assert.deepEqual(refusals(['docs/other.md'], t, { agent: 'narrow' }), [{ file: 'docs/other.md', why: 'other', agents: ['wide'] }]);
});

test('handoff: a shared file stays on every agent that changed it; another agent\'s file is that agent\'s to list; nobody\'s file stays', () => {
    const t = readTerritories(FILE);
    const changed = ['docs/receipts/p1.json', 'docs/guide.md', 'deploy/run.sh', 'src/a.ts', 'notes/todo.md'];
    assert.deepEqual(mustList(changed, t, { agent: 'pilot' }), ['docs/receipts/p1.json', 'docs/guide.md', 'deploy/run.sh', 'notes/todo.md']);
    assert.deepEqual(mustList(changed, t, { agent: 'builder' }), ['docs/receipts/p1.json', 'docs/guide.md', 'src/a.ts', 'notes/todo.md']);
    assert.deepEqual(othersFiles(changed, t, { agent: 'pilot' }), [{ agents: ['builder'], files: ['src/a.ts'] }]);
    assert.deepEqual(mustList(changed, readTerritories(swapped), { agent: 'pilot' }), mustList(changed, t, { agent: 'pilot' }), 'order decides nothing');
});

test('forbidden comes first: a shared path or a person\'s approval does not lift it; removing it is allowed', () => {
    const t = readTerritories({ ...FILE, pilot: { paths: ['deploy/**'] } });
    const approvals = ['territory:pilot:deploy/secrets/key.txt'];
    assert.deepEqual(refusals(['deploy/secrets/key.txt'], t, { agent: 'pilot', approvals }), [{ file: 'deploy/secrets/key.txt', why: 'forbidden', pattern: 'deploy/secrets/**' }]);
    assert.deepEqual(refusals(['deploy/secrets/key.txt'], t, { agent: 'pilot', exists: () => false }), [], 'a removal of a forbidden path');
    assert.deepEqual(refusals(['.env'], t, { agent: 'pilot', forbidden: ['.env'] }).map((r) => r.why), ['forbidden'], 'govern.forbidden joins it under enforce');
});

test('a move across territories: the old path and the new one are each checked', () => {
    const t = readTerritories(FILE);
    const exists = (f) => f !== 'src/old.ts';
    assert.deepEqual(refusals(['src/old.ts', 'deploy/new.ts'], t, { agent: 'builder', exists }), [{ file: 'deploy/new.ts', why: 'other', agents: ['pilot'] }]);
});

test('names with a Polish letter, a space and Cyrillic match their patterns', () => {
    const t = readTerritories({ builder: { paths: ['docs/rzut łazienki/**', 'docs/план*.md'] } });
    assert.deepEqual(refusals(['docs/rzut łazienki/a b.md', 'docs/план этажа.md'], t, { agent: 'builder' }), []);
    assert.deepEqual(refusals(['docs/rzut łazienki/a.md'.normalize('NFD')], t, { agent: 'builder' }), [], 'NFD and NFC are one name');
});

test('audit: overlaps are information; with owners in facet.json the territories file is said to be unused', () => {
    const t = readTerritories(FILE);
    const o = overlaps(t, ['docs/receipts/p1.json', 'docs/guide.md', 'src/a.ts']);
    assert.deepEqual(o.samePattern, [{ pattern: 'docs/receipts/**', agents: ['architect', 'builder', 'pilot'] }, { pattern: 'docs/guide*.md', agents: ['builder', 'pilot'] }]);
    assert.deepEqual(o.sharedFiles.map((s) => s.agents.join('+')), ['architect+builder+pilot', 'builder+pilot']);
    assert.ok(auditLines({ territoriesFile: 't.json', territories: t, files: [] }).every((l) => l.startsWith('- INFO')));
    assert.match(auditLines({ owners: { owners: {} }, territoriesFile: 't.json' })[0], /not used: "owners" in facet.json takes precedence/);
    assert.deepEqual(explain('docs/guide.md', t, { agents: ['builder', 'architect'] }).agents, [{ agent: 'builder', list: true, enforce: 'allowed' }, { agent: 'architect', list: false, enforce: 'other' }]);
});

/** A project with the territories file, an item at its build step, and a function to end the build. */
function project({ enforce = true, owners = null } = {}) {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', territories: 'territories.json', ...(owners ? { owners } : {}), govern: { ...(enforce ? { territory: 'enforce' } : {}), checks: { unit: 'node -e 0' } } }));
    write(root, 'territories.json', JSON.stringify({ ...FILE, 'slice-builder': FILE.builder }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    for (const f of ['src/a.mjs', 'docs/guide.md', 'docs/receipts/p0.json', 'deploy/run.sh', 'deploy/secrets/key.txt']) write(root, f, 'x\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    for (const s of ['open', 'map', 'red']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--force');
    }
    f('flow', 'start', 'build');
    const handoff = (files) => `# A — build report\n## Slices\n| Slice | Result | Evidence |\n|---|---|---|\n| a | green | unit |\n## Numbers\n1 → 2\n## Outside the map\n- none\n## Not verified\n- none\n## Commit message\nfix: a\n## Evidence\n$ node -e 0 → exit 0\n## Files changed\n${files.map((x) => `- ${x}`).join('\n')}\n`;
    return { root, f, handoff };
}

test('cli: the builder writes a shared receipt and the shared guide under enforce — allowed, and both must be listed', () => {
    const { root, f, handoff } = project();
    for (const file of ['src/a.mjs', 'docs/guide.md', 'docs/receipts/p1.json']) write(root, file, 'changed\n');
    write(root, '.work/A/build.md', handoff(['src/a.mjs']));
    const r = f('flow', 'end', 'build', '--status', 'DONE');
    assert.notEqual(r.status, 0);
    assert.doesNotMatch(r.stderr, /territory/, 'no territory refusal for paths the builder shares');
    assert.match(r.stderr, /docs\/guide\.md/);
    assert.match(r.stderr, /docs\/receipts\/p1\.json/, 'the shared files are the builder\'s to list');
    write(root, '.work/A/build.md', handoff(['src/a.mjs', 'docs/guide.md', 'docs/receipts/p1.json']));
    const ok = f('flow', 'end', 'build', '--status', 'DONE');
    assert.equal(ok.status, 0, ok.stderr);
});

test('cli: another agent\'s file — refused under enforce with the file itself as the approval; a notice without enforce', () => {
    const strict = project();
    write(strict.root, 'deploy/run.sh', 'changed\n');
    write(strict.root, '.work/A/build.md', strict.handoff(['deploy/run.sh']));
    const r = strict.f('flow', 'end', 'build', '--status', 'DONE');
    assert.match(r.stderr, /territory deploy\/run\.sh may be changed by pilot, not by slice-builder — .*facet approve territory:slice-builder:deploy\/run\.sh /);

    const lax = project({ enforce: false });
    write(lax.root, 'deploy/run.sh', 'changed\n');
    write(lax.root, 'src/a.mjs', 'changed\n');
    write(lax.root, '.work/A/build.md', lax.handoff(['src/a.mjs']));
    const ok = lax.f('flow', 'end', 'build', '--status', 'DONE');
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /territory notice: slice-builder changed 1 file\(s\) that only pilot may change: deploy\/run\.sh \(information/);
});

test('cli: a forbidden path is passed over only by a person, and the end records what was passed over', () => {
    const { root, f, handoff } = project();
    write(root, 'deploy/secrets/key.txt', 'changed\n');
    write(root, '.work/A/build.md', handoff(['deploy/secrets/key.txt']));
    assert.equal(f('approve', 'territory:slice-builder:deploy/secrets/key.txt', '--item', 'A', '--by', 'lead').status, 0);
    const r = f('flow', 'end', 'build', '--status', 'DONE');
    assert.match(r.stderr, /forbidden deploy\/secrets\/key\.txt is a forbidden path \(deploy\/secrets\/\*\*\)/, 'the approval of the file did not lift it');
    assert.match(f('flow', 'end', 'build', '--status', 'DONE', '--force', '--reason', 'agent says so').stderr, /passed over only by a person/);
    assert.match(f('flow', 'end', 'build', '--status', 'DONE', '--force', '--by', 'slice-builder', '--reason', 'x').stderr, /not an agent/);
    const ok = f('flow', 'end', 'build', '--status', 'DONE', '--force', '--by', 'lead', '--reason', 'rotating the key, agreed');
    assert.equal(ok.status, 0, ok.stderr);
    const end = readJournal(path.join(root, '.facet', 'journal')).filter((e) => e.kind === 'step.end' && e.step === 'build').at(-1);
    assert.equal(end.by, 'lead');
    assert.ok(end.overrode.some((o) => o.startsWith('forbidden deploy/secrets/key.txt')), end.overrode.join('; '));
});

test('cli: facet territories shows who may change a file, who must list it, and what enforce would say', () => {
    const { root, f } = project();
    write(root, 'docs/receipts/p1.json', 'changed\n');
    const out = f('territories', 'docs/receipts/p1.json', 'deploy/run.sh', '--agent', 'slice-builder,pilot').stdout;
    assert.match(out, /docs\/receipts\/p1\.json\n {2}may change: architect, builder, pilot, slice-builder/);
    assert.match(out, /slice-builder +handoff: REQUIRED · enforce: ALLOWED/);
    assert.match(out, /deploy\/run\.sh\n {2}may change: pilot\n {2}slice-builder +handoff: not required \(another agent's path\) · enforce: DENIED — another agent's path\n {2}pilot +handoff: REQUIRED · enforce: ALLOWED/);
    assert.match(f('territories').stdout, /docs\/receipts\/p1\.json/, 'without names: the open item\'s changes');
    assert.ok(!fs.existsSync(path.join(root, '.facet', 'journal')) || !readJournal(path.join(root, '.facet', 'journal')).some((e) => e.kind === 'approval'), 'read-only');
});

test('cli: with owners in facet.json the territories file is not used — the old ownership behaviour, and audit and territories say so', () => {
    const { root, f, handoff } = project({ owners: { owners: { 'src/**': 'slice-builder' }, shared: ['docs/**'] } });
    write(root, 'deploy/run.sh', 'changed\n');
    write(root, '.work/A/build.md', handoff(['deploy/run.sh']));
    assert.match(f('flow', 'end', 'build', '--status', 'DONE').stderr, /territory deploy\/run\.sh is nobody's, not slice-builder's/, 'ownership rules, as before');
    assert.match(f('territories').stdout, /is not used: "owners" in facet\.json takes precedence/);
    assert.match(f('audit').stdout, /INFO the territories file territories\.json is not used/);
});

test('cli: an agent the territories file does not name lists every file it changed — nothing is dropped without a word', () => {
    const { root, f, handoff } = project({ enforce: false });
    fs.writeFileSync(path.join(root, 'territories.json'), JSON.stringify(FILE)); // no "slice-builder" in it
    write(root, 'deploy/run.sh', 'changed\n');
    write(root, '.work/A/build.md', handoff(['src/a.mjs']));
    const r = f('flow', 'end', 'build', '--status', 'DONE');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /names no territory for slice-builder/);
    assert.match(r.stderr, /deploy\/run\.sh/, 'the file is still the step\'s to list');
});
