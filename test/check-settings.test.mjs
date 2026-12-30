// H2 where the checks are set up in package.json: the kit's settings there and the scripts the checks run are check files; the
// rest of that file is ordinary work.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkSettings } from '../lib/handoff.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const PKG = {
    name: 'app',
    scripts: { test: 'npm run unit -- --quiet', unit: 'node --test', preunit: 'node prepare.mjs', dev: 'vite' },
    facetkit: { journal: '.facet/journal', govern: { checks: { unit: 'npm test' } } },
};

test('settings: the kit block and the scripts the checks reach, through each other and their hooks', () => {
    const of = (change, options = { commands: ['npm test'] }) => {
        const p = structuredClone(PKG);
        change(p);
        return checkSettings(JSON.stringify(p), options);
    };
    const was = of(() => {});
    assert.equal(of((p) => { p.dependencies = { x: '1' }; }), was);
    assert.equal(of((p) => { p.scripts.dev = 'vite --host'; }), was);
    assert.equal(of((p) => { p.scripts.lint = 'eslint .'; }), was);
    assert.notEqual(of((p) => { p.scripts.unit = 'true'; }), was, 'called by the script the check runs');
    assert.notEqual(of((p) => { p.scripts.preunit = 'true'; }), was, 'its hook');
    assert.notEqual(of((p) => { p.scripts.posttest = 'true'; }), was, 'a hook that was not there');
    assert.notEqual(of((p) => { p.facetkit.govern.required = 0; }), was);
    assert.equal(of((p) => { p.facetkit.govern.required = 0; }, { commands: ['npm test'], kit: false }), checkSettings(JSON.stringify(PKG), { commands: ['npm test'], kit: false }), 'settings kept in facet.json: the block here is not read');
    for (const c of ['npm run unit', 'npm --silent run unit', 'pnpm unit', 'yarn run unit', 'npm run --silent unit -- a']) assert.match(checkSettings(JSON.stringify(PKG), { commands: [c] }), /node --test/, c);
    assert.equal(checkSettings('{'), null);
});

function project(facetJson = false) {
    const root = tmp();
    const pkg = structuredClone(PKG);
    if (facetJson) {
        write(root, 'facet.json', JSON.stringify(pkg.facetkit));
        delete pkg.facetkit;
    }
    write(root, 'package.json', JSON.stringify(pkg, null, 2));
    write(root, 'facet.items.json', '{}');
    write(root, '.gitignore', '.facet/\n.work/\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    const edit = (change) => {
        const p = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8'));
        change(p);
        write(root, 'package.json', JSON.stringify(p, null, 2));
    };
    assert.equal(f('flow', 'open', 'A', '--route', '', '--force').status, 0);
    assert.equal(f('flow', 'start', 'build', '--force').status, 0);
    return { root, f, edit, end: () => f('flow', 'end', 'build', '--status', 'DONE') };
}

test('cli: a build that changes the check in package.json is refused; a dependency is its own work; an approval covers it', () => {
    const { f, edit, end } = project();
    edit((p) => { p.facetkit.govern.checks.unit = 'true'; });
    const r = end();
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /H2 build changed the checks it is judged by: package\.json \(the settings of the kit, or a script the checks run\)/);
    edit((p) => { p.facetkit.govern.checks.unit = 'npm test'; p.dependencies = { x: '1' }; });
    assert.doesNotMatch(end().stderr, /H2/);
    f('flow', 'start', 'build', '--force');
    edit((p) => { p.scripts.unit = 'true'; });
    assert.match(end().stderr, /H2/);
    assert.equal(f('approve', 'check-files:build', '--item', 'A', '--by', 'ann', '--note', 'ok').status, 0);
    assert.doesNotMatch(end().stderr, /H2/);
});

test('cli: with the settings in facet.json a script the checks run is guarded as well', () => {
    const { edit, end } = project(true);
    edit((p) => { p.scripts.test = 'true'; });
    assert.match(end().stderr, /H2 build changed the checks[^\n]*package\.json/);
});

test('cli: a setting that is no command counts too — in the block that is in use', () => {
    const own = project();
    own.edit((p) => { p.facetkit.govern.required = 0; });
    assert.match(own.end().stderr, /H2/);
    const other = project(true);
    other.edit((p) => { p.facetkit = { govern: { required: 0 } }; });
    assert.doesNotMatch(other.end().stderr, /H2/, 'facet.json is in use: the block in package.json is read by nobody');
});

test('cli: a step started before this was recorded is compared with the commit its item opened on', () => {
    const { root, f, edit, end } = project();
    const dir = path.join(root, '.facet', 'journal');
    let stripped = 0;
    for (const name of fs.readdirSync(dir)) {
        const file = path.join(dir, name);
        const text = fs.readFileSync(file, 'utf-8');
        const old = text.replace(/"settings":"[^"]*",?/g, () => (stripped++, ''));
        if (old !== text) fs.writeFileSync(file, old);
    }
    assert.equal(stripped, 1);
    edit((p) => { p.dependencies = { x: '1' }; });
    assert.doesNotMatch(end().stderr, /H2/);
    f('flow', 'start', 'build', '--force');
    edit((p) => { p.scripts.unit = 'true'; });
    assert.match(end().stderr, /H2 build changed the checks[^\n]*package\.json/);
});
