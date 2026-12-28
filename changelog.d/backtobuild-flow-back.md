### Added
- **`facet flow back [step] --reason "…"`: a normal way back to build** (field report, December, point 8: a defect found at the gates or by the owner's full run needed a forced start). It needs what found the defect: gates that ended BLOCKED, a check that fails now, or a person by name. It is recorded as a rework with its cause. The gates, the proof and, when already done, green and the commit run again, and a person's run of a check is asked again. After `rework.max` returns a person decides. Blocked gates now print SEND BACK with this command instead of a question for the person.
- **`facet flow answer <step> --redo --text "…"`** gives the answer to the helper that asked, instead of restarting the step it was helping.

### Fixed
- **A stronger model is called only after work that failed.** Runs that ended with a question, waiting for another agent, or with nothing refused but the form of the handoff no longer count towards it.
- **A `proof.md` from an earlier round is no verdict of the new one.** If the inspector does not write its proof again after a return, nothing is recorded, so an old PASS cannot stand for the corrected product.
