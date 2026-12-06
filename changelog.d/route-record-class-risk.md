### Added
- **The model of a step from the agent's record on this kind of task** (plan 3.4b). With `router.enabled`, the router reads the agent's record on the item's class (a fix is class `fix`) once it has `minN` items, else over all tasks; the bar a cheaper model must clear rises with the item's risk (`router.riskBar`), and at high risk nothing is explored and a judging step never goes cheaper. A configured model that keeps failing on this class moves one model up. No step is ever removed. `facet eval routes` shows which finished runs the record would move and prices them by median tokens.
- `item.open` records the item's `risk` from the routing file.

### Changed
- The agent × model matrix counts a step unclean by the measured source of the return (`origin`, except judged), as `evolve` does; items without one keep the verdict's addressees.
