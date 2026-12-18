### Fixed
- **A question for the person is not lost** (field report, December, point 6). `flow end --status NEEDS-USER` is refused without a question: the person was shown "see the handoff" and had nothing to answer. The handoff's `## Question` is the agent's own words only when the handoff was written in this run of the step; one left from an earlier run no longer beats the `--question` given now. `facet drive` no longer passes "see the handoff" as a question: an agent's reply without one goes back to the agent with the refusal.

### Added
- **`facet flow ask <step> --question "…" [--by NAME]`** says again what a waiting step asks, recorded with the question it replaces — the journal is corrected without running the agent again.
