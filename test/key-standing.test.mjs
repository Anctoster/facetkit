// Plan 3.1: a key retired or expired still vouches for what it signed before; a revoked key only for what a
// commit held before the revocation — a stated time proves nothing once the key may be in other hands.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signatureReport } from '../lib/journal.mjs';
import { eventVerifiers, judgeSignatures, keyStanding, newKey, sign } from '../lib/sign.mjs';

const k = newKey();
const entry = (extra = {}) => ({ id: k.id, pub: k.pub, name: 'ann', role: 'writer', ...extra });

test('standing: retired and expired by the stated time; revoked by the commit time', () => {
    assert.equal(keyStanding(entry()), 'ok');
    const retired = entry({ status: 'retired', retiredAt: '2026-12-01T00:00:00Z' });
    assert.equal(keyStanding(retired, { at: '2026-11-30T10:00:00Z' }), 'ok');
    assert.equal(keyStanding(retired, { at: '2026-12-02T10:00:00Z' }), 'retired');
    assert.equal(keyStanding(retired, {}), 'retired', 'no time: not vouched');
    assert.equal(keyStanding(entry({ expires: '2027-01-01T00:00:00Z' }), { at: '2027-01-02T00:00:00Z' }), 'expired');
    const revoked = entry({ status: 'revoked', revokedAt: '2026-12-01T00:00:00Z' });
    assert.equal(keyStanding(revoked, { at: '2026-11-01T00:00:00Z' }), 'revoked', 'a stated time is not enough');
    assert.equal(keyStanding(revoked, { committedAt: '2026-11-15T12:00:00+01:00' }), 'ok');
    assert.equal(keyStanding(revoked, { committedAt: '2026-12-03T00:00:00Z' }), 'revoked');
});

test('signatures on records: a lapsed key is neither trusted nor tampering', () => {
    const digest = 'abc';
    const sig = sign(k, digest);
    const trust = { keys: [entry({ status: 'retired', retiredAt: '2026-12-01T00:00:00Z' })] };
    assert.equal(judgeSignatures(digest, [sig], trust, { at: '2026-11-30T00:00:00Z' }).authentic, true);
    const late = judgeSignatures(digest, [sig], trust, { at: '2026-12-05T00:00:00Z' });
    assert.deepEqual([late.authentic, late.bad, late.rows[0].state], [false, 0, 'retired']);
});

test('journal: an event signed after the key was retired is lapsed; one before is signed; a forged one is bad', () => {
    const trust = { keys: [entry({ status: 'retired', retiredAt: '2026-12-01T00:00:00Z' })] };
    const ev = (id, at) => ({ id, at, sg: { k: k.id, s: sign(k, id).sig } });
    const r = signatureReport([ev('a1', '2026-11-30T00:00:00Z'), ev('b2', '2026-12-02T00:00:00Z'), { id: 'c3', at: '2026-11-01T00:00:00Z', sg: { k: k.id, s: sign(k, 'other').sig } }], eventVerifiers(trust));
    assert.deepEqual([r.signed, r.lapsed, r.bad], [1, 1, 1]);
    const revoked = { keys: [entry({ status: 'revoked', revokedAt: '2026-12-01T00:00:00Z' })] };
    const committed = signatureReport([ev('a1', '2026-11-30T00:00:00Z')], eventVerifiers(revoked, { committedAt: () => '2026-11-30T09:00:00Z' }));
    const notYet = signatureReport([ev('a1', '2026-11-30T00:00:00Z')], eventVerifiers(revoked, { committedAt: () => null }));
    assert.deepEqual([committed.signed, notYet.lapsed], [1, 1]);
});
