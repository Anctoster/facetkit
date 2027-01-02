// ci-verify leaves nothing in the project unless a file is asked for.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gitInit, tmp, write } from './helpers.mjs';

const KIT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GITHUB_') && k !== 'FACET_ITEM'));

test('without --out nothing is written and the next run sees the same change; --out writes the result', () => {
    const root = tmp();
    write(root, 'a.mjs', 'export const a = 1;\n');
    gitInit(root);
    write(root, 'a.mjs', 'export const a = 2;\n');
    const run = (...a) => spawnSync(process.execPath, [path.join(KIT, 'bin', 'facet.mjs'), 'ci-verify', '--test-cmd', 'node -e 0', ...a], { cwd: root, encoding: 'utf-8', env });
    const status = () => spawnSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf-8' }).stdout;
    for (let i = 0; i < 2; i++) {
        const r = run();
        assert.equal(r.status, 0, r.stderr);
        assert.match(r.stdout, /scan: 1 changed file\(s\)/);
        assert.equal(status(), ' M a.mjs\n');
    }
    run('--out', 'r.json');
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'r.json'), 'utf-8')).level, 'L2');
});

test('the GitHub Action asks for the file it uploads', () => {
    const action = fs.readFileSync(path.join(KIT, 'action.yml'), 'utf-8');
    assert.match(action, /--out facetkit-report\.json/);
    assert.match(action, /path: facetkit-report\.json/);
});
