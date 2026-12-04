### Added
- **What only the person can do is planned** (field report 26): facet.json `owner` declares the actions — `{ id, before, do, why }`; `flow open` lists them with the manual steps, `flow next` asks for the due ones all at once before the step that needs them, and `facet flow did <id> --by NAME` records them.

### Fixed
- **A helper's question is not lost** (item 43): a helper that ends NEEDS-USER or BLOCKED leaves the helped step waiting for the person with that question, instead of restarting it seconds later.
- **The question is the agent's own words** (item 28): for BLOCKED and NEEDS-USER, `flow end` takes the `## Question` section of the step's handoff; a different `--question` is kept as the retelling.
