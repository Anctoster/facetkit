# `facet drive`: the coordinator as a script

Plan 3.8, A6. In the field the coordinating session spent most of the tokens of an item: reading the flow's output, starting steps, calling agents, ending steps. None of that needs a model. `facet drive` does it with no model at all.

```bash
facet drive [--item ITEM] [--budget TOKENS] [--max-steps 20] [--agent-cmd TEMPLATE]
```

Loop: `facet flow next` → `flow start` → the agent, headless → `flow end` with the status word the agent ended with → next. A judging step's verdict is read from the first line of the inspector's `proof.md` and recorded with `flow verdict`, fixes and scores as written there; a fix's verdict is `flow judge`, as always.

It stops, and says why, when:

- something is a person's: a question, an owner action, a manual step (the commit), parallel gates, NEEDS-USER, CLOSE;
- an agent ends BLOCKED, fails, or ends without a status word (the step stays open: `facet flow resume`);
- `flow end` refuses the handoff twice — the first refusal goes back to the same agent with exactly the printed lines;
- the budget of agent tokens is spent, or `--max-steps` is reached.

It decides nothing: the order is the flow's, every refusal the gates', the verdict the inspector's or the tool's. It never passes `--force`.

**The agent call.** `drive.agent` in `facet.json`, or `--agent-cmd`; default `claude -p --model {model} --output-format json < {prompt}`. Placeholders: `{prompt}` (a temporary file: the agent's own definition from `.claude/agents/` or the kit's `agents/`, the call, the step's rules file), `{model}` (the model the flow chose), `{agent}`. With `--output-format json` the tokens of each call are read from its usage and passed to `flow end`. The agent runs with the session's environment, in the project folder: give it the tools it needs with `--allowedTools` in the template, as you would for any headless run.

Each run leaves a `drive` event: the steps it ran, the agent tokens, where and why it stopped.
