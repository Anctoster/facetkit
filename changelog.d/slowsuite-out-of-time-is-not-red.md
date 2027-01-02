### Fixed
- **A slow test suite is no longer called red.** When the tests did not finish within the limit of one run (120 s), `facet mutate`, `facet canary run` and `facet ci-verify` said "tests are not green" and gave L0. They now say that the time ran out and how to give more, and `ci-verify` gives the unbroken tests the minutes of its whole run.
