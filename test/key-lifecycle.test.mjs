// Plan 3.1: retire, revoke and rotate keys without losing what they signed before.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

function project() {
    const root = tmp();
    const keys = tmp('facetkit-keys-');
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { signEvents: 'on' } }));
    write(root, 'facet.items.json', '{}');
    const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: root, encoding: 'utf-8' });
    git('init', '-q');
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann', FACET_KEYS: keys } });
    const commit = (m) => {
        git('add', '-A');
        git('commit', '-qm', m);
    };
    return { root, f, git, commit, keys };
}
const idOf = (out) => /key ([0-9a-f]{16}) written/.exec(out)?.[1];

test('cli: a revoked key keeps the events a commit held before; it vouches for nothing after', () => {
    const { f, commit } = project();
    const id = idOf(f('key', 'new').stdout);
    assert.ok(id);
    f('key', 'trust', '--name', 'ann', '--role', 'writer');
    commit('trust');
    f('flow', 'open', 'A', '--route', '', '--force');
    commit('journal');
    assert.match(f('journal').stdout, /signed by trusted keys/);
    assert.match(f('key', 'revoke', id).stderr, /--reason/);
    const r = f('key', 'revoke', id, '--reason', 'laptop lost');
    assert.match(r.stdout, /revoked at .* not in force until you commit/);
    commit('revoke');
    f('flow', 'start', 'open', '--force', '--reason', 'after the revocation, signed by the lost key');
    const j = f('journal').stdout;
    assert.match(j, /signed by trusted keys/, 'what a commit held before still counts');
    assert.match(j, /1 signed by a key after it was retired, expired or revoked/);
    assert.match(f('key').stdout, new RegExp(`${id} .* revoked \\d{4}-\\d{2}-\\d{2} \\(laptop lost\\)`));
    assert.match(f('key', 'revoke', id, '--reason', 'again').stderr, /revoked already/);
});

test('cli: rotate makes a new key in the old one\'s role and retires the old one, pointing at the new', () => {
    const { f, commit, keys } = project();
    const old = idOf(f('key', 'new').stdout);
    f('key', 'trust', '--name', 'ann', '--role', 'witness');
    commit('trust');
    // the new key must be the one this machine signs with: rotate writes it beside the old; point FACET_KEY at it
    const r = f('key', 'rotate');
    assert.equal(r.status, 0, r.stderr);
    const fresh = /new key ([0-9a-f]{16})/.exec(r.stdout)[1];
    assert.match(r.stdout, new RegExp(`trusted as ann \\(witness\\); ${old} retired, replaced by it`));
    commit('rotate');
    const list = f('key').stdout;
    assert.match(list, new RegExp(`${fresh} +ann +witness .* active`));
    assert.match(list, new RegExp(`${old} +ann +witness .* retired \\d{4}-\\d{2}-\\d{2} → ${fresh}`));
    assert.deepEqual(fs.readdirSync(keys).filter((x) => x.endsWith('.pem')), [`${fresh}.pem`], 'this machine signs with the new key');
    assert.deepEqual(fs.readdirSync(path.join(keys, 'retired')), [`${old}.pem`], 'the old one is kept, aside');
    f('flow', 'open', 'B', '--route', '', '--force');
    assert.doesNotMatch(f('journal').stdout, /after it was retired/, 'events after the rotation are signed by the new key');
});
