// External scanners (plan 3.2): SARIF 2.1 results into the kit's evidence. The kit's own scan reads a change for
// secrets, forbidden paths, dangerous commands and injected instructions; dependencies, the whole history's secrets
// and code analysis belong to tools made for them. Their reports come in as evidence of a kind; the policy names
// the kinds a project needs (govern.scan.required) — a kind without a fresh report is not a pass.

/** Kinds a scanner's report may stand for, and the tool names that usually mean them. */
export const KIND_OF_TOOL = { gitleaks: 'secrets', trufflehog: 'secrets', 'detect-secrets': 'secrets', 'osv-scanner': 'dependencies', 'npm audit': 'dependencies', 'pip-audit': 'dependencies', trivy: 'dependencies', semgrep: 'code', codeql: 'code', bandit: 'code' };

/**
 * Findings of a SARIF 2.1 log, one row per result: { tool, rule, level, where, what }. A log that is not SARIF
 * 2.1 throws: a file that only looks like a report must not pass as one.
 */
export function readSarif(text) {
    let log;
    try {
        log = JSON.parse(text);
    } catch (error) {
        throw new Error(`not JSON (${error.message})`);
    }
    if (!/^2\.1/.test(String(log?.version ?? '')) || !Array.isArray(log.runs)) throw new Error('not a SARIF 2.1 log (version 2.1.x with runs)');
    const rows = [];
    const tools = [];
    for (const run of log.runs) {
        const tool = String(run?.tool?.driver?.name ?? 'unknown').trim();
        tools.push(tool);
        const rules = new Map((run?.tool?.driver?.rules ?? []).map((r) => [r.id, r]));
        for (const r of run?.results ?? []) {
            const loc = r?.locations?.[0]?.physicalLocation;
            const where = loc ? `${loc.artifactLocation?.uri ?? '?'}${loc.region?.startLine ? `:${loc.region.startLine}` : ''}` : '';
            // a result without a level takes its rule's default, then "warning" (SARIF 3.27.10)
            const level = r?.level ?? rules.get(r?.ruleId)?.defaultConfiguration?.level ?? 'warning';
            rows.push({ tool, rule: r?.ruleId ?? null, level, where, what: String(r?.message?.text ?? '').slice(0, 160) });
        }
    }
    return { tools: [...new Set(tools)], findings: rows };
}

/** The kind a report stands for: named, else by its tool; null when neither says. */
export function kindOf(tools, { named = null, map = {} } = {}) {
    if (named) return named;
    const all = { ...KIND_OF_TOOL, ...map };
    const kinds = [...new Set(tools.map((t) => all[t] ?? all[t.toLowerCase()]).filter(Boolean))];
    return kinds.length === 1 ? kinds[0] : null;
}

/** The policy rules for the kinds a project requires: each passes only on a fresh report of that kind without a blocking finding. */
export const requiredScanRules = (required = []) =>
    required.map((kind) => ({ id: `scan-${kind}`, level: 1, evidence: [`scan:${kind}`], ok: true, why: `a ${kind} scanner's report on these sources, with no blocking finding (govern.scan.required)` }));

/**
 * Plan 3.3: the exceptions to the scan a person recorded (`scan.waiver`: a finding's kind and place, a reason, a
 * name, an end), for an item or the whole project; the latest per kind and place counts, and it counts only until
 * its end.
 */
export function scanExceptions(events, item, now = new Date().toISOString()) {
    const latest = new Map();
    for (const w of events.filter((e) => e.kind === 'scan.waiver' && (e.scope === 'project' || e.item === item))) latest.set(`${w.finding}|${w.where}`, w);
    return [...latest.values()].map((w) => ({ ...w, active: Date.parse(w.expires) > Date.parse(now) }));
}
