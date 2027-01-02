# Governance: proof-carrying work

Most governance for agents asks "is this action allowed?" at run time. facetkit asks a different question at the end of a piece of work: **"what does the record support?"** — and refuses to close the work when the answer is below what the project requires.

## Evidence

Evidence is an event `{ kind: "evidence", item, name, ok, value }`. It is written by the tool that measured it:

| Evidence | Written by | Means |
|---|---|---|
| `scan` | `facet scan`, and always by `facet flow close` | no secret, forbidden path, dangerous command or injected instruction in what the item changed and did |
| `trace` | `facet trace --spec … --tests …` | every specification clause is claimed by a test; no test claims a clause that does not exist |
| `mutate` | `facet mutate …` | the share of deliberate breakages of the changed code that the tests noticed; the broken code runs in a copy of the project (`--in-place`: in the project itself) |
| `neighbours` | `facet run --evidence neighbours -- <tests>` | the tests of neighbouring code ran green after the change |
| `ui` | `facet ui URL --budget …` | the page is within its budgets |
| any name | `facet check <name>` | a command you configured under `govern.checks`, or a check from an extension |

Evidence recorded **before the last producing step ended** is stale and does not count (except evidence that is about the time before the change, such as a red test). An agent cannot make evidence true by writing a sentence; it has to run the tool.

## Criteria (0.8)

"Done" is a list of numbered criteria in the brief — in the core, a `criteria` block in the order handoff (`templates/order.md`); in the domains, in `brief.md`. Each criterion has four fields:

- `id` — a number that does not change until the item closes (`A3`);
- `text` — what is true when it is met;
- `check` — a registered tool with a threshold (`unit`, `scene_checks terrain.holes = 0`), or `[user]` when only the requester can judge;
- `by` — the step that must make it true. An optional `chain` names where the value comes from, source first.

The gate refuses a criterion with neither a check nor `[user]`, and more than three `[user]` criteria. A criterion whose tool measures something else than what the requester saw says so — `"proxy": "the tip box and the highlight box do not overlap in the DOM"` — and a list with a proxy needs a criterion the requester judges for the complaint itself; `flow close` lists what was checked by proxy. It is applied by `facet criteria check`, and by `flow end` of any step whose handoff carries the block. `facet criteria approve --by <person>` records the list with its hash. Changing the list afterwards needs a new approval: `facet criteria check` exits 1 while the brief differs from the approved list. Registered tools are the configured `govern.checks`, the tools that record their own evidence (`scan`, `trace`, `accept`, `mutate`, `neighbours`), and `criteriaTools` in the project settings.

## The echo of understanding (0.8)

Before its first working action, the agent of a step that owns criteria (criteria whose `by` is that step) writes `.work/<ITEM>/echo.json`:

```json
{ "step": "build", "criteria": [{ "id": "A1", "value": "...", "action": "...", "check": "..." }], "fixed": ["..."], "unknown": ["..."] }
```

`facet echo check <step>` compares it with the approved criteria and the brief's `## Fixed` section. A tool does the comparison, not a model:

| | What it measures | Effect |
|---|---|---|
| U1 | every criterion of the step is there | below 100 % refuses |
| U2 | the numbers with their units, quoted words and identifiers of each criterion appear in its `value` as written (`25 cm` and `25cm` are the same; `20 cm` is not) | below 100 % refuses |
| U3 | every Fixed line is named as unchangeable | below 100 % refuses |
| U4 | criteria the brief does not have | scope-creep: a question to a person, not a refusal |

`flow end <step> --status DONE` refuses a step that owns criteria and has no passing echo since it started. Two failed echoes in a row send the brief back to the step that wrote it: an `origin` event with cause `brief-unreadable`, charged to nobody who worked. The board adds:

- U6 — questions once the work began, per item;
- U7 — returns for an assumption nobody asked about;
- U8 — returns that were the brief's (above 30 %: change the conductor's skill, not the agents').

## Gates against work declared done without being done (0.8)

When a step ends DONE, four gates are checked. Each refuses; `--force --reason` overrides, and the override is recorded.

| Gate | What it refuses |
|---|---|
| H1 | an OK a criterion of the step rests on that has no receipt, or was measured by another command than the one configured now. Checked again at `flow verdict PASS` for every criterion. Evidence facet records itself (`scan`, `trace`, …) needs none |
| H2 | a `build` or `ops` step that changed the checks it is judged by: tests, check scripts, `facet.json`, the policy, `domain.json` — `govern.checkFiles` names others — and, in `package.json`, the `facetkit` settings and the scripts the checks run (a dependency or another script there is ordinary work). Only a person lifts it: `facet approve check-files:<step> --by <name> --note "…"`. Files are compared by content since the step's first start in the item (with `eval.snapshot`), so an untracked file nobody touched is not a change and a restart does not hide one. The approval records the content of each changed check file: it survives restarts of the step and stops covering as soon as a file changes again. Under `govern.territory: "enforce"` the same approval also lets the step's agent change those files, as they are now — one decision for one change of the checks, not an H2 round and then a territory round; a forbidden path stays refused |
| H4 | a placeholder in the lines the step added: `TODO`, `FIXME`, not implemented, an empty body — `govern.placeholders` names others |
| H9 | a handoff that does not name each criterion of the step: `<id>: done`, `<id>: blocked — why`, `<id>: partial — what is left` |

The step's own changes are what changed while it was the step running. Every step start and end, every attempt and every kind of step (design, an assist, a step started out of turn), and every owner action (`flow did`) records a mark in the journal: the commit HEAD points at and the content hash of every uncommitted file. What changed between two marks is charged to the step that ran then — the one started last, so an assist is charged with its own work and not with the step it helps. When no step ran, an owner action recorded with `flow did --by <name>` is the person's; any other change goes to the step that starts next if it ran before (a restart after BLOCKED, NEEDS-USER or a rework keeps what happened meanwhile — an agent between steps is not a person), and to nobody before a step's first start. Content counts, not whether a file is committed, so committing another step's files early charges nobody, and a change the step undid is not its own. These own changes are what the handoff's "Files changed", territory, H2 and H4 hold the step to.

For a step whose runs started before marks (a journal from an older kit), the older rule holds: since its snapshot when one was taken (`eval.snapshot`), else the working changes not as they were at its first start, apart from the files another handoff of the item lists.

In the domains, arch-flow and viz-flow apply the same gates when a working step ends DONE:

- **H1** is the engines' own rule: an OK only from a results file with the shipped tool's receipt.
- **H2:** the files `checkFiles` in `domain.json` names are hashed at the step's start and compared at its end. They are thresholds, rules and stage lists: `project.json`, `rules*.json`, `tools/sheets.*.json`, … A change needs `approve-checks <step> --by <person>`, and no agent of the route may approve it.
- **H4:** the rules in `placeholders` look into the item's JSON files. In arch: a zone without a name, an element on the default layer, an element without an id (`snapshot.json`; the readback step must write it, and a file that cannot be read is refused). In viz: a default material in use, objects without a material (`scene.json`).
- **H9:** the statuses are read from the `.md` files of `work/<ITEM>/` written during the step.
- **A1** (plan 2.11): each measured criterion of the step needs an OK of its tool in a results file with the receipt, written during the step. The statuses of H9 are kept in the `end` event for A2.

## Principles A1, A2, A5 (0.8)

- **A1, an open check.** A step that owns a measured criterion does not end DONE without that criterion's result measured in the step: recorded after the step started, by the step's run when one is named (`flow start --run`, `FACET_RUN`), and passing. Evidence records its `run`.
- **A2, an asymmetric charge.** When a step ends, the statuses its handoff gives its criteria (H9) are kept in the `step.end` event. In the trust graph, a criterion the step reported `blocked` or `partial` with a reason charges nothing: saying what is not done is the behaviour wanted. One it reported `done` that a check then refuted is a false "done" and charges twice a plain return.
- **A5, no rating in an agent's context.** `facet audit` reads the definitions of agents (`agents/`, `.claude/agents/`, the domains'), the loadouts and the handoff templates. It reports any trust score, share of trust or rating there as an error: an agent that reads its own number writes for the number. Text in backticks (commands, names) is left out.

## Principle A3: the inspector measures first (0.9)

The inspector re-runs the checks before it opens the producers' handoffs, and says so: `facet flow measured --item ID` inside its proof step, refused while nothing was measured in that run (no evidence, no command). Its verdict is then checked against it: without `measured` in the judging run, `govern.measureFirst` decides — `"warn"` (default) records the verdict with `unmeasured: true`, `"on"` refuses it (a person may still `--force --by NAME --reason …`), `"off"` says nothing. A verdict the tool reaches itself (`flow judge`) needs none. At high risk (`risk: "high"` in the routing file) the judging step runs on a model none of the item's producers used: the same model repeats the same blind spots.

## The source of a finding (0.8)

Every return, remark and defect is traced to the step it came from, per criterion. The trace runs on its own on `facet flow verdict REWORK --fix … --criterion A3`; for a remark or a defect after acceptance, run `facet origin --criterion A3 --from human|defect`. The rules, in order:

1. **Not in the approved list** → the source is the brief. `--cause brief|new-wish` — a person decides which. Nobody who worked is charged.
2. **The criterion has a `chain`** → pairs of links are compared, source first. The pairs and how to compare them come from `"chains"` in the project settings, or in a domain's `domain.json`: `{ "links": { "spec": { "step": "read" } }, "compare": { "spec>model": "<command: exit 0 the same, 1 differs>", "drawing>spec": "human" } }`. The first pair that differs names the step that produced the later link (`chain`).
3. **The chain holds** → the criterion's check is run on the state after each step, from its `by` step up to the step that found the problem. The states are git snapshots, taken when a step starts: list the steps in `"eval": { "snapshot": [...] }`.
   - Never met → the `by` step did not do the work (`not-done`).
   - Met, then broken → bisection finds the step that broke it (`regression`).
   - Both are `measured`.
4. **Otherwise** → the step the reviewer names (`--step`), marked `judged`.

**Who is charged.** An `origin` event records the step, its agent and model, the method, and how many steps late it was found. When an item has origin events, the trust graph charges from them instead of from the verdict's fixes:

- the source step: weight 1;
- each judging step between the source and where it was found: 0.5;
- a judge that passed a defect found after acceptance: a false green;
- `--tool-defect <tool>`: the tool, not the agent.

For a domain item, the criteria come over with `facet domain import` from the domain's approved brief (a `criteria` block in Acceptance, `brief approve`). The chain is the domain's: `chains` in its `domain.json`. In arch, `spec>model` is compared by `spec_compare.py`, and a drawing read by eye is `human`; in viz, no tool compares the links yet. The states for the bisection are the item's JSON files (the description, readbacks, results, scene digests, transactions), which the engine copies to `work/<ITEM>/snap/<step>/` when a step starts. The check is run on them as `measure` in `domain.json` says. In arch the tool runs again when the state holds its inputs (`spec_compare.py` on `spec.json` and `snapshot.json`); otherwise, and in viz, where the Blender checks cannot run without Blender, the state's own results files are read. Only a file with a tool's receipt counts. A state that cannot answer makes the finding `judged`. In a domain brief, `[look: …]` counts as judged by a person, like `[user]`.

The board shows K1–K5 for the quality loop: criteria with a tool's result, accepted without a return, defects after acceptance, the delay to detection, and the share of sources that were measured.

## Facts

Facts are derived from the journal alone: the last verdict; whether the agent that judged also produced (`independent`); how many steps were forced out of order; how many waivers; whether the journal is intact; whether approvals are missing; whether configured checks failed.

## Policy

A policy is a list of rules. A rule names a fact or one-of several pieces of evidence, the condition, and the assurance level it belongs to:

```json
{ "id": "falsified", "level": 3, "evidence": ["mutate"], "min": 0.8, "why": "…" }
{ "id": "independent", "level": 1, "fact": "independent", "equals": true, "why": "…" }
{ "id": "specified", "level": 2, "evidence": ["trace", "accept"], "ok": true, "when": { "route": "spec-falsifier" } }
```

The default policy is in `lib/govern.mjs`; `examples/policy.json` shows a stricter one. Point `"govern": { "policy": "policy.json", "required": 2 }` at your own.

A rule can ask for a minimum **isolation** of the evidence at a level: `{ "id": "isolated", "level": 4, "fact": "isolation", "atLeast": "ci" }`.

- The order is `none` < `declared` < `container` < `ci`; a `declared:<name>` sandbox counts as `declared`.
- The fact is the weakest isolation among the item's current evidence.
- Evidence that does not say how it was isolated (recorded before 0.8, or imported from a domain journal) makes the fact unknown, and unknown does not pass.
- The default policy asks for no isolation.
- A proof pack names the isolation it was made in and marks a declared one.

## Assurance levels

| Level | Name | The record shows |
|---|---|---|
| L0 | claimed | agents reported the work done |
| L1 | reproduced | an agent that did not produce the work re-ran the checks and passed it; no step was skipped; the history is intact; the scan is clean; needed approvals exist |
| L2 | specified | every requirement is claimed by a test or scenario; the project's own checks pass on the final state |
| L3 | falsified | at least 80 % of planted breakages of the changed code were noticed; neighbouring tests ran |
| L4 | calibrated | nothing was waived, and the guards themselves have been shown to catch planted defects |

A level is the highest one whose rules — and those of every level below — all hold. **A level states which evidence exists. It is not a statement that the evidence is sufficient for your risk**, and it says nothing about defects no check was looking for.

## The environment of commands

Checks, decision measures, bug reproductions, `facet run`, `facet eval judge` and the test command of `facet mutate` run with part of the environment only: the variables in `BASE_ENV` — `PATH`, `HOME`, `USERPROFILE`, `TEMP`, `TMP`, `LANG`, `SYSTEMROOT`, `COMSPEC`, `PATHEXT`, `TERM` — and the ones the project names (toolchain homes such as `JAVA_HOME` or `VIRTUAL_ENV`, proxies, `TMPDIR` on macOS):

```json
"govern": { "env": ["HTTPS_PROXY", "NODE_OPTIONS", "npm_config_*"] }
```

Some toolchains need more on Windows: Go keeps its build cache under `LOCALAPPDATA` (name it, or `GOCACHE`), npm its cache under `APPDATA`. A name ending in `*` is a prefix. On Windows names compare without case. There is no way to pass everything: `govern.env` must be a list. `FACET_KEY`, `FACET_KEYS` and `FACET_WITNESS_KEY` are never passed.

## Isolation

Every piece of evidence records how far the process that measured it was kept from the developer's machine (`isolation`):

| Value | When |
|---|---|
| `ci` | the environment says it is a CI run (`CI` is set) |
| `container` | the process runs in a container: `/.dockerenv`, `/run/.containerenv`, or a container runtime named in `/proc/1/cgroup` |
| `declared:<name>` | neither is visible, and the project says it runs in `<name>`: `"govern": { "isolation": "claude-code" }`. Use this for a sandbox that does not show itself. It is marked as declared, not observed |
| `none` | nothing of the above |

"Observed" means what the environment says about itself: a `CI` variable can be set by hand. Where that matters, ask for a witness in CI (its record is signed) rather than for an isolation value.

## External scanners (0.9)

The kit's own scan reads a change for secrets, forbidden paths, dangerous commands and injected instructions. Dependencies, secrets anywhere in the history and code analysis belong to tools made for them; their SARIF 2.1 reports come in as evidence of a kind:

```bash
gitleaks detect --report-format sarif --report-path reports/gitleaks.sarif
osv-scanner scan --format sarif --output reports/osv.sarif .
facet scan --import reports/gitleaks.sarif --item P12        # scan:secrets — the kind told by the tool's name
facet scan --import reports/osv.sarif --item P12             # scan:dependencies
```

`"govern": { "scan": { "required": ["secrets", "dependencies"] } }` makes each kind a rule at L1: it passes only on a report of that kind for the current sources with no blocking finding (`blockOn`, `["error"]` by default). A kind without a fresh report is not a pass. `--kind` names the kind when the tool's name does not tell it; `scan.tools` maps more tools. The report's hash is kept with the evidence. The scanners are steps of your CI, not dependencies of the kit.

## Exceptions to the scan (0.9)

A blocking finding that is not a problem here — a fake key in a test fixture — is excepted by a person, for a place and until a date, as a record in the journal rather than a path in the configuration:

```bash
facet scan waive secret test/fixtures/key.mjs --reason "a fake key for the parser tests" --by ann --expires 2027-03-01 [--project]
facet scan waivers
```

The place is a file (every line of it) or `path:line`; the scope is the item, or the whole project with `--project`; the end is required and at most `scan.waiverDays` (180) days ahead. The scan counts an excepted finding apart (`excepted` with who and until when), the evidence keeps the list, `flow close` shows it. After its end an exception no longer counts and the finding blocks again; the latest record for a kind and place decides. The allow marker outside an ignored path is not excepted, and an agent's name is refused.

## Waivers and approvals

- `facet waive <rule> --reason "…" --by <person>` records a human decision to close despite a failed rule. The gate opens; the level does not rise; the waiver appears in the attestation and in `facet trust`.
- `facet approve <what> --by <person>` records the approval a scan asked for (for example a new dependency). A file the scan could not read (`not-scanned:<file>`) is taken off only with a reason: `--note "…"`; until then the item does not close, whatever level is required.

**Signed events.** `govern.signEvents` is `"off"` (the default), `"on"` — every event this machine writes is signed when it has a key — or `"required"`: every schema-2 event must be signed by a key the project trusts, an unsigned one makes the journal `tampered`, and a machine without a key writes nothing. `facet journal` prints the number of such events on a line of its own.

Test fixtures that contain look-alike secrets are excluded with `"govern": { "scanIgnore": ["test/fixtures/**"] }`. The marker `facet:allow-secret` counts only in a path listed there, which is not searched anyway; anywhere else it is a blocking `allow-outside-ignore` finding with its line number, and the line is searched like any other. Forbidden paths are checked regardless.

Agents are instructed never to issue either on their own (`assured-work:waiver-is-a-record`).

## Who stands behind a proof

`facet proof create` writes a proof pack: the level, every rule with what was found, the evidence with the source state and the environment it was measured in, the guard benchmark of the tool, a SHA-256 digest — and an Ed25519 signature when this machine has a key.

```bash
facet key new                                   # once per person or CI runner; the private key stays in ~/.facet/keys
facet key trust <public key> --name ann --role witness   # a reviewed change of .facet/trust.json — counts once committed
facet proof create --item P07
facet proof witness --item P07                  # somebody else runs the checks again on the same sources
facet proof verify --item P07
```

**Trust comes from a commit.** The keys a project trusts are read from `.facet/trust.json` as committed at `HEAD`, or at the ref `govern.trustRef` names (for example `origin/main`, the reviewed branch). A key added to the working copy and not committed is not trusted; a key removed and not committed still is. Every run that reads trust says so on stderr when the working copy differs. Outside git the file is read as it is and marked *uncommitted*.

**A key has a life (0.9).** A key is never removed from the file — what it signed before is still judged by it:

```bash
facet key rotate                                  # a new key for this machine in the old one's role; the old one retired, its file moved to retired/
facet key retire <key id> [--reason "…"]          # it still vouches for what it signed before, nothing after
facet key revoke <key id> --reason "laptop lost"  # it vouches only for journal events a commit held before the revocation
facet key trust <public key> --name ci --role witness --expires 2027-06-30
```

Retired or expired, a key's signature counts for records made before then, by the time they state: the key was not stolen. Revoked, a stated time proves nothing — the key may be in other hands — so a journal event counts only if a commit held it before the revocation (`git blame` over the journal), and a pack or a witness record signed by it no longer counts. A signature that no longer vouches is *lapsed*: not trusted, not tampering; `facet journal` counts them. Like any change of trust, a retirement or revocation is in force once `.facet/trust.json` is committed.

| Status | Means |
|---|---|
| VALID | the pack is whole, signed by a trusted key (or signatures are not required), the sources are the ones proven, the journal still gives the same verdict, and no witness that counts (signed by a trusted witness that did not sign the pack) disagreed |
| STALE / DECAYED | the sources moved on — entirely, or only where some checks reach (`rerun` names them) |
| TAMPERED | the pack does not match its digest, or a signature does not match the pack — it was edited after signing, or the signature was copied |
| UNSIGNED | `govern.requireSignature` is set and no trusted key signed the pack |
| MISMATCH | the journal no longer supports the pack, or a witness got another answer on the same sources |
| UNKNOWN | the journal could not be verified |

## Domain journals (0.8)

The domain plugins (arch-flow, viz-flow) keep their own journal, `journal.jsonl` in the project's `_arch` or `_viz` folder. `facet domain import <journal.jsonl> --domain arch|viz` reads it into the core journal:

- the chain of the domain journal is checked first; an edited, removed, reordered or torn line stops the import with its line number, and nothing is written;
- `--anchor n:hash` — the `ANCHOR` line the domain prints at every close, kept outside the project — must still match, or the history was rewritten after it;
- each line becomes one core event with `src: { journal, n, hash }`, pointing back to it: `open`, `start`, `end`, `evidence` (with the tool's receipt), `waive`, `verdict`, `close`, `sign`, `accept` and `answer` become their core kinds; every other line is kept as `domain.<type>` with its fields under `data`;
- an imported item has the steps of its domain route — from `routes.json` beside the journal, or `--routes <file>`, else the steps the item started — and the step of the inspector (`arch-inspector`, `viz-inspector`) is the one that judges;
- a line already imported (by its hash) is not imported again, so the command can run after every session.

A domain item is then proven on the files its domain declares, not on the git tree: `facet proof create --item D1-02 --domain arch` reads `artifacts` from `domain.json` — beside the domain journal if the project has one there, else the one the kit ships (`work/<ITEM>/**` for both domains) — as globs under the folder of the journal the item came from (`--domain-root DIR` names another), with `<ITEM>` for the item's id in the domain. The files are hashed from disk whether git tracks them or not, the declaration itself is part of the state, and a pattern that matches no file is listed as a blind spot. `facet proof verify` checks the pack against the declaration it carries: an edit to a declared file makes it stale, an edit anywhere else does not.

## Attestation

`facet attest --item <id>` prints a JSON record: the level, each rule with what was found, evidence, waivers, approvals, commits, and a digest. `facet attest --verify <file>` recomputes it from the journal. With `"govern": { "attestations": "attest" }` one is written at every close. It is a digest, not a signature.

## Trust in the team

`facet trust` reports the track record: closed items by level, the share that needed a fix later (from `facet retro hindsight --record`) **with an upper bound**, first-pass share, waivers, forced steps.

It also answers the question a PASS depends on — *do the guards catch anything?* — by experiment:

```bash
facet canary run --files src/price.ts --test "npm test -- price" --record     # tests as the guard; --record keeps the result outside an open item
facet canary plant --files src/price.ts                              # then run an agent guard as usual…
facet canary reveal --guard proof-inspector --caught yes             # …and record whether it noticed
```

A guard that has never been shown a planted defect has an unknown catch rate, and `facet trust` says so.

## Territories (0.9)

Two different things decide who may change a file.

- **Ownership** — `owners` in facet.json, else `owners.json`: every file has exactly one owner, the most specific pattern winning, plus `shared` paths.
- **Territories** — `"territories": "<file>"`, a file of `{ "<agent>": { "paths": [...] }, "forbidden": [...] }`: what each agent may change. A path may be allowed to several agents — the receipts every agent writes, a guide two agents edit. Every agent whose own patterns match a file may change it, whatever the order of the file and however the patterns nest.

`owners` in facet.json takes precedence: with it, the territories file is not used at all, and `facet audit` says so.

**What a step lists in its handoff.** Every file it changed, shared ones included, except a file its agent may not change and another agent may — that one is the other agent's to list. A file in nobody's territory stays with the step that changed it.

**With `"govern": { "territory": "enforce" }`** a working step (design, red, spec, probe, build, ops) does not end DONE while it changed a file outside its agent's territory. The order of precedence:

1. a forbidden path — the file's `forbidden` list and `govern.forbidden` — is refused whatever the territories and approvals say; removing one is allowed, as the scanner allows it. Only a person passes over it: `flow end --force --by <name> --reason "…"`, and the end records what was passed over (`overrode`);
2. the agent's own patterns;
3. a person's approval for the item: `facet approve territory:slice-builder:deploy/run.sh --item P12 --by ann` (a pattern is read as the territories file reads it; the refusal offers the file itself, the narrowest approval that does the job);
4. the item's own folder — its handoffs — is always the agent's.

**Without `enforce`** nothing is refused: a file only another agent may change is a notice at `flow end`, grouped by the agents who may change it, and the forbidden list of the territories file is not applied (the scanner applies `govern.forbidden`, as always).

`facet territories [FILE…] [--agent A,B] [--item ID]` — read-only — shows for each file who may change it, who must list it and what `enforce` would say for each agent, by the same rules as `flow end`; without files, the open item's changes. `facet audit` lists shared paths as information: the same pattern under several agents, and files of the project several agents may change (patterns that overlap only for files not yet written are not found).

`flow end` names every problem of the step in one answer — the handoff, the criteria, the territory and the gates — so the agent fixes them in one round.

## Long checks (0.9)

A check may carry its own limit and say how far it got when the limit cuts it off:

```json
"govern": { "checks": { "accept": { "run": "npm run accept", "timeout": 1800, "progress": { "pass": "^\\s*✓", "fail": "^\\s*✗" } } } }
```

The limit is kept even when a process that left the group (a browser in its own session) holds the output open: after a short grace the run is over, exit 124. A run cut off records `timed out after N s: P passed, F failed so far` — information, never a pass.

A failure the machine caused is told from one the product caused only with evidence. With `"settle": 3` in a check, a run cut off by its limit or run on a machine busier than its CPUs (the load is in every run's ledger entry) is run again alone three times once the load falls under half the CPUs (`quietWait`, 600 s at most). Passing every time records `env.flake` — among the board's anomalies, not a waiver — and the passing runs are the evidence; failing alone once keeps the failure as the product's. A failure on a quiet machine is never retried: that is a flaky test, and it is the product's.

A full run a person made on an idle machine comes in without spending the agents' budget:

```bash
facet state                     # before the run: the state of the sources it is made on
npm run accept > ~/full.log 2>&1; echo $?
facet evidence import accept --log ~/full.log --exit 0 --by ann --state <the hash> --note "idle machine, 28 min"
```

The run is tied to the content it was made on, not to a commit: the commit step comes after the proof, so the tree is usually uncommitted. `facet state` hashes every file facet tracks for evidence (not the journal, the kit's folders or what git ignores) and the project's declaration. The import reads the state again itself and refuses when it is not the one given — a log kept inside the project is part of the state, so keep it outside or under `.work/`. It is refused for an agent's name too. It is recorded with the receipt of the registered command, the hash of the log (kept in the item's folder), the state, and the commit with whether the tree had uncommitted changes (provenance, not a condition), as isolation `declared:<name>` — a person's statement, not an independent witness. Freshness afterwards is as for any evidence: by the content of the files the check covers.

A check marked `"long": true` that a person ran, passing, on exactly this state — the same `facet state`, the same command and the same kit — is not run again by `facet check`, the inspector's included. Its result is recorded once more as **reused**: `reused: { from, by, state }` points at the person's run, and the isolation stays `declared:<name>`. So it raises no level and stands in for no independent run a policy requires. `facet check <name> --rerun` runs it anyway.

## Surface (0.9)

The kit grew a command or a rule each time something went wrong; `facet surface` shows what a project actually uses of it, and what each agent reads on every call.

```
facet surface [--days 90] [--json]
```

- **Commands**: each call is counted as its name (and the subcommand of `flow`, `proof`, `cost`, …) and the day — no arguments, no item, no path. The count lives in the user's data folder — `%LOCALAPPDATA%\facetkit\usage\` on Windows, `~/.local/share/facetkit/usage/` elsewhere (`FACETKIT_DATA` names another) — one file per project, named by a hash of its place (the git common folder, so every worktree counts together; the folder itself without git, as the domains' are). Never in a working tree, a change set or a commit; it survives a new clone; in CI nothing is counted; `"usage": false` turns it off. It is not evidence: unsigned, never read by a gate. Nothing is sent anywhere — `facet surface --json` is a file a person may pass on. Commands never called are listed: candidates for "experimental" in the README, removed only in 2.5 (P3).
- **Agents**: for each role and phase of the loadouts, the words of the definition and of the composed rules, and how many of those words are in rules the record calls ignored or without effect (the diagnosis of `facet skills`). A weak rule is changed by a person after a trial (plan 3.6), not removed here.
## The watch over a running step (0.9)

A step is watched by what it does, not by what its agent says: a journal event of the item, a command started or finished (`facet run` and `facet check` write both to the item's ledger), a file the step changed. A command inside its time limit whose process is alive counts as activity for as long as it runs. Thirty minutes of nothing turns the step red:

```
✗ STALLED build (slice-builder): no command, event or file change for 47 min — "npm run accept" started and never finished, its process is gone
⚠ LONG    build (slice-builder): open 41 min, 4.1× the usual 10 min of this step
```

`facet flow status` shows it; `facet flow watch` checks every open item and exits 3 on a stall — `facet flow watch --every 10` in a terminal beside the work, or on a schedule. A stall is recorded once per run of the step (`step.stall`) and shown among the board's anomalies, so a report counts the stalls nobody noticed. Thresholds are pilot values: `"watch": { "silentMin": 30, "factor": 3, "minSamples": 5 }`; "long" needs that many closed runs of the step for its usual time.

## What only the person can do (0.9)

Some actions are the person's by design — writing a baseline, raising a limit, a commit. Declared in facet.json, they are listed when the item opens and asked when they fall due, all at once, before the step that needs them — not discovered when an agent stops:

```json
"owner": [ { "id": "baseline", "before": "green", "do": "npm run accept -- --write-baseline", "why": "only the owner writes the baseline" } ]
```

`facet flow did baseline --by ann` records it; an agent's name is refused. What is asked comes as commands to paste: `<item>` (or `<ITEM>`, `{item}`) in `do` becomes the item's id, and `--by` is filled with git's `user.name` when there is one.

An action that is a run of a registered check names it — `{ "id": "full-run", "before": "proof", "do": "the full acceptance run", "check": "accept" }` — and is asked as `facet owner run full-run --item <id> --by <name>`. That runs the check in the person's terminal with no agent budget and no time limit: the output is shown and kept in the item's logs, the exit code is recorded as evidence the person declared (as `facet evidence import` would), and the action is done when the run passes. A failing run is recorded and the action stays open. The state of the sources is read from disk before and after the run, every file hashed again: when it differs, nothing is recorded and the changed files are named — the log is not of one state. A change made and undone during the run cannot be seen. A question for the person is taken word for word from the `## Question` section of the agent's handoff; the coordinator's retelling is kept beside it. A helper called to unblock a step that cannot finish either hands its question up: the helped step waits for the person instead of being restarted.

### One long run for several fixes

A full run of half an hour costs a small fix more than the fix. `"fixes": 3` on such an action — `{ "id": "full-run", "before": "proof", "do": "the full acceptance run", "check": "accept", "fixes": 3 }` — shares it: a fix (`flow open --fix`) is not asked for it and closes owing it, and the third fix is asked for it, for all three together. Features are asked every time, as before.

- **What is owed is said, not forgotten:** at every close, in `flow status` with nothing open, and in `facet owner owed`. `facet owner owed --check` exits 1 while anything is owed: put it before whatever publishes.
- **Sooner than the third fix:** `facet owner run full-run --batch --by <name>`, with no item open and everything committed. The run is tied to the state and the commit, and covers the fixes whose commit is in that tree. A fix that was squashed or rebased in is named by a person (`--covers <item>`) and recorded as declared.
- **Any passing run covers:** a feature's full run on a tree that holds the fixes clears them too. A failing one clears nothing; `facet pilot report` counts shared runs passed, failed and still owed (`sharedRuns`).
- **The level stays honest:** a fix closed without the check is L1, and a later shared run does not raise it. With `govern.required` 2 or more nothing is shared — every fix is asked — unless fixes have a level of their own (below).
- **A fix that grows out of its limits** (lines, files, risk, a visual zone) is asked for the run itself, with its inspector.

`"govern": { "required": 2, "requiredFix": 1 }` lets fixes close at L1 while everything else needs L2 (1 to 4, never above `required`; without it, fixes need what everything needs). It holds only for what is still a fix: at the close the change is measured again on all that changed since the item opened. More lines or files than `fix.maxLines` / `fix.maxFiles`, high risk (security-relevant files among it), a `fix.visual` zone, or a risk that could not be measured — and the item needs `required`. Every check except the one left for the shared run must stand on the content that closes: a file changed after the verdict is refused until `facet check --stale` has run. `item.close` records the level it closed under, and `facet qa readiness` says NO-GO while a closed fix owes its run.

Until the run is done, a regression can sit in up to N fixes, and it takes longer to say which one brought it. That is the price of the time saved.

## Planned files (0.9)

A design lists every file the item creates or changes, with the agent that writes it:

```
## Planned files
- src/price/round.mjs — slice-builder
- test/price/round.test.mjs — spec-falsifier
```

With `govern.territory: "enforce"`, `flow end design --status DONE` holds the list against the territories (or `owners`) by the rules the build meets later, and refuses all of it at once: a forbidden path, a path in no agent's territory, a path the named agent may not write, a path that is only an agent's with no step in this item. The refusal prints the territories of the agents on the route. A person may allow a file as planned: `facet approve territory:<agent>:<file>`. When a planned file is only an agent's who has an optional step in the flow (a test of `spec-falsifier`), that step comes onto the route, recorded as `route.adapt` with its reason. Without enforce the list is a note. A project whose own `.facet/templates/design.md` lacks the section gets a note, not a refusal: copy the section from the kit's template.

`facet flow answer <step> --for <agent> --text "…"`: an answer that asks to change another agent's file is that agent's work first, and then the step runs again. An answer that names such a file without `--for` prints a note with the command.

## Files changed: one reading (0.9)

`facet handoff check <step>` holds a handoff to exactly what `facet flow end` will: the same list of the step's own changes, the same words. An agent runs it before it ends, and a project's own script calls it instead of reading handoffs itself: two parsers disagree sooner or later. `facet handoff files <step|file> --json` prints the names a handoff lists, as facet reads them.

Names may be shortened when they stay exact: `src/{a,b}.mjs`, or `a.mjs, b.mjs` on one line. A mask such as `src/*.mjs` lists nothing: it would name files nobody looked at.

Files a tool generates by the hundred are the exception, and the project declares them, not the agent:

```json
"generated": ["public/shots/**"]
```

A step that changed them lists the pattern once, as it is declared. Every such step lists it, and its end records how many files each pattern stood for. A pattern starts with a folder named in full; `**` or `*.png` is not used, and is said so. Only the listing is shortened: territory, H2, H4 and the scan still look at every file.

## Back to build (0.9)

A defect is often found after the build: by a gate, by a check, by the person's full run. `facet flow back [step] --reason "…"` sends the item back to that step (`build` when not named), in turn and with nothing forced:

- Something must show the defect: gates that ended BLOCKED, or a check that failed after the step ended and has not passed since. Without either, only a person sends work back, with `--by NAME`. An agent's name is refused.
- It is recorded as a rework (`verdict: REWORK`, with `returned`: the step, the grounds, the reason) and counts as one: the item did not pass at first. Its cause is `regression` unless `--cause` names another.
- The step runs in REWORK mode. The gates and the proof run again, and so do green and the commit when they were already done. An owner action that is a run of a check is asked again, because it was of the product as it was.
- After `rework.max` returns (2) a person decides, with `--by`.

### A return for the papers only

When the inspector finds the work right and its documents wrong — a stale handoff, a claim without evidence, documentation that drifted — running everything again proves nothing new. Two things keep such a return short:

- **The fix names the step:** `agent:cause:step`, as in `spec-falsifier:stale-handoff:spec`. Only that step runs again. Without a step, every step of that agent does, as before.
- **The gates stand** when every fix has a cause of that kind (`stale-handoff`, `unverified-claim`, `doc-drift`, `handoff-format`) *and* the sources are byte for byte what they were at the verdict. The second is measured, not promised: one changed file, and the gates run. It is recorded as `step.kept`, with the state.

The proof always runs again, and the return counts as one, in the limit of cycles too; `facet pilot report` tells the two kinds apart (`returns`). The state covers sources, not ignored folders: a gate that looks at a build in `dist/` builds it itself.

A `proof.md` left from an earlier round is not taken for the verdict of a new one.

When a helper asks the person a question while it helps a blocked step, `facet flow answer <step> --redo --text "…"` gives the answer to the helper. Without `--redo` the blocked step itself runs again.

A stronger model is called after repeated failure (`escalateAfter`). A run that ended with a question, waiting for another agent, or with nothing refused but the form of its handoff does not count as a failure.

## A fix: the short route (0.9)

A defect with a known complaint does not need a map, a design, a specification review, a mutation agent and an inspector. In December's field report five such fixes cost more than ten features: most of the time went to steps and stops, not to the change.

```bash
facet flow open P12 --fix --brief bug.md   # the brief: ## Where, ## Steps, ## Expected, ## Actual — or the open refuses
facet red accept --item P12                # in the red step: a registered check seen failing before the build
facet flow judge --item P12                # after the build: no agent
```

The route is red → build → (a gate the plan locks) → proof → commit. The proof is reached by the tool: it re-runs the red check, which must pass now, and the project's checks (`fix.checks` narrows them); a failure sends the item back to the agent whose part failed. The judge is not one of the producers, so the verdict is independent; it is a rerun on the same machine — `facet proof witness` in CI adds another. A criterion only a person can judge (`[user]`, `[look]`) is asked once, before any long check runs: `facet approve criterion:<id> --by <name>`.

A red that never fails has an outcome of its own. `facet red` allows two passing runs (`fix.redMisses`, 0 for no limit): the first scenario and one corrected. After that it exits 3, and red is not DONE without a check seen failing. `facet flow end red --outcome not-reproduced` records the finding; it is refused when no run of a check is on record, or when one was seen failing. Then the person decides, once:

- `facet flow answer red --text "…"` — it does happen, with more to go on: red looks again, with its runs counted anew;
- `facet flow close --outcome not-reproduced --by NAME` — the item is set aside. It is not a closed item: nothing was fixed, so it counts in no level, no first pass and no release condition. `facet pilot report` says how many there were and what they cost, `facet plan` leaves them out, and `facet flow open <id> --fix --brief <file>` takes one up again.

A fix is measured, not trusted: once the build has started, more than `fix.maxLines` changed lines (60), more than `fix.maxFiles` files (5), a high-risk plan of the changed files, or a file in `fix.visual` (globs of the screens a person has to look at) brings back what a fix goes without — the probe before the verdict and the inspector as the judge. The change is a `route.adapt` with its reason; nothing done is thrown away.

## What the agents noticed (0.8)

An agent that sees something beyond its task — a wall drawn thicker than the description says, a retry loop that never gives up — records it and does not act on it:

```bash
facet tension add "the retry loop in src/io.mjs never gives up" --where src/io.mjs:40 --proposal "cap it at 3"
facet tension list --item A
```

The tension is written for the running step and its agent. Nothing gates on it; `flow close` prints the item's tensions for the person who closes it, and so do the domain engines (`archflow.py tension …`, `vizflow.py tension …`, imported as core `tension` events). The board's Trust tab shows two numbers:

- **I1** — tensions per closed item, and how many items had any. A team that never notices anything is not proven attentive by it.
- **I5** — *silent passes*: a defect found after acceptance (`facet retro hindsight --record`, which now keeps the files of the fix) in a file an agent opened during its step — read through the ledger inside the step's window, or listed in its handoff — while that agent recorded no tension on the item. Each such agent counts once.

## Unknown, stale and proof packs (0.6.0)

- **Unknown does not pass.** A fact nobody established — the journal's integrity when nobody verified it — fails its rule and is shown as `UNKNOWN`. A waiver accepts a *known* failure; it does not open the gate for an unknown, and it never raises the level.
- **Evidence belongs to a source state.** `facet` records with every piece of evidence a hash of the working tree's content (records under `.work/` and `.facet/` excluded). Evidence measured on another state is stale. Any edit invalidates everything: conservative by design. Settings: `"govern": { "source": "off" }` to return to time-only staleness, `"sourceIgnore": ["docs/**"]` for paths that are not sources.
- **Proof pack.** `facet proof create --item ID` writes `.work/<ID>/proof/manifest.json`: the source state (commit, tree, uncommitted files with hashes), the policy hash, every rule with its outcome, the evidence with its origin, one digest over all of it. `facet proof verify` answers `VALID`, `STALE` (the sources moved on), `TAMPERED` (the manifest was edited), `MISMATCH` (the journal no longer supports it) or `UNKNOWN` (the journal could not be verified). The same sources and the same journal give the same answer on another clone.

## Trust decay (0.6.0)

Conservative invalidation re-runs everything after any edit. Trust decay narrows that without guessing. A check may declare what it covers:

```json
"govern": { "checks": { "unit": { "run": "npm test", "covers": ["test/**"] }, "lint": { "run": "eslint src", "covers": ["src/**"] } } }
```

Its scope is those files plus everything they import, recomputed on every reading — a new import widens it. Evidence stores the digest of its scope; when the digest still matches, the evidence is fresh however much else changed. `facet proof decay` lists each check as fresh, decayed (with the files that reached it) or unbound, gives the share still standing, and names changed files that no check covers. `facet check --stale` runs only the decayed ones.

Two things keep this from becoming a way to skip work: a check without `covers` stands for every file, and the security scan never declares a scope.

A check may also name its own outputs — files it or the green step writes as its result, such as a screenshot baseline: `"accept": { "run": "npm run accept", "outputs": ["e2e/baseline.json"] }` (globs as in "Files changed"). The evidence keeps the hash of each output as the check left it. When the green step rewrites one after the check passed, green's end records the exact content it produced for that evidence, and the check stays fresh while the file holds it. Nothing else is exempt: a change by hand, a change while another step ran, a later change of the same file, or a check that failed makes it stale as before; another check that covers the file goes stale too, since it did not write it. H2 is not affected. A check that writes its own output as it passes — compares with the baseline, and only then updates it — needs no second run: `facet owner run` takes the run as one of the state it leaves and records what it wrote (`imported.wrote`). A run that failed and still rewrote its output is refused, so a failure cannot become the new norm.
