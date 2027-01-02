# The light setup: one agent, four habits

For a single task where a hidden mistake is expensive: data migrations, money, permissions. One agent does the work; the kit is a tool it calls. No coordinator, no levels, no handoffs, no approvals, and nothing is copied into the project.

What it does not give: a record for an auditor, a level, or evidence that somebody else ran the checks. Use the [full flow](quick-start.md) for that.

## Start

Keep the kit next to the project, at one fixed commit:

```bash
git clone https://github.com/Anctoster/facetkit ../facetkit
git -C ../facetkit checkout <commit>
export FACET_ITEM=none        # only if the project already uses the kit: nothing goes into its journal
```

Node 20 or newer is enough; there is nothing to install. Below, `facet` stands for `node ../facetkit/bin/facet.mjs`. The project must be a git repository.

## The four habits

| When | What | Done when |
|---|---|---|
| Before the code | Write the test for the scenario, then `facet red "npm test -- import"` | exit 0, and the reason shown is the missing behaviour, not a typo or "no tests found" |
| After the code | The project's own checks: tests, types, lint, build | all pass |
| Then | `facet mutate --ref <start commit> --files src/import.ts --test "npm test -- import" --files src/backup.ts --test "npm test -- backup"` | every survivor has a new assertion or one line on why it does not matter; the `TOTAL:` line is copied as printed |
| At the end | One review by a second agent that gets the task, the diff and the checks, but not the first agent's explanations | its findings are fixed or answered once |

`facet red` answers by exit code: 0 the test fails, 1 it passes, 2 it could not tell. `facet mutate` breaks one line at a time in a temporary copy and counts what the tests notice.

## What to tell the agent

> Work alone, without other agents, until the review. Before the code, write a test for each scenario of the task and show it failing with `facet red "<command>"`. Write the code. Run the project's checks. If the change touches a screen, open that screen as a visitor and list what looks odd, even if it is old; report it, do not fix it. Run `facet mutate` once over all changed source files, each group with its narrowest tests; strengthen the tests where a mutant survived, and run it again. Then ask one fresh agent for a review, giving it the task, the diff and the check commands only. Fix what it found and run the checks again. Ask the owner only about the product, never about the kit. Start the report with what was **not** checked, then what was done, then the `TOTAL:` line as printed.

## Before the first run

- **Test data.** Mutants run in a copy of the folder, but a test that opens a database by an absolute path, or over the network, still reaches the real one. Point the tests at a throw-away database inside the project folder.
- **Variables.** Commands run by the kit see only part of the environment. If the tests need a variable, name it in `facet.json`: `{ "govern": { "env": ["DATABASE_URL"] } }`. That file is the only one you may have to add.
- **Time.** `facet mutate` runs the tests once per mutant: 12 mutants for each part (`--max`), 10 minutes for each part (`--max-minutes`), 120 seconds for one run (`--timeout`; give more if your tests are slower). What did not run is named in the total.

## Limits

- `TOTAL:` covers one command. Do not add two of them together; run one command with several parts.
- A high share says the tests notice broken lines. It does not say a scenario is missing: nothing here finds a case nobody thought of, except the review.
- `red` proves order only if it is run before the code. Nothing stops an agent from running it late; the review sees only the result.
