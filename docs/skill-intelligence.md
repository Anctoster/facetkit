# Skill intelligence: which rules work, why, and how to make them better

A collection of skills is a collection of beliefs. Most systems can tell you that a rule was written and that somebody is convinced of it. facetkit measures three more things about every facet, from records it already keeps, and turns them into one diagnosis and one action.

## Three measurements

| | Question | Source |
|---|---|---|
| **Exposure** | Was the rule in what the agent read for this step — or deliberately withheld? | `step.start` records the facets of the loadout (`facets`, `withheld`) |
| **Adherence** | Did the agent do what the rule says? | the facet's **footprint** against the run ledger and the journal |
| **Effect** | Did the failure the rule guards against become rarer? | verdicts and late defects, each with a **failure mode** |

### Footprints

A facet declares in its front matter what the record shows when it was followed:

```yaml
guards: [false-green]          # the failure modes it exists to prevent (facet skill modes)
footprint: [tool:mutate]       # tool:<facet command> · evidence:<name> · event:<kind> · note · runs · red-first
ablatable: replay              # no · replay · live — may the rule be left out to learn what it is worth?
backstop: [mutate]             # (live only) the check a tool enforces when the rule is absent
```

Every facet must say `ablatable`. **no** — never left out, not even in a replay (safety rules: budget caps, the inspector's independence, threshold guards, the gate). **replay** — only in a counterfactual replay of finished work (`facet cf`). **live** — also in real work, and only while every backstop is required by the project's policy at the level it demands (`caps` always is). A facet that says nothing is treated as `no`, and `facet audit` fails it.

Every `facet` command used with `--item` leaves a line in the item's ledger, so "the agent ran `facet capsule verify` during this step" is a fact, not a claim. A rule whose observance leaves no trace has no footprint — on purpose — and is then judged only by withholding.

### Failure modes

Blame is recorded with a cause from a fixed vocabulary: `facet flow verdict REWORK --fix slice-builder:seam-break`, `facet retro hindsight --fix <commit> --mode false-green --record`. With `"skillint": { "requireCause": true }` a rework without a cause is refused — the rule "name the cause" was graduated into the tool rather than written into a prompt.

`false-green · seam-break · spec-gap · scope-creep · weakened-test · unverified-claim · stale-handoff · doc-drift · budget-burn · loop · flaky · regression · lost-work · repeated-mistake · unasked-assumption · security · other`

For a facet with `guards`, "good" means *no incident of those modes for that agent in that item* — a rule is judged on the failure it was written for, not on everything that went wrong.

## From correlation to experiment

Comparing steps where a rule was followed with steps where it was not is a correlation: careful agents follow rules and also make fewer mistakes. To know, leave the rule out on purpose.

```json
"facetkit": { "skillint": { "ablate": { "rate": 0.1, "seed": "2026" } } }
```

With a rate above zero, **an item** — not a step — may go without **one** rule. The draw is made once, when the item opens, over the `live` rules of every role on its route whose backstop the policy enforces; it is recorded on `item.open` with its probability, and every step that would have had the rule gets a reduced rules file (`.work/<item>/rules-<step>.md`). Steps of one item share its outcome, so they are one observation, not several. Withholding is **off by default**: it trades a little quality now for knowledge, and that is the project owner's decision.

Without any risk to real work: **counterfactual replay**. A finished step whose start was snapshotted is run again twice from the same snapshot — once with the rule, once without — and the project's checks judge both. Each pair is its own control; a sign test over the pairs decides.

```bash
facet cf candidates --facet anchored-handoff:verify-on-read
facet cf setup --item P07 --step build --facet anchored-handoff:verify-on-read --arm without
# run the agent in the printed worktree with the printed rules file, then:
facet cf judge --item P07 --step build --facet anchored-handoff:verify-on-read --arm without --dir <worktree>
facet cf report
```

## Diagnoses

`facet skill report` prints one line of numbers and one action per facet:

| Diagnosis | Means | Action |
|---|---|---|
| works | the failure is rarer with the rule, the intervals do not overlap | keep; protect the wording from growth |
| works when followed, mostly ignored | it helps and agents skip it | **graduate**: turn its Check into a tool or a policy rule, shorten the prose |
| ignored | adherence is low, no effect can be shown | reword shorter, move earlier; graduate if its Check can be a tool |
| followed, no measurable effect | agents do it and nothing changes | retire, or the models have outgrown it — confirm by two replays without it |
| model-dependent | followed on some models only | fix that model's loadout or raise the model; do not rewrite the rule |
| followed; effect unknown | every step had it, nothing to compare | enable withholding or replay without it |
| unobservable | no footprint | give it one, or learn its effect by withholding |
| thin / never used | fewer than five exposures | no conclusion |

`facet skill coverage` turns the question around: for each failure mode, how many incidents, which loaded facets guard it. **GAP** — incidents and no loaded guard — comes with a trial *harvested from the recorded incident*, so a new facet starts from something that happened. **RECURRING** — a guard is loaded and the failure returns — points at that guard's diagnosis, not at another rule.

## The life of a rule

```
 incident ──► harvested trial ──► facet (prose, with guards and footprint)
                                     │  measured: exposure · adherence · effect
                 ┌───────────────────┼─────────────────────┐
                 ▼                   ▼                     ▼
        ignored → reword     works but ignored →     followed, no effect →
                             graduate into a tool     retire
                                     │
                                     ▼
                         a check or a policy rule; the prose shrinks to one line or disappears
```

The direction is deliberate: prose is the weakest way to hold a line. A healthy collection gets **shorter** over time, because the rules that matter become tools and the rules that do not are deleted. The skill `skill-sense` gives these steps to the agent that maintains the collection, two facets per session at most.

## What this cannot tell you

- With withholding off, effects are correlations. The report says so on its last line.
- Adherence is as good as the footprint: "ran `facet mutate`" does not prove the survivors were handled well.
- Small numbers: nothing is concluded from fewer than five steps on either side, and intervals are 80 %.
- A failure nobody recorded with a cause guards nothing and blames nobody.

## Experiments (0.6.0)

Seeded withholding answers "what happens without this rule" in passing. An experiment asks it on purpose:

```bash
facet experiment new EXP-001 --facet thrift-loop:digest-runs --seed 2026 --min 20 --model sonnet
facet experiment start EXP-001      # from now on each step that loads the facet is assigned an arm
facet experiment report             # control vs treatment, with intervals, and what may be concluded
```

The manifest is written once, before the data. The unit is the item (manifests from before 0.7 keep the step); its arm is a function of the seed, so the assignment can be recomputed by anyone. Units on another model or of another task class are left out and counted. A facet marked `ablatable: no` is never withheld. With fewer than `--min` units in either arm the verdict is "not enough data"; a difference found once is *exploratory*; a second experiment declared with `--confirms EXP-001` makes it *validated* only if it shows the same direction. The report ends with a decision for a person — nothing is retired automatically.

## The Facet Intelligence Engine (0.6.0)

`facet experiment` compares "with" and "without". `facet intel` is the full instrument:

```bash
facet intel size --from 0.67 --to 0.83                      # how many units per arm this effect needs
facet intel design IO-1 --facet falsifiable-tests:independent-oracle --seed 2026 \
      --arms four --other-model haiku --min 114             # A without · B with · C with, on haiku · D with, placed last
facet intel start IO-1
facet intel report IO-1
```

- **Arms** differ in presence (`off`/`on`), wording (`--variant FILE`), model, or position among the other rules.
- **Strata.** Every unit — one item; its steps are collapsed into one observation — belongs to a stratum of role, task class and difficulty, all fixed before the work. Arms are dealt in shuffled blocks inside each stratum, so no arm collects the easy tasks. Units whose stratum lacks the other arm are not compared with anything.
- **Outcomes** come from the journal, never from the agent under test: `clean` (closed without rework or a later defect), `errors`, `falsePasses`, `retries`, `tokens`, `minutes`. One is primary and decides; the rest describe.
- **Inference.** A stratified permutation test and bootstrap interval, seeded: the same journal gives the same numbers. Thresholds are adjusted for every arm read (Holm).
- **Stages.** exploratory → confirmed by an independent repetition (`--confirms`). Only a confirmed result may change a rule.

## The rules of one step (plan 3.8, A4)

```json
"facetkit": { "rules": { "max": 4, "example": true } }
```

Every rule in the context weakens the others. With `rules.max` a step gets at most that many of its role's rules: those under a running experiment always, then the ones that guard against the causes this agent was actually sent back for over the last 30 closed items (traced by `origin`, else the verdict's fixes), most frequent first, then the loadout's order. With `rules.example` it also gets one worked case: the agent's latest incident (`.facet/incidents/`) of one of those causes — the task, where it went wrong, what to run before saying DONE. `step.start` records the rules left out (`left`) and whether a case was given (`example`). Both are off by default: whether the cap or the example works better than the full loadout is settled by replaying incidents (`facet evolve replay … --loadout`), not assumed.

## Evolution: from a recurring mistake to a tested change

```bash
facet evolve scan                 # causes that recur across items, and what each says about its rule
facet evolve test EVO-001 --seed 7 --variant trials/variants/oracle-v2.md
facet evolve adopt EVO-001 --by NAME     # refused until an independent repetition confirms the gain
```

| The rule that should have prevented it… | Diagnosis | What is proposed |
|---|---|---|
| does not exist | `create` | write a facet, test it against no rule |
| exists, was not in the loadout of the failing steps | `load` | a configuration change — no experiment needed |
| was delivered, declares no footprint | `instrument` | make it measurable first |
| was delivered, rarely followed | `reword` | candidate wording vs current vs none |
| was followed, the mistake still happened | `change` or `to-tool` | rewrite or retire; or, when its Check names a command, make that command a gate |

Nothing here edits a facet. A proposal is a file, a candidate is a file, adoption is a recorded decision by a named person — and `adopt` refuses while the evidence is exploratory, flat or unfavourable.

### The short loop: replay the incidents (plan 3.6)

An experiment over live items takes dozens of items. Most proposals can be tried sooner, on the very mistakes they claim to prevent.

```bash
facet evolve incidents                                   # returns traced to a measured source step
facet evolve control --item F7 --step build --criterion C2   # a step that went right: the candidate must keep it right
facet evolve replay INC-ID[,…] --controls CONTROL-ID,… --loadout trials/variants/oracle-v2.md --proposal EVO-004
facet evolve adopt EVO-004 --conditional --by NAME [--retire skill:old-facet]
facet evolve confirm EVO-004 --by NAME                   # or: facet evolve revert EVO-004 --by NAME --why "…"
```

- **Who is to blame comes from the origin.** `scan` takes the culprit of a recurring cause from the `origin` events of a return — the step whose state broke the criterion — not from the addressee of the verdict. A *judged* origin is the reviewer's word, like the return itself: an item that has only those keeps the verdict's addressees.
- **Incidents.** Every measured or chained origin of a core item writes `.facet/incidents/<id>/incident.json`: the snapshot taken when the source step started, the criterion, its check command, the cause and the criterion's text. A judged origin makes none — there is nothing to replay it against.
- **Replay.** The source step is re-run from its snapshot in a throwaway worktree, with the candidate rules and the criterion as the instruction, by `evolve.agent` in `facet.json` (default `claude -p --model {model} < {prompt}`; placeholders `{prompt}`, `{model}`, `{dir}`), and the criterion's check is run there. Two runs per incident; *fixed* only when both pass. Controls are replayed the same way: a candidate that breaks one is rejected, however many incidents it fixes. Each run is a `replay` event.
- **States.** proposed → replayed (the tool, after a fixed replay) → conditional → confirmed | reverted. Every step after *replayed* is a person's record (`--by`).
- **Probation.** A conditional (or adopted) change whose cause comes back in two items closed after it went in gets a revert proposal at the next `scan`.
- **Word budget.** A `create` is adopted only with `--retire` or `--merge` of an existing rule, and a candidate wording longer than the one it replaces likewise: rules accumulate faster than anyone reads them.
