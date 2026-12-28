### Added
- **The design's files are held against the territories at the design** (field report, December, point 15: new files in folders no agent may write were found at the fourth attempt of the build). The design handoff has a section `## Planned files`: every file, with the agent that writes it. With `govern.territory: "enforce"`, `flow end design` refuses at once every file that is forbidden, in nobody's territory, not the named agent's, or only an agent's with no step in the item, and prints the territories to use. An agent with an optional step in the flow, such as the owner of the tests, comes onto the route by itself. Without enforce it is a note.
- **`facet flow answer <step> --for <agent> --text "…"`**: an answer that asks to change another agent's file goes to that agent first, then the step runs again. An answer that names such a file prints a note with the command.

### Fixed
- **A helper is called for its working step.** An agent with two steps, such as the specifier with red and green, was called to help as its last one, green.
- **A step put on the route while the item ran** counts its failures towards a stronger model like any other.
