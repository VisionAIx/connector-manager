---
description: Add a new profile for a connector
argument-hint: "<connector> [name]"
allowed-tools: ["Bash"]
---

Adding a new profile requires interactive input (token entry). Open the user's terminal and run:

```
cm login $ARGUMENTS
```

Do NOT run this command via the Bash tool — the interactive prompt will not work correctly inside slash-command execution. Instead, explain the command the user should copy-paste and describe what it will ask for based on the connector.
