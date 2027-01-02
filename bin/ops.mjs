// The journal-based commands of `facet`: flow, note, mem, cost, eval, retro, plan, timeline, journal.
// Kept apart from facet.mjs so that neither file grows past what a person reads in one sitting.
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { changedAndNew, gitPaths } from '../lib/gitpaths.mjs';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { attribute, costReport, fold, parseTranscript, renderCost, totalTokens, transcriptDir, transcriptFiles } from '../lib/cost.mjs';
import { compareModels, judge, matrix, observations, renderMatrix, replaySetup, snapshot } from '../lib/evalx.mjs';
import { DEFAULT_FLOW, FIX_BRIEF, fixBriefProblems, fixSteps, gatesToKeep, itemState, modelFor, next, PAPER, resumeCard, statusLines, verdictBlocker } from '../lib/flow.mjs';
import { buildAtlas, card, findSymbol, hiddenCoupling, hotspots, pathBetween, stats as atlasStats } from '../lib/atlas.mjs';
import { boardData, renderBoard } from '../lib/board.mjs';
import { attest, calibration, DEFAULT_POLICY, digestOf, evaluate, gate, renderEvaluation, renderTrust, trust } from '../lib/govern.mjs';
import { medians, watchStep, WATCH } from '../lib/watch.mjs';
import { closedItems, epochOf, forceUnlock, holderOf, isSegmented, ofItem, openItems, readJournal, record, repairJournal, setSigner, verifyJournal, writerId } from '../lib/journal.mjs';
import { benchmarkReport, regressions, renderBenchmark, reportProblems, runBenchmark, trend } from '../lib/benchmark.mjs';
import { analyse, assertAblatable, assign, loadExperiments, newExperiment, renderAnalysis, saveExperiment, unitOf } from '../lib/experiments.mjs';
import { designFor, diagnosePattern, loadProposals, mayAdopt, patterns, propose, renderProposals, saveProposal } from '../lib/evolve.mjs';
import { causesOf, exampleFor, pickRules } from '../lib/steprules.mjs';
import { budgetCheck, incidentId, incidentOf, loadIncidents, mayMove, probation, replayPrompt, replaysOf, replaySummary, replayVerdict, revertProposal, saveIncident } from '../lib/incidents.mjs';
import { curriculum, faded, lessonFrom, loadLessons, recallLessons, renderLessons, saveLessons } from '../lib/cognition.mjs';
import { allocate, hire, itemsClosed, priceFacets, renderEconomy, reworkCost } from '../lib/economy.mjs';
import { followUp, overrides, plan as healPlan, renderHeal, weaknesses } from '../lib/heal.mjs';
import { judge as judgeHypothesis, loadHypotheses, newHypothesis, renderHypotheses, saveHypothesis } from '../lib/hypothesis.mjs';
import { buildTrustGraph, renderTrustGraph } from '../lib/trustgraph.mjs';
import { analyseDesign, armFor, armOfUnit, fourArms, newDesign, renderDesign, stratumOf, unitsNeeded, unitsSoFar } from '../lib/intelligence.mjs';
import { candidates, cfReport, armRules, renderCf, writeRules } from '../lib/counterfactual.mjs';
import { exportKnowledge, importLessons, IMPORT_START, pool, renderPool } from '../lib/crosslearn.mjs';
import { AUDIENCES, explain, explainHtml } from '../lib/explain.mjs';
import { checkFitness, renderFitness } from '../lib/fitness.mjs';
import { addTrust, keysDir, newKey, saveKey, trustFile } from '../lib/sign.mjs';
import { closeCharter, chartersDir, confirmByHand, loadBug, loadBugs, newBug, newCharter, nextStatus, OPEN as OPEN_BUGS, readiness, renderReadiness, renderRiskMap, riskMap, runRepro, saveBug, SEVERITIES, testsNaming } from '../lib/qa.mjs';
import { history as gitHistory } from '../lib/atlas.mjs';
import { checkDecision, loadDecisions, newDecision, renderDecisionCheck, saveDecision } from '../lib/decisions.mjs';
import { ADAPT, adapt, adaptationFor, adaptationsOf, escalateFix, outgrown, FIX_LIMITS, renderAdaptations } from '../lib/adapt.mjs';
import { approvedCriteria, criteriaHash, criterionOf, gateCriteria, parseCheck, readCriteria, renderProblems } from '../lib/criteria.mjs';
import { addedLines, approvalCovers, changedSince, contentHashes, CHECK_FILES, checkFileChanges, checkSettings, criteriaStatus, globRe, PLACEHOLDERS, placeholderLines, receiptProblems } from '../lib/handoff.mjs';
import { blocking, changedSinceStart, checkHandoff, coveredBy, filesForStep, findTemplate, generatedIn, generatedPatterns, listedFiles, renderHandoff, TEMPLATE_OF, workingChanges } from '../lib/handoff.mjs';
import { DEFAULT_PLANNING, discover, planRoute, renderPlan as renderRoute, stepsOf } from '../lib/planner.mjs';
import { buildGraph, isTest } from '../lib/seams.mjs';
import { placement, plannedFiles } from '../lib/planned.mjs';
import { checkOwners, outsideTerritory, renderOwners, resolveOwners } from '../lib/ownership.mjs';
import { allowedAgents, explain as explainTerritory, mustList, othersFiles, overlaps, readTerritories, refusals } from '../lib/territory.mjs';
import { declaredArtifacts, domainSettingsOf, kitDomainFile } from '../lib/domainproof.mjs';
import { delayOf, findOrigin, FROM } from '../lib/origin.mjs';
import { checkEcho, fixedOf, renderEcho } from '../lib/echo.mjs';
import { openedByStep, renderTensions, tensionsOf } from '../lib/tension.mjs';
import { firstSnapshotRef, snapshotRef } from '../lib/evalx.mjs';
import { witness, witnessDigest, witnessLevelOf, exportProof, renderBundle, verifyBundle, createProof, decay, fileHashes, proofPath, renderDecay, renderProof, scopesNow, sourceState, verifyProof } from '../lib/proof.mjs';
import { planMutants, probe } from '../lib/mutaprobe.mjs';
import { compareRoutes, route } from '../lib/router.mjs';
import { callResult, drive as driveLoop, proofOf } from '../lib/drive.mjs';
import { scan } from '../lib/secscan.mjs';
import { coverage, diagnose, exposures, liveWithholdable, MODES, renderCoverage, renderDiagnosis, withheldForItem } from '../lib/skillint.mjs';
import { compose, loadoutPicks, renderLoadout, resolvePicks } from '../lib/facets.mjs';
import { checkGates, pilotMetrics, renderGates } from '../lib/pilot.mjs';
import { markNow, stepFiles } from '../lib/segments.mjs';
import { agentSurface } from '../lib/surface.mjs';
import { kindOf, readSarif, requiredScanRules, scanExceptions } from '../lib/sarif.mjs';
import { condition, credit, loadMemory, recall, remember, renderRecall, retire, utility } from '../lib/memory.mjs';
import { anomalies, timeline } from '../lib/observe.mjs';
import { owedRuns, renderOwed, sharedActions, splitActions } from '../lib/owed.mjs';
import { beliefs, hindsight, proposals, renderBeliefs, reviewChanges, signals } from '../lib/retro.mjs';
import { plan, renderPlan, sessionPlan } from '../lib/schedule.mjs';
import { readLedger, run } from '../lib/thrift.mjs';
import { itemEnv, safeEnv, SAFE_ITEM, withItem } from '../lib/shell.mjs';
import { readDomainJournal, toImport } from '../lib/domainlog.mjs';
import { environment } from '../lib/envinfo.mjs';
import { eventSigner, eventVerifiers, keyFromPem, loadKey, loadTrust, setStanding, sign } from '../lib/sign.mjs';
import { sha256 } from '../lib/text.mjs';

export function opsCommands({ CWD, KIT = null, project, opt, opts = () => [], flag, list, fail, positional, work, readJson, loadoutsFile, extensions = [], skills = () => [] }) {
    const journal = path.resolve(CWD, opt('journal', project.journal ?? path.join(work, 'journal.jsonl')));
    const me = isSegmented(journal) ? writerId() : undefined; // in a segmented journal every writer has its own file and its own open item
    const usageFile = path.resolve(CWD, project.usage ?? (isSegmented(journal) ? path.join(journal, `${me}.usage`) : path.join(path.dirname(journal), 'usage.jsonl')));
    const memoryFile = path.resolve(CWD, opt('memory', project.memory ?? '.facet/memory.jsonl'));
    const flowDef = { ...DEFAULT_FLOW, ...readJson(path.resolve(CWD, project.flow ?? 'flow.json'), {}) };
    const routing = () => readJson(path.resolve(CWD, opt('routing', project.routing ?? 'routing.json')), { items: {} }).items ?? {};
    const loadouts = () => readJson(loadoutsFile, {});
    const events = () => readJournal(journal);
    // authorship: with a private key at hand and `govern.signEvents`, every event this process writes is signed
    // --key-env NAME: the private key is the text of that variable (a CI secret); it is never written to disk nor passed to a command
    const keyEnv = opt('key-env') ?? null;
    if (keyEnv && !/^[A-Z_][A-Z0-9_]{0,63}$/.test(keyEnv)) fail(`--key-env: ${JSON.stringify(keyEnv)} is not a variable name`);
    if (keyEnv && !process.env[keyEnv]) fail(`--key-env ${keyEnv}: the variable is empty or not set — in GitHub Actions pass the secret as env: ${keyEnv}: \${{ secrets.${keyEnv} }}`);
    const myKey = () => {
        if (keyEnv) {
            try {
                return keyFromPem(process.env[keyEnv]);
            } catch {
                fail(`--key-env ${keyEnv}: the variable does not hold a private key in PEM form`);
            }
        }
        try {
            return loadKey();
        } catch {
            return null;
        }
    };
    let trustWarned = false;
    // trust as committed (govern.trustRef, default HEAD); a working copy that differs is named once per run, never used
    const trustNow = () => {
        const t = loadTrust(CWD, { ref: project.govern?.trustRef ?? 'HEAD' });
        if (t.warning && !trustWarned) {
            trustWarned = true;
            console.error(`trust: ${t.warning}`);
        }
        return t;
    };
    // "required": a process without a key must not write at all — an unsigned event would be damage
    // govern.signEvents: "off" (the default) · "on" — sign when this machine has a key · "required" — see below
    const signEvents = project.govern?.signEvents ?? 'off';
    if (!['off', 'on', 'required'].includes(signEvents)) fail(`govern.signEvents is ${JSON.stringify(signEvents)}: use "off", "on" or "required"`);
    const signRequired = signEvents === 'required';
    if (signEvents !== 'off' && myKey()) setSigner(eventSigner(myKey()));
    else if (signRequired) {
        setSigner(() => {
            throw new Error('govern.signEvents is "required" and this machine has no key: nothing was written. Create one with `facet key new` and have it trusted with `facet key trust`, or set FACET_KEY');
        });
    }
    // plan 3.1: a revoked key vouches only for events a commit held before the revocation — when the commit came, from git blame
    let committedIndex = null;
    const committedAt = (e) => {
        if (!committedIndex) {
            committedIndex = new Map();
            const files = fs.existsSync(journal) && fs.statSync(journal).isDirectory() ? fs.readdirSync(journal, { recursive: true }).filter((f) => String(f).endsWith('.jsonl')).map((f) => path.join(journal, String(f))) : [journal];
            for (const f of files.filter((x) => fs.existsSync(x))) {
                const out = spawnSync('git', ['blame', '--line-porcelain', '--', f], { cwd: CWD, encoding: 'utf-8', maxBuffer: 256 * 1024 * 1024 }).stdout ?? '';
                let time = null;
                let uncommitted = false;
                for (const line of out.split('\n')) {
                    if (/^[0-9a-f]{40} \d+ \d+/.test(line)) uncommitted = /^0{40} /.test(line);
                    else if (line.startsWith('committer-time ')) time = uncommitted ? null : new Date(Number(line.slice(15)) * 1000).toISOString();
                    else if (line.startsWith('\t') && time) {
                        const id = /"id":"([0-9a-f]+)"/.exec(line)?.[1];
                        if (id && !line.includes('"committer-time"')) committedIndex.set(id, time);
                    }
                }
            }
        }
        // a line not yet committed has the all-zero commit in blame: no time, so a revoked key does not vouch for it
        return committedIndex.get(e.id) ?? null;
    };
    const journalChecks = () => ({ keys: eventVerifiers(trustNow(), { committedAt }), require: signRequired });
    const say = (e) => record(journal, e, { team: project.team });
    const theItem = (required = true) => {
        const open = openItems(events(), me);
        const item = opt('item', process.env.FACET_ITEM) ?? (open.length === 1 ? open[0] : null);
        // FACET_ITEM=none: the tools by themselves in a project that has open items — none of them is meant
        if (item === 'none') return required ? fail('FACET_ITEM=none says no item is meant, and this command needs one: pass --item, or unset it', 2) : null;
        if (!item && required) fail(open.length ? `several items are open (${open.join(', ')}): pass --item` : 'no open item: facet plan next, then facet flow open ITEM', 2);
        return item;
    };
    // runs and reads; the `start` of a command in progress is the watch's (lib/watch.mjs), not a run
    const ledgerOf = (item) => readLedger(path.join(work, item, 'ledger.jsonl')).filter((e) => e.kind !== 'start');
    const usageFiles = () => (isSegmented(journal) && fs.existsSync(journal) ? fs.readdirSync(journal).filter((f) => f.endsWith('.usage')).map((f) => path.join(journal, f)) : fs.existsSync(usageFile) ? [usageFile] : []);
    const usage = () => usageFiles().flatMap((f) => fs.readFileSync(f, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
    const ownUsage = () => (fs.existsSync(usageFile) ? fs.readFileSync(usageFile, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
    const tokensOf = () => {
        const rows = usage();
        return rows.length ? (item, step) => rows.filter((r) => r.item === item && r.step === step).reduce((s, r) => s + totalTokens(r), 0) || undefined : undefined;
    };
    const changedFiles = () => (spawnSync('git', ['status', '--short'], { cwd: CWD, encoding: 'utf-8' }).stdout ?? '').split('\n').filter(Boolean).map((l) => l.slice(3));
    const rendered = project.rendered ?? 'loadouts';

    // ---- governance: policy, evidence, model routing --------------------------------------
    const govern = project.govern ?? {};
    // what a configured command may see of this process's environment (lib/shell.mjs, safeEnv)
    /**
     * The source step of one finding (plan 2.8, step 3), recorded as an `origin` event. The chain and the
     * snapshots are read here; the algorithm is lib/origin.mjs. A domain item takes its chains from its
     * domain.json; a core item from "chains" in the project settings and from the git snapshots taken
     * when each step starts.
     */
    const traceOrigin = async (item, id, { from, foundAt = null, judgedStep = null, cause = null, toolDefect = null } = {}) => {
        const ev = events();
        const state = itemState(ev, item);
        const steps = state?.steps.map((s) => s.id) ?? [];
        const criterion = criterionOf(ev, item, id);
        const domain = domainSettingsOf({ cwd: CWD, events: ev, item });
        const chains = domain ? domain.data.chains ?? null : project.chains ?? null;
        const where = domain ? domain.root : CWD;
        const env = { ...itemEnv(item, commandEnv()), FACET_CRITERION: id, ...(domain ? { FACET_DOMAIN_ITEM: domain.domainItem } : {}) };
        // a domain's commands name its scripts and the item's folder by placeholder, so one domain.json serves every platform
        const fill = (cmd) => (domain ? cmd.replaceAll('{python}', process.env.FACET_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3')).replaceAll('{scripts}', JSON.stringify(path.dirname(kitDomainFile(domain.domain)))).replaceAll('{work}', JSON.stringify(`work/${domain.domainItem}`)).replaceAll('{item}', domain.domainItem).replaceAll('{criterion}', id) : cmd);
        const exec = async (cmd, cwd = where) => run(withItem(fill(cmd), item), { cwd, env, timeoutSec: Number(opt('timeout', 600)), ledger: path.join(work, item, 'ledger.jsonl'), logDir: path.join(work, item, 'logs') });
        // the chain: links with the step that produces each; a pair compares by its command (exit 0 the same, 1 differs) or is "human"
        const links = criterion?.chain && chains?.links ? criterion.chain.map((name) => ({ name, step: chains.links[name]?.step ?? null })) : null;
        const compare = async (a, b) => {
            const how = chains?.compare?.[`${a.name}>${b.name}`];
            if (how === 'human' || (!how && !(chains?.links?.[a.name]?.read && chains?.links?.[b.name]?.read))) return null;
            if (how) {
                const r = await exec(how);
                return r.exit === 0 ? true : r.exit === 1 ? false : null;
            }
            const [x, y] = [await exec(chains.links[a.name].read), await exec(chains.links[b.name].read)];
            return x.exit === 0 && y.exit === 0 ? String(x.digest ?? x.tail ?? '').trim() === String(y.digest ?? y.tail ?? '').trim() : null;
        };
        // the states after each step from `by` on: a snapshot is taken when a step starts, so the state after step k is the snapshot of step k+1; the last is now
        let states = null;
        const check = criterion && parseCheck(criterion.check);
        const cmd = check && !check.user ? (typeof govern.checks?.[check.tool] === 'object' ? govern.checks[check.tool].run : govern.checks?.[check.tool]) : null;
        const from0 = criterion ? steps.indexOf(criterion.by) : -1;
        if (!domain && cmd && from0 >= 0) {
            // up to the step that found it: what came after it cannot be the source
            const until = foundAt && steps.includes(foundAt) ? steps.indexOf(foundAt) : steps.length - 1;
            const refs = steps.slice(from0 + 1, until + 1).map((s) => snapshotRef(CWD, { item, step: s }));
            // a missing snapshot leaves a gap no bisection may jump: then nothing is measured
            if (refs.every(Boolean)) {
                const at = (ref) => async () => {
                    if (!ref) return (await exec(cmd, CWD)).exit === 0;
                    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'facet-origin-'));
                    try {
                        if (spawnSync('git', ['worktree', 'add', '--detach', dir, ref], { cwd: CWD, encoding: 'utf-8' }).status !== 0) return null;
                        return (await exec(cmd, dir)).exit === 0;
                    } finally {
                        spawnSync('git', ['worktree', 'remove', '--force', dir], { cwd: CWD });
                        fs.rmSync(dir, { recursive: true, force: true });
                    }
                };
                // after the last step the state is the working tree as it is now
                states = steps.slice(from0, until + 1).map((s, i) => ({ step: s, check: at(i < refs.length ? refs[i] : null) }));
            }
        }
        // a domain item: its states are the snapshots its engine took at each step start (work/<ITEM>/snap/<step>/), the check is run by domain.json "measure"
        const measure = domain?.data?.measure ?? null;
        const how = check && !check.user && measure ? (measure[check.tool] ?? Object.entries(measure).find(([k]) => k.endsWith('.*') && check.tool.startsWith(k.slice(0, -1)))?.[1] ?? measure['*']) : null;
        if (domain && typeof how === 'string' && from0 >= 0) {
            const until = foundAt && steps.includes(foundAt) ? steps.indexOf(foundAt) : steps.length - 1;
            const workDir = path.join(domain.root, 'work', domain.domainItem);
            const dirs = steps.slice(from0 + 1, until + 1).map((s) => path.join(workDir, 'snap', s));
            if (dirs.every((d) => fs.existsSync(d))) {
                const threshold = check.op && check.value !== null ? `--op ${JSON.stringify(check.op)} --value ${check.value}` : '';
                const at = (dir) => async () => {
                    const r = await exec(how.replaceAll('{dir}', JSON.stringify(path.relative(domain.root, dir).split(path.sep).join('/'))).replaceAll('{check}', check.tool).replaceAll('{threshold}', threshold));
                    return r.exit === 0 ? true : r.exit === 1 ? false : null;
                };
                states = steps.slice(from0, until + 1).map((s, i) => ({ step: s, check: at(i < dirs.length ? dirs[i] : workDir) }));
            }
        }
        const found = await findOrigin({ steps, criterion, briefStep: steps[0] ?? null, links, compare, states, judgedStep });
        const source = state?.steps.find((s) => s.id === found.step) ?? null;
        const model = ofItem(ev, item).filter((e) => e.kind === 'step.start' && e.step === found.step).at(-1)?.model ?? null;
        const e = { kind: 'origin', item, criterion: id, from, step: found.step, agent: toolDefect ? null : (source?.agent ?? null), model, tool: toolDefect ?? undefined, method: found.method, cause: cause ?? found.cause, link: found.link, charged: toolDefect ? false : found.charged, foundAt: foundAt ?? undefined, delay: delayOf(steps, found.step, foundAt) };
        say(e);
        // plan 3.6: a measured or chained source becomes an incident the quality loop can replay — core items only, where the snapshot is a git ref
        const incident = !domain ? incidentOf(e, { criterion, command: cmd, snapshot: found.step ? snapshotRef(CWD, { item, step: found.step }) : null }) : null;
        if (incident) saveIncident(CWD, incident);
        return { ...e, why: found.why, incident: incident?.id };
    };
    // the latest evidence per name for an item, and the configured command of each check
    const latestEvidence = (item) => Object.fromEntries(ofItem(events(), item).filter((e) => e.kind === 'evidence').map((e) => [e.name, e]));
    /**
     * The first session of a forecast: the configured schedule.start only while it is still ahead — a start that has passed
     * put every session and every "likely" date in the past (field report, December: "v0.9 likely" on a November date).
     * An explicit --start is taken as given.
     */
    const planStart = (configured) => {
        const today = new Date().toISOString().slice(0, 10);
        return configured && /^\d{4}-\d{2}-\d{2}$/.test(configured) && configured > today ? configured : today;
    };
    const commandOf = (name) => (typeof govern.checks?.[name] === 'object' ? govern.checks[name].run : govern.checks?.[name]) ?? null;
    /**
     * A run a person makes outside the agents' budget is recorded only for a registered check, by a person (field report 44),
     * and only of the content it was run on (0.9.x, п. 2): the state of the sources, not a commit — the commit step comes
     * after the proof, so a person's full run is made on an uncommitted tree.
     */
    const personRunAllowed = (name, by) => {
        if (!checkNames().includes(name)) fail(`evidence import: "${name}" is not a registered check (known: ${checkNames().join(', ')})`);
        const agents = new Set(flowDef.steps.map((s) => s.agent).filter(Boolean));
        if (!by || agents.has(by)) fail('evidence import: --by names the person who ran it — not an agent of the route');
        if (govern.source === 'off') fail('evidence import: govern.source is "off" — without a state of the sources a person\'s run cannot be tied to what it ran on');
    };
    /**
     * The state of the sources read now from disk, every file hashed again — no cache, no memo — so a change during a long
     * run cannot hide behind an unchanged size and time. What it stands for: every file facet tracks for evidence (not the
     * journal, not the kit's folders, not what git ignores), and the declaration of the project.
     */
    const stateRead = () => {
        const hashes = fileHashes(CWD, { ignore: sourceIgnore(), include: govern.inputs ?? [] });
        return { hashes, state: sourceState(CWD, { ignore: sourceIgnore(), hashes }).state };
    };
    /** The person's name for a pasted command: git's user.name, quoted for the shell; else a placeholder they fill in. */
    const personName = () => {
        const n = spawnSync('git', ['config', 'user.name'], { cwd: CWD, encoding: 'utf-8' }).stdout?.trim();
        return n ? (/^[\w.@-]+$/.test(n) ? n : `'${n.replace(/'/g, "'\\''")}'`) : '<your name>';
    };
    /** What the red step of an item has shown: the receipt of a check seen failing, else the runs that passed — since the person last answered it or the item was opened again. */
    const redSeen = (item) => {
        const mine = ofItem(events(), item);
        const from = mine.map((e, i) => [e, i]).filter(([e]) => e.kind === 'item.open' || (e.kind === 'answer' && e.step === 'red')).at(-1)?.[1] ?? -1;
        const reds = mine.filter((e) => e.kind === 'evidence' && e.name === 'red');
        return { receipt: reds.filter((e) => e.ok).at(-1) ?? null, misses: mine.slice(from + 1).filter((e) => e.kind === 'evidence' && e.name === 'red' && !e.ok && e.receipt?.exit === 0) };
    };
    /** A fix set aside as not reproduced, by a person: the item is released with the outcome, not closed — nothing was fixed. */
    const setAside = (item, n) => {
        if (opt('outcome') !== 'not-reproduced') fail('flow close: --outcome not-reproduced is the only outcome');
        if (n.outcome !== 'not-reproduced') fail(`flow close: ${item} did not end red as not reproduced — next is ${n.action} ${n.step ?? ''}`);
        if (!opt('by') || new Set([...flowDef.steps, ...itemState(events(), item).steps].map((s) => s.agent).filter(Boolean)).has(opt('by'))) fail('flow close --outcome: --by names the person who decides — not an agent');
        if (!openItems(events(), me).includes(item)) fail(`flow close: ${item} is held by ${holderOf(events(), item)} — it is theirs to set aside`);
        const left = ownSince(item, 'red').files.filter(notKit);
        say({ kind: 'item.yield', item, outcome: 'not-reproduced', by: opt('by'), reason: opt('reason') ?? opt('note'), checks: [...new Set(redSeen(item).misses.map((e) => e.check))] });
        console.log(`${item} set aside by ${opt('by')}: not reproduced. It counts as no closed item and no fix.${left.length ? `\nleft in the tree by red: ${left.join(', ')} — commit it as a guard, or take it out` : ''}\nwith more to go on: facet flow open ${item} --fix --brief <file>`);
    };
    const recordPersonRun = (item, name, { by, file, exit, note, read, wrote, before }) => {
        // the evidence is bound to the content verified, not to whatever a cached read would say
        hashMemo = read.hashes;
        sourceMemo = read.state;
        const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: CWD, encoding: 'utf-8' }).stdout?.trim() || null;
        // the commit is where it came from, when there is one: provenance, not a condition
        const dirty = head ? gitPaths(CWD, ['status', '--porcelain', '--no-renames']).map((l) => l.slice(3)).filter(notKit).length > 0 : null;
        const cmdOf = commandOf(name);
        const text = fs.readFileSync(file);
        const kept = path.join(work, item, 'logs', `imported-${name}-${Date.now()}.log`);
        fs.mkdirSync(path.dirname(kept), { recursive: true });
        fs.copyFileSync(file, kept);
        say({ kind: 'evidence', item, name, ok: exit === 0, value: `exit ${exit} (run by ${by})`, receipt: cmdOf ? { cmd: sha256(cmdOf, 16), exit, log: sha256(text, 16) } : undefined, imported: { by, state: read.state, kit: kitVersion() ?? undefined, commit: head ?? undefined, uncommitted: dirty ?? undefined, wrote, before, note, log: path.relative(CWD, kept) }, ...bound(item, name), isolation: `declared:${by}` });
        console.log(`${exit === 0 ? '✓' : '✗'} ${name} (exit ${exit}, run by ${by} on state ${read.state.slice(0, 12)}${head ? `, commit ${head.slice(0, 10)}${dirty ? ' with uncommitted changes' : ''}` : ''}) — recorded as declared by a person, not as an independent witness; the log is kept in ${path.relative(CWD, kept)}`);
        if (exit === 0) coverOwed(name, { item, by });
    };
    /** A command run in the person's terminal: its output shown and written to `file`; resolves to the exit code. */
    const runForPerson = async (cmd, env, file) => {
        const log = fs.createWriteStream(file);
        const exit = await new Promise((resolve) => {
            const p = spawn(cmd, { cwd: CWD, env, shell: true });
            p.stdout.on('data', (d) => { process.stdout.write(d); log.write(d); });
            p.stderr.on('data', (d) => { process.stderr.write(d); log.write(d); });
            p.on('error', (e) => { log.write(`\n${e.message}\n`); resolve(127); });
            p.on('close', (code, signal) => resolve(code ?? (signal ? 128 : 1)));
        });
        await new Promise((resolve) => log.end(resolve));
        return exit;
    };
    /** One run of an owner action's check for the closed fixes that owe it: outside any item, on a committed tree, tied to its state. */
    const ownerBatch = async (id) => {
        const a = (project.owner ?? []).find((x) => x?.id === id);
        if (!a || !sharedActions([a]).length) fail(`owner run --batch: "${id}" is no owner action shared by fixes — give it a "check" and "fixes": N in facet.json "owner"`);
        personRunAllowed(a.check, opt('by'));
        const cmd = commandOf(a.check);
        if (!cmd) fail(`owner run --batch: ${a.check} is not a command check`);
        if (/\{item\}/i.test(cmd)) fail(`owner run --batch: ${a.check} runs for one item ({item} in its command) — it cannot stand for several`);
        const owed = owedRuns(events(), { check: a.check });
        if (!owed.length) fail(`owner run --batch: no closed fix owes ${a.check} — nothing to cover`);
        const named = list(opt('covers') ?? '');
        const wrong = named.filter((x) => !owed.some((o) => o.item === x));
        if (wrong.length) fail(`owner run --batch: --covers ${wrong.join(', ')}: owes no ${a.check}`);
        // what is published is what is committed: a run on uncommitted sources would vouch for something else
        // (git asked with the project's own line-ending setting: with it switched off, a file checked out on Windows reads as changed)
        const dirty = (spawnSync('git', ['status', '--porcelain', '-z', '--no-renames'], { cwd: CWD, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 }).stdout ?? '').split('\0').filter(Boolean).map((l) => l.slice(3)).filter(notKit);
        if (dirty.length) fail(`owner run --batch: uncommitted changes (${dirty.slice(0, 5).join(', ')}${dirty.length > 5 ? ` and ${dirty.length - 5} more` : ''}) — commit or put them aside first: the run stands for committed fixes`);
        const missing = owed.filter((o) => inHead(o.commit) === false && !named.includes(o.item));
        if (missing.length) console.log(`not in this tree, so not covered by this run: ${missing.map((o) => `${o.item} (${String(o.commit).slice(0, 10)})`).join(', ')} — if one is here under another commit (squashed, rebased): --covers ${missing[0].item}`);
        if (missing.length === owed.length) fail('owner run --batch: no fix that owes the run is in this tree — nothing to cover');
        const before = stateRead();
        const file = path.join(work, 'batch', `${id}-${Date.now()}.log`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        console.log(`owner run: ${id} = ${a.check}: ${cmd}\n  (once for ${owed.filter((o) => !missing.includes(o)).map((o) => o.item).join(', ')}; the output goes here and to ${path.relative(CWD, file)})`);
        const exit = await runForPerson(cmd, commandEnv(), file);
        const after = stateRead();
        const wrote = [...new Set([...before.hashes.keys(), ...after.hashes.keys()])].filter((f) => before.hashes.get(f) !== after.hashes.get(f)).sort();
        const foreign = wrote.filter((f) => !isOutputOf(a.check, f));
        if (foreign.length || (wrote.length && exit !== 0)) fail(`owner run --batch: ${foreign.length ? `the sources changed while ${a.check} ran (${foreign.slice(0, 5).join(', ')})` : `${a.check} exit ${exit}, and it rewrote its own output (${wrote.join(', ')})`} — nothing is recorded; the log stays in ${path.relative(CWD, file)}`, 1);
        const run = { action: id, exit, state: before.state, commit: spawnSync('git', ['rev-parse', 'HEAD'], { cwd: CWD, encoding: 'utf-8' }).stdout?.trim() || undefined, kit: kitVersion() ?? undefined, cmd: sha256(cmd, 16), log: sha256(fs.readFileSync(file), 16), wrote: wrote.length ? wrote : undefined, isolation: `declared:${opt('by')}` };
        if (exit !== 0) {
            say({ kind: 'owner.failed', check: a.check, by: opt('by'), owed: owed.map((o) => o.item), ...run });
            fail(`owner run --batch: ${a.check} exit ${exit} — recorded; the fixes still owe it. A defect it shows belongs to the fix that caused it, not to a new item without a past: open a fix for it, and when it is committed: facet retro hindsight --fix <commit> --record`, 1);
        }
        coverOwed(a.check, { by: opt('by'), named, run });
        if (wrote.length) console.log(`${a.check} wrote its own output (${wrote.join(', ')}): commit it — it is part of what these fixes leave`);
        const left = owedRuns(events());
        console.log(left.length ? owedNote(left) : 'nothing is owed any more');
    };
    const owedNote = (owed) => `owed to closed fixes, before anything is published:\n${renderOwed(owed)}\n${[...new Set(owed.map((o) => o.action))].map((a) => `run once for all of them, with no item open: facet owner run ${a} --batch --by ${personName()}`).join('\n')}`;
    /** Is this commit in what is checked out now? (null: it cannot be told — no commit was recorded) */
    const inHead = (commit) => (commit ? spawnSync('git', ['merge-base', '--is-ancestor', String(commit), 'HEAD'], { cwd: CWD, stdio: 'ignore' }).status === 0 : null);
    /**
     * A passing run of a check covers the closed fixes that owe it and whose commit is in this tree (lib/owed.mjs). `named`:
     * fixes a person says are in it under another commit (squashed, rebased) — recorded as declared.
     */
    const coverOwed = (name, { item, by, named = [], run } = {}) => {
        const owed = owedRuns(events(), { check: name }).filter((o) => o.item !== item);
        const covers = owed.filter((o) => inHead(o.commit) !== false || named.includes(o.item)).map((o) => o.item);
        const declared = owed.filter((o) => inHead(o.commit) !== true && covers.includes(o.item)).map((o) => o.item);
        if (covers.length) {
            say({ kind: 'owner.covered', item, check: name, covers, declared: declared.length ? declared : undefined, by, ...run });
            console.log(`${name}: this run also covers ${covers.join(', ')} — owed no more`);
        }
        return { covers, left: owed.filter((o) => !covers.includes(o.item)) };
    };
    const BUILTIN_EVIDENCE = ['scan', 'trace', 'accept', 'mutate', 'neighbours', 'handoff', 'owners', 'fitness'];
    /** H1, H2, H4 and H9 for one step that is ending DONE (plan 2.10). */
    /**
     * A forced start or verdict a person took and named (field report 21): `--force --by NAME --reason "…"` is recorded
     * as that person's waiver of no-forced-steps, covering exactly the forced steps so far — when every earlier one was
     * already covered. An agent's name is refused; without --by nothing changes: the force counts against the item.
     */
    const checkForceBy = () => {
        const by = opt('by');
        if (!by || !flag('force')) return;
        if (new Set(flowDef.steps.map((x) => x.agent).filter(Boolean)).has(by)) fail('--by names the person who decided to force it — not an agent');
        if (!opt('reason')) fail('--force --by NAME needs --reason "…": the decision is recorded as a waiver');
    };
    const forcedByPerson = (item, what) => {
        const by = opt('by');
        if (!by || !flag('force')) return;
        const mine = ofItem(events(), item);
        // as no-forced-steps counts them: forced starts and verdicts, and forced ends that passed over a refusal
        const count = mine.filter((e) => ((e.kind === 'step.start' || e.kind === 'verdict') && e.forced) || (e.kind === 'step.end' && e.forced && e.overrode?.length)).length;
        const last = mine.filter((e) => e.kind === 'waiver' && e.rule === 'no-forced-steps').at(-1);
        const coveredBefore = count - 1 === 0 || (last && (typeof last.saw !== 'number' || last.saw >= count - 1));
        if (!coveredBefore) return void console.log(`${count - 1} earlier forced step(s) of ${item} are not waived: this one is not recorded as ${by}'s waiver either — decide on all of them: facet waive no-forced-steps --item ${item} --by ${by} --reason "…"`);
        say({ kind: 'waiver', item, rule: 'no-forced-steps', reason: `${what}: ${opt('reason')}`, by, saw: count });
        console.log(`recorded as ${by}'s waiver of no-forced-steps (${count} forced step(s) so far) — it shows in the attestation and caps the assurance level`);
    };
    /** The watch over the running steps of an item: what each does, measured, not reported; a stall is recorded once per run of the step. */
    const watchOf = (item, { record: rec = true } = {}) => {
        const all = events();
        const state = itemState(all, item);
        if (!state) return [];
        const mine = ofItem(all, item);
        const usual = medians(closedItems(all).map((i) => itemState(all, i)).filter(Boolean));
        const limits = { ...WATCH, ...(project.watch ?? {}) };
        const ledger = readLedger(path.join(work, item, 'ledger.jsonl'));
        return state.steps.filter((s) => s.status === 'running').map((s) => {
            let files = [];
            try {
                files = (['red', 'spec', 'probe', 'build', 'ops'].includes(s.id) ? ownSince(item, s.id, mine).files : []).map((f) => fs.statSync(path.join(CWD, f), { throwIfNoEntry: false })?.mtimeMs).filter(Boolean);
            } catch { /* outside git */ }
            const w = watchStep(s, { events: mine, ledger, fileTimes: files, median: usual[s.id] ?? null, limits });
            const since = mine.map((e) => e.kind === 'step.start' && e.step === s.id).lastIndexOf(true);
            if (rec && w?.state === 'stalled' && !mine.slice(since).some((e) => e.kind === 'step.stall' && e.step === s.id)) say({ kind: 'step.stall', item, step: s.id, agent: s.agent, silentMin: Math.round(w.silentMin) });
            return { step: s, watch: w };
        });
    };
    const watchLines = (rows) => rows.filter((r) => r.watch && r.watch.state !== 'ok').map((r) => `  ${r.watch.state === 'stalled' ? '✗ STALLED' : '⚠ LONG'} ${r.step.id} (${r.step.agent ?? 'you'}): ${r.watch.why}`);
    /**
     * Who may change a file. Ownership — `owners` in facet.json, else owners.json — gives every file one owner. A territories
     * file says what each agent may change, a path possibly to several (lib/territory.mjs); it is not read as ownership.
     * `owners` in facet.json takes precedence: with it, the territories file is not used at all (facet audit says so).
     */
    const territoriesNow = () => (!project.owners && project.territories ? readTerritories(readJson(path.resolve(CWD, project.territories), {})) : null);
    const ownersManifest = () => project.owners ?? (project.territories ? null : readJson(path.resolve(CWD, 'owners.json'), null));
    /**
     * The files a step of the item changed itself. By the marks of the journal when every run of the step started with
     * one (lib/segments.mjs: what changed while it was the step running — not before it, not in an assist or an owner
     * action, not by a commit); for a journal from before marks, since its first snapshot when one was taken, else the
     * uncommitted files not as they were at its first start.
     */
    const ownSince = (item, stepId, mine = ofItem(events(), item)) => {
        const seg = stepFiles(CWD, events(), item, stepId);
        if (seg.complete) return { base: null, files: seg.files, marked: true, segments: true };
        const base = firstSnapshotRef(CWD, { item, step: stepId }) ?? snapshotRef(CWD, { item, step: stepId });
        if (base) return { base, files: changedSince(CWD, base) };
        const first = mine.find((e) => e.kind === 'step.start' && e.step === stepId);
        return { base: null, files: first?.dirty ? changedSinceStart(CWD, first.dirty) : workingChanges(CWD), marked: !!first?.dirty };
    };
    // the scanner reads `**/` as "at least one folder": a key at the root needs its own pattern
    const DEFAULT_FORBIDDEN = ['.env', '**/.env', '*.pem', '**/*.pem', 'id_rsa*', '**/id_rsa*'];
    // the item's handoffs and the journal are the kit's own files, not the step's: a file is inside them at a folder
    // boundary (`.work/` excludes `.work/x`, not `.workshop/x`), compared with `/` on every system
    const kitDirs = () => [work, journal].map((d) => path.relative(CWD, d).split(path.sep).join('/')).filter((d) => d && !d.startsWith('..'));
    const notKit = (f) => !kitDirs().some((d) => f === d || f.startsWith(`${d}/`));
    /** The digest of what package.json says about the checks (lib/handoff.mjs checkSettings); null without one. */
    const settingsIn = (text) => {
        const c = text === null ? null : checkSettings(text, { commands: checkNames().map(commandOf).filter(Boolean), kit: !fs.existsSync(path.join(CWD, 'facet.json')) });
        return c === null ? (text === null ? null : `unread:${sha256(text, 16)}`) : sha256(c, 16);
    };
    const settingsNow = () => settingsIn(fs.existsSync(path.join(CWD, 'package.json')) ? fs.readFileSync(path.join(CWD, 'package.json'), 'utf-8') : null);
    /** Did this step change them? Against its first start; an item started before that was recorded: against the item's base. */
    const settingsMoved = (item, stepId, mine) => {
        const first = mine.find((e) => e.kind === 'step.start' && e.step === stepId);
        if (first?.settings !== undefined) return first.settings !== settingsNow();
        const was = spawnSync('git', ['show', `${baseOf(item)}:./package.json`], { cwd: CWD, encoding: 'utf-8', maxBuffer: 16 * 1024 * 1024 });
        return (was.status === 0 ? settingsIn(was.stdout) : null) !== settingsNow();
    };
    /** H2/H4: what a product-changing step (build, ops) of the item changed itself, and which of it holds checks; null for other steps or outside git. */
    const ownChanges = (item, stepId, mine = ofItem(events(), item)) => {
        if (!['build', 'ops'].includes(stepId) || spawnSync('git', ['rev-parse', '--git-dir'], { cwd: CWD }).status !== 0) return null;
        const tname = TEMPLATE_OF[stepId];
        // since the step first started in the item when snapshots are taken (eval.snapshot), else the working changes no other handoff of the item lists
        const { base, files, marked } = ownSince(item, stepId, mine);
        const others = fs.existsSync(path.join(work, item)) ? fs.readdirSync(path.join(work, item)).filter((f) => f.endsWith('.md') && f !== `${tname}.md`).flatMap((f) => listedFiles(fs.readFileSync(path.join(work, item, f), 'utf-8'))) : [];
        const mineOnly = (fs_) => {
            const elsewhere = base || marked ? new Set() : coveredBy(others, fs_);
            return fs_.filter((f) => notKit(f) && !elsewhere.has(f.normalize('NFC')));
        };
        const changed = mineOnly(files);
        const checks = checkFileChanges(changed, govern.checkFiles ?? CHECK_FILES);
        // settings of the kit and scripts of the checks may live in package.json: a change of those is a change of the checks
        if (changed.includes('package.json') && !checks.includes('package.json') && settingsMoved(item, stepId, mine)) checks.push('package.json');
        return { base, changed, checks };
    };
    /** The check files a person approved for this step (check-files:<step>) whose content is still the approved one. */
    const seenChecks = (mine, stepId, agent) => {
        const covers = mine.filter((e) => e.kind === 'approval' && e.what === `check-files:${stepId}` && e.by && e.by !== agent && e.covers).map((e) => e.covers);
        if (!covers.length) return new Set();
        const now = contentHashes(CWD, [...new Set(covers.flatMap((c) => Object.keys(c)))]);
        return new Set(covers.flatMap((c) => Object.keys(c).filter((f) => now[f] === c[f])));
    };
    /** The declared patterns of generated files (facet.json "generated"). */
    const generatedNow = () => generatedPatterns(project.generated).patterns;
    /**
     * The files a step must list in its handoff, and the notices that go with them: what it changed itself since its start,
     * without what another handoff of the item lists or only another agent may change. null for a step that changes no product.
     */
    const toList = (item, stepId, step) => {
        if (!['build', 'ops', 'red', 'spec', 'probe'].includes(stepId)) return { changed: null, notes: [] };
        const notes = [];
        const tname = TEMPLATE_OF[stepId];
        const refused = generatedPatterns(project.generated).refused;
        if (refused.length) notes.push(`note: "generated" in facet.json: ${refused.join(', ')} is not used — a pattern starts with a folder named in full, as in public/shots/**`);
        // only what changed since the step's first start is this step's — not what an earlier step left uncommitted
        const all = ownSince(item, stepId).files.filter(notKit);
        // files another handoff of this item lists, or that the ownership manifest gives to another agent, are not this step's to list
        const others = fs.readdirSync(path.join(work, item)).filter((f) => f.endsWith('.md') && f !== `${tname}.md`).flatMap((f) => listedFiles(fs.readFileSync(path.join(work, item, f), 'utf-8')));
        const manifest = ownersManifest();
        const terrFile = territoriesNow();
        // an agent the territories file does not name has no territory to read: nothing is taken off its list (a name
        // that differs between the flow and the file would otherwise drop every file of the step without a word)
        const terr = terrFile && step.agent && terrFile.agents.some((a) => a.agent === step.agent) ? terrFile : null;
        if (terrFile && step.agent && !terr && all.length) notes.push(`note: ${project.territories} names no territory for ${step.agent}: it lists every file it changed (facet territories shows the agents the file knows)`);
        // with territories, a file the agent may change is its to list even when others may change it too
        const changed = terr ? filesForStep(mustList(all, terr, { agent: step.agent }), { claimedElsewhere: others }) : terrFile ? filesForStep(all, { claimedElsewhere: others }) : filesForStep(all, { claimedElsewhere: others, owners: manifest ? resolveOwners(all, manifest) : null, agent: step.agent });
        // without enforce, a file only another agent may change is not refused — but it is said, grouped by who may change it
        if (terr && govern.territory !== 'enforce') for (const g of othersFiles(all, terr, { agent: step.agent })) notes.push(`territory notice: ${step.agent} changed ${g.files.length} file(s) that only ${g.agents.join(', ')} may change: ${g.files.slice(0, 6).join(', ')}${g.files.length > 6 ? ', …' : ''} (information: govern.territory is not "enforce")`);
        return { changed, notes };
    };
    /** Who may write a file of this item, by the project's territories or ownership and a person's approvals; null when it has neither. */
    const writersOf = (item) => {
        const manifest = ownersManifest();
        const terr = territoriesNow();
        if (!manifest && !terr) return null;
        const granted = (agent) => ofItem(events(), item).filter((e) => e.kind === 'approval' && e.by && e.by !== agent).map((e) => e.what);
        if (terr) {
            const forbidden = govern.forbidden ?? DEFAULT_FORBIDDEN;
            const one = (agent, f) => refusals([f], terr, { agent, approvals: granted(agent), forbidden })[0] ?? null;
            return { may: (agent, f) => !one(agent, f), who: (f) => allowedAgents(f, terr), banned: (f) => (one('', f)?.why === 'forbidden' ? one('', f).pattern : null), patterns: (agent) => terr.agents.find((x) => x.agent === agent)?.patterns ?? [] };
        }
        return { may: (agent, f) => !outsideTerritory([f], manifest, { agent, approvals: granted(agent) }).length, who: (f) => [resolveOwners([f], manifest)[0]?.owner].filter(Boolean), banned: () => null, patterns: () => [] };
    };
    /** The planned files of a design against who may write them: the lines to refuse with, what to add to the route; null when nothing can be told. */
    const placementOf = (item, state, stepId, text) => {
        const w = writersOf(item);
        const files = plannedFiles(text);
        if (w && !files && govern.territory === 'enforce') console.log(`note: the design has no "## Planned files" — whether the build may write its files is not checked now (templates/design.md of the kit has the section)`);
        if (!w || !files?.length) return null;
        const after = state.steps.slice(state.steps.findIndex((s) => s.id === stepId) + 1);
        const route = [...new Set([state.steps.find((s) => s.id === stepId).agent, ...after.filter((s) => s.agent && !s.verdict && s.status !== 'done').map((s) => s.agent)])];
        const from = flowDef.steps.findIndex((s) => s.id === stepId);
        const optional = flowDef.steps.slice(from + 1).filter((s) => s.optional && s.agent && !state.steps.some((x) => x.id === s.id));
        const p = placement(files, { ...w, route, optional });
        const lines = p.problems.map((x) => x.why === 'forbidden' ? `${x.file} is a forbidden path (${x.pattern}) — plan it elsewhere`
            : x.why === 'nobody' ? `${x.file} is in no agent's territory`
                : x.why === 'other' ? `${x.file} may be written by ${x.agents.join(', ')}, not by ${x.agent}`
                    : `${x.file} may be written only by ${x.agents.join(', ')}, and no step of this item is theirs`);
        const known = route.filter((a) => w.patterns(a).length).map((a) => `    ${a}: ${w.patterns(a).slice(0, 8).join(', ')}${w.patterns(a).length > 8 ? ', …' : ''}`);
        const hint = lines.length ? `\n  plan them inside a territory${known.length ? ` of the agents on the route:\n${known.join('\n')}\n ` : ','} or a person allows a file as planned: facet approve territory:<agent>:<file> --item ${item} --by <name>` : '';
        // nothing is added to the route where territories only inform: the build would not be refused these files
        return { lines, hint, add: govern.territory === 'enforce' ? p.add : [] };
    };
    const gatesFor = (item, stepId, step) => {
        const ev = events();
        const mine = ofItem(ev, item);
        const owned = (approvedCriteria(ev, item)?.criteria ?? []).filter((c) => c.by === stepId);
        const out = [];
        // A1 (plan 2.11): every measured criterion of the step has a result measured in this step — after its start, and by its run when the run is named
        const startAt = mine.map((e, i) => [e, i]).filter(([e]) => e.kind === 'step.start' && e.step === stepId).at(-1);
        for (const c of owned) {
            const tool = String(c.check ?? '').trim().split(/\s+/)[0];
            if (!tool || tool.startsWith('[')) continue;
            const got = startAt ? mine.slice(startAt[1] + 1).filter((e) => e.kind === 'evidence' && e.name === tool && (!startAt[0].run || e.run === startAt[0].run)).at(-1) : null;
            if (!got) out.push({ kind: 'A1', what: `${c.id}: no result of ${tool} measured in this step${startAt?.[0].run ? ` (run ${startAt[0].run})` : ''}`, fix: `run facet check ${tool} --item ${item} during the step${startAt?.[0].run ? ' with FACET_RUN set to the step\'s run' : ''}` });
            else if (!got.ok) out.push({ kind: 'A1', what: `${c.id}: ${tool} failed in this step`, fix: 'make it pass, or end the step BLOCKED and say why' });
        }
        // H1: the OKs this step's criteria rest on carry the receipts of the registered tools
        out.push(...receiptProblems(owned, latestEvidence(item), { commands: Object.fromEntries(checkNames().map((n) => [n, commandOf(n)])), builtin: BUILTIN_EVIDENCE, hash: (c) => sha256(c, 16) }));
        // H9: the handoff of the step names each of its criteria with its status
        const tname = TEMPLATE_OF[stepId];
        const hfile = tname ? path.join(work, item, `${tname}.md`) : null;
        if (owned.length) {
            if (!hfile || !fs.existsSync(hfile)) out.push({ kind: 'H9', what: `no handoff to state the criteria ${owned.map((c) => c.id).join(', ')}`, fix: `write ${hfile ? path.relative(CWD, hfile) : 'the step\'s handoff'} with one line per criterion: "<id>: done | blocked — why | partial — what is left"` });
            else {
                const st = criteriaStatus(fs.readFileSync(hfile, 'utf-8'), owned.map((c) => c.id));
                out.push(...st.problems);
                out.statuses = Object.fromEntries(Object.entries(st.found).map(([id, v]) => [id, v.reason ? `${v.status}: ${v.reason}` : v.status]));
            }
        }
        // territory (field report 39, 40): with govern.territory "enforce", what a working step changed itself stays inside its agent's territory
        // unless a person approved a pattern for it; the item's own folder (its handoffs) is always the agent's
        const manifest = ownersManifest();
        const terr = territoriesNow();
        if (govern.territory === 'enforce' && (manifest || terr) && step.agent && ['design', 'red', 'spec', 'probe', 'build', 'ops'].includes(stepId)) {
            const own = ownSince(item, stepId, mine).files.filter(notKit);
            const approvals = mine.filter((e) => e.kind === 'approval' && e.by && e.by !== step.agent).map((e) => e.what);
            // a person who approved this step's change of the checks saw each of those files as it is now: that one approval
            // also lets the agent change them — one decision for one move, not an H2 round and then a territory round
            // (field report, December). Only a file whose content is still the approved one; never a forbidden path
            const seen = seenChecks(mine, stepId, step.agent);
            const checkFile = (f) => checkFileChanges([f], govern.checkFiles ?? CHECK_FILES).length > 0;
            // the approval a hint offers is the file itself, not its folder: the narrowest permission that does the job
            const approve = (file) => `a person allows this file: facet approve territory:${step.agent}:${file} --item ${item} --by <name>${['build', 'ops'].includes(stepId) && checkFile(file) ? ` — or, as a change of the checks, facet approve check-files:${stepId} --item ${item} --by <name> (covers H2 and this territory)` : ''}`;
            if (terr) {
                // territories: any agent whose own patterns match may change the file; a forbidden path is refused whatever they say
                const rs = refusals(own, terr, { agent: step.agent, approvals, forbidden: govern.forbidden ?? DEFAULT_FORBIDDEN, exists: (f) => fs.existsSync(path.join(CWD, f)) }).filter((r) => r.why === 'forbidden' || !seen.has(r.file));
                for (const r of rs.slice(0, 8)) {
                    if (r.why === 'forbidden') out.push({ kind: 'forbidden', what: `${r.file} is a forbidden path (${r.pattern})`, fix: 'undo it — neither a territory nor an approval lifts a forbidden path; only a person can, with --force --by <name>, and it is recorded' });
                    else out.push({ kind: 'territory', what: r.why === 'other' ? `${r.file} may be changed by ${r.agents.join(', ')}, not by ${step.agent}` : `${r.file} is in no agent's territory`, fix: r.why === 'other' ? `hand it to ${r.agents.join(' or ')} and undo it, or ${approve(r.file)}` : `add it to ${step.agent}'s paths in ${project.territories}, or ${approve(r.file)}` });
                }
            } else for (const o of outsideTerritory(own, manifest, { agent: step.agent, approvals }).filter((o) => !seen.has(o.file)).slice(0, 8)) {
                out.push({ kind: 'territory', what: `${o.file} is ${o.owner ? `${o.owner}'s` : o.conflict ? `claimed by ${o.conflict.join(' and ')}` : 'nobody\'s'}, not ${step.agent}'s`, fix: `hand it to ${o.owner ?? 'its owner'} and undo it, or ${approve(o.file)}` });
            }
        }
        // H2 and H4 for the steps that change the product: their own changes, as the handoff check takes them
        const own = ownChanges(item, stepId, mine);
        if (own) {
            const { changed, checks, base } = own;
            const hashes = contentHashes(CWD, checks);
            const since = mine.map((e, i) => [e, i]).filter(([e]) => e.kind === 'step.start' && e.step === stepId).at(-1)?.[1] ?? -1;
            const byPerson = (e) => e.kind === 'approval' && e.what === `check-files:${stepId}` && e.by && e.by !== step.agent;
            // an approval covers the content the person saw, across restarts of the step; a new change needs a new one.
            // An approval recorded before content hashes (no `covers`) counts as before: only after the step's last start
            const lifted = mine.some((e, i) => byPerson(e) && (e.covers ? approvalCovers(e.covers, hashes) : i > since));
            if (checks.length && !lifted) out.push({ kind: 'H2', what: `${stepId} changed the checks it is judged by: ${checks.slice(0, 5).map((f) => (f === 'package.json' ? 'package.json (the settings of the kit, or a script the checks run)' : f)).join(', ')}`, fix: `undo those changes, or a person approves them as they are now: facet approve check-files:${stepId} --by <name> --note "<why>"${govern.territory === 'enforce' ? ` (the same approval lets ${step.agent} change these files under the territories)` : ''}` });
            const holes = placeholderLines(addedLines(CWD, changed.filter((f) => !checks.includes(f)), base ?? 'HEAD'), govern.placeholders ?? PLACEHOLDERS);
            for (const h of holes.slice(0, 8)) out.push({ kind: 'H4', what: `${h.file}: "${h.text}"`, fix: 'a placeholder where the work should be — do the work, or end the step BLOCKED and say what is missing' });
        }
        return out;
    };
    // tools a criterion may name: the configured checks and the tools that record evidence themselves
    const criteriaTools = () => [...new Set([...checkNames(), 'scan', 'trace', 'accept', 'mutate', 'neighbours', ...(project.criteriaTools ?? [])])];
    const commandEnv = () => safeEnv({ allow: govern.env ?? [], never: keyEnv ? [keyEnv] : [] });
    // plan 3.2: each kind of external scanner a project requires is a rule of its own — no fresh report, no pass
    const policy = () => [...(govern.policy ? readJson(path.resolve(CWD, govern.policy), DEFAULT_POLICY) : DEFAULT_POLICY), ...requiredScanRules(govern.scan?.required ?? []), ...extensions.flatMap((x) => x.rules ?? [])];
    const checkNames = () => [...Object.keys(govern.checks ?? {}), ...extensions.flatMap((x) => Object.keys(x.checks ?? {}))];
    const projectFacts = () => {
        const v = verifyJournal(journal, journalChecks());
        return { journalIntact: v.intact };
    };
    // evidence belongs to the state of the sources it was measured on; "off" restores time-only staleness
    const sourceIgnore = () => [...(govern.sourceIgnore ?? []), `${path.relative(CWD, journal).split(path.sep).join('/')}${isSegmented(journal) ? '/**' : ''}`, `${path.relative(CWD, journal).split(path.sep).join('/')}.lock`];
    let sourceMemo;
    let hashMemo;
    let graphMemo;
    const hashesNow = () => (hashMemo ??= fileHashes(CWD, { ignore: sourceIgnore(), include: govern.inputs ?? [], cache: path.join(work, '.hashcache.json') }));
    const sourceNow = () => (govern.source === 'off' ? null : (sourceMemo ??= sourceState(CWD, { ignore: sourceIgnore(), hashes: hashesNow() }).state));
    const sourceDirs = () => (project.dirs ?? ['src', 'server', 'lib', 'bin', 'tests', 'test', 'e2e']).filter((d) => fs.existsSync(path.join(CWD, d)));
    const graphNow = () => (graphMemo ??= buildGraph(CWD, sourceDirs()));
    // trust decay: what each check stands for. A check declares "covers"; one that does not covers everything.
    const coversOf = (name) => (typeof govern.checks?.[name] === 'object' ? govern.checks[name].covers : null) ?? govern.covers?.[name] ?? ['**'];
    const scopesFor = (names, item = null) => {
        if (govern.source === 'off') return null;
        const sc = scopesNow(hashesNow(), Object.fromEntries(names.map((n) => [n, coversOf(n)])), graphNow());
        if (!item) return sc;
        // a check's own outputs, rewritten by the green step after it passed, keep it fresh (0.9.x, п. 2б): those files are
        // counted as they were when the check passed — only for that check, only while they hold what green wrote
        for (const name of names) {
            const ex = outputsExempt(item, name);
            if (!ex.size || !sc[name]) continue;
            const list = sc[name].list.filter((f) => !(ex.has(f) && ex.get(f) === undefined));
            sc[name] = { ...sc[name], digest: sha256(list.map((f) => `${f}:${ex.has(f) ? ex.get(f) : (hashesNow().get(f) ?? 'absent')}`).join('\n'), 32), exempt: [...ex.keys()] };
        }
        return sc;
    };
    /** The files a check declares as its own outputs ("outputs" of the check in govern.checks), e.g. a baseline it writes. */
    const outputsOf = (name) => (typeof govern.checks?.[name] === 'object' && Array.isArray(govern.checks[name].outputs) ? govern.checks[name].outputs.filter((g) => typeof g === 'string') : []);
    const isOutputOf = (name, f) => outputsOf(name).map(globRe).some((re) => re.test(f));
    /**
     * Output files of a check that changed after its last passing evidence only as the green step wrote them: file → its
     * hash in that evidence (undefined: it did not exist then). Each needs a record of green, at its end, of the exact hash
     * it produced for this evidence; a later change — by hand, by another step — no longer matches it, and counts.
     */
    const outputsExempt = (item, name) => {
        const out = new Map();
        if (!outputsOf(name).length) return out;
        const mine = ofItem(events(), item);
        const last = mine.map((e, i) => [e, i]).filter(([e]) => e.kind === 'evidence' && e.name === name).at(-1);
        if (!last || !last[0].ok || !last[0].outputs) return out;
        const [ev, at] = last;
        const produced = new Map();
        for (const e of mine.slice(at + 1)) if (e.kind === 'step.end' && Array.isArray(e.produced)) for (const p of e.produced) if (p.check === name && p.evidence === ev.at) produced.set(p.file, p.hash);
        for (const [f, h] of produced) if ((hashesNow().get(f) ?? 'absent') === h && isOutputOf(name, f)) out.set(f, ev.outputs[f]);
        return out;
    };
    /** The checks run in an item without being named: not those a fix leaves for one run shared with others — and that is said. */
    const notDeferred = (state, names) => {
        const waits = new Set((state?.deferred ?? []).map((a) => a.check));
        for (const n of names.filter((x) => waits.has(x))) console.log(`– ${n}: not run in this fix — owed, one run for several fixes (facet owner owed)`);
        return names.filter((n) => !waits.has(n));
    };
    const evidenceNames = (item) => [...new Set([...checkNames(), ...events().filter((e) => e.kind === 'evidence' && e.item === item).map((e) => e.name)])];
    const digestsFor = (item) => {
        const sc = scopesFor(evidenceNames(item), item);
        return sc ? Object.fromEntries(Object.entries(sc).map(([k, v]) => [k, v.digest])) : null;
    };
    const kitVersion = () => (KIT ? readJson(path.join(KIT, 'package.json'), {}).version ?? null : null);
    let envMemo;
    /** Where this process measures: probed once per command; the external version probes are skipped for plain evidence and run for proofs and benchmarks. */
    const envNow = (tools = false) => {
        // govern.isolation names the sandbox this project runs in when it does not show itself (plan 2.7)
        const declared = govern.isolation ?? null;
        try {
            return tools ? environment(CWD, { kit: kitVersion(), declared }) : (envMemo ??= environment(CWD, { tools: false, kit: kitVersion(), declared }));
        } catch (error) {
            return fail(error.message);
        }
    };
    const inputs = () => govern.inputs ?? []; // ignored files a build reads all the same: they belong to the source state
    /** The guard benchmark shipped with this version of the tool: what says its checks catch anything. */
    const kitBenchmark = () => {
        const r = KIT ? readJson(path.join(KIT, 'benchmark', 'results', `${kitVersion()}.json`), null) : null;
        return r ? { digest: r.digest ?? sha256(JSON.stringify(r.cases ?? [])), version: r.version, passed: r.passed, total: r.total, env: r.environment?.comparable ?? null } : null;
    };
    const snapshotFile = (item, src) => path.join(work, item, 'states', `${src}.json`);
    /** What is stored with a piece of evidence so that it can decay precisely: its scope, and the tree it was measured on. */
    const bound = (item, name) => {
        const src = sourceNow();
        if (!src) return {};
        const file = snapshotFile(item, src);
        if (!fs.existsSync(file)) {
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, JSON.stringify(Object.fromEntries(hashesNow())));
        }
        const sc = scopesFor([name])[name];
        // the hashes of the check's own outputs as it leaves them: what a later rewrite by green is compared with
        const outs = outputsOf(name).length ? Object.fromEntries([...hashesNow()].filter(([f]) => isOutputOf(name, f))) : null;
        return { state: src, env: envNow().digest, isolation: envNow().isolation, run: process.env.FACET_RUN ?? undefined, scope: { digest: sc.digest, files: sc.files }, outputs: outs ?? undefined };
    };
    const judged = (item) => {
        const cal = calibration(events());
        return evaluate(events(), item, { policy: policy(), checks: checkNames(), source: sourceNow(), scopes: digestsFor(item), project: { ...projectFacts(), guardCatchLow: cal.length ? Math.min(...cal.map((c) => c.low)) : 0 } });
    };
    const evidence = (name, ok, value, detail, extra = {}) => {
        const item = opt('item', process.env.FACET_ITEM) ?? (openItems(events(), me).length === 1 ? openItems(events(), me)[0] : null);
        if (!item || !openItems(events()).includes(item)) return false;
        say({ kind: 'evidence', item, name, ok, value, detail, ...bound(item, name), ...extra });
        return true;
    };
    /** Runs one registered check and records its evidence with the receipt of the command; `as` records it under another name (the red check). */
    let lastLoad = null;
    const runCheck = async (item, name, { as = name, extra: given = {} } = {}) => {
        let extra = given;
        let loadOf = null;
        const cmd = typeof govern.checks?.[name] === 'object' ? govern.checks[name].run : govern.checks?.[name];
        const ext = extensions.find((x) => x.checks?.[name]);
        let ok;
        let value;
        let receipt;
        let exit;
        if (cmd) {
            const conf = typeof govern.checks?.[name] === 'object' ? govern.checks[name] : {};
            const limit = Number(opt('timeout', conf.timeout || 600));
            const r = await run(withItem(cmd, item), { cwd: CWD, env: itemEnv(item, commandEnv()), timeoutSec: limit, ledger: path.join(work, item, 'ledger.jsonl'), logDir: path.join(work, item, 'logs') });
            exit = r.exit;
            loadOf = r.load ?? null;
            ok = r.exit === 0;
            value = `exit ${r.exit}`;
            // a run cut off by its time limit still says how far it got (field report 44): counted from the log with the check's own patterns
            if (r.exit === 124 && conf.progress && r.log && fs.existsSync(r.log)) {
                const text = fs.readFileSync(r.log, 'utf-8');
                const count = (re) => (re ? (text.match(new RegExp(re, 'gm')) ?? []).length : null);
                extra = { ...extra, partial: { passed: count(conf.progress.pass), failed: count(conf.progress.fail), limit } };
                value = `timed out after ${limit} s: ${extra.partial.passed ?? '?'} passed, ${extra.partial.failed ?? '?'} failed so far`;
            }
            // what exactly was run and what it printed, so that a second party can compare its own run with this one
            receipt = { cmd: sha256(cmd, 16), exit: r.exit, log: r.log && fs.existsSync(r.log) ? sha256(fs.readFileSync(r.log), 16) : null };
        } else if (ext) ({ ok, value } = await ext.checks[name]({ cwd: CWD, item, events: events() }));
        else fail(`check: unknown check "${name}" (known: ${checkNames().join(', ')})`);
        // what the check itself wrote (its declared outputs, as it passed) is part of the state its evidence stands for; any other
        // file keeps the content read before, so a change made meanwhile still makes the evidence stale
        if (ok && hashMemo && outputsOf(name).length) {
            const now = stateRead().hashes;
            for (const f of new Set([...hashMemo.keys(), ...now.keys()])) if (isOutputOf(name, f)) now.has(f) ? hashMemo.set(f, now.get(f)) : hashMemo.delete(f);
            sourceMemo = undefined;
        }
        const recorded = as === name ? !!ok : exit !== undefined && exit !== 0 && exit !== 124;
        lastLoad = loadOf; // red: the check failed, and not by running out of time
        say({ kind: 'evidence', item, name: as, ok: recorded, value, receipt, ...(as === name ? bound(item, name) : {}), ...extra });
        console.log(`${(as === name ? ok : recorded) ? '✓' : '✗'} ${as}${as !== name ? ` = ${name}` : ''}${value !== undefined ? ` (${value})` : ''}`);
        if (as === name && ok && exit === 0) coverOwed(name, { item });
        return { ok: !!ok, recorded, value, exit, load: cmd ? lastLoad : null };
    };
    /**
     * A failure the environment caused, told from one the product caused (field report 45) — only with evidence:
     * the failing run was cut off by its limit or ran on a machine busier than its CPUs, and the check then passes
     * alone `settle` times in a row once the machine is quiet. Then the failure is recorded as the environment's
     * (`env.flake`, visible on the board, not a waiver) and the check's evidence is the passing runs. Anything less
     * and the failure stands as the product's. `settle` comes from govern.checks.<name>.settle or --settle.
     */
    /**
     * A long check (its "long": true) a person ran on exactly this content, with this kit and this command, passing, is not run
     * again (0.9.x, п. 2в): its result is recorded once more as reused — with the run it comes from and the person's
     * isolation, never as an independent run, so it raises nothing. `facet check <name> --rerun` runs it anyway.
     */
    const reusable = (item, name) => {
        const conf = typeof govern.checks?.[name] === 'object' ? govern.checks[name] : {};
        if (conf.long !== true || flag('rerun')) return null;
        const ev = ofItem(events(), item).filter((e) => e.kind === 'evidence' && e.name === name).at(-1);
        const run = ev?.reused ? ofItem(events(), item).find((e) => e.kind === 'evidence' && e.name === name && e.at === ev.reused.from && e.imported) : ev;
        if (!run?.ok || !run.imported?.by || !run.imported.state || !String(run.isolation ?? '').startsWith('declared:')) return null;
        const cmd = commandOf(name);
        if (!cmd || run.receipt?.cmd !== sha256(cmd, 16)) return null;
        if ((run.imported.kit ?? null) !== (kitVersion() ?? null)) return null;
        const read = stateRead();
        return read.state === run.imported.state ? { run, read } : null;
    };
    const settledCheck = async (item, name) => {
        const reuse = reusable(item, name);
        if (reuse) {
            const { run, read } = reuse;
            hashMemo = read.hashes;
            sourceMemo = read.state;
            say({ kind: 'evidence', item, name, ok: true, value: `reused: run by ${run.imported.by}`, reused: { from: run.at, by: run.imported.by, state: run.imported.state }, receipt: run.receipt, ...bound(item, name), isolation: run.isolation });
            console.log(`↺ ${name}: not run again — ${run.imported.by}'s run of ${run.at.slice(0, 16)} on this same state (${read.state.slice(0, 12)}), kit and command is reused; recorded as reused, not as an independent run (facet check ${name} --rerun runs it)`);
            return { ok: true, reused: true };
        }
        const first = await runCheck(item, name);
        const conf = typeof govern.checks?.[name] === 'object' ? govern.checks[name] : {};
        const settle = Number(opt('settle', conf.settle ?? 0));
        if (first.ok || !settle || first.exit === undefined) return first;
        const busy = first.load && first.load.cpus ? Math.max(first.load.start, first.load.end) > first.load.cpus : false;
        if (first.exit !== 124 && !busy) return first;
        // wait for a quiet machine (load under half the CPUs), at most quietWait seconds (600); Windows tells no load, so it only waits a moment
        const quiet = () => process.platform === 'win32' || os.loadavg()[0] < os.cpus().length / 2;
        const maxWait = Number(conf.quietWait ?? 600);
        for (let waited = 0; !quiet() && waited < maxWait; waited += 15) await new Promise((r) => setTimeout(r, 15000));
        console.log(`${name} failed ${first.exit === 124 ? 'by its time limit' : `under load ${first.load.start}→${first.load.end} on ${first.load.cpus} CPUs`} — running it alone ${settle} time(s) on a quiet machine`);
        let last = first;
        for (let i = 0; i < settle; i++) {
            last = await runCheck(item, name);
            if (!last.ok) return last; // fails alone too: the product's
        }
        say({ kind: 'env.flake', item, check: name, exit: first.exit, load: first.load ?? undefined, passes: settle });
        console.log(`${name}: the failure was the environment's — it passed alone ${settle} time(s); recorded as env.flake, not as a pass of the busy run`);
        return last;
    };
    const baseOf = (item) => ofItem(events(), item).find((e) => e.kind === 'item.open')?.base ?? 'HEAD';
    /**
     * Plan 3.3: the exceptions to the scan a person recorded — a finding's kind and place, a reason, a name and an end.
     * Active: not expired, for this item or the whole project; the latest per kind and place counts.
     */
    const scanWaivers = (item) => scanExceptions(events(), item);
    const runScan = (item) => {
        const r = scan(CWD, { ref: baseOf(item), forbidden: govern.forbidden ?? DEFAULT_FORBIDDEN, ignore: govern.scanIgnore ?? [], runs: ledgerOf(item), stores: [path.relative(CWD, path.join(work, item)), ...(govern.stores ?? [])] });
        // a blocking finding a person excepted, by kind and place, until its end — counted apart, never silently
        const active = scanWaivers(item).filter((w) => w.active);
        const covered = (f) => f.severity === 'block' && f.kind !== 'allow-outside-ignore' && active.find((w) => w.finding === f.kind && (f.where === w.where || f.where.startsWith(`${w.where}:`)));
        const waived = r.findings.filter(covered).map((f) => ({ kind: f.kind, where: f.where, by: covered(f).by, expires: covered(f).expires }));
        r.blocking -= waived.length;
        r.waived = waived;
        say({ kind: 'evidence', item, name: 'scan', ok: r.blocking === 0, value: r.findings.length, ...bound(item, 'scan'), approvals: r.approvals, ...(waived.length ? { waived } : {}), ...(r.partial ? { partial: true, notScanned: r.notScanned } : {}), detail: r.findings.slice(0, 5).map((f) => `${f.kind} ${f.where}`).join('; ') || undefined });
        return r;
    };
    const pickModel = (step, state) => {
        const base = modelFor(step, { loadouts: loadouts(), flow: flowDef, tier: state.tier });
        // plan 3.4b: the agent's record on this class of task, and the bar its risk sets
        const opened = ofItem(events(), state.item).find((e) => e.kind === 'item.open') ?? {};
        const taskClass = opened.class ?? routing()[state.item]?.class ?? (opened.mode === 'fix' ? 'fix' : null);
        const risk = opened.risk ?? routing()[state.item]?.risk ?? 'normal';
        const obsNow = project.router?.enabled ? observations(events()) : [];
        const r = project.router?.enabled && step.agent && !base.escalated ? route({ agent: step.agent, base: base.model, tier: state.tier, rows: matrix(obsNow, { minN: project.router.minN ?? 5 }), classRows: taskClass ? matrix(obsNow.filter((o) => o.taskClass === taskClass), { minN: project.router.minN ?? 5 }) : [], taskClass, risk, verdict: Boolean(step.verdict), ladder: flowDef.ladder, seen: obsNow.filter((o) => o.agent === step.agent).length, options: project.router }) : null;
        const ext = extensions.map((x) => x.route?.(step, { state, base: base.model, events: events() })).find(Boolean);
        const healed = step.agent ? overrides(events()).models[step.agent] : null; // a weak agent on probation one model up (facet heal)
        const ladder = flowDef.ladder ?? [];
        if (healed && !ext && ladder.indexOf(healed) > ladder.indexOf((r ?? base).model)) return { model: healed, reason: 'on probation one model up: its record on the smaller model was weak (facet heal)' };
        const chosen = ext ? { model: ext, reason: 'extension' } : (r ?? { model: base.model, reason: base.escalated ? 'one step up after repeated failure' : 'configured' });
        return otherThanProducers(step, state, chosen);
    };
    // A3 (plan 3.8): at high risk the judge does not share a model with the work it judges — the same model repeats the same blind spots
    const otherThanProducers = (step, state, chosen) => {
        const opened = ofItem(events(), state.item).find((e) => e.kind === 'item.open') ?? {};
        const risk = opened.risk ?? routing()[state.item]?.risk ?? null;
        if (!step.verdict || risk !== 'high' || !chosen.model) return chosen;
        const judges = new Set(state.steps.filter((s) => s.verdict).map((s) => s.id));
        const producers = new Set(ofItem(events(), state.item).filter((e) => e.kind === 'step.start' && !judges.has(e.step) && e.model).map((e) => e.model));
        if (!producers.has(chosen.model)) return chosen;
        const ladder = flowDef.ladder ?? [];
        const i = ladder.indexOf(chosen.model);
        const other = [...ladder.slice(i + 1), ...ladder.slice(0, Math.max(i, 0)).reverse()].find((m) => !producers.has(m));
        return other ? { model: other, reason: `high risk: the work was done on ${[...producers].join(', ')} — the judge runs on another model (A3)` } : chosen;
    };

    // ---- what the record says about the team itself ---------------------------------------------
    const judgedHypotheses = () => loadHypotheses(CWD).map((h) => {
        const designs = loadExperiments(CWD).filter((m) => m.arms);
        const design = designs.find((d) => d.confirms === h.design) ?? designs.find((d) => d.id === h.design) ?? null; // the repetition, when there is one
        const first = design?.confirms ? designs.find((d) => d.id === design.confirms) : null;
        const analysis = design ? analyseDesign(events(), design, { prior: first ? analyseDesign(events(), first) : null }) : null;
        return { h, design, analysis, v: judgeHypothesis(h, analysis) };
    });
    const trustGraphNow = () => {
        const suspect = new Set(overrides(events()).suspect); // a check marked suspect vouches for nothing until it is repaired
        return buildTrustGraph(events().filter((e) => !(e.kind === 'evidence' && suspect.has(e.name))));
    };
    const weaknessesNow = () => {
        const proposed = new Set(loadProposals(CWD).map((p) => `${p.mode}|${p.agent ?? '*'}`));
        return weaknesses({ events: events(), graph: trustGraphNow(), fadedLessons: faded(loadLessons(CWD), events()), openPatterns: patterns(events()).filter((p) => !proposed.has(`${p.mode}|${p.agent ?? '*'}`)), ladder: flowDef.ladder });
    };
    // ---- skill intelligence: what each step was given to read ------------------------------
    const allFacets = () => skills().flatMap((s) => s.facets);
    const loadedRefs = () => new Set(Object.keys(loadouts().roles ?? {}).flatMap((role) => loadoutPicks(loadouts(), role).picks).flatMap((pick) => resolvePicks(skills(), [pick]).facets.map((f) => f.ref)));
    /** The rule this item goes without, if any: recorded on item.open, so it is the same for every step and every resume. */
    const itemWithholding = (item) => ofItem(events(), item).find((e) => e.kind === 'item.open')?.withheld ?? null;
    /** Drawn when the item opens, over the live-withholdable rules of every role on its route. */
    const drawWithholding = (item, steps) => {
        const rate = project.skillint?.ablate?.rate ?? 0;
        if (!(rate > 0)) return null;
        const required = Number(govern.required ?? 1);
        const candidates = steps.filter((st) => st.agent && st.phase && loadouts().roles?.[st.agent]?.phases?.[st.phase]).flatMap((st) => {
            const lo = loadoutPicks(loadouts(), st.agent, st.phase);
            return compose(resolvePicks(skills(), lo.picks).facets, { budget: lo.budget }).used;
        }).filter((f) => liveWithholdable(f, { policy: policy(), required })).map((f) => f.ref);
        return withheldForItem(candidates, { item, rate, seed: project.skillint?.ablate?.seed });
    };
    const rulesFor = (step, item) => {
        if (!step.agent || !step.phase || !loadouts().roles?.[step.agent]?.phases?.[step.phase]) return { facets: [], withheld: [], file: null, experiments: [], lessons: [] };
        const lo = loadoutPicks(loadouts(), step.agent, step.phase);
        const used = compose(resolvePicks(skills(), lo.picks).facets, { budget: lo.budget }).used;
        // withholding in real work: one rule per ITEM, drawn once, and only a rule whose backstop the policy enforces
        const withheld = [];
        const drawn = itemWithholding(item);
        if (drawn && used.some((f) => f.ref === drawn.ref)) withheld.push(drawn.ref);
        // running experiments decide their own facet for this unit: the arm is a function of the seed, not of anybody's choice
        const experiments = [];
        for (const x of loadExperiments(CWD).filter((m) => m.status === 'running')) {
            const facet = used.find((f) => f.ref === x.facet);
            if (!facet || !facet.ablatable) continue;
            const arm = assign(x, unitOf(item, step.id, x));
            experiments.push({ id: x.id, facet: x.facet, arm, taskClass: routing()[item]?.class ?? null });
            if (arm === 'treatment' && !withheld.includes(x.facet)) withheld.push(x.facet);
            if (arm === 'control' && withheld.includes(x.facet)) withheld.splice(withheld.indexOf(x.facet), 1);
        }
        // designs (schema 2): several arms, dealt in blocks inside strata that are known before the work starts
        let given = used;
        let model = null;
        for (const d of loadExperiments(CWD).filter((m) => m.status === 'running' && m.arms)) {
            const facet = used.find((f) => f.ref === d.facet);
            if (!facet || !facet.ablatable) continue;
            const known = armOfUnit(events(), d, item, step.id); // a rework or a resume keeps the arm it was dealt
            const stratum = known?.stratum ?? stratumOf(d, { agent: step.agent, taskClass: routing()[item]?.class ?? null, difficulty: routing()[item]?.difficulty ?? itemState(events(), item)?.tier ?? null, risk: routing()[item]?.risk ?? null, model: modelFor(step, { loadouts: loadouts(), flow: flowDef }).model });
            const armId = known?.arm ?? armFor(d, stratum, unitsSoFar(events(), d, stratum));
            const arm = d.arms.find((a) => a.id === armId);
            experiments.push({ id: d.id, facet: d.facet, arm: armId, stratum });
            if (arm.facet === 'off' && !withheld.includes(d.facet)) withheld.push(d.facet);
            if (arm.facet === 'variant') given = given.map((f) => (f.ref === d.facet ? { ...f, body: fs.readFileSync(path.resolve(CWD, arm.variant), 'utf-8').replace(/^---[\s\S]*?---\n/, '') } : f));
            if (arm.order) given = arm.order === 'first' ? [...given.filter((f) => f.ref === d.facet), ...given.filter((f) => f.ref !== d.facet)] : [...given.filter((f) => f.ref !== d.facet), ...given.filter((f) => f.ref === d.facet)];
            if (arm.model) model = arm.model;
        }
        // the route adapted to this item: rules that guard a cause this agent keeps being sent back for
        for (const ref of adaptationFor(events(), item, step.id).facets) {
            const f = !given.some((x) => x.ref === ref) ? allFacets().find((x) => x.ref === ref) : null;
            if (f) given = [...given, f];
        }
        // what the team has learned for this situation changes what the agent is given; a running experiment outranks a lesson
        const learned = curriculum(recallLessons(loadLessons(CWD), events(), { agent: step.agent, taskClass: routing()[item]?.class ?? null, difficulty: routing()[item]?.difficulty ?? null, model: model ?? modelFor(step, { loadouts: loadouts(), flow: flowDef }).model }, { budgetWords: project.cognition?.words ?? 120 }));
        const underTest = new Set(experiments.map((x) => x.facet));
        for (const ref of learned.drop) if (!underTest.has(ref) && used.find((f) => f.ref === ref)?.ablatable && !withheld.includes(ref)) withheld.push(ref);
        for (const ref of learned.add) {
            const f = !underTest.has(ref) && !given.some((x) => x.ref === ref) ? allFacets().find((x) => x.ref === ref) : null;
            if (f) given = [...given, f];
        }
        // A4 (plan 3.8): at most `rules.max` rules, the agent's frequent causes first, and one worked case from its incidents
        const stepRules = project.rules ?? {};
        const causes = stepRules.max || stepRules.example ? causesOf(events(), step.agent) : new Map();
        const capped = pickRules(given, { max: stepRules.max ?? null, causes, keep: underTest });
        if (capped.left.length) given = capped.picked;
        const example = stepRules.example ? exampleFor(loadIncidents(CWD), step.agent, causes) : null;
        let file = null;
        if (withheld.length || given !== used || learned.notes.length || example) {
            file = path.join(work, item, `rules-${step.id}.md`);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, renderLoadout(compose(given.filter((f) => !withheld.includes(f.ref)), { budget: lo.budget }), { role: step.agent, phase: step.phase }) + (learned.notes.length ? `\n## Learned on this project\n${learned.notes.map((n) => `- ${n}`).join('\n')}\n` : '') + (example ? `\n${example}` : ''));
        }
        return { facets: given.map((f) => f.ref).filter((r) => !withheld.includes(r)), withheld, file, experiments, model, lessons: learned.ids, left: capped.left.length ? capped.left : undefined, example: example ? true : undefined };
    };

    function describe(n) {
        const at = `--item ${n.item}`;
        if (n.action === 'open') return 'OPEN an item: facet plan next shows what is ready; then facet flow open ITEM';
        if (n.action === 'complete') return n.outcome ? `${n.item} is set aside: ${n.outcome}.` : `${n.item} is closed.`;
        if (n.action === 'close') return `CLOSE ${n.item}: every step is done → facet flow close ${at}`;
        if (n.action === 'ask') {
            const s = itemState(events(), n.item)?.steps.find((x) => x.id === n.step);
            if (n.outcome === 'not-reproduced') return `ASK THE USER (${n.item} / ${n.step}): ${n.question}\nit does happen — with more to go on (device, data, exact steps): facet flow answer ${n.step} ${at} --text "…"\nit does not, or not now: facet flow close ${at} --outcome not-reproduced --by ${personName()}`;
            // gates that found a defect: an agent corrects it, the person is not asked what the reports already say
            const spent = (itemState(events(), n.item)?.cycles ?? 0) >= (flowDef.rework?.max ?? 2);
            if (s?.gates && s.status === 'blocked' && !spent) return `SEND BACK (${n.item} / ${n.step}): ${n.question}\na defect in the product: facet flow back build ${at} --reason "what the reports name"   (another step's: name it instead of build)\nonly when the gates need a decision of the person: ask, then facet flow answer ${n.step} ${at}`;
            return `ASK THE USER (${n.item} / ${n.step}): ${n.question}\nafter the answer: facet flow answer ${n.step} ${at}${s?.assisted && s.blockedFor ? ` --text "…"   (for ${s.blockedFor}, which asked while helping: add --redo)` : ''}`;
        }
        if (n.action === 'manual') return `DO IT YOURSELF (${n.item} / ${n.step}): ${n.what}\nbefore: facet flow start ${n.step} ${at}   after: facet flow end ${n.step} ${at} --status DONE`;
        // every line a command the person can paste as it is (field report, December): this item's id in place of <item>,
        // the person's name from git when known, and a check run through facet owner run — output kept, exit code recorded
        if (n.action === 'owner') {
            const who = personName();
            const fill = (t) => String(t).replace(/<item>|<ITEM>|\{item\}|\$ITEM\b/g, n.item);
            return [`ASK THE USER — yours to do before ${n.step} (${n.item}), all at once:`, ...n.actions.flatMap((a) => [
                `  ${a.id}: ${fill(a.do)}${a.why ? ` — ${a.why}` : ''}`,
                a.check ? `    run: facet owner run ${a.id} ${at} --by ${who}` : `    when done: facet flow did ${a.id} ${at} --by ${who}`,
            ]), ...(who.startsWith('<') ? ['(--by is your name, as a person — not an agent)'] : [])].join('\n');
        }
        if (n.action === 'judge') return `JUDGE (${n.item} / ${n.step}): facet flow judge ${at}\nno agent: the tool re-runs the red check and the project's checks and records the verdict itself`;
        if (n.action === 'gates') return `CALL IN PARALLEL (${n.item} / ${n.step}): ${n.agents.join(', ')} — save each report to the item folder\nbefore: facet flow start ${n.step} ${at}   after: facet flow end ${n.step} ${at} --status DONE|BLOCKED --for <agent that must fix>`;
        if (n.action === 'resume') {
            const state = itemState(events(), n.item);
            return `RESUME — the step was started and never ended. ${n.agents ? `Run the gates again (${n.agents.join(', ')}), in parallel,` : `Call ${n.agent}`}${n.mode ? ` (mode ${n.mode})` : ''}${n.model ? ` on ${n.model}` : ''} with this card instead of the full context:\n\n${resumeCard(state, n.step, { runs: ledgerOf(n.item), changed: changedFiles() })}\n\nafter: facet flow end ${n.step} ${at} --status DONE|BLOCKED|NEEDS-USER [--tokens N]`;
        }
        return [
            `CALL ${n.agent}${n.mode ? ` · mode ${n.mode}` : ''}${n.model ? ` · model ${n.model}${n.routed && n.routed !== 'configured' ? ` (${n.routed})` : ''}` : ''} · ${n.item} / ${n.step}${n.attempt > 1 ? ` · attempt ${n.attempt}` : ''}${n.assist ? ` · to unblock ${n.assist}` : ''}`,
            n.why ? `why: ${n.why}` : null,
            n.interrupted ? 'the previous attempt was interrupted: pass the output of `facet flow resume` to the agent' : null,
            n.phase ? `rules: ${fs.existsSync(path.resolve(CWD, rendered, `${n.agent}.${n.phase}.md`)) ? `${rendered}/${n.agent}.${n.phase}.md` : `facet compose --role ${n.agent} --phase ${n.phase}`}` : null,
            `before: facet flow start ${n.step} ${at}${n.assist ? ` --assist ${n.assist}` : ''}`,
            // A3 is asked for where the judge is called, not only in its own rules (field report, December: every verdict was
            // recorded as unmeasured, because nothing on the route asked for the measurement)
            n.verdict && !n.auto && (govern.measureFirst ?? 'warn') !== 'off' ? `measure first: ${n.agent} runs the checks itself (facet check ${at}), then records it — facet flow measured ${at} — and only then reads the handoffs; a verdict without it is recorded as unmeasured${govern.measureFirst === 'on' ? ', and refused' : ''}` : null,
            `after:  facet flow end ${n.step} ${at} --status DONE|BLOCKED|NEEDS-USER [--tokens N] [--for <agent>] [--question "…"]`,
        ].filter(Boolean).join('\n');
    }
    // ---- adaptive orchestration: the route follows what the record shows while the item runs ----
    const loadoutRefs = (st) => (st.agent && st.phase && loadouts().roles?.[st.agent]?.phases?.[st.phase] ? (() => {
        const lo = loadoutPicks(loadouts(), st.agent, st.phase);
        return compose(resolvePicks(skills(), lo.picks).facets, { budget: lo.budget }).used.map((f) => f.ref);
    })() : []);
    const changedSinceOpen = (item) => {
        const base = baseOf(item);
        const all = new Set(hashesNow().keys());
        return changedAndNew(CWD, base).filter((f) => all.has(f));
    };
    const planOf = (files) => {
        if (!files.length) return null; // nothing changed: nothing to plan
        try {
            return planRoute(files, { graph: graphNow(), owners: project.owners ?? readJson(path.resolve(CWD, 'owners.json'), null), flow: flowDef, planning: { ...DEFAULT_PLANNING, ...(project.planning ?? {}) } });
        } catch {
            return null; // a plan that cannot be made changes nothing; the route stays as it is
        }
    };
    const fixLimits = () => ({ ...FIX_LIMITS, ...(project.fix ?? {}) });
    /** The checks of a fix that do not stand on its content now: [{ name, why }]; not the check it leaves for a shared run. */
    const changedSinceChecks = (item) => {
        const waits = new Set((itemState(events(), item)?.deferred ?? []).map((a) => a.check));
        const written = checkNames().filter((n) => outputsOf(n).length);
        const last = new Map(ofItem(events(), item).filter((e) => e.kind === 'evidence').map((e) => [e.name, e]));
        const now = hashesNow();
        return (project.fix?.checks ?? checkNames()).filter((n) => !waits.has(n)).flatMap((name) => {
            const ev = last.get(name);
            if (!ev) return [{ name, why: 'was not run' }];
            if (!ev.ok) return [{ name, why: 'fails' }];
            if (!ev.state) return [{ name, why: 'does not say what content it ran on' }];
            if (ev.state === sourceNow()) return [];
            const then = readJson(snapshotFile(item, ev.state), null);
            if (!then) return [{ name, why: 'ran on another state of the sources' }];
            const res = coversOf(name).map(globRe);
            const moved = [...new Set([...Object.keys(then), ...now.keys()])].filter((f) => then[f] !== now.get(f) && res.some((re) => re.test(f)) && !written.some((n) => isOutputOf(n, f)));
            return moved.length ? [{ name, why: `ran before ${moved.slice(0, 3).join(', ')}${moved.length > 3 ? ` and ${moved.length - 3} more` : ''} changed` }] : [];
        });
    };
    /** Of what changed, what counts as the fix: a baseline a check or red wrote is no part of its size; one the build changed is. */
    const ofFix = (item, files) => {
        const written = checkNames().filter((n) => outputsOf(n).length);
        if (!written.length) return files;
        const byBuild = new Set(ownSince(item, 'build').files);
        return files.filter((f) => byBuild.has(f) || !written.some((n) => isOutputOf(n, f)));
    };
    /** The size and the risk of a fix, on what changed. */
    const measureFix = (item, files, plan) => {
        const mine = files.filter(notKit);
        // -z: a name with a letter outside ASCII comes as it is, so its added and removed lines are found, not its whole length
        const numstat = gitPaths(CWD, ['diff', '--numstat', '--no-renames', baseOf(item)]).map((l) => l.split('\t'));
        const tracked = new Map(numstat.map(([a, d, ...f]) => [f.join('\t'), (Number(a) || 0) + (Number(d) || 0)]));
        const lines = mine.reduce((n, f) => n + (tracked.get(f) ?? (fs.existsSync(path.join(CWD, f)) && fs.statSync(path.join(CWD, f)).size < 400000 ? fs.readFileSync(path.join(CWD, f), 'utf-8').split('\n').length : 0)), 0);
        return { lines, files: mine, risk: plan?.risk?.level ?? 'low', reasons: plan?.risk?.reasons ?? [] };
    };
    /**
     * The level an item must close at. A fix may have its own ("requiredFix" in govern; as "required" when not given) — only
     * while it is one: measured here again, on all that changed since it opened, so neither a change made after the verdict
     * nor a project that keeps its routes fixed ("adapt": false) lets something bigger out at the level of a fix.
     */
    const requiredFix = () => {
        const all = Number(govern.required ?? 1);
        if (govern.requiredFix === undefined) return all;
        const n = Number(govern.requiredFix);
        if (!Number.isInteger(n) || n < 1 || n > 4) fail('govern.requiredFix: a whole number from 1 to 4 — at 0 a fix would close with nothing checked');
        return Math.min(n, all);
    };
    const requiredOf = (item, { why = [] } = {}) => {
        const all = Number(govern.required ?? 1);
        const low = requiredFix();
        const state = low < all ? itemState(events(), item) : null;
        if (state?.mode !== 'fix') return all;
        if (state.closed) return ofItem(events(), item).filter((e) => e.kind === 'item.close').at(-1)?.required ?? all;
        const grew = adaptationsOf(events(), item).some((a) => a.op === 'judge');
        const files = ofFix(item, changedSinceOpen(item));
        const plan = planOf(files);
        const reasons = outgrown(measureFix(item, files, plan), fixLimits());
        if (files.length && !plan) reasons.push('its risk could not be measured');
        if (grew && !reasons.length) reasons.push('it outgrew a fix while it ran');
        why.push(...reasons);
        return reasons.length ? all : low;
    };
    let adapted = false;
    const adaptNow = (item) => {
        if (adapted || project.adapt === false) return [];
        adapted = true;
        const state = itemState(events(), item);
        if (!state || state.closed) return [];
        // a baseline the person's run of its check wrote is that run's result, not work that asks for more route: it is left out
        // while it holds exactly what that run left; the same file changed by anything else counts
        const byRun = new Map(ofItem(events(), item).filter((e) => e.kind === 'evidence' && e.ok && e.imported?.wrote).flatMap((e) => e.imported.wrote.map((f) => [f, e.outputs?.[f]])));
        const files = changedSinceOpen(item).filter((f) => !byRun.has(f) || byRun.get(f) !== hashesNow().get(f));
        const plan = planOf(files);
        const found = adapt({ state, flow: flowDef, plan, events: events(), facets: allFacets(), loadoutOf: loadoutRefs, limits: { ...ADAPT, ...(project.adaptLimits ?? {}) } });
        // a fix is measured once the build has started: more than a fix gets the steps a fix goes without (plan 3.4a)
        if (state.mode === 'fix' && state.steps.some((s) => s.id === 'build' && s.attempts > 0)) {
            const own = ofFix(item, files);
            const more = escalateFix({ state, flow: flowDef, measured: measureFix(item, own, own.length === files.length ? plan : planOf(own)), limits: fixLimits(), have: adaptationsOf(events(), item) });
            found.push(...more);
        }
        for (const a of found) say({ kind: 'route.adapt', item, ...a });
        if (found.length) console.log(`the route of ${item} changed:\n${renderAdaptations(found)}\n`);
        return found;
    };
    const upcoming = (item) => {
        adaptNow(item);
        let state = itemState(events(), item);
        const kept = gatesToKeep(state, events(), { source: sourceNow() });
        if (kept) {
            say({ kind: 'step.kept', item, step: kept.id, state: sourceNow(), why: 'returned for its papers only; the sources are what they were at the verdict' });
            console.log(`${kept.id}: not run again — the return was about the papers and no source changed since the gates passed (state ${String(sourceNow()).slice(0, 12)})\n`);
            state = itemState(events(), item);
        }
        const n = next(state, { loadouts: loadouts(), flow: flowDef });
        if (n.action !== 'call') return n;
        const step = state.steps.find((s) => s.id === n.step);
        const picked = pickModel(step, state);
        const ad = adaptationFor(events(), item, n.step);
        const ladder = flowDef.ladder ?? [];
        if (ad.model && ladder.indexOf(ad.model) > ladder.indexOf(picked.model)) return { ...n, model: ad.model, routed: `adapted: ${ad.why.at(-1)}` };
        return { ...n, model: picked.model, routed: picked.reason };
    };

    const flow = {
        open() {
            const item = positional[1];
            if (!item) fail('flow open: facet flow open ITEM [--route a,b] [--gates a,b] [--tier T] [--fix --brief FILE] [--force]');
            const ev = events();
            const known = routing()[item] ?? {};
            const open = openItems(ev, me);
            if (openItems(ev).includes(item)) fail(open.includes(item) ? `${item} is already open: facet flow next` : `${item} is held by ${holderOf(ev, item)} — two people do not work on one item; ask them to finish or to run: facet flow yield --item ${item}`);
            if (closedItems(ev).includes(item) && !flag('force')) fail(`${item} is already closed`);
            if (open.length && !flag('force')) fail(`${open.join(', ')} is still open — one item at a time (finish it, or --force)`);
            const missing = (known.deps ?? []).filter((d) => !closedItems(ev).includes(d));
            if (missing.length && !flag('force')) fail(`${item} depends on ${missing.join(', ')}, not closed yet`);
            const route = list(opt('route')).length ? list(opt('route')) : (known.route ?? []);
            const gates = opt('gates') !== undefined ? list(opt('gates')) : (known.gates ?? []);
            const lockedGates = (known.locked ?? []).filter((g) => !gates.includes(g));
            if (lockedGates.length) console.log(`gate(s) ${lockedGates.join(', ')} are locked by the route plan and stay on the route`);
            // a fix (plan 3.4a) runs a short route from a brief that says where, how, what was expected and what happened
            const fixMode = flag('fix') || known.mode === 'fix';
            if (fixMode) {
                const src = opt('brief') ?? known.brief;
                const dest = path.join(work, item, 'fix.md');
                const text = src ? (fs.existsSync(path.resolve(CWD, src)) ? fs.readFileSync(path.resolve(CWD, src), 'utf-8') : fail(`flow open --fix: ${src} does not exist`)) : fs.existsSync(dest) ? fs.readFileSync(dest, 'utf-8') : null;
                const sections = project.fix?.brief ?? FIX_BRIEF;
                if (!text) fail(`flow open --fix: a fix starts from its brief — --brief <file> with ${sections.map((x) => `## ${x}`).join(', ')}`);
                const lacks = fixBriefProblems(text, sections);
                if (lacks.length && !flag('force')) fail(`flow open --fix: the brief is not enough to start — the agents would ask for it later, one question at a time:\n${lacks.map((x) => `  ✗ ${x}`).join('\n')}\nComplete it and open again (or --force, which is recorded).`);
                fs.mkdirSync(path.dirname(dest), { recursive: true });
                if (src) fs.writeFileSync(dest, text);
            }
            const fixGates = opt('gates') !== undefined ? list(opt('gates')) : (known.locked ?? []);
            const steps = (fixMode ? fixSteps(flowDef, { gates: fixGates }) : stepsOf(flowDef, { route, gates, locked: (known.locked ?? []).map((agent) => ({ agent })), skip: known.skip ?? [] })).map(({ id, agent, mode, phase, gates: g, agents, manual, verdict, bookkeeping, auto }) => ({ id, agent, mode, phase, gates: g, agents, manual, verdict, bookkeeping, auto }));
            const base = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: CWD, encoding: 'utf-8' }).stdout?.trim() || undefined;
            const withheld = drawWithholding(item, steps);
            // what only the person can do in this item, declared by the project (facet.json "owner"): said now, asked when due (field report 26)
            const onRoute = new Set([...steps.map((s) => s.id), 'close']);
            const declared = (project.owner ?? []).filter((a) => a && a.id && a.do && onRoute.has(a.before ?? 'close')).map((a) => ({ id: a.id, before: a.before ?? 'close', do: a.do, why: a.why, check: typeof a.check === 'string' ? a.check : undefined, fixes: a.fixes }));
            for (const a of declared) if (a.fixes !== undefined && !sharedActions([a]).length) fail(`flow open: owner action "${a.id}": "fixes" is a whole number of at least 2, of an action that names a "check"`);
            // one run for several fixes ("fixes": N): not where the project requires every check of every item (level 2 and up)
            const { now: due, deferred } = splitActions(declared, events(), { fix: fixMode && requiredFix() < 2 });
            const covering = due.filter((a) => a.covers?.length);
            const ownerActions = due.map(({ fixes, covers, ...a }) => a);
            const waits = deferred.map(({ fixes, ...a }) => a);
            say({ kind: 'item.open', item, owner: ownerActions.length ? ownerActions : undefined, deferred: waits.length ? waits : undefined, mode: fixMode ? 'fix' : undefined, forced: (fixMode && flag('force')) || undefined, tier: opt('tier', known.tier ?? 'normal'), version: known.version, class: known.class, difficulty: known.difficulty, risk: known.risk ?? undefined, steps, rerun: flowDef.rework?.rerun ?? [], base, withheld: withheld ?? undefined });
            if (withheld) console.log(`this item goes without ${withheld.ref} (seeded draw, p=${withheld.p}); its backstop is enforced by the policy — nothing is announced to the agents`);
            const yours = [...ownerActions.map((a) => `before ${a.before}: ${a.do}`), ...steps.filter((s) => s.manual).map((s) => `${s.id}: ${s.manual}`)];
            console.log(`${item} opened with ${steps.length} steps: ${steps.map((s) => s.id).join(' → ')}${yours.length ? `\nwhat this item will need from you, asked when due:\n${yours.map((y) => `  · ${y}`).join('\n')}` : ''}${covering.map((a) => `\n${a.id} is due in this fix, for ${[...a.covers, item].join(', ')} together`).join('')}${deferred.map((a) => `\n${a.id} (${a.check}) is not asked in this fix: one run for up to ${a.fixes} fixes. It stays owed until it is done — facet owner owed`).join('')}\n\n${describe(upcoming(item))}`);
        },
        next() {
            const item = theItem(false);
            const n = item ? upcoming(item) : { action: 'open' };
            console.log(flag('json') ? JSON.stringify(n, null, 2) : describe(n));
        },
        /** flow start <step> [--item ID] [--assist STEP] [--model M] [--run ID] [--force --by NAME --reason "…"]: the step begins; out of turn only with --force, recorded. */
        start() {
            const item = theItem();
            const stepId = positional[1];
            const state = itemState(events(), item);
            const step = state?.steps.find((s) => s.id === stepId);
            if (!step) fail(`flow start: no step "${stepId}" in ${item} (steps: ${state?.steps.map((s) => s.id).join(', ')})`);
            const n = upcoming(item);
            if (n.step !== stepId && !flag('force')) fail(`flow start: the next step of ${item} is "${n.step ?? n.action}", not "${stepId}". Steps are not skipped; --force records an exception.${step.status === 'done' && step.agent && !step.verdict && !step.bookkeeping ? ` A defect found after ${stepId} sends the item back to it without force: facet flow back ${stepId} --item ${item} --reason "…"` : ''}`);
            const { model } = n.step === stepId && n.model ? n : pickModel(step, state);
            const rules = rulesFor(step, item);
            checkForceBy();
            // the state of the tree at every start — every step, every attempt, an assist too: what changes from here on,
            // while this step runs, is its own (H2, H4, territory, the handoff's "Files changed"); what was there before is not
            say({ kind: 'step.start', item, step: stepId, agent: step.agent, mark: markNow(CWD, events()) ?? undefined, settings: ['build', 'ops'].includes(stepId) ? settingsNow() : undefined, run: opt('run') ?? process.env.FACET_RUN ?? undefined, mode: step.mode, model: opt('model', rules.model ?? model ?? undefined), rework: step.rework || undefined, assist: opt('assist'), forced: n.step !== stepId || undefined, facets: rules.facets.length ? rules.facets : undefined, withheld: rules.withheld.length ? rules.withheld : undefined, lessons: rules.lessons?.length ? rules.lessons : undefined, experiments: rules.experiments.length ? rules.experiments : undefined, left: rules.left, example: rules.example });
            if (n.step !== stepId) forcedByPerson(item, `${stepId} started out of turn`);
            if (rules.file) console.log(`rules for this step (give the agent this file instead of its usual one): ${path.relative(CWD, rules.file)}`);
            if (rules.model) console.log(`model for this step, set by an experiment: ${rules.model} — call the agent on it`);
            const wanted = project.eval?.snapshot ?? [];
            if (wanted.includes(stepId) || flag('snapshot')) {
                const snap = snapshot(CWD, { item, step: stepId, workDir: work });
                if (snap.ok) say({ kind: 'snapshot', item, step: stepId, commit: snap.commit });
            }
            console.log(`${item} / ${stepId} started${step.agent ? ` (${step.agent}${opt('model', model) ? `, ${opt('model', model)}` : ''})` : ''}`);
        },
        /** flow end <step> --status DONE|BLOCKED|NEEDS-USER|INTERRUPTED [--item ID] [--tokens N] [--question "…"] [--force --by NAME --reason "…"]: the step ends; DONE is refused while its handoff or gates fail — every reason at once. */
        end() {
            const item = theItem();
            const stepId = positional[1];
            const state = itemState(events(), item);
            const step = state?.steps.find((s) => s.id === stepId);
            if (!step || step.status !== 'running') fail(`flow end: ${item} / ${stepId} is not running`);
            // a fix whose defect does not show (field report, December, point 17): a finding with its evidence, and the person's
            // to decide — whatever word the agent ended with, the step waits for them
            const outcome = opt('outcome');
            const seen = redSeen(item);
            if (outcome) {
                if (outcome !== 'not-reproduced') fail('flow end: --outcome not-reproduced is the only outcome');
                if (state.mode !== 'fix' || step.phase !== 'red') fail('flow end: --outcome not-reproduced ends the red step of a fix');
                if (seen.receipt) fail(`flow end: ${seen.receipt.check} was seen failing — the defect shows; end red with --status DONE`);
                if (!seen.misses.length) fail(`flow end: nothing on record shows that the defect does not appear — run the check that should show it: facet red <check> --item ${item}`);
            }
            const status = outcome ? 'NEEDS-USER' : opt('status');
            if (!['DONE', 'BLOCKED', 'NEEDS-USER', 'INTERRUPTED'].includes(status)) fail('flow end: --status DONE|BLOCKED|NEEDS-USER|INTERRUPTED');
            checkForceBy();
            // everything that keeps the step from DONE is said at once (field report 41, and December: refusals came in
            // layers): the agent fixes it in one round, not one problem per round
            const refused = [];
            // a step that owns criteria does not finish without an echo that passed after it started (plan 2.9)
            if (status === 'DONE' && !flag('force')) {
                const mineNow = ofItem(events(), item);
                const owned = (approvedCriteria(mineNow, item)?.criteria ?? []).filter((c) => c.by === stepId);
                const since = mineNow.map((e, i) => [e, i]).filter(([e]) => e.kind === 'step.start' && e.step === stepId).at(-1)?.[1] ?? -1;
                const passed = mineNow.slice(since + 1).some((e) => e.kind === 'echo' && e.step === stepId && e.ok);
                if (owned.length && !passed) refused.push(`${stepId} owns criteria ${owned.map((c) => c.id).join(', ')} and has no echo that passed — the agent writes echo.json before its first action, then: facet echo check ${stepId} --item ${item}`);
            }
            // what a --force passes over is written down with the step's end: which check, which file (one line each)
            const overrode = [];
            // red of a fix without a failure seen: the build would work on nothing, and the judge would send it back for ever
            if (status === 'DONE' && state.mode === 'fix' && step.phase === 'red' && !step.assisting && !seen.receipt) {
                if (flag('force')) overrode.push('red: no check was seen failing');
                else refused.push(`no check was seen failing before the fix — ${seen.misses.length ? `${[...new Set(seen.misses.map((e) => e.check))].join(', ')} passes. If the defect does not show, say so: facet flow end ${stepId} --item ${item} --outcome not-reproduced` : `facet red <check> --item ${item}`}`);
            }
            // the handoff is checked while its author is still in the room, not an hour later by the inspector
            let generated = [];
            const tname = TEMPLATE_OF[stepId];
            const hfile = tname ? path.join(work, item, `${tname}.md`) : null;
            if (status === 'DONE' && hfile && project.handoffCheck !== false) {
                const tpl = findTemplate([project.templates && path.resolve(CWD, project.templates), path.join(CWD, '.facet', 'templates'), KIT && path.join(KIT, 'templates')], tname);
                if (tpl && fs.existsSync(hfile)) {
                    // the same list `facet handoff check <step>` holds the handoff to: one reading of "Files changed" for both
                    const { changed, notes } = toList(item, stepId, step);
                    for (const n of notes) console.log(n);
                    const problems = checkHandoff(fs.readFileSync(hfile, 'utf-8'), tpl, { root: CWD, changed, generated: generatedNow() });
                    generated = generatedIn(fs.readFileSync(hfile, 'utf-8'), changed, generatedNow()).filter((g) => g.listed).map((g) => ({ pattern: g.pattern, files: g.files.length }));
                    if (generated.length) console.log(`generated files listed by their pattern: ${generated.map((g) => `${g.pattern} (${g.files})`).join(', ')}`);
                    say({ kind: 'evidence', item, name: 'handoff', ok: blocking(problems).length === 0, value: blocking(problems).length, step: stepId, detail: blocking(problems).slice(0, 4).map((p) => `${p.kind} ${p.what}`).join('; ') || undefined });
                    // a criteria block in the handoff is held to the gate now, while its author can still fix it (plan 2.8)
                    const stated = readCriteria(fs.readFileSync(hfile, 'utf-8'));
                    if (stated.found) {
                        const bad = [...stated.problems, ...gateCriteria(stated.criteria, { steps: state.steps.map((s) => s.id), tools: criteriaTools() })];
                        if (bad.length && !flag('force')) refused.push(`${path.relative(CWD, hfile)}: the criteria cannot be accepted\n${renderProblems(bad)}`);
                        else if (bad.length) overrode.push(...bad.map((p) => `criteria ${p.kind ?? ''} ${p.what ?? p}`.trim()));
                    }
                    if (blocking(problems).length && !flag('force')) refused.push(renderHandoff(path.relative(CWD, hfile), problems));
                    else if (blocking(problems).length) overrode.push(...blocking(problems).map((p) => `handoff ${p.kind} ${p.what}`));
                    else if (problems.length) console.log(renderHandoff(path.relative(CWD, hfile), problems));
                } else if (tpl && !fs.existsSync(hfile) && step.agent) console.log(`note: ${path.relative(CWD, hfile)} does not exist — the next agent has no handoff from ${step.agent}`);
            }
            if (status === 'DONE' && step.agent && !opt('tokens')) console.log('note: no --tokens given — the cost of this step will be unknown (copy the total the agent call reported)');
            // the gates against work declared done without being done (plan 2.10): H1 receipts, H2 checks untouched, H4 no placeholders, H9 every criterion's status
            let claimed;
            if (status === 'DONE') {
                const g = gatesFor(item, stepId, step);
                claimed = g.statuses;
                if (g.length) say({ kind: 'evidence', item, name: 'gates', ok: false, value: g.length, step: stepId, detail: g.slice(0, 4).map((p) => `${p.kind} ${p.what}`).join('; ') });
                if (g.length && !flag('force')) refused.push(`${stepId} is not done as declared\n${g.map((p) => `  ✗ ${p.kind} ${p.what} — ${p.fix}`).join('\n')}`);
                else if (g.length) {
                    // a forbidden path is passed over only by a person: --force --by NAME --reason, never by the agent or the coordinator alone
                    if (g.some((p) => p.kind === 'forbidden') && !opt('by')) fail(`flow end: ${g.filter((p) => p.kind === 'forbidden').map((p) => p.what).join('; ')} — a forbidden path is passed over only by a person: --force --by <name> --reason "…"`);
                    overrode.push(...g.map((p) => `${p.kind} ${p.what}`));
                }
            }
            // where the design puts its files, while it can still move them (field report, December, point 15)
            const placed = status === 'DONE' && stepId === 'design' && !step.assisting && hfile && fs.existsSync(hfile) ? placementOf(item, state, stepId, fs.readFileSync(hfile, 'utf-8')) : null;
            if (placed?.lines.length) {
                const text = `${path.relative(CWD, hfile)}: ${placed.lines.length} planned file(s) the item cannot write as planned\n${placed.lines.map((l) => `  ✗ ${l}`).join('\n')}${placed.hint}`;
                if (govern.territory !== 'enforce') console.log(`note: ${text}`);
                else if (!flag('force')) refused.push(text);
                else overrode.push(...placed.lines.map((l) => `planned ${l}`));
            }
            // the question is the agent's own words when its handoff has them (field report 28): the coordinator's retelling is
            // kept beside it. Only a handoff written in this run counts — a question left from an earlier run is stale, and
            // must not beat the --question given now (field report, December)
            const lastStart = ofItem(events(), item).filter((e) => e.kind === 'step.start' && e.step === stepId).at(-1)?.at;
            const fresh = hfile && fs.existsSync(hfile) && (!lastStart || fs.statSync(hfile).mtimeMs >= Date.parse(lastStart) - 2000);
            const written = ['NEEDS-USER', 'BLOCKED'].includes(status) && hfile && fs.existsSync(hfile) ? /^##\s*Question\b[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/m.exec(fs.readFileSync(hfile, 'utf-8'))?.[1]?.trim() || null : null;
            const found = outcome ? `the defect does not show: ${[...new Set(seen.misses.map((e) => e.check))].join(', ')} passes on the version it was reported for (${seen.misses.length} run(s))` : null;
            const hq = found ? [found, fresh ? written : opt('question')].filter(Boolean).join('. ') : fresh ? written : null;
            // a person is asked something: NEEDS-USER without a question leaves them "see the handoff" and nothing to answer
            if (status === 'NEEDS-USER' && !hq && !opt('question')?.trim()) refused.push(`NEEDS-USER needs the question for the person: "## Question" in ${hfile ? path.relative(CWD, hfile) : 'the step\'s handoff'} written in this run, or --question "…"${written && !fresh ? ' (the handoff\'s "## Question" is from before this run of the step)' : ''}`);
            // the judging step's verdict is its own proof's "## Verdict" (field report, December): read from it, not copied by hand
            const proofFile = step.verdict && !step.assisting ? path.join(work, item, `${TEMPLATE_OF[stepId] ?? 'proof'}.md`) : null;
            // one left from an earlier round is not this run's: a PASS from before a return must not stand for the corrected product
            const proofFresh = proofFile && fs.existsSync(proofFile) && (!step.startedAt || fs.statSync(proofFile).mtimeMs >= Date.parse(step.startedAt) - 2000);
            const judged = proofFile && status === 'DONE' ? (proofFresh ? proofOf(fs.readFileSync(proofFile, 'utf-8')) : { verdict: null, missing: true }) : null;
            if (judged?.verdict === 'NEEDS-USER' && !flag('force')) refused.push(`${path.relative(CWD, proofFile)} says NEEDS-USER: end the step --status NEEDS-USER --question "…", not DONE`);
            if (refused.length) fail(`${refused.join('\n\n')}\n\nflow end: the step is not DONE. Give all of these lines to ${step.agent ?? 'the step'} at once and end the step again (or --force --reason "…", recorded and shown by facet assure and facet trust).`, 1);
            // the step's tokens from the agents' own transcripts when none were typed (field report 42): every run of the step since it started, summed
            let tokens = opt('tokens') ? Number(opt('tokens')) : undefined;
            let tokensFrom = tokens !== undefined ? 'reported' : undefined;
            let tokenParts;
            if (tokens !== undefined && status === 'DONE') console.log(`tokens of ${stepId}: ${tokens} as reported — whether cache reads are in it is the reporter's; without --tokens, facet sums the step's transcripts itself and says what the total is made of`);
            if (tokens === undefined && project.cost?.auto !== false && step.agent) {
                const from = ofItem(events(), item).filter((e) => e.kind === 'step.start' && e.step === stepId).at(-1)?.at;
                const dir = project.cost?.transcripts ? path.resolve(CWD, project.cost.transcripts) : transcriptDir(CWD);
                const files = from ? transcriptFiles(dir, { since: Date.parse(from) - 60000, subagents: true }) : [];
                const runs = files.flatMap((f) => parseTranscript(f)).filter((u) => u.side && u.at >= from);
                if (runs.length) {
                    tokens = runs.reduce((n, u) => n + totalTokens(u), 0);
                    tokensFrom = `transcripts (${runs.length} model calls)`;
                    // what the total is made of (field report, December: a harness said 56 k where facet said 960 k — the
                    // difference was the cached context read again on every call, counted here and not there)
                    tokenParts = Object.fromEntries(['input', 'output', 'cacheRead', 'cacheWrite'].map((k) => [k, runs.reduce((n, u) => n + (u[k] ?? 0), 0)]));
                    console.log(`tokens of ${stepId}: ${tokens} from ${runs.length} model call(s) — input ${tokenParts.input}, output ${tokenParts.output}, cache written ${tokenParts.cacheWrite}, cache read ${tokenParts.cacheRead} (${tokens - tokenParts.cacheRead} without the cache reads, at list prices a cache read costs a tenth of an input token)`);
                    let rows = ownUsage();
                    for (const f of files) {
                        const source = path.relative(dir, f).split(path.sep).join('/');
                        rows = [...rows.filter((r) => r.source !== source), ...fold(attribute(parseTranscript(f), events()), source)];
                    }
                    fs.mkdirSync(path.dirname(usageFile), { recursive: true });
                    fs.writeFileSync(usageFile, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
                }
            }
            if (tokens === undefined && step.agent && project.cost?.auto !== false) console.log(`no transcript of ${step.agent} since the step started (looked in ${project.cost?.transcripts ?? transcriptDir(CWD)}): its tokens are not counted — pass --tokens N with the total the call reported`);
            // green rewriting a passing check's own outputs (a baseline) records the exact content it produced, for that
            // evidence: the check stays fresh while the file holds it (0.9.x, п. 2б). Only what changed while green ran
            let produced;
            if (status === 'DONE' && (step.phase === 'green' || stepId === 'green')) {
                const mineNow = ofItem(events(), item);
                const changedByGreen = new Set(ownSince(item, stepId, mineNow).files);
                produced = checkNames().flatMap((name) => {
                    const ev = mineNow.filter((e) => e.kind === 'evidence' && e.name === name).at(-1);
                    if (!ev?.ok || !ev.outputs) return [];
                    const files = [...new Set([...Object.keys(ev.outputs), ...[...hashesNow().keys()].filter((f) => isOutputOf(name, f))])];
                    return files.filter((f) => changedByGreen.has(f) && (hashesNow().get(f) ?? 'absent') !== (ev.outputs[f] ?? 'absent')).map((f) => ({ check: name, file: f, hash: hashesNow().get(f) ?? 'absent', evidence: ev.at }));
                });
                if (produced.length) console.log(`green rewrote the outputs of ${[...new Set(produced.map((p) => p.check))].join(', ')} (${produced.map((p) => p.file).join(', ')}): recorded; the checks stay fresh while these files hold what green wrote`);
                else produced = undefined;
            }
            // and at its end: what changes after it is not this step's
            say({ kind: 'step.end', item, step: stepId, agent: step.agent, status, outcome, produced, generated: generated.length ? generated : undefined, mark: markNow(CWD, events()) ?? undefined, criteria: claimed, tokens, tokensFrom, tokenParts, for: opt('for'), question: hq ?? opt('question'), retold: hq && !outcome && opt('question') && opt('question') !== hq ? opt('question') : undefined, forced: status === 'DONE' && flag('force') ? true : undefined, reason: status === 'DONE' && flag('force') ? opt('reason') : undefined, by: status === 'DONE' && flag('force') && opt('by') ? opt('by') : undefined, overrode: overrode.length ? overrode.slice(0, 40) : undefined });
            // an agent whose territory holds planned files, and who was not on the route, comes onto it before the work reaches them
            for (const a of placed?.add ?? []) {
                const now = itemState(events(), item).steps;
                const order = flowDef.steps.map((s) => s.id);
                const before = now.find((s) => order.indexOf(s.id) > order.indexOf(a.step.id) && s.status !== 'done');
                if (!before) continue;
                say({ kind: 'route.adapt', item, op: 'insert', step: a.step.id, before: before.id, agent: a.agent, def: { id: a.step.id, agent: a.agent, mode: a.step.mode, phase: a.step.phase }, why: `the design plans ${a.files.slice(0, 3).join(', ')}${a.files.length > 3 ? ` and ${a.files.length - 3} more` : ''}, which only ${a.agent} may write` });
                console.log(`the route of ${item} changed: + step ${a.step.id} (${a.agent}) before ${before.id} — the design plans ${a.files.join(', ')}`);
            }
            // a person who forced the end over a refusal, by name, waives it as they would a forced start (field report, December)
            if (status === 'DONE' && overrode.length) forcedByPerson(item, `${stepId} ended DONE over ${overrode.length} refusal(s)`);
            // and recorded through the same command a person uses, so its rules apply (A3, blockers, the judge's independence)
            if (judged && !judged.verdict) console.log(`note: ${path.relative(CWD, proofFile)} ${judged.missing ? (fs.existsSync(proofFile) ? 'was not written in this run' : 'does not exist') : 'has no verdict in its "## Verdict" section'} — nothing to record; the verdict is the person's to record: facet flow verdict PASS|REWORK --item ${item}`);
            if (judged?.verdict && judged.verdict !== 'NEEDS-USER' && KIT) {
                const args = ['flow', 'verdict', judged.verdict, '--item', item, ...(judged.fixes.length ? ['--fix', judged.fixes.join(',')] : []), ...(judged.scores.length ? ['--score', judged.scores.join(',')] : []), '--from-proof'];
                const v = spawnSync(process.execPath, [path.join(KIT, 'bin', 'facet.mjs'), ...args], { cwd: CWD, encoding: 'utf-8', env: process.env });
                console.log(v.status === 0 ? `verdict from ${path.relative(CWD, proofFile)}: ${(v.stdout || '').trim().split('\n')[0]}` : `the verdict of ${path.relative(CWD, proofFile)} was not recorded: ${(v.stderr || v.stdout || '').trim().split('\n').at(-1)}\nrecord it yourself: facet ${args.join(' ')}`);
            }
            console.log(`${item} / ${stepId} → ${status}\n\n${describe(upcoming(item))}`);
        },
        async verdict() {
            const item = theItem();
            const verdict = positional[1];
            if (!['PASS', 'REWORK'].includes(verdict)) fail('flow verdict: facet flow verdict PASS|REWORK [--fix agent:cause[:step],…] [--score agent=8,agent=7]');
            if (verdict === 'REWORK' && !list(opt('fix')).length) fail('flow verdict: REWORK needs --fix <agent,…> — a rework without an owner is nobody\'s');
            const judgingStep = itemState(events(), item)?.steps.filter((s) => s.verdict && s.status === 'done').at(-1) ?? null;
            const judging = judgingStep?.id ?? null;
            // the same verdict, already recorded from the proof when the judging step ended: said, not recorded twice
            const lastVerdict = ofItem(events(), item).filter((e) => e.kind === 'verdict').at(-1);
            if (judgingStep?.endedAt && lastVerdict && lastVerdict.at >= judgingStep.endedAt && lastVerdict.verdict === verdict && lastVerdict.fromProof) return void console.log(`${item}: ${verdict} is already recorded from the proof of ${judging}\n\n${describe(upcoming(item))}`);
            // A3 (plan 3.8): the inspector measures before it reads what the producers say — a verdict without `flow measured` in its run
            const measuredFirst = !judgingStep || judgingStep.auto || ofItem(events(), item).some((e) => e.kind === 'measured' && e.step === judging && e.at >= (judgingStep.startedAt ?? ''));
            const measureMode = govern.measureFirst ?? 'warn';
            if (!measuredFirst && measureMode === 'on' && !flag('force')) fail(`flow verdict: ${judging} recorded no measurement before its verdict — the inspector runs the checks and \`facet flow measured --item ${item}\` before it reads the handoffs (A3)`);
            if (!measuredFirst && measureMode !== 'off') console.log(`note: ${judging} gave its verdict without \`flow measured\` first — recorded as unmeasured (A3; govern.measureFirst "on" refuses it)`);
            const blocker = verdictBlocker(itemState(events(), item));
            if (blocker && !flag('force')) fail(`flow verdict: ${blocker}`);
            const scores = Object.fromEntries(list(opt('score')).map((s) => [s.split('=')[0], Number(s.split('=')[1])]));
            const fixes = list(opt('fix')).map((f) => ({ agent: f.split(':')[0], mode: f.split(':')[1] || undefined, step: f.split(':')[2] || undefined }));
            const route = itemState(events(), item)?.steps ?? [];
            for (const f of fixes) {
                if (f.step && !route.some((s) => s.id === f.step && s.agent === f.agent)) {
                    const own = route.filter((s) => s.agent === f.agent && !s.bookkeeping).map((s) => s.id);
                    if (!flag('from-proof')) fail(`flow verdict: ${f.agent} has no step "${f.step}" on this route${own.length ? ` (its steps: ${own.join(', ')})` : ''}`);
                    console.log(`note: the proof sends ${f.agent} back to "${f.step}", which is not its step here — all its steps are returned`);
                    f.step = undefined;
                }
                if (f.mode && !MODES.includes(f.mode)) fail(`flow verdict: unknown cause "${f.mode}" (one of: ${MODES.join(', ')})`);
                if (!f.mode && project.skillint?.requireCause) fail(`flow verdict: name the cause of each fix as --fix ${f.agent}:<cause> (one of: ${MODES.join(', ')})`);
            }
            // where it was found: the judging step whose proof this verdict rests on (the last one that ended)
            // H1 at the verdict: a PASS does not rest on an OK without the receipt of the registered tool (plan 2.10)
            if (verdict === 'PASS' && !flag('force')) {
                const h1 = receiptProblems(approvedCriteria(events(), item)?.criteria ?? [], latestEvidence(item), { commands: Object.fromEntries(checkNames().map((n) => [n, commandOf(n)])), builtin: BUILTIN_EVIDENCE, hash: (c) => sha256(c, 16) });
                if (h1.length) fail(`flow verdict: PASS rests on OKs without a valid receipt\n${h1.map((p) => `  ✗ ${p.kind} ${p.what} — ${p.fix}`).join('\n')}`);
            }
            checkForceBy();
            const paper = verdict === 'REWORK' && fixes.every((f) => PAPER.includes(f.mode));
            say({ kind: 'verdict', item, verdict, fixes, scores, paper: paper || undefined, state: paper ? (sourceNow() ?? undefined) : undefined, fromProof: flag('from-proof') || undefined, criteria: verdict === 'REWORK' && list(opt('criterion')).length ? list(opt('criterion')) : undefined, forced: (blocker && flag('force')) || undefined, unmeasured: (!measuredFirst && measureMode !== 'off') || undefined });
            if (blocker && flag('force')) forcedByPerson(item, `verdict ${verdict} before the steps were done`);
            // every return names the criteria it is about, and each gets its source step (plan 2.8)
            if (verdict === 'REWORK') for (const id of list(opt('criterion'))) {
                const o = await traceOrigin(item, id, { from: 'return', foundAt: judging });
                console.log(`origin ${id}: ${o.step ?? '?'}${o.agent ? ` (${o.agent})` : ''} — ${o.method}, ${o.cause}`);
            }
            console.log(`${item}: ${verdict}\n\n${describe(upcoming(item))}`);
        },
        /** judge [--item ID]: the verdict of a fix (plan 3.4a) — the tool re-runs the red check and the project's checks; no agent judges, none of the producers does. */
        /** measured [--item ID]: the inspector has re-run the checks itself and only now opens the producers' handoffs (plan 3.8, A3). */
        measured() {
            const item = theItem();
            const state = itemState(events(), item);
            const step = state?.steps.find((s) => s.verdict && s.status === 'running') ?? fail(`flow measured: no judging step of ${item} is running — it is recorded inside the inspector's run, after its checks`);
            const mine = ofItem(events(), item).filter((e) => e.at >= (step.startedAt ?? ''));
            const checks = [...new Set(mine.filter((e) => e.kind === 'evidence').map((e) => e.name))];
            const runs = ledgerOf(item).filter((r) => r.kind === 'run' && r.at >= (step.startedAt ?? ''));
            if (!checks.length && !runs.length) fail(`flow measured: nothing was measured in this run of ${step.id} — run the checks first (facet check …, facet run -- …), then record it`);
            say({ kind: 'measured', item, step: step.id, agent: step.agent, checks: checks.length ? checks : undefined, runs: runs.length });
            console.log(`${item}/${step.id}: measured (${checks.length ? checks.join(', ') : `${runs.length} command(s)`}). Now read the handoffs and the code.`);
        },
        async judge() {
            const item = theItem();
            const state = itemState(events(), item);
            const step = state?.steps.find((s) => s.verdict && s.auto);
            if (!step) fail(`flow judge: ${item} has no verdict the tool reaches itself — call the inspector (facet flow next)`);
            if (step.status === 'done') fail(`flow judge: ${item} is already judged`);
            const blocker = state.steps.slice(0, state.steps.indexOf(step)).filter((s) => s.status !== 'done');
            if (blocker.length) fail(`flow judge: steps not done yet: ${blocker.map((s) => `${s.id} (${s.status})`).join(', ')}`);
            const mine = ofItem(events(), item);
            // what only a person can judge is asked first, before any long check runs, and once
            const userCriteria = (approvedCriteria(events(), item)?.criteria ?? []).filter((c) => parseCheck(c.check)?.user);
            const granted = new Set(mine.filter((e) => e.kind === 'approval' && e.by).map((e) => e.what));
            const toConfirm = userCriteria.filter((c) => !granted.has(`criterion:${c.id}`));
            say({ kind: 'step.start', item, step: step.id, agent: 'facet', mode: 'JUDGE' });
            if (toConfirm.length) {
                const question = `only a person can judge ${toConfirm.map((c) => `${c.id} (${c.text})`).join('; ')} — look at the result, then: ${toConfirm.map((c) => `facet approve criterion:${c.id} --item ${item} --by <name>`).join(' && ')}; or send it back: facet flow verdict REWORK --item ${item} --fix slice-builder --force`;
                say({ kind: 'step.end', item, step: step.id, agent: 'facet', status: 'NEEDS-USER', question });
                return void console.log(`ASK THE USER (${item} / ${step.id}): ${question}\nafter: facet flow answer ${step.id} --item ${item}`);
            }
            const fixes = [];
            // the red check: seen failing before the build first started, passing now
            const buildAt = mine.findIndex((e) => e.kind === 'step.start' && e.step === 'build');
            const red = mine.filter((e, i) => e.kind === 'evidence' && e.name === 'red' && e.ok && (buildAt < 0 || i < buildAt)).at(-1);
            if (!red) {
                console.log(`✗ red: no check was seen failing before the build — the red step records it: facet red <check> --item ${item}`);
                fixes.push({ agent: 'red-first-specifier', mode: 'spec-gap' });
            } else if (!(await runCheck(item, red.check)).ok) fixes.push({ agent: 'slice-builder', mode: 'false-green' });
            // the project's own checks, as registered (facet.json fix.checks narrows them)
            for (const name of notDeferred(state, project.fix?.checks ?? checkNames()).filter((n) => n !== red?.check)) if (!(await settledCheck(item, name)).ok && !fixes.some((f) => f.agent === 'slice-builder')) fixes.push({ agent: 'slice-builder', mode: 'regression' });
            say({ kind: 'step.end', item, step: step.id, agent: 'facet', status: 'DONE' });
            const verdict = fixes.length ? 'REWORK' : 'PASS';
            say({ kind: 'verdict', item, verdict, fixes, scores: {}, by: 'facet' });
            console.log(`${item}: ${verdict}${fixes.length ? ` — back to ${fixes.map((f) => `${f.agent} (${f.mode})`).join(', ')}` : ''}\n\n${describe(upcoming(item))}`);
        },
        /** did <owner action id> --by NAME [--note]: a thing only the person could do, done (field report 26). */
        did() {
            const item = theItem();
            const id = positional[1];
            const state = itemState(events(), item);
            const a = state?.owner.find((x) => x.id === id);
            if (!a) fail(`flow did: no action "${id}" of the person in ${item} (${state?.owner.map((x) => x.id).join(', ') || 'none declared'})`);
            const agents = new Set(flowDef.steps.map((s) => s.agent).filter(Boolean));
            if (!opt('by') || agents.has(opt('by'))) fail('flow did: --by names the person who did it — not an agent');
            // what the person changed for it is theirs, not the step's that ran before (field report, December)
            say({ kind: 'owner.done', item, action: id, by: opt('by'), note: opt('note'), mark: markNow(CWD, events()) ?? undefined });
            console.log(`${item}: ${id} done by ${opt('by')}\n\n${describe(upcoming(item))}`);
        },
        /** flow ask <step> --question "…" [--by NAME]: say again what a waiting step asks — when the recorded question is wrong or missing, without running the agent again. */
        ask() {
            const item = theItem();
            const stepId = positional[1];
            const step = itemState(events(), item)?.steps.find((s) => s.id === stepId);
            if (!step || !['needs-user', 'blocked'].includes(step.status)) fail(`flow ask: ${item} / ${stepId} is not waiting for an answer`);
            if (!opt('question')?.trim()) fail('flow ask: --question "…" — what the person is asked');
            say({ kind: 'question', item, step: stepId, text: opt('question').trim(), by: opt('by'), was: step.question ?? undefined });
            console.log(describe(upcoming(item)));
        },
        /**
         * flow back [step] --reason "…" [--cause C] [--by NAME] [--item ID]: a defect found after the step — by the gates, a check or
         * a person's full run — sends the item back to it (build when not named) in turn, with nothing forced. Needs what found it:
         * gates that ended BLOCKED, a check that fails now, or a person by name. It is a rework: recorded as one, with its cause.
         */
        back() {
            const item = theItem();
            const state = itemState(events(), item);
            if (!state) fail(`flow back: ${item} is not opened`);
            if (state.closed) fail(`flow back: ${item} is closed — a defect found now is a fix of its own: facet flow open <id> --fix`);
            const to = positional[1] ?? 'build';
            const step = state.steps.find((s) => s.id === to);
            if (!step || !step.agent || step.verdict || step.bookkeeping) fail(`flow back: "${to}" is not a step an agent reworks (${state.steps.filter((s) => s.agent && !s.verdict && !s.bookkeeping).map((s) => s.id).join(', ')})`);
            if (step.status !== 'done') fail(`flow back: ${to} is ${step.status}, not done — the item is already there`);
            const running = state.steps.find((s) => s.status === 'running');
            if (running) fail(`flow back: ${running.id} is running — end it first (facet flow end ${running.id} --item ${item} --status BLOCKED --question "what it found")`);
            if (!opt('reason')?.trim()) fail('flow back: --reason "…" — what was found, for the agent that corrects it');
            const cause = opt('cause', 'regression');
            if (!MODES.includes(cause)) fail(`flow back: unknown cause "${cause}" (one of: ${MODES.join(', ')})`);
            const by = opt('by');
            if (by && new Set([...flowDef.steps, ...state.steps].map((s) => s.agent).filter(Boolean)).has(by)) fail('flow back: --by names the person who sends it back — not an agent');
            // what found it, since the step last ended: an agent does not send work back on its word alone
            const mine = ofItem(events(), item);
            const since = mine.map((e, i) => [e, i]).filter(([e]) => e.kind === 'step.end' && e.step === to && e.status === 'DONE').at(-1)?.[1] ?? 0;
            const later = mine.slice(since + 1);
            const latest = new Map(later.filter((e) => e.kind === 'evidence' && !['handoff', 'gates', 'red'].includes(e.name)).map((e) => [e.name, e]));
            const grounds = [
                ...state.steps.filter((s) => s.gates && s.status === 'blocked').map((s) => `${s.id} BLOCKED`),
                ...[...latest.values()].filter((e) => e.ok === false).map((e) => `${e.name} fails${e.imported?.by ? ` (run by ${e.imported.by})` : ''}`),
            ];
            if (!grounds.length && !by) fail(`flow back: nothing recorded since ${to} ended shows a defect — no gate BLOCKED, no check failing. Run the check that shows it (facet check <name> --item ${item}), or a person sends it back: --by NAME`);
            const max = flowDef.rework?.max ?? 2;
            if (state.cycles >= max && !by) fail(`flow back: ${item} was sent back ${state.cycles} time(s) already, the limit is ${max} — a person decides: facet flow back ${to} --item ${item} --reason "…" --by NAME`);
            say({ kind: 'verdict', item, verdict: 'REWORK', fixes: [{ agent: step.agent, mode: cause, note: opt('reason').trim() }], scores: {}, by, returned: { to, grounds: grounds.length ? grounds : undefined, reason: opt('reason').trim() } });
            console.log(`${item}: back to ${to} (${step.agent}) — ${[...grounds, by ? `sent by ${by}` : null].filter(Boolean).join('; ')}: ${opt('reason').trim()}\n\n${describe(upcoming(item))}`);
        },
        /**
         * flow answer <step> [--text "…"] [--redo | --for AGENT]: the person has answered; the step runs again. --redo: the answer is for
         * the helper that asked, not for the step it helps. --for AGENT: the answer is first work for another agent of the route
         * (a test it owns); the step runs again after it.
         */
        answer() {
            const item = theItem();
            if (flag('redo')) {
                const s = itemState(events(), item)?.steps.find((x) => x.id === positional[1]);
                if (!s?.assisted || !s.blockedFor || !['needs-user', 'blocked'].includes(s.status)) fail(`flow answer --redo: ${positional[1]} is not waiting on a helper's question`);
            }
            const state = itemState(events(), item);
            const step = state?.steps.find((s) => s.id === positional[1]);
            if (opt('for')) {
                if (flag('redo')) fail('flow answer: --redo or --for, not both');
                if (!step?.agent || !['needs-user', 'blocked', 'pending'].includes(step.status)) fail(`flow answer --for: ${positional[1]} is not waiting (${step?.status ?? 'no such step'})`);
                const helpers = [...new Set(state.steps.filter((s) => s.agent && s.id !== step.id && !s.verdict && s.agent !== step.agent).map((s) => s.agent))];
                if (!helpers.includes(opt('for'))) fail(`flow answer --for: no other step of ${item} is ${opt('for')}'s (${helpers.join(', ')})`);
            }
            say({ kind: 'answer', item, step: positional[1], text: opt('text'), redo: flag('redo') || undefined, for: opt('for') });
            // an answer that names files the waiting agent may not write: whose they are is said now, not at its next refusal
            if (step?.agent && opt('text') && !flag('redo') && !opt('for')) {
                const w = writersOf(item);
                const named = [...new Set([...String(opt('text')).matchAll(/(?:[\w@.~-]+\/)+[\w@.-]+\.\w+/g)].map((m) => m[0]))].filter((f) => w && !w.may(step.agent, f));
                for (const f of named) {
                    const other = state.steps.map((s) => s.agent).find((a) => a && a !== step.agent && w.may(a, f));
                    if (other) console.log(`note: ${f} is ${other}'s to write, not ${step.agent}'s. If your answer asks to change it: facet flow answer ${step.id} --item ${item} --for ${other} --text "…"`);
                }
            }
            console.log(describe(upcoming(item)));
        },
        close() {
            const item = theItem();
            const n = upcoming(item);
            if (opt('outcome')) return setAside(item, n);
            if (n.action !== 'close' && !flag('force')) fail(`flow close: ${item} is not finished — next is ${n.action} ${n.step ?? ''}`);
            runScan(item);
            // whatever level is required: a change part of which the scan could not read is not released
            // until each such file is taken off by a person's record with a reason (plan 1.7)
            const mine = ofItem(events(), item);
            const lastScan = mine.filter((e) => e.kind === 'evidence' && e.name === 'scan').at(-1);
            const granted = new Set(mine.filter((e) => e.kind === 'approval' && e.note).map((e) => e.what));
            const unread = lastScan?.partial ? (lastScan.approvals ?? []).filter((a) => a.startsWith('not-scanned:') && !granted.has(a)) : [];
            if (unread.length) fail(`flow close: the scan could not read ${unread.length} changed file(s): ${unread.map((a) => a.slice('not-scanned:'.length)).join(', ')}\nLook at each yourself, then: facet approve <name> --by <person> --note "<why it holds no secret>"\n  ${unread.join('\n  ')}`);
            const verdictOnItem = judged(item);
            const more = [];
            const needs = requiredOf(item, { why: more });
            // --level asks for more than the project does, never for less: what is lowered is a rule, by a person, on record (facet waive)
            const asked = opt('level') === undefined ? 0 : Number(opt('level'));
            const floor = needs;
            if (!Number.isInteger(asked) || asked < 0 || asked > 4) fail('flow close: --level is a whole number from 0 to 4');
            if (opt('level') !== undefined && asked < floor) fail(`flow close: --level ${asked} is below what the project requires (L${floor}) — it can only ask for more. To accept a rule that is not met: facet waive <rule> --item ${item} --reason "…" --by <name>`);
            const g = gate(verdictOnItem, { required: Math.max(asked, floor) });
            if (!g.allow) fail(`${renderEvaluation(verdictOnItem, g)}\n${more.length ? `\nmore than a fix, so it closes at the level of any item (L${needs}): ${more.join('; ')}\n` : ''}\n\nflow close: the policy is not met. Fix what is listed, or let a person take the decision on record:\n  facet waive <rule> --item ${item} --reason "…" --by <name>`);
            // at the lower level of a fix the policy does not ask for fresh checks (they are L2): what it closes on is said here —
            // every check but the one it leaves for later passed on this content; a baseline a check writes is not content of the fix
            if (needs < Number(govern.required ?? 1)) {
                const late = changedSinceChecks(item);
                if (late.length) fail(`flow close: ${late.map((l) => `${l.name} ${l.why}`).join('; ')} — run what the change touches, then close: facet check --stale --item ${item}`);
            }
            const ev = events();
            const blamed = new Set(ofItem(ev, item).filter((e) => e.kind === 'verdict').flatMap((v) => (v.fixes ?? []).map((f) => f.agent)));
            let settled = 0;
            const retired = [];
            for (const r of ofItem(ev, item).filter((e) => e.kind === 'mem.recall')) {
                const c = credit(memoryFile, r.ids, !blamed.has(r.agent));
                settled += c.settled;
                retired.push(...c.retired);
            }
            const base = ofItem(ev, item).find((e) => e.kind === 'item.open')?.base;
            const commits = base ? (spawnSync('git', ['rev-list', '--abbrev-commit', `${base}..HEAD`], { cwd: CWD, encoding: 'utf-8' }).stdout ?? '').split('\n').filter(Boolean) : [];
            say({ kind: 'item.close', item, commit: opt('commit') ?? commits[0], commits, level: verdictOnItem.level, required: needs < Number(govern.required ?? 1) ? needs : undefined });
            const excepted = ofItem(events(), item).filter((e) => e.kind === 'evidence' && e.name === 'scan').at(-1)?.waived ?? [];
            if (excepted.length) console.log(`closed with exceptions to the scan:\n${excepted.map((w) => `  ${w.kind} at ${w.where} — by ${w.by}, until ${w.expires.slice(0, 10)}`).join('\n')}`);
            const proxied = (approvedCriteria(events(), item)?.criteria ?? []).filter((c) => String(c.proxy ?? '').trim());
            if (proxied.length) console.log(`checked by proxy — the tools measured something else than what was seen:\n${proxied.map((c) => `  ${c.id}: ${c.text} — measured: ${c.proxy}`).join('\n')}`);
            // what the agents noticed beyond the task, for the person who closes it (plan 2.12)
            const noticedHere = tensionsOf(events(), item);
            if (noticedHere.length) console.log(`${item}: ${noticedHere.length} tension(s) recorded by the agents — read them:\n${renderTensions(noticedHere)}`);
            if (govern.attestations) {
                const dir = path.resolve(CWD, govern.attestations);
                fs.mkdirSync(dir, { recursive: true });
                fs.writeFileSync(path.join(dir, `${item}.json`), `${JSON.stringify(attest(events(), item, { policy: policy(), checks: checkNames(), project: projectFacts() }), null, 2)}\n`);
            }
            console.log(`${item} closed at ${verdictOnItem.label}${g.waived.length ? ` with ${g.waived.length} waiver(s)` : ''}${settled ? ` · ${settled} recalled memories settled${retired.length ? `, retired: ${retired.join(', ')}` : ''}` : ''}`);
            const owed = owedRuns(events());
            if (owed.length) console.log(owedNote(owed));
        },
        yield() {
            const item = theItem();
            say({ kind: 'item.yield', item, reason: opt('reason') });
            console.log(`${item} released: its history stays, somebody else may open it`);
        },
        status() {
            const item = theItem(false);
            if (!item) return void console.log(`no open item${me ? ` held by ${me}` : ''} · ${openItems(events()).length} open in all · ${closedItems(events()).length} closed${owedRuns(events()).length ? `\n${owedNote(owedRuns(events()))}` : ''}`);
            const state = itemState(events(), item);
            // an id that was never opened is said as such, not a TypeError (field report, December)
            if (!state) fail(`${item} is not opened: facet flow open ${item}${openItems(events()).length ? ` (open: ${openItems(events()).join(', ')})` : ''}`, 2);
            const ad = adaptationsOf(events(), item);
            const watched = watchOf(item);
            const flags = watchLines(watched);
            const running = watched.filter((r) => r.watch?.state === 'ok' && r.watch.running).map((r) => `  ▶ ${r.step.id}: ${r.watch.why}`);
            console.log(`${item} · tier ${state.tier} · rework cycles ${state.cycles}${state.verdict ? ` · last verdict ${state.verdict}` : ''}\n${statusLines(state).join('\n')}${[...running, ...flags].length ? `\n${[...running, ...flags].join('\n')}` : ''}${ad.length ? `\nadapted while it ran:\n${renderAdaptations(ad)}` : ''}`);
        },
        /** watch [--every MIN]: every open item's running steps, measured; exit 3 when one has stalled. With --every, again and again (a terminal beside the work, or a schedule). */
        async watch() {
            const once = () => {
                const items = openItems(events());
                const rows = items.flatMap((i) => watchOf(i).map((r) => ({ item: i, ...r })));
                const stalled = rows.filter((r) => r.watch?.state === 'stalled');
                const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
                if (!rows.length) console.log(`${stamp} · ${items.length} open item(s), no step running`);
                for (const r of rows) console.log(`${stamp} · ${r.item} / ${r.step.id} (${r.step.agent ?? 'you'}): ${r.watch.state === 'stalled' ? '✗ STALLED' : r.watch.state === 'long' ? '⚠ LONG' : '✓'} — ${r.watch.why}`);
                return stalled.length;
            };
            const every = Number(opt('every', 0));
            if (!every) {
                if (once()) process.exitCode = 3;
                return;
            }
            for (;;) {
                once();
                await new Promise((r) => setTimeout(r, every * 60000));
            }
        },
        resume() {
            const item = theItem();
            const state = itemState(events(), item);
            const step = state.steps.find((s) => s.status === 'running') ?? state.steps.find((s) => s.interrupted && s.status === 'pending');
            if (!step) return void console.log(`nothing is in progress in ${item}\n\n${describe(upcoming(item))}`);
            console.log(resumeCard(state, step.id, { runs: ledgerOf(item), changed: changedFiles() }));
        },
    };

    /** Plan 3.5: what each agent reads on every call — its definition and its composed rules — with the rules the record calls weak. */
    const surfaceOfAgents = () => {
        const facets = allFacets();
        const verdicts = new Map(diagnose(exposures(events(), { ledgerOf, facets }), facets).map((r) => [r.facet, r.verdict]));
        const roles = loadouts().roles ?? {};
        return Object.entries(roles).flatMap(([agent, role]) => Object.keys(role.phases ?? {}).map((phase) => {
            const lo = loadoutPicks(loadouts(), agent, phase);
            const rules = compose(resolvePicks(skills(), lo.picks).facets, { budget: lo.budget }).used;
            const file = [path.join(CWD, '.claude', 'agents', `${agent}.md`), path.join(KIT, 'agents', `${agent}.md`)].find((f) => fs.existsSync(f));
            return agentSurface({ agent, phase, definition: file ? fs.readFileSync(file, 'utf-8') : '', rules, verdicts });
        }));
    };

    return {
        surfaceOfAgents,
        flowNames: () => Object.keys(flow),
        evidence,
        flow() {
            if (!flow[positional[0]]) fail(`flow: ${Object.keys(flow).join(' | ')}`);
            flow[positional[0]]();
        },
        note() {
            const item = theItem();
            const text = positional.join(' ').trim();
            const step = itemState(events(), item)?.steps.find((s) => s.status === 'running');
            if (!text) fail('note: facet note "what is done; what is next" [--item ID]');
            if (!step) fail(`note: no step is running in ${item}`);
            if (text.length > 200) fail(`note: ${text.length} characters — a checkpoint is at most 200: what is done, what is next`);
            say({ kind: 'note', item, step: step.id, text });
            console.log(`checkpoint saved (${item} / ${step.id})`);
        },
        mem() {
            const mode = positional[0];
            if (mode === 'add') {
                const r = remember(memoryFile, { kind: opt('kind'), text: opt('text'), about: list(opt('about')), anchor: opt('anchor'), by: opt('by'), item: theItem(false) ?? undefined }, { root: CWD });
                if (!r.ok) fail(`mem add: ${r.reason}`, r.twin ? 3 : 1);
                console.log(`remembered ${r.entry.id}${r.entry.anchor ? ` anchored to ${r.entry.anchor}` : ''}`);
            } else if (mode === 'recall') {
                const r = recall(memoryFile, { files: list(opt('files')), topics: list(opt('topics')), budgetWords: Number(opt('budget', 120)), root: CWD });
                const item = theItem(false);
                if (r.used.length && item) say({ kind: 'mem.recall', item, agent: opt('agent'), ids: r.used.map((m) => m.id) });
                console.log(renderRecall(r));
            } else if (mode === 'list') {
                for (const m of loadMemory(memoryFile)) console.log(`${m.id}  ${condition(m, CWD).padEnd(7)} ${m.kind.padEnd(8)} use ${m.uses} · utility ${utility(m).toFixed(2)}  [${m.about.join(', ')}]  ${m.text}`);
            } else if (mode === 'retire') {
                retire(memoryFile, positional.slice(1), opt('reason', 'retired by hand'));
                console.log(`retired ${positional.slice(1).join(', ')}`);
            } else fail('mem: facet mem add --kind pitfall|decision|fact|how --text "…" --about glob,topic [--anchor path:1-9] | recall --files a,b [--topics t] [--agent A] | list | retire ID');
        },
        cost() {
            const mode = positional[0];
            if (mode === 'import') {
                // --auto: the transcripts Claude Code keeps for this folder (field report 42), written in the last --days (30)
                const dir = project.cost?.transcripts ? path.resolve(CWD, project.cost.transcripts) : transcriptDir(CWD);
                const files = flag('auto') ? transcriptFiles(dir, { since: Date.now() - Number(opt('days', 30)) * 86400000 }) : positional.slice(1);
                if (!files.length) fail(flag('auto') ? `cost import --auto: no transcripts in ${dir} (cost.transcripts in facet.json names another folder)` : 'cost import: facet cost import <transcript.jsonl>… | --auto [--days N]');
                let rows = ownUsage();
                for (const f of files) {
                    const source = flag('auto') ? path.relative(dir, f).split(path.sep).join('/') : path.basename(f);
                    const folded = fold(attribute(parseTranscript(path.resolve(CWD, f)), events()), source);
                    rows = [...rows.filter((r) => r.source !== source), ...folded];
                    console.log(`${source}: ${folded.reduce((s, r) => s + r.calls, 0)} model calls in ${folded.length} rows`);
                }
                fs.mkdirSync(path.dirname(usageFile), { recursive: true });
                fs.writeFileSync(usageFile, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
            } else if (mode === 'report' || !mode) {
                const item = opt('item');
                const rows = usage().filter((r) => !item || r.item === item);
                const ev = item ? events().filter((e) => e.item === item) : events();
                const r = costReport(rows, ev, { prices: project.prices ?? {} });
                console.log(flag('json') ? JSON.stringify(r, null, 2) : renderCost(r));
            } else fail('cost: facet cost import <transcript.jsonl>… | report [--item ID] [--json]');
        },
        eval() {
            const mode = positional[0] ?? 'matrix';
            const obs = () => observations(events(), { tokensOf: tokensOf() });
            const minN = Number(opt('min', project.eval?.minN ?? 5));
            if (mode === 'matrix') {
                const rows = matrix(obs(), { minN }).filter((r) => !opt('agent') || r.agent === opt('agent'));
                console.log(flag('json') ? JSON.stringify(rows, null, 2) : rows.length ? renderMatrix(rows) : 'no closed items yet — the matrix fills as items close');
                const replays = events().filter((e) => e.kind === 'eval.replay');
                if (replays.length && !flag('json')) console.log(`\nreplays:\n${replays.map((e) => `  ${e.item}/${e.step} ${String(e.agent).padEnd(20)} ${String(e.model).padEnd(8)} checks ${e.passed}/${e.total}${e.tokens ? ` · ${e.tokens} tok` : ''}`).join('\n')}`);
            } else if (mode === 'routes') {
                // plan 3.4b: what the record-based route would have chosen on the finished items, priced by median tokens
                const all = obs();
                const rows = matrix(all, { minN });
                const cmp = compareRoutes(all.filter((o) => !opt('agent') || o.agent === opt('agent')), { rows, classRowsOf: (c) => (c ? matrix(all.filter((o) => o.taskClass === c), { minN }) : []), ladder: flowDef.ladder, options: { ...(project.router ?? {}), minN } });
                if (flag('json')) return void console.log(JSON.stringify(cmp, null, 2));
                const moved = cmp.lines.filter((l) => l.was !== l.now);
                console.log(`${cmp.lines.length} agent runs on closed items; the record would change the model of ${cmp.changed}${moved.length ? `:\n${moved.slice(0, 20).map((l) => `  ${l.item} ${String(l.agent).padEnd(18)} ${l.taskClass ?? '-'} ${l.was} → ${l.now} — ${l.reason}`).join('\n')}` : ''}`);
                console.log(cmp.before ? `tokens of the priced runs: ${cmp.before} → ${cmp.after} (${cmp.after <= cmp.before ? '−' : '+'}${Math.abs(Math.round((1 - cmp.after / cmp.before) * 100))} %) · ${cmp.unpriced} run(s) without a price. An estimate from medians, not a replay: the replay of the pilot tasks decides (plan 3.4).` : 'no tokens recorded: nothing to price (facet cost import)');
            } else if (mode === 'compare') {
                const rows = matrix(obs(), { minN });
                const agents = opt('agent') ? [opt('agent')] : [...new Set(rows.map((r) => r.agent))];
                const out = agents.flatMap((a) => compareModels(rows, a, { ladder: flowDef.ladder, minN }));
                console.log(out.length ? out.map((c) => `${c.agent}: ${c.verdict}${c.saving !== null ? ` · median tokens ${c.saving >= 0 ? '−' : '+'}${Math.abs(Math.round(c.saving * 100))}% on ${c.cheap}` : ''}`).join('\n') : 'no agent has run on two models yet — use: facet eval replay --item ID --step STEP --model MODEL');
            } else if (mode === 'snapshot') {
                const item = theItem();
                const r = snapshot(CWD, { item, step: opt('step'), workDir: work });
                if (!r.ok) fail(`eval snapshot: ${r.reason}`);
                say({ kind: 'snapshot', item, step: opt('step'), commit: r.commit });
                console.log(`snapshot ${r.commit.slice(0, 8)} of ${item}/${opt('step')} with ${r.handoffs.length} handoff file(s)`);
            } else if (mode === 'replay') {
                const [item, step, model] = [opt('item'), opt('step'), opt('model')];
                if (!item || !step || !model) fail('eval replay: facet eval replay --item ID --step STEP --model MODEL');
                const r = replaySetup(CWD, { item, step, model, workDir: work, workName: path.relative(CWD, work) });
                if (!r.ok) fail(`eval replay: ${r.reason}`);
                const s = itemState(events(), item)?.steps.find((x) => x.id === step);
                console.log(`worktree ready: ${path.relative(CWD, r.dir)} (snapshot ${r.commit.slice(0, 8)})\nRun ${s?.agent ?? 'the agent of this step'} there on ${model} with the same instruction as the original step, then:\n  facet eval judge --dir ${path.relative(CWD, r.dir)} --item ${item} --step ${step} --model ${model} [--tokens N]`);
            } else if (mode === 'judge') {
                const checks = project.eval?.checks ?? {};
                if (!Object.keys(checks).length) fail('eval judge: configure "facetkit": { "eval": { "checks": { "name": "command" } } } in package.json');
                const r = judge(path.resolve(CWD, opt('dir', '.')), checks, { env: commandEnv() });
                const s = itemState(events(), opt('item'))?.steps.find((x) => x.id === opt('step'));
                say({ kind: 'eval.replay', item: opt('item'), step: opt('step'), agent: s?.agent, model: opt('model'), results: r.results, passed: r.passed, total: r.total, tokens: opt('tokens') ? Number(opt('tokens')) : undefined });
                console.log(`${opt('item')}/${opt('step')} on ${opt('model')}: ${r.passed}/${r.total} checks passed\n${Object.entries(r.results).map(([k, v]) => `  ${v.exit === 0 ? '✓' : '✗'} ${k} (exit ${v.exit}, ${v.sec}s)`).join('\n')}`);
            } else fail('eval: matrix [--agent A] | compare [--agent A] | snapshot --step S | replay --item I --step S --model M | judge --dir D --item I --step S --model M');
        },
        retro() {
            const mode = positional[0] ?? 'report';
            const ev = events();
            const sigs = () => signals(ev, { tokensOf: tokensOf(), guards: project.retro?.guards, builder: project.retro?.builder });
            if (mode === 'report') {
                const bs = beliefs(sigs(), { halfLife: project.retro?.halfLife ?? 8 });
                const ps = proposals(bs, { loadouts: loadouts(), ladder: flowDef.ladder, minEvidence: project.retro?.minEvidence ?? 4 });
                const adopted = new Set(ev.filter((e) => e.kind === 'change').map((e) => e.proposal));
                const reviews = reviewChanges(ev, sigs());
                if (flag('json')) return void console.log(JSON.stringify({ beliefs: bs, proposals: ps, reviews }, null, 2));
                console.log(bs.length ? renderBeliefs(bs) : 'no evidence yet — beliefs form as items close');
                console.log(`\nproposals (${ps.filter((p) => !adopted.has(p.id)).length}):`);
                for (const p of ps.filter((x) => !adopted.has(x.id))) console.log(`  ${p.id}\n    belief ${p.belief}\n    ${p.action}${p.reasons.length ? `\n    evidence: ${p.reasons.join('; ')}` : ''}`);
                if (reviews.length) console.log(`\nadopted changes:\n${reviews.map((r) => `  ${r.proposal}: ${r.before ?? '—'} → ${r.after ?? '—'} over ${r.items} item(s) — ${r.verdict}`).join('\n')}`);
            } else if (mode === 'signal') {
                const value = Number(opt('value'));
                if (!opt('agent') || !opt('dim') || !(value >= 0 && value <= 1) || !opt('item')) fail('retro signal: --item ID --agent A --dim first-pass|quality|thrift|flow --value 0..1 [--weight W] --why "…"');
                say({ kind: 'signal', item: opt('item'), agent: opt('agent'), dim: opt('dim'), value, weight: opt('weight') ? Number(opt('weight')) : undefined, why: opt('why') });
                console.log('evidence recorded');
            } else if (mode === 'adopt') {
                const [agent, dim] = (positional[1] ?? '').split(':');
                if (!agent || !dim) fail('retro adopt: facet retro adopt <proposal id> — after the change was actually made');
                say({ kind: 'change', proposal: positional[1], agent, dim, what: opt('what') });
                console.log(`recorded: ${positional[1]} — it will be reviewed after five more items`);
            } else if (mode === 'hindsight') {
                const fix = opt('fix');
                if (!fix) fail('retro hindsight: facet retro hindsight --fix <commit> [--record]');
                const pattern = new RegExp(project.itemPattern ?? '\\b[A-Z]{1,3}-?\\d{1,4}\\b');
                const byCommit = new Map(ev.filter((e) => e.kind === 'item.close').flatMap((e) => [e.commit, ...(e.commits ?? [])].filter(Boolean).map((c) => [c.slice(0, 7), e.item])));
                const origins = hindsight(CWD, fix, { itemOf: (sha, subject) => byCommit.get(sha.slice(0, 7)) ?? pattern.exec(subject)?.[0] ?? null });
                if (!origins.length) return void console.log('the fix changed no earlier product lines (new code or tests only)');
                for (const o of origins) console.log(`${(o.item ?? 'unknown item').padEnd(14)} ${o.lines} line(s) in ${o.files.join(', ')} (commits ${o.commits.join(', ')})`);
                if (opt('mode') && !MODES.includes(opt('mode'))) fail(`retro hindsight: unknown cause "${opt('mode')}" (one of: ${MODES.join(', ')})`);
                if (flag('record')) for (const o of origins.filter((x) => x.item && closedItems(ev).includes(x.item))) say({ kind: 'escape', item: o.item, fix: fix.slice(0, 8), lines: o.lines, files: o.files, mode: opt('mode') });
                else console.log('add --record to debit the agents of those items in hindsight');
            } else fail('retro: report | signal … | adopt <proposal id> | hindsight --fix <commit> [--record]');
        },
        plan() {
            const items = routing();
            if (!Object.keys(items).length) fail('plan: no items — set "facetkit": { "routing": "<file with { items: { ID: { deps, tier, version } } }>" }');
            const s = project.schedule ?? {};
            const p = plan(items, events(), { capacity: Number(opt('capacity', s.capacity ?? 120)), perWeek: Number(opt('per-week', s.perWeek ?? 3)), start: opt('start') ?? planStart(s.start), milestones: s.milestones ?? {}, prior: s.prior, seed: s.seed ?? 7 });
            if (positional[0] === 'next') return void console.log(sessionPlan(p, items).join('\n') || 'nothing left to schedule');
            const text = renderPlan(p, items);
            if (opt('write')) fs.writeFileSync(path.resolve(CWD, opt('write')), text);
            console.log(flag('json') ? JSON.stringify(p, null, 2) : opt('write') ? `schedule written to ${opt('write')}: ${p.remaining} items in ${p.sessions.length} sessions\n${sessionPlan(p, items).join('\n')}` : text);
        },
        timeline() {
            const item = opt('item') ?? theItem(false) ?? closedItems(events()).at(-1);
            if (!item) fail('timeline: no item yet');
            const runs = ledgerOf(item);
            console.log(timeline(events(), item, runs).join('\n'));
            const odd = anomalies(events(), item, runs);
            console.log(odd.length ? `\nlooks wrong:\n${odd.map((a) => `  ${a.kind.padEnd(11)} ${a.step}: ${a.why}`).join('\n')}` : '\nnothing looks wrong');
        },
        journal() {
            if (positional[0] === 'repair') {
                const moved = repairJournal(journal);
                for (const m of moved) console.log(`journal: set aside line ${m.line} of ${m.segment} in ${m.to} — look at it before deleting it`);
                return void console.log(moved.length ? `${moved.length} line(s) set aside; the journal is one whole chain again` : 'nothing to repair: no torn and no fenced line');
            }
            if (positional[0] === 'unlock') {
                // a person's decision: the owner of the lock is alive but stuck. The epoch is raised, so whatever it still writes is set aside.
                const owner = forceUnlock(journal);
                return void console.log(owner ? `journal: lock of pid ${owner.pid ?? '?'} on ${owner.host ?? '?'} removed; the epoch is now ${epochOf(journal)} — anything that process still appends will be fenced` : 'journal: no lock to remove');
            }
            const v = verifyJournal(journal, journalChecks());
            const ev = events();
            for (const f of v.fenced.filter((x) => !x.unlocked)) console.log(`journal: ${f.segment} line ${f.line} is set aside (${f.why}) — facet journal repair moves it out of the segment`);
            if (v.signatures.bad) console.error(`journal: ${v.signatures.bad} event(s) carry a signature that does not verify`);
            for (const b of v.broken) console.error(`journal: ${b.segment} line ${b.line} does not follow the line before it — the history was edited`);
            for (const x of v.structure) console.error(`journal: ${x.segment} line ${x.line}: ${x.problem}`);
            for (const c of v.conflicts) console.error(`journal: ${c.item} was opened by ${c.loser} while ${c.winner} held it — ${c.loser} must run: facet flow yield --item ${c.item}`);
            for (const u of v.unsigned) console.error(`journal: ${u.segment} line ${u.line}: ${u.problem} (id ${u.id})`);
            if (v.unsigned.length) console.error(`journal: ${v.unsigned.length} event(s) not signed by a trusted key while govern.signEvents is "required"`);
            if (v.broken.length || v.structure.length || v.conflicts.length || v.signatures.bad || v.unsigned.length) process.exit(1);
            if (!v.segments) return void console.log('journal: nothing recorded yet');
            console.log(`journal ${v.status}: ${v.events} events${v.segments > 1 || me ? ` in ${v.segments} segment(s)` : ''}, ${openItems(ev).length} open, ${closedItems(ev).length} closed${v.epoch ? ` · epoch ${v.epoch}` : ''}${v.signatures.signed ? ` · ${v.signatures.signed} signed by trusted keys` : ''}${v.signatures.unknown ? ` · ${v.signatures.unknown} signed by keys this project does not trust` : ''}${v.signatures.lapsed ? ` · ${v.signatures.lapsed} signed by a key after it was retired, expired or revoked` : ''}`);
        },
        // ---- quality and governance ----------------------------------------------------------
        scan() {
            // plan 3.3: an exception to the scan is a record — kind, place, reason, a person, an end
            if (positional[0] === 'waive') {
                const [, kind, where] = positional;
                if (!kind || !where) fail('scan waive: facet scan waive <finding kind> <path[:line]> --reason "…" --by NAME --expires YYYY-MM-DD [--project]');
                if (kind === 'allow-outside-ignore') fail('scan waive: the allow marker outside an ignored path is not excepted — move the file under govern.scanIgnore or remove the marker');
                const by = opt('by');
                if (!by || new Set(flowDef.steps.map((x) => x.agent).filter(Boolean)).has(by)) fail('scan waive: --by names the person who accepts it — not an agent');
                if (!opt('reason')) fail('scan waive: --reason — why this finding is not a problem here');
                const end = Date.parse(opt('expires') ?? '');
                const most = Number(govern.scan?.waiverDays ?? 180);
                if (!Number.isFinite(end) || end <= Date.now() || end > Date.now() + most * 86400000) fail(`scan waive: --expires YYYY-MM-DD, in the future and at most ${most} days ahead — an exception ends`);
                const whole = flag('project');
                const item = whole ? null : theItem();
                say({ kind: 'scan.waiver', item: item ?? undefined, scope: whole ? 'project' : 'item', finding: kind, where: where.replace(/\\/g, '/'), reason: opt('reason'), by, expires: new Date(end).toISOString() });
                return void console.log(`excepted until ${opt('expires')}: ${kind} at ${where} — ${whole ? 'for the whole project' : `for ${item}`}, by ${by}. The next scan counts it apart, and the close lists it.`);
            }
            if (positional[0] === 'waivers') {
                const rows = scanWaivers(theItem(false));
                return void console.log(rows.length ? rows.map((w) => `${w.active ? '  ' : '✗ '}${w.finding.padEnd(18)} ${w.where.padEnd(32)} ${w.scope === 'project' ? 'project' : w.item}  by ${w.by}  until ${w.expires.slice(0, 10)}${w.active ? '' : ' (expired: no longer counts)'}  — ${w.reason}`).join('\n') : 'no exceptions to the scan');
            }
            // plan 3.2: a SARIF 2.1 report of an external scanner, as the evidence of its kind for this item and these sources
            if (opt('import')) {
                const item = theItem();
                const file = path.resolve(CWD, opt('import'));
                if (!fs.existsSync(file)) fail(`scan --import: ${opt('import')} does not exist`);
                const text = fs.readFileSync(file, 'utf-8');
                let report;
                try {
                    report = readSarif(text);
                } catch (error) {
                    fail(`scan --import: ${opt('import')}: ${error.message}`);
                }
                const kind = kindOf(report.tools, { named: opt('kind'), map: govern.scan?.tools ?? {} });
                if (!kind || !/^[a-z][a-z0-9-]{0,31}$/.test(kind)) fail(`scan --import: say which kind this report stands for — --kind secrets|dependencies|code (tools: ${report.tools.join(', ')}; govern.scan.tools maps a tool to a kind)`);
                const blockOn = govern.scan?.blockOn ?? ['error'];
                const blocking = report.findings.filter((f) => blockOn.includes(f.level));
                const value = `${report.tools.join(', ')}: ${report.findings.length} finding(s), ${blocking.length} blocking`;
                say({ kind: 'evidence', item, name: `scan:${kind}`, ok: blocking.length === 0, value, tool: report.tools.join(', '), receipt: { log: sha256(text, 16) }, ...bound(item, `scan:${kind}`) });
                console.log(`${blocking.length ? '✗' : '✓'} scan:${kind} — ${value}${(govern.scan?.required ?? []).includes(kind) ? '' : ' (not required by govern.scan.required: recorded, not judged)'}`);
                for (const f of blocking.slice(0, 20)) console.log(`  ${f.level.padEnd(7)} ${String(f.rule ?? '').padEnd(24)} ${f.where}  ${f.what}`);
                return void (process.exitCode = blocking.length ? 1 : 0);
            }
            const item = theItem(false);
            const r = item ? runScan(item) : scan(CWD, { ref: opt('ref', 'HEAD'), forbidden: govern.forbidden ?? DEFAULT_FORBIDDEN, ignore: govern.scanIgnore ?? [], stores: govern.stores ?? [] });
            console.log(`scan${r.partial ? ' PARTIAL' : ''}: ${r.files} changed file(s) · ${r.findings.length} finding(s) · ${r.blocking} blocking${r.waived?.length ? ` · ${r.waived.length} excepted` : ''}${r.notScanned ? ` · ${r.notScanned} not scanned` : ''}${r.approvals.length ? ` · needs approval: ${r.approvals.join(', ')}` : ''}`);
            for (const f of r.findings) {
                const w = r.waived?.find((x) => x.kind === f.kind && x.where === f.where);
                console.log(`  ${(w ? 'excepted' : f.severity).padEnd(8)} ${f.kind.padEnd(15)} ${f.where}  ${f.what}${w ? `  (by ${w.by} until ${w.expires.slice(0, 10)})` : ''}`);
            }
            // 1: something blocks; 2: nothing blocks, but part of the change was not read — absence of findings is not a pass
            process.exit(r.blocking ? 1 : r.partial ? 2 : 0);
        },
        /** check [NAME…] [--item ID] [--stale]: run the project's checks and record each as evidence — the names given, else every configured check; --stale only what changed sources touch. */
        async check() {
            const item = theItem();
            const fixState = itemState(events(), item);
            let wanted = positional.length ? positional : flag('stale') ? checkNames() : notDeferred(fixState, checkNames());
            if (flag('stale')) {
                // only what the changes since the last run actually touch
                const d = decay(events(), item, { hashes: hashesNow(), scopes: scopesFor(evidenceNames(item), item), snapshotOf: (src) => readJson(snapshotFile(item, src), null) });
                const have = new Set(d.rows.filter((r) => r.state === 'fresh' && r.ok).map((r) => r.name));
                wanted = notDeferred(fixState, checkNames().filter((n) => !have.has(n)));
                if (!wanted.length) return void console.log('check: every check still stands for these sources — nothing to run');
                console.log(`check: running only what changed sources touch: ${wanted.join(', ')}`);
            }
            if (!wanted.length) fail('check: configure "facetkit": { "govern": { "checks": { "name": "command" } } } or an extension with checks');
            // a bare `facet check` is the inspector's full run: said before it starts, so nobody waits half an hour by mistake
            if (!positional.length && !flag('stale')) console.log(`check: no name given — running every configured check: ${wanted.join(', ')} (one of them: facet check <name>; usage: facet check --help)`);
            let failed = 0;
            for (const name of wanted) {
                const { ok } = await settledCheck(item, name);
                if (!ok) failed++;
            }
            process.exit(failed ? 1 : 0);
        },
        assure() {
            const item = opt('item') ?? theItem(false) ?? closedItems(events()).at(-1);
            if (!item) fail('assure: no item yet');
            const e = judged(item);
            const g = gate(e, { required: Number(opt('level', requiredOf(item))) });
            console.log(flag('json') ? JSON.stringify({ ...e, gate: g }, null, 2) : renderEvaluation(e, g));
            process.exit(g.allow ? 0 : 1);
        },
        /** domain import <journal.jsonl> --domain arch|viz [--anchor n:hash] [--prefix X] [--dry-run]: a domain journal into the core one (plan 2.3). */
        domain() {
            const [sub, file] = positional;
            if (sub !== 'import' || !file) fail('domain: facet domain import <journal.jsonl> --domain arch|viz [--anchor n:hash] [--prefix ITEM-PREFIX] [--dry-run]');
            const domain = opt('domain');
            if (!/^[a-z][a-z0-9-]{0,31}$/.test(domain ?? '')) fail('domain import: name the domain, e.g. --domain arch or --domain viz');
            const abs = path.resolve(CWD, file);
            if (!fs.existsSync(abs)) fail(`domain import: ${file} does not exist`);
            let read;
            try {
                read = readDomainJournal(abs, { anchor: opt('anchor') });
            } catch (error) {
                fail(`domain import: ${path.relative(CWD, abs)}: ${error.message}`);
            }
            const journalRef = path.relative(CWD, abs).split(path.sep).join('/');
            let fresh;
            try {
                // the routes of the domain project sit beside its journal (archflow.py / vizflow.py init writes them)
                const routesFile = opt('routes') ? path.resolve(CWD, opt('routes')) : path.join(path.dirname(abs), 'routes.json');
                const routes = fs.existsSync(routesFile) ? JSON.parse(fs.readFileSync(routesFile, 'utf-8')) : null;
                fresh = toImport(read.lines, events(), { domain, journal: journalRef, prefix: opt('prefix', ''), routes });
            } catch (error) {
                fail(`domain import: ${journalRef}: ${error.message}`);
            }
            const items = [...new Set(fresh.map((e) => e.item).filter(Boolean))];
            if (!flag('dry-run')) for (const e of fresh) say(e);
            console.log(`domain import: ${journalRef} (${domain}) — chain holds over ${read.lines.length} line(s), head ${read.head.n}:${read.head.hash.slice(0, 16)}; ${fresh.length} new event(s)${flag('dry-run') ? ' would be' : ''} recorded, ${read.lines.length - fresh.length} already imported${items.length ? `; items: ${items.join(', ')}` : ''}`);
        },
        /** criteria check|approve|list [--item ID] [--brief FILE] [--by NAME]: numbered acceptance criteria (plan 2.8). */
        criteria() {
            const sub = positional[0] ?? 'list';
            const item = theItem();
            const approved = approvedCriteria(events(), item);
            if (sub === 'list') {
                if (!approved) return void console.log(`${item}: no approved criteria — facet criteria approve --item ${item} --by <person>`);
                console.log(`${item}: ${approved.criteria.length} criteria, approved by ${approved.by ?? '?'} (${approved.hash.slice(0, 12)})`);
                for (const c of approved.criteria) console.log(`  ${c.id.padEnd(5)} ${c.text}\n        check ${c.check} · by ${c.by}${c.chain ? ` · chain ${c.chain.join(' → ')}` : ''}`);
                return;
            }
            if (!['check', 'approve'].includes(sub)) fail('criteria: facet criteria check|approve|list [--item ID] [--brief FILE] [--by NAME]');
            const brief = path.resolve(CWD, opt('brief', path.join(work, item, 'order.md')));
            if (!fs.existsSync(brief)) fail(`criteria: ${path.relative(CWD, brief)} does not exist — name the brief with --brief`);
            const stated = readCriteria(fs.readFileSync(brief, 'utf-8'));
            if (!stated.found) fail(`criteria: ${path.relative(CWD, brief)} has no \`\`\`criteria block`);
            const steps = itemState(events(), item)?.steps.map((s) => s.id) ?? null;
            const bad = [...stated.problems, ...gateCriteria(stated.criteria, { steps, tools: criteriaTools() })];
            if (bad.length) fail(`criteria: ${path.relative(CWD, brief)} cannot be accepted\n${renderProblems(bad)}`);
            const hash = criteriaHash(stated.criteria);
            if (sub === 'check') {
                const same = approved?.hash === hash;
                console.log(`${item}: ${stated.criteria.length} criteria in ${path.relative(CWD, brief)} pass the gate${approved ? (same ? ' — the approved list' : ` — CHANGED since the approval by ${approved.by ?? '?'}: approve again`) : ' — not approved yet'}`);
                return void (approved && !same && process.exit(1));
            }
            if (!opt('by')) fail('criteria approve: --by <person> — an approval is a person\'s, on record');
            if (approved?.hash === hash) return void console.log(`${item}: this list is already approved (${hash.slice(0, 12)})`);
            say({ kind: 'criterion', item, hash, criteria: stated.criteria, by: opt('by'), brief: path.relative(CWD, brief).split(path.sep).join('/'), replaces: approved?.hash });
            console.log(`${item}: ${stated.criteria.length} criteria approved by ${opt('by')} (${hash.slice(0, 12)})${approved ? ` — replaces ${approved.hash.slice(0, 12)}` : ''}`);
        },
        /** origin [--item ID] --criterion A3 --from return|human|defect [--step S] [--found-at STEP] [--cause brief|new-wish] [--tool-defect TOOL]: the step a finding came from. */
        async origin() {
            const item = theItem();
            const ids = list(opt('criterion'));
            const from = opt('from');
            if (!ids.length || !FROM.includes(from)) fail('origin: facet origin --criterion A3[,B1] --from return|human|defect [--step S] [--found-at STEP] [--cause brief|new-wish] [--tool-defect TOOL]');
            if (opt('cause') && !['brief', 'new-wish'].includes(opt('cause'))) fail('origin: --cause is brief or new-wish (for a criterion that is not in the brief; a person decides which)');
            for (const id of ids) {
                const o = await traceOrigin(item, id, { from, foundAt: opt('found-at') ?? null, judgedStep: opt('step') ?? null, cause: opt('cause') ?? null, toolDefect: opt('tool-defect') ?? null });
                console.log(`${item} ${id}: source ${o.step ?? '?'}${o.agent ? ` (${o.agent}${o.charged ? '' : ', not charged'})` : ''} — ${o.method}, ${o.cause}${o.delay !== null ? `, found ${o.delay} step(s) later` : ''}\n  ${o.why}${o.tool ? `\n  charged to the tool ${o.tool}, not to an agent` : ''}`);
            }
        },
        /** echo check STEP [--item ID] [--file F] [--brief B]: did the agent of the step understand the brief? (plan 2.9) */
        echo() {
            const [sub, stepId] = positional;
            if (sub !== 'check' || !stepId) fail('echo: facet echo check <step> [--item ID] [--file .work/<item>/echo.json] [--brief FILE]');
            const item = theItem();
            const ev = events();
            const approved = approvedCriteria(ev, item);
            if (!approved) fail(`echo: ${item} has no approved criteria — facet criteria approve --item ${item} --by <person>`);
            const file = path.resolve(CWD, opt('file', path.join(work, item, 'echo.json')));
            if (!fs.existsSync(file)) fail(`echo: ${path.relative(CWD, file)} does not exist — the agent of ${stepId} writes it before its first action`);
            let said;
            try {
                said = JSON.parse(fs.readFileSync(file, 'utf-8'));
            } catch (error) {
                said = { notJson: error.message };
            }
            const brief = path.resolve(CWD, opt('brief', approved.brief ?? path.join(work, item, 'order.md')));
            const fixed = fs.existsSync(brief) ? fixedOf(fs.readFileSync(brief, 'utf-8')) : [];
            const r = checkEcho(said, { step: stepId, criteria: approved.criteria, fixed });
            say({ kind: 'echo', item, step: stepId, ok: r.ok, u1: r.u1, u2: r.u2, u3: r.u3, u4: r.u4, extra: r.extra.length ? r.extra : undefined, problems: r.problems.slice(0, 8).map((p) => `${p.u} ${p.why}`) });
            console.log(renderEcho(r));
            if (r.ok) return;
            // two failures in a row since the step started: the brief cannot be read — it goes back, and it is the brief's
            const mine = ofItem(events(), item);
            const since = mine.map((e, i) => [e, i]).filter(([e]) => e.kind === 'step.start' && e.step === stepId).at(-1)?.[1] ?? -1;
            const tries = mine.slice(since + 1).filter((e) => e.kind === 'echo' && e.step === stepId);
            const streak = tries.length - 1 - tries.map((e) => e.ok).lastIndexOf(true);
            if (streak >= 2) {
                const steps = itemState(mine, item)?.steps ?? [];
                const ids = [...new Set(r.problems.filter((p) => p.id && p.u !== 'U4').map((p) => p.id))];
                for (const id of ids.length ? ids : [null]) say({ kind: 'origin', item, criterion: id ?? undefined, from: 'return', step: steps[0]?.id ?? null, agent: steps[0]?.agent ?? null, method: 'human', cause: 'brief-unreadable', charged: false, foundAt: stepId, delay: delayOf(steps.map((s) => s.id), steps[0]?.id, stepId) });
                fail(`echo: two failed echoes in a row — the brief cannot be read. Send it back to ${steps[0]?.id ?? 'the step that wrote it'} (${steps[0]?.agent ?? 'the conductor'}) with the lines above; this is recorded against the brief, not against ${stepId}.`, 1);
            }
            process.exit(1);
        },
        /** evidence import <check> --log FILE --exit N --by NAME [--commit SHA] [--note …]: a run a person made outside the agents' budget (field report 44). */
        evidenceImport() {
            const [sub, name] = positional;
            if (sub !== 'import' || !name) fail('evidence: facet evidence import <check> --log FILE --exit N --by NAME --state HASH [--note "…"]  (HASH: facet state, before the run)');
            const item = theItem();
            personRunAllowed(name, opt('by'));
            const file = opt('log') && path.resolve(CWD, opt('log'));
            if (!file || !fs.existsSync(file)) fail('evidence import: --log FILE — the whole output of the run, as it was printed');
            if (opt('exit') === undefined || !/^\d+$/.test(String(opt('exit')))) fail('evidence import: --exit N — the exit code of the run');
            const claimed = String(opt('state') ?? '').trim();
            if (!/^[0-9a-f]{12,}$/.test(claimed)) fail('evidence import: --state HASH — the state of the sources the run was made on, as `facet state` printed it before the run');
            // the hash given is not trusted: the state is read again here, and must be the one the run was made on
            const read = stateRead();
            if (!read.state.startsWith(claimed)) fail(`evidence import: the sources are at state ${read.state.slice(0, 12)}, the run was made on ${claimed.slice(0, 12)} — a log of another state proves nothing here; run it again on this state${path.relative(CWD, file).startsWith('..') ? '' : ' (a log kept inside the project is part of the state: keep it outside, or under .work/)'}`);
            recordPersonRun(item, name, { by: opt('by'), file, exit: Number(opt('exit')), note: opt('note'), read });
        },
        /** state: the state of the sources facet ties evidence to — print it before a run you will import (facet evidence import --state). */
        state() {
            if (govern.source === 'off') fail('state: govern.source is "off"');
            console.log(stateRead().state);
        },
        /**
         * owner run <id> --item ID --by NAME: an owner action that is a registered check (its "check" in facet.json "owner"), run here in the person's terminal — the output shown and kept, the exit code recorded as the person's evidence, the action done when it passes.
         * owner run <id> --batch --by NAME [--covers ITEM,…]: the same run once for the closed fixes that owe it ("fixes": N), outside any item, on a committed tree.
         * owner owed [--check] [--json]: the runs closed fixes still owe; --check: exit 1 while there are any (for a publishing script).
         */
        async owner() {
            const [sub, id] = positional;
            if (sub === 'owed') {
                const owed = owedRuns(events());
                console.log(flag('json') ? JSON.stringify(owed, null, 2) : owed.length ? owedNote(owed) : 'nothing is owed: every closed fix is covered by the runs it left for later');
                if (owed.length && flag('check')) process.exitCode = 1;
                return;
            }
            if (sub !== 'run' || !id) fail('owner: facet owner run <action id> --item ID --by NAME — an owner action that names a check · facet owner run <id> --batch --by NAME · facet owner owed');
            if (flag('batch')) return ownerBatch(id);
            const item = theItem();
            const a = itemState(events(), item)?.owner.find((x) => x.id === id);
            if (!a) fail(`owner run: no action "${id}" of the person in ${item} (${itemState(events(), item)?.owner.map((x) => x.id).join(', ') || 'none declared'})`);
            if (!a.check) fail(`owner run: ${id} names no check to run — do it yourself, then: facet flow did ${id} --item ${item} --by NAME (or give the action "check": "<name>" in facet.json "owner")`);
            // what would refuse the record is said before a long run, not after it
            personRunAllowed(a.check, opt('by'));
            // the state before the run; the same state after it, or the log is not of one state
            const before = stateRead();
            const cmd = commandOf(a.check);
            if (!cmd) fail(`owner run: ${a.check} is not a command check — run it yourself and import it: facet evidence import ${a.check} --item ${item} --log FILE --exit N --by NAME`);
            const file = path.join(work, item, 'logs', `owner-${id}-${Date.now()}.log`);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            console.log(`owner run: ${id} = ${a.check}: ${cmd}\n  (the output goes here and to ${path.relative(CWD, file)})`);
            const exit = await runForPerson(withItem(cmd, item), itemEnv(item, commandEnv()), file);
            const after = stateRead();
            let wrote;
            if (after.state !== before.state) {
                const moved = [...new Set([...before.hashes.keys(), ...after.hashes.keys()])].filter((f) => before.hashes.get(f) !== after.hashes.get(f)).sort();
                // a check that writes its own declared output (a baseline) as it passes changes the state itself: the run is of
                // the state it leaves, and says what it wrote. Only that check's outputs, only when it passed, nothing else moved
                const foreign = moved.filter((f) => !isOutputOf(a.check, f));
                if (!foreign.length && exit === 0) wrote = moved;
                else if (!foreign.length) fail(`owner run: ${a.check} exit ${exit}, and it rewrote its own output (${moved.slice(0, 5).join(', ')}) — a run that failed must leave its baseline as it was, or the failure becomes the new norm; nothing is recorded. Put the file back (git checkout -- <file>, unless it held changes of yours); the log stays in ${path.relative(CWD, file)}`, 1);
                else fail(`owner run: the sources changed while ${a.check} ran (${foreign.slice(0, 5).join(', ')}${foreign.length > 5 ? ` and ${foreign.length - 5} more` : ''}) — the log is not of one state, nothing is recorded; the log stays in ${path.relative(CWD, file)}. Run it again with nothing else changing the files`, 1);
            }
            recordPersonRun(item, a.check, { by: opt('by'), file, exit, note: `owner action ${id}`, read: after, wrote, before: wrote ? before.state : undefined });
            if (wrote) console.log(`${a.check} wrote its own output (${wrote.join(', ')}): recorded with this run`);
            if (exit !== 0) fail(`owner run: ${a.check} exit ${exit} — recorded; ${id} is not marked done. Send it back: facet flow back build --item ${item} --reason "…"; or, if you decide it is done anyway: facet flow did ${id} --item ${item} --by NAME --note "why"`, 1);
            // a mark, as flow did records: what the person changed for the action is theirs, not the next step's
            say({ kind: 'owner.done', item, action: id, by: opt('by'), note: `ran ${a.check}: exit 0`, mark: markNow(CWD, events()) ?? undefined });
            console.log(`${item}: ${id} done by ${opt('by')}\n\n${describe(upcoming(item))}`);
        },
        /**
         * red "<command>" [--timeout S]: is the command seen failing before the fix? exit 0: it fails · 1: it passes · 2: it could not tell. Writes nothing.
         * red <check> [--item ID]: in an open item, the red receipt (field report 37) — a registered check seen failing before the build; the judge of a fix runs it again.
         */
        async red() {
            const name = positional[0];
            const registered = checkNames().includes(name);
            // a whole command, or a registered check while no item is open: the check by itself. Nothing is written — no journal, no log
            if (name && !opt('item') && (/\s/.test(name) || process.env.FACET_ITEM === 'none' || (!process.env.FACET_ITEM && !openItems(events(), me).length))) {
                if (positional.length > 1) fail(`red: one command, in quotes: facet red "${positional.join(' ')}"`, 2);
                const cmd = registered ? commandOf(name) : name;
                if (!cmd) fail(`red: the check "${name}" has no command of its own — it needs an open item`, 2);
                const limit = Number(opt('timeout', (registered && govern.checks[name]?.timeout) || 600));
                const r = await run(cmd, { cwd: CWD, env: commandEnv(), timeoutSec: limit });
                console.log(r.text);
                if (r.exit === 124) fail(`red: NOT SHOWN — out of time after ${limit} s, which is not a failure for the right reason (--timeout S)`, 2);
                if (r.exit === 126 || r.exit === 127) fail('red: NOT SHOWN — the command itself could not be run', 2);
                if (r.exit === 0) fail('red: NOT SHOWN — it passes, so it does not show the defect yet', 1);
                console.log(`red: FAILS (exit ${r.exit}) before the fix. Read the reason above: a typo in the test, a missing file or "no tests found" fails too. Nothing was recorded.`);
                return;
            }
            const item = theItem();
            if (!name || !checkNames().includes(name)) fail(`red: name a registered check that shows the defect (known: ${checkNames().join(', ') || 'none — configure govern.checks'})`);
            const state = itemState(events(), item);
            if (state?.steps.some((s) => s.id === 'build' && s.attempts > 0)) fail('red: the build has already started — a red seen now could be the build\'s own; it is recorded before the build');
            // the search for a defect that does not show has an end (field report, December: one case cost 6.8 M tokens)
            const limit = Number({ ...FIX_LIMITS, ...(project.fix ?? {}) }.redMisses);
            const missed = redSeen(item).misses;
            if (state?.mode === 'fix' && limit > 0 && missed.length >= limit) {
                console.error(`red: ${missed.length} run(s) passed (${[...new Set(missed.map((e) => e.check))].join(', ')}) — the defect does not show. Stop looking and report it: facet flow end red --item ${item} --outcome not-reproduced`);
                process.exitCode = 3;
                return;
            }
            const r = await runCheck(item, name, { as: 'red', extra: { check: name, commit: spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: CWD, encoding: 'utf-8' }).stdout?.trim() || undefined } });
            if (!r.recorded) fail(r.exit === 124 ? `red: ${name} ran out of time — that is not a failure for the right reason` : `red: ${name} passes — it does not show the defect yet`, 1);
            console.log(`red receipt: ${name} fails before the fix (${r.value}); the judge runs it again after the build`);
        },
        /** pilot report [--since YYYY-MM-DD] [--until …] [--json] [--out FILE]: the numbers a pilot report needs, from this journal (P1). */
        pilot() {
            if (positional[0] !== 'report') fail('pilot: facet pilot report [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--json] [--out FILE]');
            const m = pilotMetrics(events(), { since: opt('since') ?? '', until: opt('until') ?? '\uffff' });
            const report = { kind: 'pilot-report', kit: kitVersion(), at: new Date().toISOString().slice(0, 10), metrics: m };
            if (opt('out')) {
                fs.mkdirSync(path.dirname(path.resolve(CWD, opt('out'))), { recursive: true });
                fs.writeFileSync(path.resolve(CWD, opt('out')), `${JSON.stringify(report, null, 2)}\n`);
            }
            if (flag('json')) return void console.log(JSON.stringify(report, null, 2));
            const line = (name, x) => `${name.padEnd(6)} ${String(x.items).padStart(3)} item(s) · ${x.hoursMedian ?? '—'} h median · ${x.stopsPerItem ?? '—'} stops/item, unplanned median ${x.unplannedMedian ?? '—'}, ${x.manyStopsShare === null ? '—' : `${Math.round(x.manyStopsShare * 100)} %`} with 3+ · ${x.startsPerItem ?? '—'} step starts/item · first pass ${x.firstPass === null ? '—' : `${Math.round(x.firstPass * 100)} %`} · ${x.stalls} stall(s) · ${x.forcedPerItem ?? '—'} forced/item · ${x.tokensMedian ?? '—'} tokens median`;
            // the calendar hours split, and what the unplanned stops were: which fix would take the most of them away
            const why = (name, x) => `${''.padEnd(6)} ${x.activeHoursMedian ?? '—'} h a step ran, ${x.waitHoursMedian ?? '—'} h waiting (medians) · unplanned stops: ${Object.entries(x.stopCauses).filter(([, n]) => n).map(([c, n]) => `${c} ${n}`).join(', ') || 'none'}`;
            console.log([`closed ${m.since ?? 'from the start'} → ${m.until ?? 'now'}`, line('all', m.all), why('all', m.all), line('fixes', m.fix), why('fixes', m.fix)].join('\n'));
        },
        /** release check <version> [--report FILE]: the version's release conditions (release-gates.json) against a pilot report (P1). */
        release() {
            if (positional[0] !== 'check' || !positional[1]) fail('release: facet release check <version> [--report FILE] [--gates FILE]');
            const version = positional[1].replace(/^v/, '');
            const gates = readJson(path.resolve(CWD, opt('gates', 'release-gates.json')), {});
            const file = path.resolve(CWD, opt('report', path.join('pilots', `${version}.json`)));
            const report = readJson(file, null);
            const r = checkGates(gates, version, report);
            console.log(renderGates(version, r) + (r.gated && !report ? `\n  no pilot report at ${path.relative(CWD, file)} — facet pilot report --json --out it from the pilot projects` : ''));
            if (!r.ok) process.exitCode = 1;
        },
        /** tension add "<text>" [--item ID] [--step S] [--where W] [--criterion C] [--owner O] [--proposal P] | list: what an agent noticed beyond its task (plan 2.12). */
        tension() {
            const sub = positional[0] ?? 'list';
            const item = theItem();
            if (sub === 'list') {
                const list = tensionsOf(events(), item);
                return void console.log(list.length ? `${item}: ${list.length} tension(s)\n${renderTensions(list)}` : `${item}: no tension recorded`);
            }
            const text = positional.slice(1).join(' ').trim();
            if (sub !== 'add' || !text) fail('tension: facet tension add "<what you noticed>" [--where <file or object>] [--criterion C] [--owner <who it is for>] [--proposal "<what could be done>"] | facet tension list');
            const state = itemState(events(), item);
            const stepId = opt('step') ?? state?.steps.find((s) => s.status === 'running')?.id ?? null;
            const agent = state?.steps.find((s) => s.id === stepId)?.agent ?? null;
            say({ kind: 'tension', item, step: stepId ?? undefined, agent: agent ?? undefined, where: opt('where'), criterion: opt('criterion'), owner: opt('owner'), text: text.slice(0, 500), proposal: opt('proposal')?.slice(0, 500) });
            console.log(`${item}: tension recorded${stepId ? ` in ${stepId}` : ''} — it is shown to a person when the item closes; nothing else is done about it`);
        },
        waive() {
            const item = theItem();
            if (!positional[0] || !opt('reason') || !opt('by')) fail('waive: facet waive <rule id> --reason "…" --by <person> — a waiver is a named human decision');
            if (!policy().some((r) => r.id === positional[0])) fail(`waive: no rule "${positional[0]}" (rules: ${policy().map((r) => r.id).join(', ')})`);
            // what the person saw: the waiver covers that much and no more (a later forced step needs its own decision)
            const result = judged(item).results.find((r) => r.id === positional[0]);
            const seen = result?.got;
            // a waiver accepts a failure a person saw (field report, December): an unknown cannot be accepted, only established —
            // a waiver of one is a dead record that only lowers the level (the evaluation never lets it cover an unknown)
            if (result?.unknown) fail(`waive: ${positional[0]} is UNKNOWN for ${item} — nothing was measured to accept; establish it first (${result.why})`);
            say({ kind: 'waiver', item, rule: positional[0], reason: opt('reason'), by: opt('by'), saw: typeof seen === 'number' ? seen : undefined });
            console.log(`waiver recorded: ${positional[0]} for ${item} by ${opt('by')} — it will show in the attestation and caps the assurance level`);
        },
        approve() {
            const item = theItem();
            if (!positional[0] || !opt('by')) fail('approve: facet approve <what, e.g. dependency:zod> --by <person>');
            if (positional[0].startsWith('not-scanned:') && !String(opt('note') ?? '').trim()) fail('approve: a file the scan could not read is taken off with a reason — add --note "<why it holds no secret>"');
            if (positional[0].startsWith('territory:') && !/^territory:[^:]+:.+$/.test(positional[0])) fail('approve: territory:<agent>:<pattern> — e.g. territory:slice-builder:acceptance/lib/** (the pattern as in the owners manifest)');
            // H2: an approval of changed check files records what the person approved — the content of each file now
            const h2 = /^check-files:(.+)$/.exec(positional[0]);
            const own = h2 ? ownChanges(item, h2[1]) : null;
            const covers = own ? contentHashes(CWD, own.checks) : undefined;
            say({ kind: 'approval', item, what: positional[0], by: opt('by'), note: opt('note'), covers });
            console.log(`approval recorded: ${positional[0]} for ${item} by ${opt('by')}${covers ? ` — covers ${Object.keys(covers).length} check file(s) as they are now; a later change of them needs a new approval` : ''}`);
        },
        /** proof create|verify|status [--item ID] [--domain arch|viz [--domain-root DIR]]: the manifest that ties a result to the sources it was checked on. */
        async proof() {
            const sub = positional[0] ?? 'status';
            if (sub === 'verify' && opt('bundle')) { // needs nothing but the file: no project, no settings, no trust in its maker
                const v = verifyBundle(JSON.parse(fs.readFileSync(path.resolve(CWD, opt('bundle')), 'utf-8')), { root: opt('root') ? path.resolve(CWD, opt('root')) : null, trust: fs.existsSync(path.join(CWD, '.facet', 'trust.json')) ? trustNow() : null });
                console.log(renderBundle(v));
                return void (v.status === 'VALID' || process.exit(1));
            }
            // --pack FILE: a pack named by its file (a witness in CI reads the one the pull request carries)
            const packFile = opt('pack') ? path.resolve(CWD, opt('pack')) : null;
            if (packFile && !fs.existsSync(packFile)) fail(`proof: ${opt('pack')} does not exist`);
            const packed = packFile ? readJson(packFile, null) : null;
            if (packFile && !SAFE_ITEM.test(String(packed?.item ?? ''))) fail(`proof: ${opt('pack')} is not a proof pack (no usable item id)`);
            const item = packed?.item ?? opt('item') ?? positional[1] ?? openItems(events(), me)[0] ?? closedItems(events()).at(-1);
            if (!item) fail('proof: no item (facet proof create|verify|status --item ID)');
            const options = { policy: policy(), checks: checkNames(), project: projectFacts(), ignore: sourceIgnore(), include: inputs(), scopes: scopesFor(evidenceNames(item), item), trust: trustNow(), requireSignature: !!govern.requireSignature, benchmark: kitBenchmark() };
            const file = packFile ?? proofPath(work, item);
            if (sub === 'decay') {
                const d = decay(events(), item, { hashes: hashesNow(), scopes: options.scopes ?? {}, snapshotOf: (src) => readJson(snapshotFile(item, src), null) });
                console.log(`${item}: trust in the recorded proofs, on the sources as they are now\n${renderDecay(d)}`);
                if (flag('json')) console.log(JSON.stringify(d));
                return;
            }
            if (sub === 'create') {
                // a domain item is proven on the files its domain declares, not on the git tree
                if (opt('domain')) {
                    let d;
                    try {
                        d = declaredArtifacts({ cwd: CWD, events: events(), item, domain: opt('domain'), root: opt('domain-root') ?? null });
                    } catch (error) {
                        fail(`proof create --domain: ${error.message}`);
                    }
                    options.declared = d.globs;
                    console.log(`${item}: ${opt('domain')} item, proven on its declared artifacts (${d.from}): ${d.globs.join(', ')}`);
                }
                const m = createProof(CWD, events(), item, { ...options, environment: envNow(true), calibration: { benchmark: kitBenchmark(), guards: calibration(events()).map(({ guard, n, caught, low }) => ({ guard, n, caught, low })) } });
                const key = flag('no-sign') ? null : myKey();
                if (key) m.signatures.push(sign(key, m.digest));
                else if (govern.requireSignature) console.error('proof: no private key found (facet key new) — this project accepts only signed packs, so this one will read as UNSIGNED');
                fs.mkdirSync(path.dirname(file), { recursive: true });
                fs.writeFileSync(file, `${JSON.stringify(m, null, 2)}\n`);
                if (openItems(events()).includes(item)) say({ kind: 'proof.create', item, digest: m.digest, state: m.source.state, level: m.level });
                return void console.log(`${renderProof(m)}\nwritten: ${path.relative(CWD, file)}`);
            }
            if (!fs.existsSync(file)) fail(`proof: ${item} has no proof pack${fs.existsSync(path.join(work, item, 'attestation.json')) ? ' — it has an attestation from before 0.6, which is bound to no source state and proves nothing about these sources' : ''} — facet proof create --item ${item}`);
            const m = JSON.parse(fs.readFileSync(file, 'utf-8'));
            if (sub === 'export') {
                const files = isSegmented(journal) ? fs.readdirSync(journal, { recursive: true }).filter((f) => String(f).endsWith('.jsonl')).map(String).sort() : [path.basename(journal)];
                const segments = Object.fromEntries(files.map((f) => [f.split(path.sep).join('/'), fs.readFileSync(isSegmented(journal) ? path.join(journal, f) : journal, 'utf-8').split('\n').filter(Boolean)]));
                const out = path.resolve(CWD, opt('out', `${item}.proof.json`));
                fs.writeFileSync(out, `${JSON.stringify(exportProof(m, events(), { policy: policy(), checks: checkNames(), segments, facts: Object.fromEntries(Object.entries(projectFacts()).filter(([k]) => k !== 'journalIntact')) }))}\n`);
                return void console.log(`exported: ${path.relative(CWD, out)} — anyone can check it: facet proof verify --bundle ${path.relative(CWD, out)} [--root <their copy of the sources>]`);
            }
            if (sub === 'witness' || (sub === 'verify' && flag('rerun'))) {
                // an independent second measurement: the checks are run again here, by this run, and compared with what the pack recorded
                const names = checkNames().filter((n) => typeof (typeof govern.checks?.[n] === 'object' ? govern.checks[n].run : govern.checks?.[n]) === 'string');
                if (!names.length) fail('proof witness: no check with a command is configured (govern.checks) — there is nothing to run again');
                if (sub === 'witness' && !myKey()) fail('proof witness: no private key here (facet key new, then facet key trust --role witness on the project) — an unsigned witness record is anybody\'s claim and is not recorded');
                if (sub === 'witness' && !trustNow().keys.some((k) => k.id === myKey().id && k.role === 'witness')) fail(`proof witness: key ${myKey().id} is not trusted in the witness role here (facet key trust <public key> --role witness, committed) — its record could not count, so none is written`);
                const dir = path.join(work, item, 'witness');
                // a check that needs a program this machine does not have (Archicad, Blender) is not run here: --with names what it has
                const have = new Set(String(opt('with', '')).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
                const needs = (name) => [].concat(typeof govern.checks[name] === 'object' ? (govern.checks[name].requires ?? []) : []).map((r) => String(r).toLowerCase()).filter((r) => !have.has(r));
                const w = await witness(m, names, async (name) => {
                    if (needs(name).length) return null;
                    const cmd = typeof govern.checks[name] === 'object' ? govern.checks[name].run : govern.checks[name];
                    const r = await run(withItem(cmd, item), { cwd: CWD, env: itemEnv(item, commandEnv()), timeoutSec: Number(opt('timeout', 600)), ledger: path.join(dir, 'ledger.jsonl'), logDir: path.join(dir, 'logs') });
                    return { ok: r.exit === 0 };
                }, { by: opt('by') ?? process.env.FACET_ACTOR ?? process.env.FACET_SESSION ?? me ?? null, source: sourceState(CWD, { ignore: sourceIgnore(), include: inputs() }).state, environment: envNow(true) });
                const key = myKey();
                // the record is signed over its canonical form; an unsigned one (verify --rerun) is shown, never counted
                if (key) w.signature = sign(key, witnessDigest(w));
                if (!w.signature) console.error('proof verify --rerun: this run is not signed, so its record is shown but does not count — neither for the pack nor against it; a witness signs with facet proof witness');
                m.witnesses = [...(m.witnesses ?? []), w];
                // the level this record could vouch at; a record that did not run everything, differs, or ran on other sources vouches for nothing
                const level = w.signature && w.sameSources && w.total > 0 && !w.differs.length && !w.notRun.length ? witnessLevelOf(w, m) : null;
                say({ kind: 'proof.witness', item, checks: names.filter((n) => !w.notRun.includes(n)), differs: w.differs, sameSources: w.sameSources, by: w.by, env: w.env, level, notRun: w.notRun.length ? w.notRun : undefined });
                const out = opt('out') ? path.resolve(CWD, opt('out')) : file;
                fs.mkdirSync(path.dirname(out), { recursive: true });
                fs.writeFileSync(out, `${JSON.stringify(m, null, 2)}\n`);
                if (opt('record')) fs.writeFileSync(path.resolve(CWD, opt('record')), `${JSON.stringify({ item, pack: m.digest, level, record: w }, null, 2)}\n`);
                for (const name of w.notRun) if (needs(name).length) console.log(`  not run here: ${name} needs ${needs(name).join(', ')} (run on a machine that has it, with --with ${needs(name).join(',')})`);
                console.log(`witness: ${w.reproduced}/${w.total} checks gave the recorded answer${w.sameSources ? '' : ' — on OTHER sources than the pack describes, so this says nothing about the pack'}${w.differs.length ? ` · differs: ${w.differs.join(', ')}` : ''}${w.notRun.length ? ` · could not run: ${w.notRun.join(', ')}` : ''}`);
            }
            const v = verifyProof(CWD, events(), m, { ...options, environment: envNow(true) });
            console.log(renderProof(m, v));
            // plan 2.5: outside git the report says that trust was read from an uncommitted file
            if (trustNow().source === 'uncommitted') console.log('  · trust: uncommitted — .facet/trust.json is read outside git, so who added a key cannot be checked; no proof reaches L4');
            if (sub === 'verify' && v.status !== 'VALID') process.exit(1);
        },
        /** owners [files…] [--changed] [--agent A]: does every file of the plan have exactly one owner? */
        owners() {
            const manifest = project.owners ?? readJson(path.resolve(CWD, opt('owners', 'owners.json')), null);
            if (!manifest) fail('owners: no manifest — add owners.json ({ "owners": { "src/**": "agent" }, "shared": [] }) or "owners" to the project settings', 2);
            const files = positional.length ? positional : changedFiles().filter((f) => !sourceIgnore().concat(['.work/', '.facet/']).some((p) => f.startsWith(p.replace('/**', '/'))));
            if (!files.length) return void console.log('owners: no files to check (pass paths, or change something)');
            const c = checkOwners(files, manifest, { agent: opt('agent') ?? null });
            console.log(renderOwners(c, { agent: opt('agent') ?? null }));
            evidence('owners', c.ok, c.unassigned.length + c.conflicts.length + c.foreign.length);
            if (!c.ok) process.exit(1);
        },
        /** experiment new|start|stop|report|arm: controlled trials of single facets. */
        experiment() {
            const sub = positional[0] ?? 'report';
            const all = loadExperiments(CWD);
            const one = () => all.find((m) => m.id === positional[1]) ?? fail(`experiment: no experiment "${positional[1] ?? ''}" (known: ${all.map((m) => m.id).join(', ') || 'none'})`);
            if (sub === 'new') {
                const facet = allFacets().find((f) => f.ref === opt('facet'));
                if (!positional[1] || !facet) fail('experiment: facet experiment new <ID> --facet skill:facet --seed S [--min 20] [--model M] [--class C] [--confirms ID]');
                if (all.some((m) => m.id === positional[1])) fail(`experiment: ${positional[1]} exists; a manifest is written once, before the data`);
                try {
                    assertAblatable(facet);
                    saveExperiment(CWD, newExperiment({ id: positional[1], facet: facet.ref, seed: opt('seed'), minSamples: Number(opt('min', 20)), model: opt('model') ?? null, taskClass: opt('class') ?? null, confirms: opt('confirms') ?? null }));
                } catch (e) {
                    fail(`experiment: ${e.message}`);
                }
                return void console.log(`experiment ${positional[1]} planned for ${facet.ref}. Start it: facet experiment start ${positional[1]}`);
            }
            if (sub === 'start' || sub === 'stop') {
                const m = one();
                saveExperiment(CWD, { ...m, status: sub === 'start' ? 'running' : 'stopped', [sub === 'start' ? 'startedAt' : 'stoppedAt']: new Date().toISOString() });
                return void console.log(`experiment ${m.id}: ${sub === 'start' ? 'running — units are assigned as steps start' : 'stopped — no further units are assigned'}`);
            }
            if (sub === 'arm') return void console.log(assign(one(), opt('unit') ?? fail('experiment: --unit "ITEM|step"')));
            const chosen = positional[1] ? [one()] : all;
            if (!chosen.length) return void console.log('no experiments yet: facet experiment new <ID> --facet skill:facet --seed S');
            const read = (m) => analyse(events(), m, { comparisons: chosen.filter((x) => x.status !== 'planned').length || 1, prior: m.confirms && all.find((x) => x.id === m.confirms) ? analyse(events(), all.find((x) => x.id === m.confirms)) : null });
            console.log(chosen.map((m) => `${renderAnalysis(read(m))}\n  status: ${m.status} · seed ${m.seed} · held equal: model ${m.model ?? 'any'}, task class ${m.taskClass ?? 'any'}`).join('\n\n'));
        },
        /** benchmark [--write]: the guards against cases they did not write. */
        benchmark() {
            const dir = path.resolve(CWD, opt('dir', 'benchmark'));
            if (!fs.existsSync(path.join(dir, 'expected.json'))) fail(`benchmark: no ${path.relative(CWD, dir)}/expected.json`, 2);
            const version = readJson(path.resolve(CWD, 'package.json'), {}).version ?? '0.0.0';
            const report = benchmarkReport(runBenchmark(dir), { root: CWD, version });
            const results = path.join(dir, 'results');
            const earlier = fs.existsSync(results) ? fs.readdirSync(results).filter((f) => f.endsWith('.json') && f !== `${version}.json`).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : [];
            const lost = earlier.length ? regressions(JSON.parse(fs.readFileSync(path.join(results, earlier.at(-1)), 'utf-8')), report) : [];
            if (flag('trend')) {
                const all = [...earlier.map((f) => JSON.parse(fs.readFileSync(path.join(results, f), 'utf-8'))), report];
                for (const bad of all.filter((r) => reportProblems(r).length)) console.error(`benchmark: the stored report of ${bad.version ?? '?'} is malformed (${reportProblems(bad).join(', ')})`);
                return void console.log(trend(all.filter((r) => !reportProblems(r).length || r === report)).map((t) => `${t.version.padEnd(8)} ${String(t.passed).padStart(3)}/${t.total}${t.added.length ? `  +${t.added.length} new cases` : ''}${t.lost.length ? `  LOST: ${t.lost.join(', ')}` : ''}`).join('\n'));
            }
            console.log(renderBenchmark(report, lost));
            if (flag('write')) {
                fs.mkdirSync(results, { recursive: true });
                fs.writeFileSync(path.join(results, `${version}.json`), `${JSON.stringify(report, null, 1)}\n`);
            }
            if (report.failed) process.exit(1);
        },
        /** route [files…] [--task "…"] [--changed] [--item ID --apply] [--strategy S] [--json]: who is responsible, how risky, which route. */
        route() {
            const graph = graphNow();
            const all = [...hashesNow().keys()];
            let files = positional.filter((f) => f !== 'route');
            if (flag('changed')) files = [...files, ...changedFiles().filter((f) => all.includes(f))];
            if (opt('task') && !files.length) {
                const found = discover(opt('task'), all, { symbols: new Map() });
                if (!found.certain) {
                    console.log(found.candidates.length ? `the task names no file. Files that share its words:\n${found.candidates.map((c) => `  ${String(c.score).padStart(2)}  ${c.file}`).join('\n')}\nconfirm the ones it will touch: facet route <files…>` : 'the task names no file and no path shares its words: name the files it will touch — facet route <files…>');
                    process.exit(2);
                }
                files = found.named;
            }
            if (!files.length) fail('route: facet route <files…> | --changed | --task "text that names files"');
            const manifest = project.owners ?? readJson(path.resolve(CWD, opt('owners', 'owners.json')), null);
            const plan = planRoute(files, { graph, owners: manifest, flow: flowDef, planning: { ...DEFAULT_PLANNING, ...(project.planning ?? {}) }, strategy: opt('strategy', 'adaptive') });
            console.log(flag('json') ? JSON.stringify(plan, null, 2) : renderRoute(plan, flowDef));
            if (flag('apply')) {
                const item = opt('item') ?? fail('route --apply: name the item with --item ID');
                if (!plan.ok) fail('route: not applied — the ownership problems above come first');
                const file = path.resolve(CWD, opt('routing', project.routing ?? 'routing.json'));
                const data = readJson(file, { items: {} });
                data.items ??= {};
                data.items[item] = { ...(data.items[item] ?? {}), route: plan.route, gates: [...new Set([...(data.items[item]?.gates ?? []), ...plan.gates])], locked: plan.locked.map((g) => g.agent), skip: plan.skip, tier: plan.tier, class: plan.classes.join('+'), difficulty: plan.difficulty, files };
                fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
                console.log(`\nrecorded for ${item} in ${path.relative(CWD, file)} — facet flow open ${item}`);
            }
            if (!plan.ok) process.exit(1);
        },
        /** intel design|start|stop|report: controlled trials of a facet — presence, wording, model, position. */
        intel() {
            const sub = positional[0] ?? 'report';
            const all = loadExperiments(CWD).filter((m) => m.arms);
            const one = () => all.find((m) => m.id === positional[1]) ?? fail(`intel: no design "${positional[1] ?? ''}" (known: ${all.map((m) => m.id).join(', ') || 'none'})`);
            if (sub === 'design') {
                const facet = allFacets().find((f) => f.ref === opt('facet'));
                if (!positional[1] || !facet) fail('intel: facet intel design <ID> --facet skill:facet --seed S [--arms four --other-model M] [--variant FILE] [--primary clean|errors|falsePasses|retries|tokens|minutes] [--min 30] [--confirms ID]');
                if (loadExperiments(CWD).some((m) => m.id === positional[1])) fail(`intel: ${positional[1]} exists; a design is written once, before the data`);
                try {
                    assertAblatable(facet);
                    const arms = opt('arms') === 'four' ? fourArms(opt('other-model') ?? fail('intel: --arms four needs --other-model M')) : opt('variant') ? [{ id: 'A', facet: 'on' }, { id: 'B', facet: 'variant', variant: opt('variant') }, { id: 'C', facet: 'off' }] : undefined;
                    if (opt('variant') && !fs.existsSync(path.resolve(CWD, opt('variant')))) fail(`intel: no file ${opt('variant')}`);
                    saveExperiment(CWD, newDesign({ id: positional[1], facet: facet.ref, seed: opt('seed'), ...(arms ? { arms } : {}), primary: opt('primary', 'clean'), minPerArm: Number(opt('min', 30)), confirms: opt('confirms') ?? null, ...(opt('strata') ? { strata: list(opt('strata')) } : {}) }));
                } catch (e) {
                    fail(`intel: ${e.message}`);
                }
                return void console.log(`design ${positional[1]} written for ${facet.ref}. Start it: facet intel start ${positional[1]}`);
            }
            if (sub === 'size') {
                const [from, to] = [Number(opt('from')), Number(opt('to'))];
                try {
                    return void console.log(`to see "${opt('from')} → ${opt('to')}" with ${Math.round(Number(opt('power', 0.8)) * 100)}% power: ${unitsNeeded(from, to, { power: Number(opt('power', 0.8)) })} units in each arm (pass it as --min)`);
                } catch (e) {
                    fail(`intel size: --from RATE --to RATE — ${e.message}`);
                }
            }
            if (sub === 'start' || sub === 'stop') {
                const m = one();
                saveExperiment(CWD, { ...m, status: sub === 'start' ? 'running' : 'stopped', [sub === 'start' ? 'startedAt' : 'stoppedAt']: new Date().toISOString() });
                return void console.log(`design ${m.id}: ${sub === 'start' ? 'running — arms are dealt as steps start' : 'stopped'}`);
            }
            const chosen = positional[1] ? [one()] : all;
            if (!chosen.length) return void console.log('no designs yet: facet intel design <ID> --facet skill:facet --seed S');
            const read = (m) => analyseDesign(events(), m, { prior: m.confirms && all.find((x) => x.id === m.confirms) ? analyseDesign(events(), all.find((x) => x.id === m.confirms)) : null });
            console.log(chosen.map((m) => `${renderDesign(read(m))}\n  status: ${m.status} · seed ${m.seed} · strata: ${m.strata.join(', ')} · floor ${m.minPerArm} per arm`).join('\n\n'));
        },
        /** evolve scan|list|test|adopt|reject: recurring mistakes → diagnosed rules → tested changes → a person's decision. */
        /** hypo new|list: beliefs about the team's work, stated so that the journal can prove them wrong. */
        hypo() {
            const sub = positional[0] ?? 'list';
            const all = loadHypotheses(CWD);
            if (sub === 'new') {
                if (all.some((h) => h.id === positional[1])) fail(`hypo: ${positional[1]} exists; a prediction is written once, before the data`);
                try {
                    saveHypothesis(CWD, newHypothesis({ id: positional[1], claim: opt('claim'), facet: opt('facet') ?? null, metric: opt('metric', 'clean'), direction: opt('direction', 'better'), margin: Number(opt('margin', 0.05)), arm: opt('arm', 'B'), design: opt('design') ?? null }));
                } catch (e) {
                    fail(`hypo: ${e.message} — facet hypo new <ID> --claim "…" [--facet skill:facet] [--metric clean] [--direction better|worse|none] [--margin 0.05] [--design ID]`);
                }
                return void console.log(`hypothesis ${positional[1]} recorded. Test it: facet intel design <DESIGN> --facet … --seed …, then set "design" in trials/hypotheses/${positional[1]}.json`);
            }
            console.log(renderHypotheses(judgedHypotheses().map(({ h, v }) => ({ h, v }))));
        },
        /** learn [apply --by NAME | list | retire ID]: judged hypotheses become lessons that change what agents are given. */
        learn() {
            const sub = positional[0] ?? 'list';
            const lessons = loadLessons(CWD);
            if (sub === 'apply') {
                const by = opt('by') ?? fail('learn apply: --by NAME — what the team learns is a person\'s decision');
                const fresh = [];
                for (const { h, v, design } of judgedHypotheses()) {
                    if (lessons.some((l) => l.because.includes(h.id) && l.status === 'active')) continue;
                    if (v.verdict === 'promising' && !flag('provisional')) continue; // found once: not learned unless asked for, and then at lower confidence
                    const stratum = design?.strata?.includes('agent') ? { agent: opt('agent') ?? null } : {};
                    const l = lessonFrom(h, v, { when: { ...stratum, taskClass: opt('class') ?? null, difficulty: opt('difficulty') ?? null }, at: itemsClosed(events()), model: opt('model') ?? null });
                    if (l) fresh.push({ ...l, adoptedBy: by });
                }
                if (!fresh.length) return void console.log('nothing new to learn: no hypothesis has a settled verdict that is not already a lesson (found once only → add --provisional)');
                saveLessons(CWD, [...lessons, ...fresh]);
                for (const l of fresh) say({ kind: 'learn', lesson: l.id, because: l.because, by });
                return void console.log(`${fresh.length} lesson(s) learned by decision of ${by}:\n${renderLessons(fresh, events())}`);
            }
            if (sub === 'export') {
                const ev = events();
                const facets = allFacets();
                const langs = [...new Set(graphNow().files.map((f) => path.extname(f)))].sort();
                const pack = exportKnowledge({ project: path.basename(CWD) + (readJson(path.resolve(CWD, 'package.json'), {}).name ?? ''), diagnoses: diagnose(exposures(ev, { ledgerOf, facets }), facets), cf: cfReport(ev), hypotheses: judgedHypotheses(), lessons, version: kitVersion(),
                    context: { languages: langs, files: graphNow().files.length, items: closedItems(ev).length, models: [...new Set(ev.filter((e) => e.kind === 'step.start' && e.model).map((e) => e.model))].sort() } });
                const key = myKey();
                if (key) pack.signature = sign(key, pack.digest);
                const out = path.resolve(CWD, opt('out', 'knowledge.json'));
                fs.writeFileSync(out, `${JSON.stringify(pack, null, 1)}\n`);
                return void console.log(`knowledge pack written: ${path.relative(CWD, out)} — ${pack.facets.length} facet record(s), ${pack.lessons.length} lesson(s), ${pack.counterfactual.length} counterfactual summary(ies); no file names, no handoff text, no journal`);
            }
            if (sub === 'import') {
                const by = opt('by') ?? fail('learn import: --by NAME — taking lessons from elsewhere is a person\'s decision');
                const pack = JSON.parse(fs.readFileSync(path.resolve(CWD, positional[1] ?? fail('learn import <pack.json> --by NAME')), 'utf-8'));
                const fresh = importLessons(pack, lessons, { by, at: closedItems(events()).length });
                const dir = path.join(CWD, 'trials', 'imported');
                fs.mkdirSync(dir, { recursive: true });
                fs.writeFileSync(path.join(dir, `${pack.source}.json`), `${JSON.stringify(pack, null, 1)}\n`);
                saveLessons(CWD, [...lessons, ...fresh]);
                for (const l of fresh) say({ kind: 'learn', lesson: l.id, because: [], origin: pack.source, by });
                return void console.log(`${fresh.length} lesson(s) imported from ${pack.source.slice(0, 8)} at confidence ${IMPORT_START} — they stay only while they prove themselves here (facet learn)\npack kept in trials/imported/ for: facet learn pool`);
            }
            if (sub === 'pool') {
                const dir = path.join(CWD, 'trials', 'imported');
                const packs = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8'))) : [];
                return void console.log(packs.length ? renderPool(pool(packs)) : 'no packs: facet learn import <pack.json> --by NAME');
            }
            if (sub === 'retire') {
                if (!lessons.some((l) => l.id === positional[1])) fail(`learn: no lesson "${positional[1] ?? ''}"`);
                saveLessons(CWD, lessons.map((l) => (l.id === positional[1] ? { ...l, status: 'retired', retiredWhy: opt('why', 'by hand') } : l)));
                return void console.log(`${positional[1]} retired`);
            }
            console.log(renderLessons(lessons, events()));
        },
        /** trustgraph [--item ID]: who and what each result rests on, and how far each of them has held so far. */
        trustgraph() {
            console.log(renderTrustGraph(trustGraphNow(), { item: opt('item') ?? positional[0] ?? null }));
        },
        /** heal [scan|apply|undo KEY]: the team's own weak points, the safe repairs, and whether earlier repairs worked. */
        heal() {
            const sub = positional[0] ?? 'scan';
            const found = weaknessesNow();
            if (sub === 'undo') {
                const h = events().filter((e) => e.kind === 'heal').findLast((e) => e.key === positional[1]) ?? fail(`heal: nothing applied under "${positional[1] ?? ''}"`);
                say({ kind: 'heal.undo', key: h.key, agent: h.agent, check: h.check });
                return void console.log(`${h.key}: ${h.action} undone`);
            }
            const p = healPlan(found, events());
            if (sub === 'apply') {
                for (const w of p.auto) {
                    if (w.remedy.action === 'retire-lesson') saveLessons(CWD, loadLessons(CWD).map((l) => (l.id === w.remedy.lesson ? { ...l, status: 'retired', retiredWhy: w.text } : l)));
                    if (w.remedy.action === 'file-proposal') for (const x of propose(patterns(events()).flatMap((pt) => diagnosePattern(pt, events(), allFacets(), { ledgerOf })), loadProposals(CWD))) saveProposal(CWD, x);
                    say({ kind: 'heal', key: w.key, action: w.remedy.action, agent: w.remedy.agent, from: w.remedy.from, to: w.remedy.to, check: w.remedy.check, lesson: w.remedy.lesson, closedThen: itemsClosed(events()) });
                    console.log(`applied: ${w.text}\n  → ${w.remedy.text}   (undo: facet heal undo "${w.key}")`);
                }
                if (!p.auto.length) console.log('nothing to repair automatically');
                return;
            }
            console.log(renderHeal(p, followUp(found, events())));
        },
        /** economy [--role AGENT --phase PHASE] [--risk low|normal|high]: what each capability costs and returns; what a budget buys. */
        economy() {
            const judgedRows = judgedHypotheses().map(({ h, v, analysis }) => ({ h, v, effect: analysis?.arms.find((a) => a.arm === h.predicts.arm)?.primary?.diff ?? null }));
            const role = opt('role');
            const pool = role ? resolvePicks(skills(), loadoutPicks(loadouts(), role, opt('phase')).picks).facets : allFacets().filter((f) => loadedRefs().has(f.ref));
            const prices = priceFacets(pool, events(), { judged: judgedRows });
            const allocation = role ? allocate(prices, { budgetWords: Number(opt('budget', loadoutPicks(loadouts(), role, opt('phase')).budget ?? 400)) }) : null;
            console.log(renderEconomy(prices, allocation, { perRework: reworkCost(events()), items: itemsClosed(events()) }));
            if (role) {
                const h = hire(trustGraphNow(), role, { ladder: flowDef.ladder, risk: opt('risk', 'normal') });
                console.log(`labour: run ${role} on ${h.model} for risk "${opt('risk', 'normal')}" — ${h.why}\n${h.rows.map((r) => `  ${r.model.padEnd(8)} trust ${r.trust} (${r.n} items)`).join('\n')}`);
            }
        },
        /** drive [--item ID] [--budget TOKENS] [--max-steps N] [--agent-cmd TEMPLATE]: the coordinator as a script (plan 3.8, A6). */
        /**
         * territories [FILE…] [--agent A] [--item ID]: read-only — for each file, which agents may change it, who must list it
         * in a handoff, and what the enforce gate would say for each agent. The same rules as flow end, not a copy of them.
         */
        territories() {
            const terr = territoriesNow();
            if (!terr) return void console.log(project.territories && project.owners ? `the territories file ${project.territories} is not used: "owners" in facet.json takes precedence` : 'no territories file: set "territories" in facet.json');
            const item = opt('item') ?? openItems(events(), me)[0] ?? null;
            const files = positional.length ? [...positional] : item ? changedAndNew(CWD, baseOf(item)).filter(notKit) : changedAndNew(CWD, 'HEAD');
            if (!files.length) return void console.log('no files: name them, or change something');
            const approvals = item ? ofItem(events(), item).filter((e) => e.kind === 'approval' && e.by).map((e) => e.what) : [];
            const forbidden = govern.forbidden ?? DEFAULT_FORBIDDEN;
            const asked = list(opt('agent'));
            const word = { allowed: 'ALLOWED', other: 'DENIED — another agent\'s path', nobody: 'DENIED — in no agent\'s territory', forbidden: 'DENIED — forbidden path' };
            for (const file of files) {
                const x = explainTerritory(file, terr, { agents: asked.length ? asked : null, approvals, forbidden, exists: (f) => fs.existsSync(path.join(CWD, f)) });
                console.log(`${x.file}\n  may change: ${x.allowed.join(', ') || 'nobody'}${x.forbidden ? `\n  forbidden: yes (${x.forbidden}) — refused under enforce whatever the territories say; removing it is allowed` : ''}`);
                for (const a of x.agents) console.log(`  ${a.agent.padEnd(22)} handoff: ${a.list ? 'REQUIRED' : 'not required (another agent\'s path)'} · enforce: ${word[a.enforce]}`);
            }
            console.log(`\ngovern.territory: ${govern.territory === 'enforce' ? '"enforce" — the DENIED lines stop flow end' : 'not "enforce" — nothing is refused; files of another agent are a notice at flow end'}${approvals.length ? ` · ${approvals.filter((a) => a.startsWith('territory:')).length} territory approval(s) of ${item} counted` : ''}`);
        },
        async drive() {
            const item = opt('item') ?? openItems(events(), me)[0] ?? fail('drive: no open item of yours — open one first (facet flow open ITEM)');
            const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), 'facet.mjs');
            const facetRun = (args) => {
                const r = spawnSync(process.execPath, [bin, ...args], { cwd: CWD, encoding: 'utf-8', env: process.env });
                return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
            };
            // the agent runs headless; its definition, the call and its rules are the whole prompt (no coordinator context)
            const template = opt('agent-cmd') ?? project.drive?.agent ?? 'claude -p --model {model} --output-format json < {prompt}';
            const call = async ({ agent, model, prompt }) => {
                const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'facet-drive-'));
                try {
                    const file = path.join(dir, 'prompt.md');
                    fs.writeFileSync(file, prompt);
                    const cmd = template.replaceAll('{prompt}', JSON.stringify(file)).replaceAll('{model}', model ?? 'sonnet').replaceAll('{agent}', agent);
                    const r = spawnSync(cmd, { cwd: CWD, shell: true, encoding: 'utf-8', env: process.env, timeout: Number(opt('timeout', 3600)) * 1000, maxBuffer: 64 * 1024 * 1024 });
                    if (r.error || (r.status !== 0 && !r.stdout)) return { text: '', tokens: null, error: (r.error?.message ?? r.stderr ?? `exit ${r.status}`).trim() };
                    return callResult(r.stdout);
                } finally {
                    fs.rmSync(dir, { recursive: true, force: true });
                }
            };
            const agentDirs = [path.join(CWD, '.claude', 'agents'), ...(KIT ? [path.join(KIT, 'agents')] : [])];
            const read = (key) => {
                const [kind, name] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
                if (!/^[A-Za-z0-9._-]+$/.test(name)) return null; // a name from the journal never leaves its folder
                const file = kind === 'definition' ? agentDirs.map((d) => path.join(d, `${name}.md`)).find((f) => fs.existsSync(f))
                    : kind === 'rules' ? path.resolve(CWD, rendered, `${name}.md`)
                    : kind === 'proof' ? path.join(work, name, 'proof.md') : null;
                // a proof left from an earlier round is not this run's verdict
                const judgedAt = kind === 'proof' ? itemState(events(), name)?.steps.find((x) => x.verdict)?.startedAt : null;
                if (judgedAt && file && fs.existsSync(file) && fs.statSync(file).mtimeMs < Date.parse(judgedAt) - 2000) return '';
                return file && fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : null;
            };
            const readAny = (key) => {
                if (key.startsWith('file:')) {
                    // the rules file `flow start` printed: read only inside the project
                    const file = path.resolve(CWD, key.slice(5));
                    const rel = path.relative(CWD, file);
                    return !rel.startsWith('..') && !path.isAbsolute(rel) && fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : null;
                }
                return read(key);
            };
            const nextOf = () => {
                const state = itemState(events(), item);
                if (!state) return null;
                const n = upcoming(item);
                return { ...n, verdict: Boolean(state.steps.find((s) => s.id === n.step)?.verdict) };
            };
            const r = await driveLoop({ item, facet: facetRun, call, read: readAny, next: nextOf, budget: opt('budget') ? Number(opt('budget')) : project.drive?.budget ?? null, maxSteps: Number(opt('max-steps', project.drive?.maxSteps ?? 20)), log: (l) => console.log(l) });
            say({ kind: 'drive', item, steps: r.steps.length, tokens: r.tokens, stop: r.stop, why: r.why.slice(0, 300) });
            console.log(`\n${r.stop === 'done' ? 'DONE' : r.stop === 'close' ? 'CLOSE' : r.stop === 'person' ? 'ASK THE USER' : 'STOPPED'}: ${r.why}\n${r.steps.length} step(s), ${r.tokens} agent tokens, none spent on coordination`);
            if (!['done', 'close'].includes(r.stop)) process.exitCode = r.stop === 'person' ? 2 : 3;
        },
        evolve() {
            const sub = positional[0] ?? 'list';
            const all = loadProposals(CWD);
            const one = () => all.find((p) => p.id === positional[1]) ?? fail(`evolve: no proposal "${positional[1] ?? ''}" (known: ${all.map((p) => p.id).join(', ') || 'none'})`);
            const analysisOf = (p) => {
                const designs = loadExperiments(CWD).filter((m) => m.arms && m.proposal === p.id);
                const last = designs.find((d) => d.confirms) ?? designs[0];
                if (!last) return null;
                const first = designs.find((d) => d.id === last.confirms);
                return analyseDesign(events(), last, { prior: first ? analyseDesign(events(), first) : null });
            };
            if (sub === 'scan') {
                const found = patterns(events());
                const diagnoses = found.flatMap((pt) => diagnosePattern(pt, events(), allFacets(), { ledgerOf }));
                const fresh = propose(diagnoses, all);
                // probation: a change that went in and still sees its cause twice is proposed for revert
                for (const p of all) {
                    const pr = probation(p, events(), { patternsOf: patterns });
                    const r = pr?.revert ? revertProposal(p, pr.items, [...all, ...fresh]) : null;
                    if (r) fresh.push(r);
                }
                for (const p of fresh) saveProposal(CWD, p);
                console.log(`${found.length} recurring cause(s) in the last closed items; ${fresh.length} new proposal(s)\n${renderProposals(fresh)}`);
                return;
            }
            if (sub === 'test') {
                const p = one();
                try {
                    const id = opt('id', `${p.id}-X${loadExperiments(CWD).filter((m) => m.proposal === p.id).length + 1}`);
                    const prior = loadExperiments(CWD).find((m) => m.proposal === p.id && !m.confirms);
                    const d = { ...designFor({ ...p, facet: opt('facet') ?? p.facet }, { id, seed: opt('seed'), variant: opt('variant') ?? null, otherModel: opt('other-model') ?? null, minPerArm: Number(opt('min', 30)) }), confirms: prior?.id ?? null };
                    saveExperiment(CWD, d);
                    saveProposal(CWD, { ...p, status: 'testing', design: id });
                    console.log(`${p.id}: design ${id} written (${d.arms.map((a) => a.id).join(' / ')})${prior ? `, as the independent repetition of ${prior.id}` : ''}. Start it: facet intel start ${id}`);
                } catch (e) {
                    fail(`evolve: ${e.message}`);
                }
                return;
            }
            if (sub === 'incidents') {
                const list = loadIncidents(CWD);
                const reps = replaysOf(events());
                return void console.log(list.length ? list.map((i) => `${i.id}  ${i.agent} at ${i.item}/${i.step} — ${i.criterion ?? '?'} (${i.method}, ${i.cause})${reps.filter((r) => r.incident === i.id).map((r) => `\n    ${r.loadout}: ${replayVerdict(r.runs).why}`).join('')}`).join('\n') : 'no incidents: they are made when a return is traced to a measured source step (facet flow verdict REWORK --criterion …)');
            }
            if (sub === 'control') {
                // a control: a finished step whose criterion held — a candidate must not break it (plan 3.6)
                const [item, step, criterion] = [opt('item'), opt('step'), opt('criterion')];
                if (!item || !step || !criterion) fail('evolve control: --item I --step S --criterion C (a step whose criterion held)');
                const c = criterionOf(events(), item, criterion) ?? fail(`evolve control: ${item} has no approved criterion ${criterion}`);
                const tool = parseCheck(c.check)?.tool;
                if (!tool || !commandOf(tool)) fail(`evolve control: ${criterion} checks "${c.check}", which is not a configured check`);
                const snap = snapshotRef(CWD, { item, step }) ?? fail(`evolve control: no snapshot of ${item}/${step}`);
                const agent = itemState(events(), item)?.steps.find((s) => s.id === step)?.agent ?? fail(`evolve control: ${item} has no step ${step}`);
                const id = `control-${incidentId({ item, criterion, step })}`;
                saveIncident(CWD, { id, control: true, item, step, agent, criterion, check: c.check, cause: null, method: 'control', excerpt: c.text ? String(c.text).slice(0, 400) : null, snapshot: snap });
                return void console.log(`${id}: control written — a replay with --controls ${id} must keep ${criterion} holding`);
            }
            if (sub === 'replay') {
                // plan 3.6: the source step again, from its snapshot, with the candidate rules — twice; fixed only when both pass.
                // Controls are steps that went right: the candidate must keep them right, or the proposal is rejected.
                const known = loadIncidents(CWD);
                const pick = (ids) => ids.map((id) => known.find((i) => i.id === id) ?? fail(`evolve replay: no incident "${id}" (facet evolve incidents)`));
                const targets = pick(list(positional[1]));
                if (!targets.length) fail('evolve replay: facet evolve replay INCIDENT[,…] --loadout FILE [--controls ID,…] [--proposal ID]');
                const controls = pick(list(opt('controls')));
                const rulesFile = opt('loadout') ?? fail('evolve replay: --loadout <file with the candidate rules>');
                const rules = fs.readFileSync(path.resolve(CWD, rulesFile), 'utf-8');
                const loadout = path.relative(CWD, path.resolve(CWD, rulesFile)).split(path.sep).join('/');
                // the check is the one configured now, by name — never a command read back from the incident file, which anyone could have edited
                const checkOf = (inc) => {
                    const tool = inc.check ? parseCheck(inc.check)?.tool : null;
                    return (tool ? commandOf(tool) : null) ?? fail(`evolve replay: ${inc.id} checks "${inc.check ?? '?'}", which is not a configured check (govern.checks)`);
                };
                for (const inc of [...targets, ...controls]) checkOf(inc);
                const runs = Number(opt('runs', 2));
                const agentCmd = opt('agent-cmd') ?? project.evolve?.agent ?? 'claude -p --model {model} < {prompt}';
                const proposal = opt('proposal') ? all.find((p) => p.id === opt('proposal')) ?? fail(`evolve replay: no proposal "${opt('proposal')}"`) : null;
                const replayOne = (inc) => {
                    const results = [];
                    for (let n = 1; n <= runs; n++) {
                        const r = replaySetup(CWD, { item: inc.item, step: inc.step, model: `inc-${Date.now().toString(36)}-r${n}`, workDir: work, workName: path.relative(CWD, work) });
                        if (!r.ok) fail(`evolve replay: ${r.reason}`);
                        try {
                            const prompt = path.join(r.dir, '.facet-replay-prompt.md');
                            fs.writeFileSync(prompt, replayPrompt(inc, rules));
                            const cmd = agentCmd.replaceAll('{prompt}', JSON.stringify(prompt)).replaceAll('{model}', inc.model ?? 'sonnet').replaceAll('{dir}', JSON.stringify(r.dir));
                            spawnSync(cmd, { cwd: r.dir, shell: true, stdio: 'inherit', env: commandEnv(), timeout: Number(opt('timeout', 1800)) * 1000 });
                            fs.rmSync(prompt, { force: true });
                            const check = spawnSync(checkOf(inc), { cwd: r.dir, shell: true, encoding: 'utf-8', env: commandEnv(), timeout: 600000 });
                            const passed = check.status === 0;
                            say({ kind: 'replay', incident: inc.id, control: inc.control || undefined, loadout, proposal: proposal?.id, run: n, passed });
                            results.push({ run: n, passed });
                            console.log(`${inc.id} run ${n}: ${passed ? 'criterion holds' : `criterion fails (exit ${check.status})`}`);
                        } finally {
                            spawnSync('git', ['worktree', 'remove', '--force', r.dir], { cwd: CWD });
                            fs.rmSync(r.dir, { recursive: true, force: true });
                        }
                    }
                    return { id: inc.id, ...replayVerdict(results, { need: Math.min(2, runs) }) };
                };
                const fixed = targets.map(replayOne);
                const kept = controls.map(replayOne);
                const v = replaySummary(fixed, kept);
                if (proposal) {
                    if (v.fixed && mayMove(proposal, 'replayed').ok) saveProposal(CWD, { ...proposal, status: 'replayed', replay: { fixed: true, incidents: fixed.map((x) => x.id), controls: kept.map((x) => x.id), loadout, at: new Date().toISOString() } });
                    if (v.broke) saveProposal(CWD, { ...proposal, status: 'rejected', rejectedWhy: `replay: ${v.why}` });
                }
                return void console.log(`${v.fixed ? 'fixed' : 'not fixed'} — ${v.why}${proposal ? (v.fixed ? `\n${proposal.id} is replayed: a person may make it conditional (facet evolve adopt ${proposal.id} --conditional --by NAME)` : v.broke ? `\n${proposal.id} rejected: the candidate breaks what went right` : `\n${proposal.id} stays ${proposal.status}`) : ''}`);
            }
            if (sub === 'confirm' || sub === 'revert') {
                const p = one();
                const to = sub === 'confirm' ? 'confirmed' : 'reverted';
                const m = mayMove(p, to, { by: opt('by') });
                if (!m.ok) fail(`evolve ${sub}: ${m.why}`);
                if (sub === 'revert' && !opt('why')) fail('evolve revert: --why "…"');
                saveProposal(CWD, { ...p, status: to, [`${to}By`]: opt('by'), [`${to}At`]: new Date().toISOString(), ...(sub === 'revert' ? { revertedWhy: opt('why') } : {}) });
                // the revert proposal probation made for it is settled by the revert itself
                if (sub === 'revert') for (const r of all.filter((x) => x.kind === 'revert' && x.of === p.id && x.status === 'proposed')) saveProposal(CWD, { ...r, status: 'adopted', adoptedBy: opt('by'), adoptedAt: new Date().toISOString(), basis: `${p.id} reverted` });
                return void console.log(`${p.id} ${to} by ${opt('by')}${sub === 'revert' ? `\nnow undo the change itself: ${p.change}` : ''}`);
            }
            if (sub === 'adopt') {
                const p = one();
                const by = opt('by') ?? fail('evolve adopt: --by NAME — adoption is a person\'s decision');
                // the word budget: a new or longer rule goes in only when another goes out
                const current = p.facet ? allFacets().find((f) => f.ref === p.facet)?.body ?? null : null;
                const candidate = opt('variant') ? fs.readFileSync(path.resolve(CWD, opt('variant')), 'utf-8').replace(/^---\n[\s\S]*?\n---\n/, '') : null;
                const budget = budgetCheck({ kind: p.kind, current, candidate, retire: [...list(opt('retire')), ...list(opt('merge'))] });
                if (!budget.ok) fail(`evolve adopt: ${p.id} — ${budget.why}`);
                if (flag('conditional')) {
                    const m = mayMove(p, 'conditional', { by });
                    if (!m.ok) fail(`evolve adopt: ${m.why}`);
                    saveProposal(CWD, { ...p, status: 'conditional', conditionalBy: by, conditionalAt: new Date().toISOString(), retires: [...list(opt('retire')), ...list(opt('merge'))] });
                    return void console.log(`${p.id} conditional, by ${by}: on probation — two more "${p.mode}" by ${p.agent ?? 'the team'} propose its revert\nnow make the change itself: ${p.change}`);
                }
                const verdict = mayAdopt(p, analysisOf(p));
                if (!verdict.ok) fail(`evolve: ${p.id} is not adopted — ${verdict.why}`);
                saveProposal(CWD, { ...p, status: 'adopted', adoptedBy: by, adoptedAt: new Date().toISOString(), basis: verdict.why });
                console.log(`${p.id} adopted by ${by} — ${verdict.why}\nnow make the change itself: ${p.change}`);
                return;
            }
            if (sub === 'reject') {
                const p = one();
                saveProposal(CWD, { ...p, status: 'rejected', rejectedWhy: opt('why') ?? fail('evolve reject: --why "…"') });
                return void console.log(`${p.id} rejected`);
            }
            console.log(renderProposals(all));
        },
        attest() {
            const options = { policy: policy(), checks: checkNames(), project: projectFacts() };
            if (opt('verify')) {
                const given = JSON.parse(fs.readFileSync(path.resolve(CWD, opt('verify')), 'utf-8'));
                if (digestOf(given) !== given.digest) fail(`attest: ${opt('verify')} was edited after it was written (its content does not match its own digest)`);
                const now = attest(events(), given.item, options);
                if (now.digest !== given.digest) fail(`attest: ${given.item} does not match the journal (file ${given.digest}, journal ${now.digest}) — the file or the history changed`);
                return void console.log(`attestation of ${given.item} matches the journal: ${now.level}, digest ${now.digest}`);
            }
            const item = opt('item') ?? closedItems(events()).at(-1);
            if (!item) fail('attest: no closed item');
            console.log(JSON.stringify(attest(events(), item, options), null, 2));
        },
        /** decide new|check|list: architecture decisions with the measures that must keep holding. */
        decide() {
            const sub = positional[0] ?? 'list';
            if (sub === 'new') {
                const measures = [...list(opt('fitness')).map((f) => ({ fitness: f })), ...opts('measure').map((run) => ({ run, ...(opt('max') !== undefined ? { max: Number(opt('max')) } : {}), ...(opt('min') !== undefined ? { min: Number(opt('min')) } : {}) }))];
                try {
                    const d = saveDecision(CWD, newDecision({ id: positional[1], title: opt('title'), context: opt('context', ''), decision: opt('decision'), alternatives: opts('rejected'), measures, by: opt('by') ?? me ?? null }));
                    return void console.log(`${d.id} recorded in docs/decisions/ (${d.measures.length} measure(s)) — facet decide check`);
                } catch (e) {
                    fail(`decide: ${e.message}\nfacet decide new ADR-1 --title "…" --decision "…" [--context "…"] [--rejected "…"]… (--fitness RULE,… | --measure "CMD" [--max N | --min N])`);
                }
            }
            const all = loadDecisions(CWD);
            if (!all.length) return void console.log('no decisions recorded: facet decide new ADR-1 --title … --decision … --fitness <rule>');
            if (sub === 'list') return void console.log(all.map((d) => `${d.id.padEnd(8)} ${d.status.padEnd(10)} ${d.title}`).join('\n'));
            if (sub !== 'check') fail('decide: new | check [ID] | list');
            const rules = project.fitness ?? readJson(path.resolve(CWD, 'fitness.json'), []) ?? [];
            let fresh = null;
            const fitnessFresh = (id) => {
                if (!rules.some((r) => r.id === id)) return null;
                fresh ??= checkFitness(rules, { graph: graphNow(), root: CWD, isTest, baseline: readJson(path.resolve(CWD, project.fitnessBaseline ?? '.facet/fitness-baseline.json'), { keys: [] }).keys ?? [] });
                return fresh.fresh.filter((v) => v.rule === id).length;
            };
            const results = all.filter((d) => !positional[1] || d.id === positional[1]).map((d) => checkDecision(CWD, d, { fitnessFresh, env: commandEnv() }));
            for (const c of results) {
                console.log(renderDecisionCheck(c));
                evidence(`decision:${c.id}`, c.state !== 'review', c.state);
            }
            if (results.some((c) => c.state === 'review')) process.exit(1);
        },
        /** qa plan | bug | charter | readiness: the tester's side of the record. */
        qa() {
            const sub = positional[0] ?? 'plan';
            const changedSince = (ref) => changedAndNew(CWD, ref);
            const riskNow = () => {
                const graph = graphNow();
                const known = new Set(graph.files);
                const files = (positional.slice(1).length ? positional.slice(1) : opt('since') ? changedSince(opt('since')) : graph.files).filter((f) => known.has(f));
                const h = gitHistory(CWD, known, { commits: Number(opt('commits', 300)) });
                const escapes = {};
                for (const b of loadBugs(CWD)) for (const f of b.area ?? []) escapes[f] = (escapes[f] ?? 0) + 1;
                return riskMap(files, { graph, churn: Object.fromEntries(h.churn), escapes, isTest, planning: { ...DEFAULT_PLANNING, ...(project.planning ?? {}) } });
            };
            if (sub === 'plan') return void console.log(flag('json') ? JSON.stringify(riskNow(), null, 2) : renderRiskMap(riskNow(), { top: Number(opt('top', 15)) }));
            if (sub === 'bug') {
                const what = positional[1] ?? 'list';
                const id = positional[2];
                if (what === 'list') {
                    const all = loadBugs(CWD).filter((b) => flag('all') || OPEN_BUGS.includes(b.status));
                    return void console.log(all.length ? all.map((b) => `${b.id.padEnd(10)} ${b.severity.padEnd(9)} ${b.status.padEnd(15)} ${b.title}${b.item ? ` (escaped from ${b.item})` : ''}`).join('\n') : 'no open bugs');
                }
                if (what === 'new') {
                    if (loadBug(CWD, id)) fail(`qa bug: ${id} exists`);
                    const bug = newBug({ id, title: opt('title'), severity: opt('severity', 'major'), repro: opt('repro') ?? null, steps: list(opt('steps')?.replaceAll(';', ',')), expected: opt('expect'), actual: opt('actual') ?? null, by: opt('by') ?? process.env.FACET_ACTOR ?? me ?? null, item: opt('item') ?? null, area: list(opt('area')), mode: opt('mode') ?? null });
                    saveBug(CWD, bug);
                    say({ kind: 'qa.bug', bug: id, severity: bug.severity, status: bug.status, by: bug.found.by });
                    // a defect in work an item had closed is that item's escape: trust and the diagnosis of rules learn from it
                    if (bug.item && closedItems(events()).includes(bug.item)) say({ kind: 'escape', item: bug.item, bug: id, mode: bug.mode ?? undefined, found: 'qa' });
                    return void console.log(`${id} reported (${bug.severity})${bug.item ? ` as an escape of ${bug.item}` : ''} — next: facet qa bug verify ${id}${bug.repro ? '' : ' cannot run steps: a second person confirms with facet qa bug confirm ' + id + ' --by NAME'}`);
                }
                const bug = loadBug(CWD, id) ?? fail(`qa bug: no bug "${id ?? ''}" (facet qa bug list --all)`);
                if (what === 'verify') {
                    if (!bug.repro) fail(`qa bug verify: ${id} has steps, not a command — a second person confirms it by hand: facet qa bug confirm ${id} --by NAME`);
                    const r = runRepro(CWD, bug, { n: Number(opt('runs', 3)), env: commandEnv() });
                    const tests = testsNaming(CWD, id, graphNow().files.filter(isTest));
                    const status = nextStatus(bug, r, { regressionTests: tests });
                    saveBug(CWD, { ...bug, status, runs: [...bug.runs, { at: new Date().toISOString(), outcome: r.outcome, failed: r.failed, n: r.runs.length, src: sourceNow() }], tests });
                    say({ kind: 'qa.verify', bug: id, outcome: r.outcome, status, state: sourceNow() ?? undefined, tests: tests.length });
                    console.log(`${id}: the reproduction ${r.outcome === 'fails' ? `fails ${r.failed}/${r.runs.length} times` : r.outcome === 'passes' ? `passes ${r.runs.length}/${r.runs.length} times` : `fails ${r.failed} of ${r.runs.length} times — flaky`} → ${status}${status === 'fixed' ? ' (a test that names the bug is still missing)' : ''}${tests.length ? ` · regression test: ${tests.join(', ')}` : ''}`);
                    return void (r.outcome === 'flaky' && process.exit(1));
                }
                if (what === 'confirm') {
                    const next = confirmByHand(bug, opt('by') ?? fail('qa bug confirm: --by NAME — the person who reproduced it'));
                    saveBug(CWD, next);
                    say({ kind: 'qa.verify', bug: id, outcome: 'confirmed-by-hand', status: next.status, by: opt('by') });
                    return void console.log(`${id} reproduced by ${opt('by')} → ${next.status}`);
                }
                if (what === 'close') {
                    const why = opt('reason') ?? fail('qa bug close: --reason "…" --by NAME (a bug closed without a verified fix is a person\'s decision)');
                    const by = opt('by') ?? fail('qa bug close: --by NAME');
                    saveBug(CWD, { ...bug, status: 'closed', closed: { at: new Date().toISOString(), by, reason: why } });
                    say({ kind: 'qa.verify', bug: id, outcome: 'closed', status: 'closed', by, reason: why });
                    return void console.log(`${id} closed by ${by}: ${why}`);
                }
                fail('qa bug: list [--all] | new ID --title T --expect E (--repro "CMD" | --steps "1. …; 2. …") [--severity S] [--item ITEM] [--area files] [--mode cause] | verify ID | confirm ID --by NAME | close ID --reason R --by NAME');
            }
            if (sub === 'charter') {
                const what = positional[1] ?? 'list';
                const dir = chartersDir(CWD);
                const file = (id) => path.join(dir, `${id}.json`);
                if (what === 'new') {
                    const c = newCharter({ id: positional[2], mission: opt('mission'), areas: list(opt('areas')), minutes: Number(opt('minutes', 60)), by: opt('by') ?? me ?? null });
                    fs.mkdirSync(dir, { recursive: true });
                    fs.writeFileSync(file(c.id), `${JSON.stringify(c, null, 2)}\n`);
                    return void console.log(`charter ${c.id}: ${c.mission} — ${c.minutes} min; write findings as bugs (facet qa bug new … --area <file>), then: facet qa charter close ${c.id} --minutes N --bugs B1,B2`);
                }
                if (what === 'close') {
                    const c = readJson(file(positional[2]), null) ?? fail(`qa charter: no charter "${positional[2]}"`);
                    const done = closeCharter(c, { minutes: opt('minutes'), bugs: list(opt('bugs')), covered: list(opt('covered')), notes: opt('notes') ?? null });
                    fs.writeFileSync(file(c.id), `${JSON.stringify(done, null, 2)}\n`);
                    say({ kind: 'qa.charter', charter: c.id, minutes: done.spent, bugs: done.bugs, covered: done.covered });
                    return void console.log(`charter ${c.id} closed: ${done.spent} min, ${done.bugs.length} bug(s), covered ${done.covered.length} area(s)${done.overrun ? ' — ran 50 % over its time box' : ''}`);
                }
                const all = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(dir, f), null)).filter(Boolean) : [];
                return void console.log(all.length ? all.map((c) => `${c.id.padEnd(10)} ${c.status.padEnd(7)} ${String(c.spent ?? c.minutes).padStart(4)} min  ${(c.bugs ?? []).length} bug(s)  ${c.mission}`).join('\n') : 'no charters: facet qa charter new ID --mission "explore … to discover …" --areas files');
            }
            if (sub === 'readiness') {
                const ev = events();
                const items = [...closedItems(ev), ...openItems(ev)].map((i) => ({ item: i, closed: closedItems(ev).includes(i), level: judged(i).level, required: requiredOf(i) }));
                const charters = fs.existsSync(chartersDir(CWD)) ? fs.readdirSync(chartersDir(CWD)).map((f) => readJson(path.join(chartersDir(CWD), f), {})) : [];
                const explored = new Set(charters.filter((c) => c.status === 'closed').flatMap((c) => c.covered ?? []));
                const flaky = [...trustGraphNow().nodes.values()].filter((n) => n.kind === 'tool' && n.notes.some((x) => /both pass and fail|another answer/.test(x))).map((n) => n.id.slice(5));
                const r = readiness({ bugs: loadBugs(CWD), items, required: Number(govern.required ?? 1), risk: opt('since') ? riskNow() : [], explored, flaky });
                // a run closed fixes left for later stands between them and a release, whatever their level
                for (const o of owedRuns(ev)) {
                    r.go = false;
                    r.stop.push(`${o.item} owes ${o.check}: facet owner run ${o.action} --batch --by <name>`);
                }
                const text = renderReadiness(r);
                if (opt('html')) {
                    const out = path.resolve(CWD, opt('html'));
                    fs.writeFileSync(out, explainHtml(`# ${r.go ? 'GO' : 'NO-GO'}\n\n${r.stop.map((x) => `- **stop:** ${x}`).join('\n')}\n${r.warn.map((x) => `- ${x}`).join('\n')}\n\n_${SEVERITIES.map((s) => `${s} ${r.counts[s]}`).join(' · ')}_`, { title: `${project.title ?? path.basename(CWD)} — release readiness` }));
                    console.log(`written: ${path.relative(CWD, out)}`);
                }
                console.log(text);
                return void (r.go || process.exit(1));
            }
            fail('qa: plan [--since REF | files…] | bug … | charter new|close|list | readiness [--since REF] [--html FILE]');
        },
        /** explain --for dev|lead|client|auditor [--html FILE]: the record told to the person who acts on it. */
        explain() {
            const who = opt('for', positional[0] ?? 'dev');
            if (!AUDIENCES[who]) fail(`explain: --for one of ${Object.keys(AUDIENCES).join(', ')}`);
            const titles = Object.fromEntries(Object.entries(routing()).map(([k, v]) => [k, v.title ?? null]));
            const open = openItems(events(), me)[0];
            const r = explain(events(), who, { titles, policy: policy(), checks: checkNames(), project: projectFacts(), cost: who === 'lead' ? costReport(usage(), events(), { prices: project.prices ?? {} }) : null, next: open ? describe(upcoming(open)) : null, lang: opt('lang', project.lang ?? 'en') });
            if (opt('html')) {
                const out = path.resolve(CWD, opt('html'));
                fs.mkdirSync(path.dirname(out), { recursive: true });
                fs.writeFileSync(out, explainHtml(r.text, { title: `${project.title ?? path.basename(CWD)} — for the ${AUDIENCES[who]}`, lang: who === 'client' ? opt('lang', project.lang ?? 'en') : 'en' }));
                return void console.log(`written for the ${AUDIENCES[who]}: ${path.relative(CWD, out)}`);
            }
            console.log(r.text);
        },
        /** fitness [--accept]: architecture rules on the import graph, as a ratchet against today's state. */
        fitness() {
            const rules = project.fitness ?? readJson(path.resolve(CWD, opt('rules', 'fitness.json')), null);
            if (!rules?.length) fail('fitness: no rules — add "fitness": [{ "id": "…", "kind": "no-import", "from": "src/**", "to": "server/**" }, …] to facet.json (kinds: no-import, layers, no-cycle, max-lines, max-fan-in, tested)');
            const file = path.resolve(CWD, project.fitnessBaseline ?? '.facet/fitness-baseline.json');
            const baseline = readJson(file, { keys: [] }).keys ?? [];
            const r = checkFitness(rules, { graph: graphNow(), root: CWD, isTest, baseline });
            console.log(renderFitness(r));
            if (flag('accept')) {
                if (r.fresh.length && !flag('force')) fail('fitness --accept: new violations are not accepted silently — fix them, or add --force and say why in the commit');
                fs.mkdirSync(path.dirname(file), { recursive: true });
                fs.writeFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), keys: r.keys }, null, 1)}\n`);
                console.log(`baseline written: ${r.keys.length} known violation(s) in ${path.relative(CWD, file)}`);
            }
            evidence('fitness', r.fresh.length === 0, r.fresh.length, r.fresh.slice(0, 3).map((v) => v.what).join('; ') || undefined);
            if (r.fresh.length) process.exit(1);
        },
        /**
         * handoff check <step|file> [--item ID] [--changed] | files <step|file> [--json]: the handoff against its template, its anchors
         * and the files the step changed — for a step of an open item exactly what `flow end` will hold it to; for a file, --changed
         * takes every uncommitted file. files: the names "## Files changed" lists, as facet reads them — for a project's own scripts.
         */
        handoff() {
            const item = theItem(false) ?? opt('item');
            const arg = positional[1];
            if (!['check', 'files'].includes(positional[0]) || !arg) fail('handoff: facet handoff check <step | file> [--item ID] [--changed] | files <step | file> [--json]');
            const tname = TEMPLATE_OF[arg] ?? path.basename(arg, '.md');
            const file = TEMPLATE_OF[arg] ? path.join(work, item ?? fail('handoff check: no open item; pass --item'), `${tname}.md`) : path.resolve(CWD, arg);
            if (positional[0] === 'files') {
                if (!fs.existsSync(file)) fail(`handoff: ${path.relative(CWD, file)} does not exist`);
                const text = fs.readFileSync(file, 'utf-8');
                const patterns = generatedNow().filter((g) => generatedIn(text, [g.replace(/\*+/g, 'x')], [g])[0]?.listed);
                if (flag('json')) return void console.log(JSON.stringify({ files: listedFiles(text), generated: patterns }));
                return void console.log([...listedFiles(text), ...patterns.map((g) => `${g}  (generated)`)].join('\n') || 'none');
            }
            const tpl = findTemplate([project.templates && path.resolve(CWD, project.templates), path.join(CWD, '.facet', 'templates'), KIT && path.join(KIT, 'templates')], opt('template', tname));
            if (!tpl) fail(`handoff: no template "${tname}" (looked in facet.json → templates, .facet/templates and the kit)`);
            if (!fs.existsSync(file)) fail(`handoff: ${path.relative(CWD, file)} does not exist`);
            // a step that has started is held to its own changes, by the rule of `flow end`: both say the same, before it ends
            const step = TEMPLATE_OF[arg] && item ? itemState(events(), item)?.steps.find((s) => s.id === arg && s.attempts > 0) : null;
            const own = step ? toList(item, arg, step) : null;
            for (const n of own?.notes ?? []) console.log(n);
            const problems = checkHandoff(fs.readFileSync(file, 'utf-8'), tpl, { root: CWD, changed: own ? own.changed : flag('changed') ? workingChanges(CWD).filter(notKit) : null, generated: generatedNow() });
            console.log(renderHandoff(path.relative(CWD, file), problems));
            if (blocking(problems).length) process.exit(1);
        },
        /** cf: counterfactual replay — a finished step re-run from its snapshot with and without one rule. */
        cf() {
            const sub = positional[0] ?? 'report';
            const facet = opt('facet');
            if (sub === 'report') return void console.log(renderCf(cfReport(events(), facet ?? null, { minPairs: Number(opt('min', 5)) })));
            if (!facet) fail('cf: --facet skill:facet');
            const f = allFacets().find((x) => x.ref === facet) ?? fail(`cf: unknown facet ${facet}`);
            if (f.withhold === 'no') fail(`cf: ${facet} is "ablatable: no" — not even a replay goes without it`);
            if (sub === 'candidates') {
                const c = candidates(events(), facet);
                return void console.log(c.length ? `${c.length} finished step(s) had ${facet} and a snapshot:\n${c.map((x) => `  ${x.item}/${x.step} ${x.agent} on ${x.model ?? '?'}`).join('\n')}\nfor each: facet cf setup --item I --step S --facet ${facet} --arm with|without` : `no snapshotted step had ${facet}: snapshots are taken at step start when facet.json → eval.snapshot names the step`);
            }
            const [item, step, arm] = [opt('item'), opt('step'), opt('arm')];
            if (!item || !step || !['with', 'without'].includes(arm)) fail(`cf ${sub}: --item I --step S --facet F --arm with|without`);
            const start = events().find((e) => e.kind === 'step.start' && e.item === item && e.step === step);
            const model = opt('model', start?.model ?? 'same');
            if (sub === 'setup') {
                const r = replaySetup(CWD, { item, step, model: `${model}-${arm}-${facet.replace(/[^a-z0-9]+/gi, '-')}`, workDir: work, workName: path.relative(CWD, work) });
                if (!r.ok) fail(`cf setup: ${r.reason}`);
                const s = itemState(events(), item)?.steps.find((x) => x.id === step);
                const lo = loadoutPicks(loadouts(), s.agent, s.phase);
                const full = renderLoadout(compose(resolvePicks(skills(), lo.picks).facets.concat(lo.picks.includes(facet) ? [] : [f]), { budget: lo.budget }), { role: s.agent, phase: s.phase });
                const rules = writeRules(path.join(r.dir, path.relative(CWD, work)), item, step, armRules(full, facet, arm));
                return void console.log(`replay ready: ${path.relative(CWD, r.dir)}\nrules (${arm} ${facet}): ${path.relative(CWD, rules)}\nRun ${s.agent} there on ${model} with the instruction of the original step and this rules file. Then:\n  facet cf judge --item ${item} --step ${step} --facet ${facet} --arm ${arm} --dir ${path.relative(CWD, r.dir)}`);
            }
            if (sub === 'judge') {
                const checks = project.eval?.checks ?? Object.fromEntries(Object.entries(govern.checks ?? {}).map(([k, v]) => [k, typeof v === 'object' ? v.run : v]));
                if (!Object.keys(checks).length) fail('cf judge: no checks configured (eval.checks or govern.checks)');
                const r = judge(path.resolve(CWD, opt('dir') ?? fail('cf judge: --dir <replay worktree>')), checks, { env: commandEnv() });
                say({ kind: 'cf', item, step, facet, arm, model, agent: start?.agent, passed: r.passed, total: r.total, results: r.results });
                return void console.log(`${item}/${step} ${arm} ${facet}: ${r.passed}/${r.total} checks passed${cfReport(events(), facet)[0] ? `\n${renderCf(cfReport(events(), facet))}` : ''}`);
            }
            fail('cf: candidates | setup | judge | report');
        },
        /** key new|trust|list: who may vouch for records in this project. */
        key() {
            const sub = positional[0] ?? 'list';
            if (sub === 'new') {
                const k = newKey();
                const file = saveKey(k);
                return void console.log(`key ${k.id} written to ${file} (keep it private; it never belongs in a repository)\npublic key: ${k.pub}\nto let this project trust it: facet key trust ${k.pub} --name "<who>" --role writer|witness|releaser`);
            }
            const commitNote = `not in force until you commit ${path.relative(CWD, trustFile(CWD))}: trust is read from ${project.govern?.trustRef ?? 'HEAD'}`;
            if (sub === 'retire' || sub === 'revoke') {
                // plan 3.1: the key stays; what it signed before still counts — retired by the stated time, revoked only by the commit time
                const id = positional[1] ?? fail(`key ${sub}: facet key ${sub} <key id> ${sub === 'revoke' ? '--reason "…"' : '[--reason "…"]'}`);
                if (sub === 'revoke' && !opt('reason')) fail('key revoke: --reason — a revocation says why (lost, leaked, left the team)');
                try {
                    const k = setStanding(CWD, id, { status: sub === 'retire' ? 'retired' : 'revoked', reason: opt('reason') });
                    return void console.log(sub === 'retire' ? `${k.id} (${k.name}) retired at ${k.retiredAt}: what it signed before still counts, nothing after — ${commitNote}` : `${k.id} (${k.name}) revoked at ${k.revokedAt}: it vouches only for events a commit held before now; packs and witness records signed by it no longer count — ${commitNote}`);
                } catch (error) {
                    fail(`key ${sub}: ${error.message}`);
                }
            }
            if (sub === 'rotate') {
                // a new key for this machine, trusted in the old one's role; the old one retired, pointing at the new
                const old = myKey();
                const was = old ? trustNow().keys.find((k) => k.id === old.id) : null;
                const k = newKey();
                const file = saveKey(k);
                const e = addTrust(CWD, { pub: k.pub, name: opt('name') ?? was?.name ?? fail('key rotate: --name — a key is trusted as somebody'), role: opt('role', was?.role ?? 'writer'), expires: opt('expires') });
                if (was) setStanding(CWD, was.id, { status: 'retired', replacedBy: e.id, reason: 'rotated' });
                // the old private key leaves the keys folder for retired/ (kept, never used again): this machine now signs with the new one
                const oldFile = old ? path.join(keysDir(), `${old.id}.pem`) : null;
                if (oldFile && fs.existsSync(oldFile) && !process.env.FACET_KEY) {
                    fs.mkdirSync(path.join(keysDir(), 'retired'), { recursive: true, mode: 0o700 });
                    fs.renameSync(oldFile, path.join(keysDir(), 'retired', `${old.id}.pem`));
                }
                return void console.log(`new key ${e.id} written to ${file}, trusted as ${e.name} (${e.role})${was ? `; ${was.id} retired, replaced by it` : ''}${oldFile ? '; the old private key moved to retired/' : ''} — ${commitNote}.${process.env.FACET_KEY ? ' FACET_KEY still points at the old key: point it at the new file.' : ''}`);
            }
            if (sub === 'trust') {
                const pub = positional[1] ?? myKey()?.pub ?? fail('key trust: facet key trust <public key> --name NAME --role writer|witness|releaser [--expires YYYY-MM-DD]');
                if (!['writer', 'witness', 'releaser'].includes(opt('role', 'writer'))) fail('key trust: --role writer|witness|releaser');
                if (opt('expires') && !Number.isFinite(Date.parse(opt('expires')))) fail('key trust: --expires YYYY-MM-DD');
                const e = addTrust(CWD, { pub, name: opt('name') ?? fail('key trust: --name — a key is trusted as somebody'), role: opt('role', 'writer'), expires: opt('expires') ? new Date(Date.parse(opt('expires'))).toISOString() : undefined });
                return void console.log(`trusted: ${e.id} as ${e.name} (${e.role}) in ${path.relative(CWD, trustFile(CWD))} — not trusted until you commit it: trust is read from ${project.govern?.trustRef ?? 'HEAD'}, and a change of this file is a change of who may vouch`);
            }
            const t = trustNow();
            const mine = myKey();
            const standingOf = (k) => (k.status === 'revoked' ? `revoked ${k.revokedAt.slice(0, 10)}${k.reason ? ` (${k.reason})` : ''}` : k.status === 'retired' ? `retired ${k.retiredAt.slice(0, 10)}${k.replacedBy ? ` → ${k.replacedBy}` : ''}` : k.expires ? `expires ${k.expires.slice(0, 10)}` : 'active');
            console.log([`this machine signs with: ${mine ? mine.id : 'no key (facet key new)'}`, ...t.keys.map((k) => `  ${k.id}  ${k.name.padEnd(20)} ${k.role.padEnd(9)} added ${k.added.slice(0, 10)}  ${standingOf(k)}${mine?.id === k.id ? '  ← this machine' : ''}`), ...t.forged.map((id) => `  ${id}  DROPPED: its id does not match its public key`)].join('\n'));
        },
        trust() {
            const t = trust(events(), { policy: policy(), checks: checkNames(), project: projectFacts() });
            console.log(flag('json') ? JSON.stringify(t, null, 2) : renderTrust(t));
        },
        canary() {
            const mode = positional[0];
            const keep = path.join(work, 'canary.json');
            if (mode === 'run') {
                const files = list(opt('files'));
                if (!files.length || !opt('test')) fail('canary run: facet canary run --files a,b --test "CMD" [--max 5] [--guard tests] [--record]');
                const r = probe({ cwd: CWD, inPlace: flag('in-place'), files, test: opt('test'), max: Number(opt('max', 5)), timeoutSec: Number(opt('timeout', 120)), maxMinutes: Number(opt('max-minutes', 10)), env: commandEnv() });
                if (r.baseline !== 'green') fail(`canary: ${r.message}`, 2);
                // as facet mutate: a record belongs to an open item; outside one it is kept only when asked for
                const open = openItems(events(), me);
                const given = opt('item', process.env.FACET_ITEM);
                const keeps = flag('record') || (given ? openItems(events()).includes(given) : open.length === 1);
                if (keeps) {
                    for (let i = 0; i < r.killed; i++) say({ kind: 'canary', guard: opt('guard', 'tests'), caught: true });
                    for (const m of r.survived) say({ kind: 'canary', guard: opt('guard', 'tests'), caught: false, where: `${m.file}:${m.line}` });
                }
                console.log(`planted ${r.planned} defect(s): ${opt('guard', 'tests')} caught ${r.killed}, missed ${r.survived.length}`);
                for (const m of r.survived) console.log(`  MISSED ${m.file}:${m.line} [${m.op}]  ${m.before}  →  ${m.after}`);
                if (!keeps) console.log('nothing recorded: no open item (--record keeps the result, for facet trust)');
                if (r.survived.length) process.exitCode = 1; // as facet mutate
            } else if (mode === 'plant') {
                if (fs.existsSync(keep) && fs.readFileSync(keep, 'utf-8').trim()) fail('canary plant: a canary is already planted — reveal it first');
                const { picked } = planMutants(CWD, list(opt('files')), { max: 40 });
                if (!picked.length) fail('canary plant: nothing to mutate in --files');
                const m = picked[Number(opt('pick', Date.now() % picked.length)) % picked.length];
                const abs = path.join(CWD, m.file);
                const original = fs.readFileSync(abs, 'utf-8');
                const lines = original.split('\n');
                lines[m.line - 1] = m.raw;
                fs.mkdirSync(work, { recursive: true });
                fs.writeFileSync(keep, JSON.stringify({ file: m.file, line: m.line, op: m.op, original }));
                fs.writeFileSync(abs, lines.join('\n'));
                console.log('a defect is planted in the working tree. Run the guard as usual (do not tell it), then: facet canary reveal --guard <agent> --caught yes|no');
            } else if (mode === 'reveal') {
                if (!fs.existsSync(keep) || !fs.readFileSync(keep, 'utf-8').trim()) fail('canary reveal: nothing is planted');
                const c = JSON.parse(fs.readFileSync(keep, 'utf-8'));
                fs.writeFileSync(path.join(CWD, c.file), c.original);
                fs.writeFileSync(keep, '');
                if (!opt('guard') || !['yes', 'no'].includes(opt('caught'))) fail(`canary reveal: restored ${c.file}; nothing recorded — pass --guard <agent> --caught yes|no`);
                say({ kind: 'canary', guard: opt('guard'), caught: opt('caught') === 'yes', where: `${c.file}:${c.line}`, op: c.op });
                console.log(`restored ${c.file}:${c.line} (${c.op}); recorded: ${opt('guard')} ${opt('caught') === 'yes' ? 'caught' : 'missed'} it`);
            } else fail('canary: run --files a,b --test "CMD" | plant --files a,b | reveal --guard <agent> --caught yes|no');
        },
        skill() {
            const mode = positional[0] ?? 'report';
            const facets = allFacets();
            if (mode === 'report') {
                const rows = diagnose(exposures(events(), { ledgerOf, facets }), facets).filter((r) => !opt('facet') || r.facet === opt('facet'));
                console.log(flag('json') ? JSON.stringify(rows, null, 2) : renderDiagnosis(rows));
                const blind = facets.filter((f) => !f.footprint.length).length;
                if (!flag('json')) console.log(`\n${blind} of ${facets.length} facets have no footprint: whether they are followed cannot be seen.${(project.skillint?.ablate?.rate ?? 0) > 0 ? '' : ' Withholding is off: effects are correlations until "skillint": { "ablate": { "rate": 0.1 } } is set.'}`);
            } else if (mode === 'coverage') console.log(renderCoverage(coverage(events(), facets, { loaded: loadedRefs() })));
            else if (mode === 'modes') console.log(MODES.join('\n'));
            else fail('skill: report [--facet skill:facet] [--json] | coverage | modes');
        },
        // ---- code atlas and board ------------------------------------------------------------
        atlas() {
            const dirs = list(opt('dirs')).length ? list(opt('dirs')) : (project.dirs ?? ['src', 'server', 'lib', 'tests', 'test', 'e2e']);
            const a = buildAtlas(CWD, dirs, { withHistory: !flag('no-history') });
            const mode = positional[0] ?? 'stats';
            if (mode === 'card') {
                const files = positional.slice(1).flatMap((f) => f.split(','));
                if (!files.length) fail('atlas card: facet atlas card <file>… [--budget 220]');
                const extra = {};
                for (const m of loadMemory(memoryFile)) for (const f of files) if (!m.retired && condition(m, CWD) === 'live' && m.anchor?.startsWith(`${f}:`)) (extra[f] ??= []).push(`known (${m.id}): ${m.text}`);
                console.log(card(a, files, { budgetWords: Number(opt('budget', 220)), extra }).text);
            } else if (mode === 'find') {
                const hits = findSymbol(a, positional[1] ?? '');
                console.log(hits.length ? hits.map((x) => `${x.file}:${x.line} ${x.kind} — used by ${x.users.length}: ${x.users.slice(0, 6).join(', ')}${x.users.length > 6 ? ', …' : ''}`).join('\n') : `no export named "${positional[1]}"`);
            } else if (mode === 'path') {
                const p = pathBetween(a, positional[1], positional[2]);
                console.log(p ? p.join(' → ') : 'no chain of imports connects them');
            } else if (mode === 'hotspots') console.log(hotspots(a, Number(opt('top', 10))).map((x) => `${String(x.churn).padStart(3)} commits · used by ${String(x.fanIn).padStart(2)} · tests ${x.tests || 'none'}  ${x.file}`).join('\n') || 'no history yet');
            else if (mode === 'coupling') console.log(hiddenCoupling(a).slice(0, Number(opt('top', 10))).map((c) => `${Math.round(c.strength * 100)}% (${c.together}×)  ${c.a}  ↔  ${c.b}`).join('\n') || 'no hidden coupling found');
            else if (mode === 'stats') console.log(Object.entries(atlasStats(a)).map(([key, v]) => `${key} ${v}`).join(' · '));
            else fail('atlas: card <file>… | find <name> | path <a> <b> | hotspots | coupling | stats');
        },
        board() {
            const ev = events();
            const out = path.resolve(CWD, opt('out', project.board ?? 'facet-board.html'));
            const items = routing();
            const s = project.schedule ?? {};
            const sigs = signals(ev, { tokensOf: tokensOf() });
            let atlasPart = null;
            if (!flag('no-atlas')) {
                const a = buildAtlas(CWD, project.dirs ?? ['src', 'server', 'lib', 'tests', 'test', 'e2e']);
                atlasPart = { stats: atlasStats(a), hotspots: hotspots(a, 12), hidden: hiddenCoupling(a).slice(0, 12) };
            }
            const data = boardData(ev, {
                title: opt('title', project.title ?? path.basename(CWD)),
                policy: policy(),
                checks: checkNames(),
                project: projectFacts(),
                cost: costReport(usage(), ev, { prices: project.prices ?? {} }),
                matrix: matrix(observations(ev, { tokensOf: tokensOf() })),
                beliefs: beliefs(sigs),
                plan: Object.keys(items).length ? plan(items, ev, { capacity: s.capacity ?? 120, perWeek: s.perWeek ?? 3, start: planStart(s.start), milestones: s.milestones ?? {}, prior: s.prior, seed: s.seed ?? 7 }) : null,
                atlas: atlasPart,
                // I5: what each step opened — the reads of the item's ledger in the step's time, and the files its handoff lists
                openedBy: (item) => openedByStep(ev, item, { reads: readLedger(path.join(work, item, 'ledger.jsonl')).filter((r) => r.kind === 'read').map((r) => ({ ...r, file: path.isAbsolute(r.file) ? path.relative(CWD, r.file) : r.file })), listed: (step) => (TEMPLATE_OF[step] && fs.existsSync(path.join(work, item, `${TEMPLATE_OF[step]}.md`)) ? listedFiles(fs.readFileSync(path.join(work, item, `${TEMPLATE_OF[step]}.md`), 'utf-8')) : []) }),
                skills: { rows: diagnose(exposures(ev, { ledgerOf, facets: allFacets() }), allFacets()).filter((r) => r.exposed || r.withheld).map(({ facet, verdict, action, exposed, withheld, adherence, withRule, without, effect }) => ({ facet, verdict, action, exposed, withheld, adherence, withRule, without, effect })), coverage: coverage(ev, allFacets(), { loaded: loadedRefs() }), total: allFacets().length, blind: allFacets().filter((f) => !f.footprint.length).length },
            });
            fs.mkdirSync(path.dirname(out), { recursive: true });
            fs.writeFileSync(out, renderBoard(data));
            console.log(`board written to ${path.relative(CWD, out)} (${data.items.length} items, ${ev.length} events) — open it in a browser`);
        },
    };
}
