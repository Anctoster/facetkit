### Fixed
- **Territories shared by several agents** (defect of the territory gate, #115). A territories file was read as one owner per path: a path two or three agents list — receipts every agent writes, a guide two agents edit — went to whichever agent the file named first. With `govern.territory: "enforce"` the others were refused files of their own territory, and since 0.7.0 a step did not have to list such a file in its handoff, so the handoff check was silently weaker. Territories are now read as territories (`lib/territory.mjs`): every agent whose own patterns match a file may change it, whatever the order of the file and however the patterns nest; a step lists every file it changed that its agent may change, shared ones included. Ownership (`owners`, `owners.json`) is unchanged.

### Added
- Under `enforce`, the `forbidden` list of the territories file (with `govern.forbidden`) is refused whatever territories and approvals say; only a person passes over it (`--force --by <name> --reason`), and a forced `flow end` records what it passed over (`overrode`). A refusal offers the approval of the file itself, not its folder.
- Without `enforce`, a file only another agent may change is a notice at `flow end`, grouped by agent.
- `facet territories [FILE…] [--agent A]`: read-only — who may change each file, who must list it, what `enforce` would say. `facet audit` reports shared paths, and a territories file that `owners` in facet.json makes unused, as information.
- An agent the territories file does not name lists every file it changed, with a note — a name that differs between the flow and the file no longer drops the step's files without a word.
- `/facet-item`: a handoff refused a third time goes to the user instead of another round.

### Changed
- `flow end --force --by <name>` needs `--reason`, and an agent's name is refused as `--by`, as for `flow start` and `flow verdict`.
