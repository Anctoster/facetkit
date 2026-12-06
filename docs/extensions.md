# Extensions

An extension is an ES module listed under `"facetkit": { "extensions": ["./path.mjs", "some-package"] }`. Its default export may contain any of:

| Key | Shape | Effect |
|---|---|---|
| `checks` | `{ name: async ({ cwd, item, events }) => ({ ok, value }) }` | `facet check name` runs it and records evidence `name` |
| `rules` | `[ policy rules ]` | appended to the policy (see [governance](governance.md)) |
| `route` | `(step, { state, base, events }) => model \| null` | overrides the model of a step; `null` leaves the decision to the built-in router |
| `commands` | `{ name: () => void }` | adds `facet <name>` |

`examples/extension-changelog.mjs` is a complete example with a check and a rule.

## Built-in equivalents

These ship with the library and need no extension; they are described here because they are the three most asked-for.

### Model routing

```json
"facetkit": { "router": { "enabled": true, "minN": 5, "minLow": 0.7, "exploreEvery": 6 } }
```

The model of a step starts from the role's phase model in `loadouts.json`. With the router enabled, a cheaper model is used **only** when the agent has at least `minN` closed items on it and the lower bound of its first-pass rate is at least `minLow`. `exploreEvery: 6` sends every sixth normal-tier item of an agent one step cheaper on probation, so that the evidence can exist; hard tiers are never explored. A model that was tried and fell short is not retried. After two failed attempts of a step the flow moves one step up for that step, whatever the router says. `facet flow next` prints the reason next to the model.

**By the kind of task and its risk** (plan 3.4b). The record that decides is the agent's record on the item's class (`class` in the routing file; a fix opened with `--fix` is class `fix`) once it has `minN` items, otherwise its record over all tasks. Who made a step unclean is the measured source of the return (`origin`), not the addressee of the verdict. The bar rises with the item's risk — `riskBar: { "low": -0.1, "normal": 0, "high": 0.15 }` added to `minLow` — and at high risk nothing is explored and a judging step never goes cheaper than configured. A configured model whose clean steps on this class stay below the bar (upper bound, `minN` items) is moved one model up. The router chooses models only: no step is ever removed.

`facet eval routes [--agent A] [--json]` replays the choice on the finished items: which runs the record would move to another model, and the tokens of those runs priced by the median of each agent × model. It is an estimate; the replay of the pilot tasks decides.

### Evaluation

`facet eval matrix | compare | routes | replay | judge` — see the README. An extension can add its own judge as a `check`.

### Security checks

`facet scan` — see [governance](governance.md). Configure `"govern": { "forbidden": ["deploy/env/**", "*.pem"], "stores": ["docs/agents/memory"] }`. Add organisation-specific patterns as a `check` in an extension.
