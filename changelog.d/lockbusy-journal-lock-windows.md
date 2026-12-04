### Fixed
- **A busy lock file is not a lost lock** (Windows). While another process opens or deletes a file, Windows refuses to read it for a moment (EBUSY, EPERM); a writer that met that while checking its own journal lock concluded it had been taken over and refused to append, "run the command again". It now reads again; only a lock that is gone or another's counts as lost.
