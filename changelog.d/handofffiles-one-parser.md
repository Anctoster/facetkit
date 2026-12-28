### Added
- **Generated files are listed by a declared pattern** (field report, December, point 7: 240 pictures had to be named one by one). The project declares `"generated": ["public/shots/**"]` in facet.json, and a step that changed such files lists the pattern once. A mask that is not declared still lists nothing. The step's end records how many files each pattern stood for. Territory, H2, H4 and the scan still look at every file.
- **`facet handoff files <step|file> [--json]`** prints the names a handoff lists as facet reads them, for a project's own scripts.

### Changed
- **`facet handoff check <step>` holds a started step to exactly what `flow end` will**: its own changes, by the same rule and in the same words. Before, it took every uncommitted file, and only with `--changed`.
- **Shorthand for exact names is read in "Files changed"**: `src/{a,b}.mjs`, and several names on one line separated by commas.
