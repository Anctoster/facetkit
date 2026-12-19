### Fixed
- **`facet run` of a registered check's command keeps that check's time limit** (field report, December, point 19: a 40-minute check cut at the default 300 s). When the command is a check of `govern.checks` (whitespace aside), `facet run` uses its `timeout` — else 600 s, as `facet check` does — and says so; `--timeout` still decides, with a note when it is shorter than the check's own.
