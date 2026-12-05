// The watch over a running step (plan 0.9, field report VIS: ≈ 33 h of December went to steps that hung
// with nobody told). A step is watched by what it does, not by what its agent says: the agents left a
// checkpoint in about a quarter of their steps, so "no checkpoint for 30 minutes" would always be red.
// Activity is a journal event of the item, a command started or finished, a file the step changed.
// A command still inside its time limit, whose process is alive, is activity for as long as it runs.

/** Thresholds, pilot values: silence before a step is called stalled, and a duration far beyond its usual one. */
export const WATCH = { silentMin: 30, factor: 3, minSamples: 5 };

const alive = (pid) => {
    if (!Number.isInteger(pid)) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch (e) {
        return e.code === 'EPERM';
    }
};

/** The median duration, in minutes, of each step id over the closed items (only those with at least `min` samples). */
export function medians(states, { min = WATCH.minSamples } = {}) {
    const by = {};
    for (const st of states) for (const s of st.steps) if (s.startedAt && s.endedAt) (by[s.id] ??= []).push((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60000);
    const out = {};
    for (const [id, xs] of Object.entries(by)) {
        if (xs.length < min) continue;
        xs.sort((a, b) => a - b);
        out[id] = xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2;
    }
    return out;
}

/**
 * How a running step stands. `events`: the item's journal events; `ledger`: its command ledger;
 * `fileTimes`: modification times (ms) of the files the step changed. Returns
 * { state: 'ok' | 'long' | 'stalled', silentMin, openMin, running, why }.
 */
export function watchStep(step, { events = [], ledger = [], fileTimes = [], now = Date.now(), median = null, limits = WATCH, isAlive = alive } = {}) {
    if (!step || step.status !== 'running' || !step.startedAt) return null;
    const from = Date.parse(step.startedAt);
    const after = (t) => Number.isFinite(t) && t >= from;
    const times = [from];
    for (const e of events) if (e.kind !== 'step.stall' && after(Date.parse(e.at))) times.push(Date.parse(e.at)); // the watch's own record is not the step's activity
    for (const e of ledger) if (after(Date.parse(e.at))) times.push(Date.parse(e.at));
    for (const t of fileTimes) if (after(t)) times.push(t);
    // a command started and not finished: running while its process lives and its limit has not passed
    const starts = ledger.filter((e) => e.kind === 'start' && after(Date.parse(e.at)));
    const ends = ledger.filter((e) => e.kind === 'run' && after(Date.parse(e.at)));
    const open = starts.filter((s) => !ends.some((r) => r.cmd === s.cmd && Date.parse(r.at) >= Date.parse(s.at)));
    const running = open
        .map((s) => ({ cmd: s.cmd, min: (now - Date.parse(s.at)) / 60000, limitMin: (s.limit ?? 300) / 60, alive: isAlive(s.pid) }))
        .find((r) => r.alive && r.min <= r.limitMin + 1) ?? null;
    if (running) times.push(now);
    const last = Math.max(...times);
    const silentMin = (now - last) / 60000;
    const openMin = (now - from) / 60000;
    const round = (x) => Math.round(x);
    if (silentMin >= limits.silentMin) {
        const died = open.find((r) => !isAlive(r.pid));
        return { state: 'stalled', silentMin, openMin, running: null, why: `no command, event or file change for ${round(silentMin)} min${died ? ` — "${died.cmd}" started and never finished, its process is gone` : ''}: look at the agent's process; end the step BLOCKED if it hangs` };
    }
    if (median && openMin > limits.factor * Math.max(median, 1)) return { state: 'long', silentMin, openMin, running, why: `open ${round(openMin)} min, ${(openMin / Math.max(median, 1)).toFixed(1)}× the usual ${round(median)} min of this step` };
    return { state: 'ok', silentMin, openMin, running, why: running ? `running ${running.cmd} (${round(running.min)} of ${round(running.limitMin)} min)` : `last activity ${round(silentMin)} min ago` };
}
