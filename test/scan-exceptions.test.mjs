// Plan 3.3: an exception to the scan is a record — a finding's kind and place, a reason, a person, an end.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { scanExceptions } from '../lib/sarif.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('an exception counts until its end; the latest per kind and place; for its item or the whole project', () => {
    const w = (extra) => ({ kind: 'scan.waiver', finding: 'secret', where: 'test/fixtures/key.mjs', reason: 'a fake key', by: 'ann', scope: 'item', item: 'A', expires: '2027-01-01T00:00:00.000Z', ...extra });
    const events = [w({}), w({ where: 'docs/x.md', scope: 'project', item: undefined, expires: '2026-12-01T00:00:00.000Z' }), w({ item: 'B' })];
    const a = scanExceptions(events, 'A', '2026-12-06T00:00:00.000Z');
    assert.deepEqual(a.map((x) => [x.where, x.active]), [['test/fixtures/key.mjs', true], ['docs/x.md', false]], 'B\'s exception is not A\'s; the project one has ended');
    assert.equal(scanExceptions(events, 'A', '2027-02-01T00:00:00.000Z').filter((x) => x.active).length, 0, 'after its end it no longer counts');
    assert.deepEqual(scanExceptions([w({}), w({ expires: '2026-12-02T00:00:00.000Z' })], 'A', '2026-12-06T00:00:00.000Z').map((x) => x.active), [false], 'the latest decides');
});

test('cli: a person excepts a finding until a date; the scan counts it apart and the close would list it; agents and endless ones are refused', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal' }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    write(root, 'test/fixtures/key.mjs', "export const fake = 'AKIAABCDEFGHIJKLMNOP';\n");
    const before = f('scan');
    assert.equal(before.status, 1, before.stdout);
    const kind = /block +(\S+) +test\/fixtures\/key\.mjs/.exec(before.stdout)?.[1];
    assert.ok(kind, before.stdout);
    const soon = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    assert.match(f('scan', 'waive', kind, 'test/fixtures/key.mjs', '--by', 'slice-builder', '--reason', 'x', '--expires', soon).stderr, /not an agent/);
    assert.match(f('scan', 'waive', kind, 'test/fixtures/key.mjs', '--by', 'ann', '--reason', 'x', '--expires', '2099-01-01').stderr, /at most 180 days ahead/);
    assert.match(f('scan', 'waive', kind, 'test/fixtures/key.mjs', '--by', 'ann', '--expires', soon).stderr, /--reason/);
    const ok = f('scan', 'waive', kind, 'test/fixtures/key.mjs', '--by', 'ann', '--reason', 'a fake key for the parser tests', '--expires', soon);
    assert.equal(ok.status, 0, ok.stderr);
    const after = f('scan');
    assert.equal(after.status, 0, after.stdout);
    assert.match(after.stdout, /0 blocking · 1 excepted/);
    assert.match(after.stdout, new RegExp(`excepted +${kind} +test/fixtures/key\\.mjs:1 .*\\(by ann until ${soon}\\)`));
    assert.match(f('scan', 'waivers').stdout, /test\/fixtures\/key\.mjs .* by ann .* — a fake key for the parser tests/);
    write(root, 'src/other.mjs', "export const leak = 'AKIAZZZZZZZZZZZZZZZZ';\n");
    assert.equal(f('scan').status, 1, 'another place is not excepted');
});
