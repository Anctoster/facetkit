### Fixed
- **`flow status` of an id that was never opened** says so, with the items that are open (exit 2), instead of a `TypeError` (field report, December, point 14).
- **`plan next` puts the work first.** Running items come first, then the items waiting for the person; an item whose last word is `flow yield` is parked. It is no longer offered as "resume first", even when the yield and the open were written by different writers, and is listed last, as a note.
