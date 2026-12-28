### Added
- **A fix whose defect does not show has an outcome: `not-reproduced`** (field report, December, point 17: one such case cost 6.8 M tokens). `facet red` in a fix allows two passing runs (`fix.redMisses`, 0 for no limit), then exits 3. `facet flow end red --outcome not-reproduced` records the finding with the runs behind it, and the person decides once: `facet flow answer red --text "…"` gives red more to go on, `facet flow close --outcome not-reproduced --by NAME` sets the item aside. An item set aside is no closed item and no fix: it counts in no level, no first pass and no release condition. `facet pilot report` gives their number and cost (`notReproduced`), and `facet plan` leaves them out. `facet flow open <id> --fix --brief <file>` takes one up again.

### Fixed
- **The red step of a fix is not DONE without a check seen failing.** Before, the build started on nothing and the judge sent the item back to a red that could no longer be recorded.
