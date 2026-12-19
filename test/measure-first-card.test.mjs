// The judge is asked to measure first where it is called (field report, December, point 13): every verdict was unmeasured.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { itemState, next } from '../lib/flow.mjs';
import { story, tmp } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');

test('the card that calls the judging step asks for flow measured; other cards do not; next says it is the verdict step', () => {
    const root = tmp();
    fs.writeFileSync(path.join(root, 'routing.json'), JSON.stringify({ items: { A: { deps: [], route: [], gates: [] } } }));
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8' });
    f('flow', 'open', 'A');
    assert.doesNotMatch(f('flow', 'next').stdout, /measure first/);
    for (const s of ['open', 'map', 'red', 'build']) {
        f('flow', 'start', s);
        f('flow', 'end', s, '--status', 'DONE', '--tokens', '1');
    }
    const card = f('flow', 'next').stdout;
    assert.match(card, /CALL proof-inspector/);
    assert.match(card, /measure first: proof-inspector runs the checks itself \(facet check --item A\), then records it — facet flow measured --item A — and only then reads the handoffs; a verdict without it is recorded as unmeasured/);

    const s = story();
    s.open('B', [{ id: 'build', agent: 'b' }, { id: 'proof', agent: 'i', verdict: true }]);
    s.run('B', 'build', 'b');
    assert.equal(next(itemState(s.events, 'B')).verdict, true, 'facet drive records the verdict of such a step');
});
