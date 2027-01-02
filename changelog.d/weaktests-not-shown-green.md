### Fixed
- **`facet ci-verify` no longer shows weak tests as green.** When the tests passed but noticed fewer than 80 % of the planted breakages, even none, the heading still said "✅ level L2". It now says "⚠️ the tests pass but notice too little", and a run on GitHub carries a warning. The level and the exit code are as before: `--min-level L3` makes such a run fail.
- The share in the report is of the mutants that ran, as `facet mutate` counts it. Those that did not run are named, and when none ran the report says that this tells nothing about the tests.
