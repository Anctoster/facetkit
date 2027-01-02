### Changed
- **`facet canary run` leaves nothing behind outside an item.** It wrote a journal into `.work/` in any project it was tried in. As with `facet mutate`, the result is now recorded only in an open item; `--record` keeps it outside one, for `facet trust`. It also names the planted defects the tests missed.
