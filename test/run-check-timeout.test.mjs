// `facet run` of a registered check's command keeps that check's time limit (field report, December, point 19).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('the command of a registered check gets its time limit; --timeout still decides; another command keeps 300 s', () => {
    const root = tmp();
    write(root, 'wait.js', 'setTimeout(() => {}, 2500)');
    write(root, 'facet.json', JSON.stringify({ govern: { checks: { slow: { run: 'node  wait.js', timeout: 2 }, plain: 'node wait.js --plain' } } }));
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8' });
    const slow = f('run', '--', 'node', 'wait.js');
    assert.match(slow.stdout, /run: this is the registered check "slow" — its time limit, 2 s;/);
    assert.equal(slow.status, 124, 'cut at the check\'s 2 s, not at 300');
    const longer = f('run', '--timeout', '1', '--', 'node', 'wait.js');
    assert.match(longer.stdout, /--timeout 1 s is shorter than the 2 s the check "slow" is given/);
    const plain = f('run', '--', 'node', 'wait.js', '--plain');
    assert.match(plain.stdout, /registered check "plain" — its time limit, 600 s \(it sets none: the default of facet check\)/);
    assert.equal(plain.status, 0);
    assert.doesNotMatch(f('run', '--', 'node', '-e', '0').stdout, /registered check/);
});
