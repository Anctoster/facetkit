### Fixed
- **"silent" is flagged only on steps whose work runs something** (board of a field project, December: 116 of 176 flags were "silent", almost all on open, map, design and spec steps, which report DONE with no command by their nature). The flag stays for red, build, probe, ops, proof and green. A check that facet ran and recorded as evidence during the step counts as a command.
