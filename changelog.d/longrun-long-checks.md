### Added
- **A check cut off by its time limit says how far it got** (field report 44): `govern.checks.<name>` may be `{ "run", "timeout", "progress": { "pass", "fail" } }`; the evidence of a cut-off run counts the passed and failed lines of its log — never a pass.
- **`facet evidence import <check> --log FILE --exit N --by NAME`**: a full run a person made outside the agents' budget, on the working tree's commit with no uncommitted tracked changes, recorded with the receipt of the registered command and the log's hash, as isolation `declared:<name>`.

### Fixed
- **The time limit of a command holds.** A process that left the process group (a browser in its own session) could keep the output open long after the limit — a 600 s limit returned after 1670 s; the run now ends a few seconds after the limit, exit 124.
