// A forecast does not start in the past (field report, December: a passed schedule.start dated every session before today).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { tmp } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('a passed schedule.start gives way to today; one still ahead is kept; --start is taken as given', () => {
    const root = tmp();
    fs.writeFileSync(path.join(root, 'routing.json'), JSON.stringify({ items: { A: { deps: [], route: [], gates: [], version: 'v1' } } }));
    const today = new Date().toISOString().slice(0, 10);
    const plan = (start, ...a) => {
        fs.writeFileSync(path.join(root, 'facet.json'), JSON.stringify({ routing: 'routing.json', schedule: { start } }));
        return JSON.parse(spawnSync(process.execPath, [CLI, 'plan', '--json', ...a], { cwd: root, encoding: 'utf-8' }).stdout);
    };
    const past = plan('2020-01-06');
    assert.ok(past.sessions[0].date >= today, `${past.sessions[0].date} is not before ${today}`);
    assert.ok(past.forecast[0].likely >= today);
    const ahead = plan('2999-01-04');
    assert.ok(ahead.sessions[0].date >= '2999-01-04');
    assert.ok(plan('2020-01-06', '--start', '2020-01-06').sessions[0].date < today, 'an explicit --start is the person\'s');
});
