// On Windows a file another process is opening or deleting cannot be read for a moment (EBUSY, EPERM).
// A writer that met that while checking its own lock concluded it had been taken over, and refused to
// append (CI, windows-latest, 20 writers at once). Contention is not a lost lock.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { lockFile, withJournalLock } from '../lib/journal.mjs';
import { tmp } from './helpers.mjs';

test('a lock file that is busy for a moment is still ours; a missing one is not', () => {
    const target = path.join(tmp(), 'journal');
    const read = fs.readFileSync;
    let busy = 3;
    try {
        withJournalLock(target, (lock) => {
            fs.readFileSync = (f, ...a) => {
                if (String(f) === lockFile(target) && busy-- > 0) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
                return read(f, ...a);
            };
            assert.equal(lock.held(), true, 'three busy reads, then the lock is read and is ours');
            fs.readFileSync = read;
            fs.renameSync(lockFile(target), `${lockFile(target)}.moved`);
            assert.equal(lock.held(), false, 'gone is gone');
        });
    } finally {
        fs.readFileSync = read;
    }
});
