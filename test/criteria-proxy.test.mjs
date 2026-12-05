// Field report 38, 46: the tests measured something else than what the person saw. A criterion says so
// openly (`proxy`), and a list with a proxy holds a criterion the requester judges — the complaint itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gateCriteria } from '../lib/criteria.mjs';

const tip = { id: 'C1', text: 'the tip does not cover the highlight', check: 'accept', by: 'build', proxy: 'the tip box and the highlight box do not overlap in the DOM' };

test('a proxy without a criterion the requester judges is refused; with one it is accepted', () => {
    const bad = gateCriteria([tip]);
    assert.equal(bad.length, 1);
    assert.match(bad[0].why, /C1 measures a proxy \(the tip box and the highlight box do not overlap in the DOM\): add a criterion the requester judges — "\[user\]" — for the complaint itself/);
    assert.deepEqual(gateCriteria([tip, { id: 'C2', text: 'on the phone in landscape the highlight sits on the flat', check: '[user]', by: 'build' }]), []);
    assert.deepEqual(gateCriteria([tip, { id: 'C2', text: 'highlight on the flat', check: '[look: frame 12 at 915×412]', by: 'build' }]), [], '[look: …] is judged by a person too');
});

test('an empty proxy is refused: say what is measured instead, or leave it out', () => {
    assert.match(gateCriteria([{ ...tip, proxy: ' ' }, { id: 'C2', text: 'x', check: '[user]', by: 'build' }])[0].why, /"proxy" says what the check measures instead/);
});
