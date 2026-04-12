---
description: Bind a role to a profile in the current project
argument-hint: "<role> <connector>:<profile>"
allowed-tools: ["Bash"]
---

Bind the role to the given profile. This updates the current project's binding only.

!`cm bind $ARGUMENTS`

Then show the new status:

!`cm status`

Remind the user that session-scoped MCPs will pick up the new binding on the next Claude Code session start.
