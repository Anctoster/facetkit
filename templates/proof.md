<!-- max-lines: 80 -->
# <ITEM> — proof

## Verdict
PASS | REWORK | NEEDS-USER

## Done-criteria
| Criterion | Result | Evidence |
|---|---|---|

## Assurance
the lines of `facet assure --item <ITEM>`

## Scores
| Agent | Score 0–10 | Why below 10 |
|---|---|---|

## Fixes
1. agent:cause:step — the exact change — the command that shows it fixed
<!-- step: whose document or work is wrong, as in slice-builder:stale-handoff:build; only that step runs again. cause, one word: false-green, seam-break, spec-gap, scope-creep, weakened-test, unverified-claim, stale-handoff, doc-drift, budget-burn, loop, flaky, regression, lost-work, repeated-mistake, unasked-assumption, security, other. Not a fix: the commit and the progress record — they are later steps of the flow. -->

## Evidence
$ facet check --item <ITEM> → exit 0

## Files changed
- none
