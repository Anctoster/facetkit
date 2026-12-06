### Added
- **The domain engines count their commands** (plan 3.5): `archflow <command>` / `vizflow <command>` and the day, nothing else, in the same place and format as the core's count — the user's data folder, one file per project folder, named by a hash. Not in CI; `FACETKIT_USAGE=0` turns it off; a failed write never fails the command. Ships with arch-flow 0.3.7 and viz-flow 0.4.7.
