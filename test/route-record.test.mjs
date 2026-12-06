// Plan 3.4b: the model of a step from the agent's record on this kind of task, and the item's risk.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matrix, observations } from '../lib/evalx.mjs';
import { barFor, compareRoutes, route } from '../lib/router.mjs';
import { story } from './helpers.mjs';

const row = (agent, model, n, low, high, tokens = 1000) => ({ agent, model, n, low, high, tokens });

test('route: the record on this class decides when it is long enough; otherwise the record over all tasks', () => {
    const rows = [row('builder', 'haiku', 20, 0.5, 0.7)];
    const classRows = [row('builder', 'haiku', 8, 0.8, 0.97)];
    const onFix = route({ agent: 'builder', base: 'sonnet', rows, classRows, taskClass: 'fix' });
    assert.equal(onFix.model, 'haiku');
    assert.match(onFix.reason, /on "fix"/);
    assert.equal(route({ agent: 'builder', base: 'sonnet', rows, classRows: [row('builder', 'haiku', 3, 0.9, 1)], taskClass: 'fix' }).model, 'sonnet', 'three items on the class are not a record');
});

test('route: the bar rises with risk; a judging step at high risk never goes cheaper', () => {
    const classRows = [row('inspector', 'haiku', 10, 0.75, 0.95)];
    assert.equal(barFor('high'), 0.85);
    assert.equal(route({ agent: 'inspector', base: 'sonnet', classRows, taskClass: 'fix', risk: 'normal' }).model, 'haiku');
    assert.equal(route({ agent: 'inspector', base: 'sonnet', classRows, taskClass: 'fix', risk: 'high' }).model, 'sonnet');
    const strong = [row('inspector', 'haiku', 30, 0.95, 1)];
    assert.match(route({ agent: 'inspector', base: 'sonnet', classRows: strong, taskClass: 'fix', risk: 'high', verdict: true }).reason, /judging step at high risk/);
    assert.equal(route({ agent: 'inspector', base: 'sonnet', classRows: strong, taskClass: 'fix', risk: 'high', verdict: false }).model, 'haiku');
});

test('route: a configured model that keeps failing at this kind of task goes one up', () => {
    const r = route({ agent: 'builder', base: 'haiku', classRows: [row('builder', 'haiku', 6, 0.2, 0.5)], taskClass: 'ui' });
    assert.deepEqual([r.model, r.up], ['sonnet', true]);
    assert.equal(route({ agent: 'builder', base: 'opus', classRows: [row('builder', 'opus', 6, 0.2, 0.5)], taskClass: 'ui' }).model, 'opus', 'nothing above the top');
});

test('observations: the class and risk of the item, and the culprit from the measured origin', () => {
    const s = story();
    s.open('F1', [{ id: 'red', agent: 'specifier' }, { id: 'build', agent: 'builder' }, { id: 'proof', agent: 'inspector', verdict: true }], { class: 'fix', risk: 'high' });
    s.run('F1', 'red', 'specifier');
    s.run('F1', 'build', 'builder');
    s.run('F1', 'proof', 'inspector');
    s.say({ kind: 'verdict', item: 'F1', verdict: 'REWORK', fixes: [{ agent: 'builder' }] });
    s.say({ kind: 'origin', item: 'F1', criterion: 'C1', step: 'red', agent: 'specifier', method: 'measured', cause: 'not-done', charged: true });
    s.say({ kind: 'verdict', item: 'F1', verdict: 'PASS', fixes: [] });
    s.say({ kind: 'item.close', item: 'F1' });
    const obs = observations(s.events);
    const of = (a) => obs.find((o) => o.agent === a);
    assert.deepEqual([of('specifier').taskClass, of('specifier').risk], ['fix', 'high']);
    assert.deepEqual([of('specifier').firstPass, of('builder').firstPass], [false, true], 'the origin, not the addressee of the return');
});

test('compareRoutes: the old route against the record, priced by median tokens', () => {
    const s = story();
    for (let i = 0; i < 6; i++) s.item(`I${i}`, { models: { builder: 'haiku' }, tokens: { builder: 1000 } });
    for (let i = 6; i < 12; i++) s.item(`I${i}`, { models: { builder: 'sonnet' }, tokens: { builder: 5000 } });
    const obs = observations(s.events);
    const rows = matrix(obs);
    const cmp = compareRoutes(obs.filter((o) => o.agent === 'builder'), { rows, ladder: ['haiku', 'sonnet', 'opus'], options: { minLow: 0.5 } });
    assert.equal(cmp.changed, 6, 'six sonnet runs move to haiku on its clean record');
    assert.equal(cmp.before, 36000);
    assert.equal(cmp.after, 12000);
});
