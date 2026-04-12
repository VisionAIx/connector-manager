# Architecture

```
                       ┌────────────────────────────┐
                       │    .connectors.yaml (repo) │
                       │    roles: [github, db, ...]│
                       └────────────┬───────────────┘
                                    │
                                    ▼
                   ┌──────────────────────────────┐
                   │  ~/.connector-manager/        │
                   │    config.json (key source)   │
                   │    vault.enc (AES-256-GCM)    │
                   │    bindings.json (per-project)│
                   │    run/<sessionId>/env.json   │
                   └────────────┬─────────────────┘
                                │
                                ▼
                   ┌──────────────────────────────┐
                   │       cm CLI (Node 20+)      │
                   │   init · login · bind ·      │
                   │   activate · exec · doctor   │
                   └──┬───────────┬──────────┬────┘
                      │           │          │
           ┌──────────▼─┐   ┌─────▼──────┐   ▼
           │ SessionStart│  │ Slash cmds │  exec <mcp>
           │   hook      │  │ (/cm …)   │  inherits env
           └─────────────┘  └───────────┘
```

## Package topology

- **core** — no I/O-ish dependencies. Uses Node built-ins + `yaml`.
- **adapter-\*** — depends on `core`, no other runtime deps. Uses
  built-in `fetch`.
- **adapters/index** — bundles the six reference adapters.
- **cli** — depends on `core` + `adapters/index`.
- **plugin** — zero JS in `dist/`; just a `plugin.json`, slash commands
  (markdown), and a Node `hooks/session-start.mjs` that shells to `cm`.

The plugin purposely does **not** depend on the core JS packages —
that decoupling means you can upgrade the CLI globally without
reinstalling the plugin, and installing the plugin without the CLI
just produces a clear error (surfaced as `additionalContext`).

## Data model invariants

- Every profile is uniquely identified by `<connector>:<name>`.
- `name` must match `[a-z0-9][a-z0-9_-]*` (enforced at login-time).
- `.connectors.yaml::version == 1` is strictly checked. Future versions
  bump and are handled by dedicated parsers.
- `bindings.json` keys are canonical project paths (git root if one
  exists, else the `--project` argument absolute-resolved).
- The vault is atomic-replaced on every write; the previous version is
  kept as `vault.enc.backup` for single-generation recovery.

## Session lifecycle

1. `cm activate` (called by the SessionStart hook) computes a fresh
   UUIDv4 `sessionId` and creates `~/.connector-manager/run/<sessionId>/`
   (mode 0700).
2. Activation writes two files:
   - `manifest.json` — no secrets, safe to log, consumed by the plugin
     hook's `additionalContext`.
   - `env.json` — merged secret env map, mode 0600.
3. The session ID is passed via the `CM_SESSION_DIR` env var to any
   child invoked under `cm exec`.
4. Run directories are **not** garbage-collected automatically in v1;
   see `docs/DEPLOYMENT.md` for a cron suggestion.
