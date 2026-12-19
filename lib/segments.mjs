// Which step changed which file (field report, December: "wrong file attribution between steps").
//
// A mark is the state of the working tree at a moment: the commit HEAD points at and, for every uncommitted
// file, the hash of its content. One is recorded at every step start and end, every attempt, every kind of step
// (design, an assist, a step started out of turn) and at every owner action. Between two marks the tree changed
// in some files; that change is charged to the step that was running at the time — the one started last, so an
// assist started while its host waits is charged with its own work, not the host's. When no step ran, an owner action
// (`flow did`, by a person's name) is the person's, and otherwise the change goes to the step that starts next if it ran before
// (a restart after BLOCKED, NEEDS-USER or a rework keeps what happened meanwhile, as before marks: an agent between
// steps is not a person) and to nobody before a step's first start. A step's own files are the files changed in
// the intervals charged to it, apart from the ones it left as they were before it first touched them (an undo).
//
// The state of a file is its content, not whether it is committed: committing a file changes nothing, so an early
// commit of another step's files is not charged to anyone.
//
// In the journal a mark is stored as the change from the mark before it: { head, set: { file: hash }, gone: [file] };
// the first mark, and the one after a mark too large to write (lost), holds the whole state (full).
import { spawnSync } from 'node:child_process';
import { contentHashes, workingChanges } from './handoff.mjs';

/** Above this many changed entries a mark is not written in full: it is recorded as lost and attribution falls back. */
const MAX_ENTRIES = 20000;
const key = (item, step) => `${item}\u0000${step}`;

/** The current state of the tree: { head, files: { file: hash } }; null outside git or before the first commit. */
export function stateNow(root) {
    const head = spawnSync('git', ['rev-parse', '--verify', '-q', 'HEAD'], { cwd: root, encoding: 'utf-8' });
    if (head.status !== 0) return null;
    return { head: head.stdout.trim(), files: contentHashes(root, workingChanges(root)) };
}

/** The mark to record now, as the change from the last mark of the journal; null outside git. */
export function markNow(root, events) {
    const now = stateNow(root);
    if (!now) return null;
    const prev = lastState(events);
    // after a lost mark, or at the first one, the whole state is written: from it on the folded state is known again
    const full = !prev || prev.files === null;
    const before = full ? {} : prev.files;
    const set = Object.fromEntries(Object.entries(now.files).filter(([f, h]) => before[f] !== h));
    const gone = Object.keys(before).filter((f) => !(f in now.files));
    if (Object.keys(set).length + gone.length > MAX_ENTRIES) return { head: now.head, lost: true };
    return { head: now.head, ...(full ? { full: true } : {}), ...(Object.keys(set).length ? { set } : {}), ...(gone.length ? { gone } : {}) };
}

/** The state each mark of the journal stands for, folded from the changes: [{ index, head, files }] (files null when lost). */
export function marksOf(events) {
    const out = [];
    let files = null;
    events.forEach((e, index) => {
        const m = e.mark;
        if (!m || typeof m !== 'object' || !m.head) return;
        if (m.lost) files = null;
        else if (m.full) files = { ...(m.set ?? {}) };
        else if (files !== null) {
            files = { ...files, ...(m.set ?? {}) };
            for (const f of m.gone ?? []) delete files[f];
        }
        // a change from an unknown state is unknown too, until a mark holds the whole state again
        out.push({ index, head: m.head, files });
    });
    return out;
}
const lastState = (events) => marksOf(events).at(-1) ?? null;

/** The blob each (commit, file) holds, 'deleted' when it holds none: one git call for all. */
function blobsAt(root, pairs) {
    const want = [...new Set(pairs.filter(([, f]) => !f.includes('\n')).map(([c, f]) => `${c}:${f}`))];
    const out = new Map();
    if (!want.length) return out;
    const r = spawnSync('git', ['cat-file', '--batch-check=%(objectname) %(objecttype)'], { cwd: root, encoding: 'utf-8', input: `${want.join('\n')}\n`, maxBuffer: 64 * 1024 * 1024 });
    const lines = (r.stdout ?? '').split('\n');
    want.forEach((w, i) => {
        const [id, type] = (lines[i] ?? '').split(' ');
        out.set(w, type === 'blob' ? id : 'deleted');
    });
    return out;
}

/**
 * The intervals of the journal and who each is charged to: [{ from, to, owner }] where from and to are states
 * ({ head, files }, to null for "now") and owner is the key of the step that ran, or null.
 */
function intervals(events, now) {
    const marks = new Map(marksOf(events).map((m) => [m.index, m]));
    const running = [];
    const started = new Set();
    const out = [];
    let prev = null;
    events.forEach((e, i) => {
        const m = marks.get(i);
        if (m) {
            const k = e.kind === 'step.start' && e.item && e.step ? key(e.item, e.step) : null;
            // the step that ran, whatever is recorded meanwhile. With none running: an owner action is the person's, by
            // name; a change before a step starts again — after a BLOCKED, a NEEDS-USER, a rework — stays that step's, as
            // before marks (an agent between steps is not a person); before a step's first start it is not its
            const owner = running.at(-1) ?? (e.kind === 'owner.done' ? null : k && started.has(k) ? k : null);
            if (prev) out.push({ from: prev, to: m, owner });
            prev = m;
        }
        if (e.kind === 'step.start' && e.item && e.step) started.add(key(e.item, e.step));
        if (e.kind === 'step.start' && e.item && e.step) {
            const k = key(e.item, e.step);
            const at = running.indexOf(k);
            if (at >= 0) running.splice(at, 1);
            running.push(k);
        } else if (e.kind === 'step.end' && e.item && e.step) {
            const at = running.indexOf(key(e.item, e.step));
            if (at >= 0) running.splice(at, 1);
        } else if (e.kind === 'item.close' && e.item) {
            for (let j = running.length - 1; j >= 0; j--) if (running[j].startsWith(`${e.item}\u0000`)) running.splice(j, 1);
        }
    });
    if (prev && now) out.push({ from: prev, to: now, owner: running.at(-1) ?? null });
    return out;
}

/**
 * The files a step of an item changed itself, by its intervals: { complete, files }. complete is false when a run of
 * the step started without a mark (a journal from before marks, a lost mark, outside git): the caller decides by
 * the older rule then. `now` is the current state (stateNow), so a running step's last interval reaches the present.
 */
export function stepFiles(root, events, item, step, now = stateNow(root)) {
    const starts = events.filter((e) => e.kind === 'step.start' && e.item === item && e.step === step);
    if (!now || !starts.length || starts.some((e) => !e.mark?.head || e.mark.lost)) return { complete: false, files: [] };
    const all = intervals(events, now);
    const mine = all.filter((x) => x.owner === key(item, step));
    if (mine.some((x) => x.from.files === null || x.to.files === null)) return { complete: false, files: [] };
    // which files each interval may have changed: the uncommitted ones on either side, and what a commit between them changed
    const heads = new Map();
    const touched = mine.map((x) => {
        const fs_ = new Set([...Object.keys(x.from.files), ...Object.keys(x.to.files)]);
        if (x.from.head !== x.to.head) {
            const k = `${x.from.head}..${x.to.head}`;
            if (!heads.has(k)) heads.set(k, spawnSync('git', ['-c', 'core.quotePath=false', 'diff', '--name-only', '-z', '--no-renames', x.from.head, x.to.head], { cwd: root, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 }).stdout?.split('\0').filter(Boolean) ?? []);
            for (const f of heads.get(k)) fs_.add(f);
        }
        return [...fs_];
    });
    // the committed content of the files no mark holds, all at once
    const pairs = [];
    mine.forEach((x, i) => {
        for (const f of touched[i]) {
            if (!(f in x.from.files)) pairs.push([x.from.head, f]);
            if (!(f in x.to.files)) pairs.push([x.to.head, f]);
        }
    });
    for (const f of new Set(touched.flat())) if (!(f in now.files)) pairs.push([now.head, f]);
    const blobs = blobsAt(root, pairs);
    const state = (s, f) => (f in s.files ? s.files[f] : blobs.get(`${s.head}:${f}`) ?? 'deleted');
    // each file once, with the state it had before the step first changed it
    const before = new Map();
    mine.forEach((x, i) => {
        for (const f of touched[i]) if (!before.has(f) && state(x.from, f) !== state(x.to, f)) before.set(f, state(x.from, f));
    });
    const files = [...before].filter(([f, was]) => state(now, f) !== was).map(([f]) => f).sort();
    return { complete: true, files };
}
