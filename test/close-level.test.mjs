// `flow close --level N` asks for more than the project requires, never for less.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { closedItems, readJournal } from '../lib/journal.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('flow close --level below what the project requires is refused, before and after the steps are done', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { required: 2, checks: { unit: 'node -e 0' } } }));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    assert.equal(f('flow', 'open', 'A', '--route', '', '--force').status, 0);
    for (const level of ['0', '1']) {
        const r = f('flow', 'close', '--item', 'A', '--force', '--level', level);
        assert.equal(r.status, 1);
        assert.match(r.stderr, new RegExp(`--level ${level} is below what the project requires \\(L2\\)`));
    }
    assert.match(f('flow', 'close', '--item', 'A', '--force', '--level', 'low').stderr, /whole number from 0 to 4/);
    assert.match(f('flow', 'close', '--item', 'A', '--force', '--level', '3').stderr, /needs L3/, 'more may be asked');
    assert.deepEqual(closedItems(readJournal(path.join(root, '.facet', 'journal'))), []);
});
