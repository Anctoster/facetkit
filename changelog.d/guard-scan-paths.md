### Security
- **The scanner reads files named with letters outside ASCII.** git quoted such a name (`"b/plik \305\274.md"`), the scanner took it for no file, and the content of `docs/plik ż.md` was never searched for secrets; a forbidden path with such a name was not matched either. The scanner now takes names as they are on disk (`-z`, `core.quotePath=false`, and a quoted diff header unquoted). A file moved with `git mv` is scanned at its new path with its whole content as added there.

### Fixed
- The proof's source state listed a staged move with the old path cut by three characters; it now lists both paths whole.
