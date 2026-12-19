### Fixed
- **A forecast no longer starts in the past** (board of a field project, December: with `schedule.start` set to a date that had passed, every session and the "likely" date of the next version lay before today). `facet plan` and the board take the configured start only while it is still ahead, else today. An explicit `--start` is taken as given.
