### Fixed
- **What the person is asked to do can be pasted as it is** (field report, December, point 3). The owner actions printed `<id>` and `<name>` and the project's `<item>` placeholders. Now each action gets its own line with this item's id, and `--by` is filled with git's `user.name` when there is one.

### Added
- **`facet owner run <id> --item ID --by NAME`.** An owner action may name a registered check (`"check": "<name>"` in facet.json `owner`). It is asked as this command, which runs the check in the person's terminal with no agent budget and no time limit. The output is shown and kept, the exit code is recorded as evidence the person declared, and the action is marked done when the run passes. The same rules as `facet evidence import` apply (a person, this commit, a clean tree), and they are checked before the run starts, not after it.
