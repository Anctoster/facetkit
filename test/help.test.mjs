// `--help` and `-h` show the usage and run nothing (field report, December: `facet check --help` ran every check).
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
    // a check that leaves a mark when it runs
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { checks: { unit: `node -e "require('fs').writeFileSync('ran.txt','x')"` } } }));
    write(root, 'facet.items.json', '{}');
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8' });
    return { root, f };
}

test('check --help, check -h and help check print the usage; the check does not run and nothing is recorded', () => {
    const { root, f } = project();
    for (const args of [['check', '--help'], ['check', '-h'], ['help', 'check'], ['check', 'unit', '--item', 'A', '--help']]) {
        const r = f(...args);
        assert.equal(r.status, 0, args.join(' '));
        assert.match(r.stdout, /^facet check — usage only, nothing was run:/, args.join(' '));
        assert.match(r.stdout, /check \[NAME…\] \[--item ID\] \[--stale\]/);
    }
    assert.equal(fs.existsSync(path.join(root, 'ran.txt')), false, 'the check did not run');
    assert.equal(fs.existsSync(path.join(root, '.facet')), false, 'no journal was written');
    // without --help it does run: the test above is not passing by accident
    f('check', 'unit', '--item', 'A');
    assert.equal(fs.existsSync(path.join(root, 'ran.txt')), true);
});

test('flow sub-commands: the sub-command\'s usage, the list of the others; an unknown command exits 2', () => {
    const { f } = project();
    const end = f('flow', 'end', 'build', '--help');
    assert.equal(end.status, 0);
    assert.match(end.stdout, /facet flow end:\n {2}flow end <step> --status DONE\|BLOCKED\|NEEDS-USER\|INTERRUPTED/);
    assert.match(f('flow', '--help').stdout, /sub-commands: open, next, start, end/);
    const all = f('-h');
    assert.equal(all.status, 0);
    assert.match(all.stdout, /^facet — commands/);
    assert.match(all.stdout, /facet run \[--item ID\] \[--timeout S\] -- CMD/);
    const bad = f('nosuch', '--help');
    assert.equal(bad.status, 2);
    assert.match(bad.stdout, /unknown command "nosuch"/);
});

test('a --help after "--" belongs to the command run, not to facet', () => {
    const { root, f } = project();
    write(root, 'mark.js', "require('fs').writeFileSync('ran.txt', process.argv.slice(2).join(' '))");
    const r = f('run', '--', process.execPath, 'mark.js', '--help');
    assert.doesNotMatch(r.stdout, /usage only/);
    assert.equal(fs.readFileSync(path.join(root, 'ran.txt'), 'utf-8'), '--help', 'the command got its own --help');
});

test('the usage is the command\'s own comment, not code after a "/**" inside a string', () => {
    const r = project().f('handoff', '--help');
    assert.match(r.stdout, /handoff check <step\|file> \[--item ID\]/);
    assert.doesNotMatch(r.stdout, /readJson|const file/);
});
