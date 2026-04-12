---
description: Top-level connector-manager help and status
argument-hint: "[subcommand]"
allowed-tools: ["Bash"]
---

You are helping with the `connector-manager` plugin. Run the user's request against the `cm` CLI.

If the user provided no arguments, show the overview:
!`cm --help`

Then run `cm status` to show the active project's role bindings:
!`cm status`

If the user provided arguments after `/cm`, interpret them as a subcommand to forward:

$ARGUMENTS

Only run shell commands that start with `cm ` — do not run arbitrary commands through this slash command.
