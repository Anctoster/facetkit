### Added
- **Territories are enforced by the kit** (field report items 39, 40). With an ownership manifest and `govern.territory: "enforce"`, a working step that changed another agent's file, or nobody's, does not end DONE; `facet approve territory:<agent>:<pattern>` lets it, with the manifest's own pattern rules (`acceptance/lib/**` covers every file below). The item's own handoffs are always the agent's.

### Changed
- **`flow end` says everything at once** (item 41): the handoff, the criteria block, the territory and the gates come back in one answer instead of one problem per attempt.
