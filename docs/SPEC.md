# connector-manager — design spec

Version: 0.1.0
Status: agreed, implementation in progress.

## Problem

Claude Code's MCP servers + most developer CLIs assume a single active
account. Engineers who routinely switch between personal / employer /
client identities have to manually juggle env vars, config dirs, and
`gh auth switch`-style commands, and it's easy to act under the wrong
identity.

## Goal

An OSS plugin that:

1. Makes "which account is active for connector X" a **function of the
   current project**, not a global shell state.
2. Works across three auth flavors: env-var, CLI-config-dir, OAuth.
3. Stays **local-first**; sync is opt-in and zero-knowledge.
4. Ships an adapter SDK so the community can add connectors without
   touching core.
5. Integrates with Claude Code via a first-class plugin (slash
   commands + SessionStart hook).

## Non-goals (v1)

- Hot-swapping credentials for an already-running MCP mid-session
  (deferred to v2 — "proxy mode").
- A web dashboard.
- Team-shared vaults (single-user vaults only; sync is per-user).

## Design decisions

| # | Decision                          | Alternatives considered    |
|---|-----------------------------------|-----------------------------|
| 1 | Unified abstraction over env/CLI/OAuth | pick one flavor; would limit reach |
| 2 | Hybrid declaration: repo declares roles, local file maps role→profile | pure-repo (leaks identity choices); pure-local (no team signal); manual only (no auto-switch) |
| 3 | Encrypted local vault + optional Supabase zero-knowledge sync | keychain-only (no cross-device); pure file vault (crypto review risk); Cloudflare Workers (more plumbing) |
| 4 | Session-scoped switching (restart semantics). Proxy mode is a v2 concern. | mid-session proxy (fragile, per-auth-flavor adapters); manual only (not magical enough) |
| 5 | 6 opinionated adapters in v1 + adapter SDK + contrib docs | minimal set only; broad set (over-commits maintenance) |
| 6 | Slash commands + SessionStart hook + standalone CLI | slash only (can't run in CI); + web UI (too much v1 surface) |

## Data model

**Profile** — a named credential set for one connector. Lives encrypted
in the vault, keyed `<connector>:<name>`.

**Role** — an abstract identity a project needs, declared in the repo at
`.connectors.yaml`:

```yaml
version: 1
roles:
  - id: github
    connector: github-cli
    description: Needs push access to the main repo
    scopes: [repo, read:org]
  - id: db
    connector: supabase
    env: staging
```

**Binding** — local-only mapping role → profile, keyed by canonicalized
git-root path, at `~/.connector-manager/bindings.json`.

## Resolution flow

On `SessionStart:startup`:

1. Plugin hook invokes `cm activate --project "$CWD" --json`.
2. CLI canonicalizes the project path (git root if available, else cwd).
3. Reads `.connectors.yaml` → list of required roles.
4. Reads `bindings.json[projectPath]` → role → profile map. Missing
   required binding ⇒ fail-fast with actionable hint.
5. For each bound role, calls `adapter.activate(profile, ctx)`, which
   returns an `ActivationResult` with an env-delta and any file
   materializations under `scopeDir`.
6. CLI aggregates deltas and writes:
   - `scopeDir/manifest.json` — the full session manifest (no secrets).
   - `scopeDir/env.json` — merged env map (contains secrets, mode 0600).
7. Hook returns an `additionalContext` string to Claude listing which
   roles were activated (never any token values).

## MCP env injection — the shim wrapper

Rather than rewrite `~/.claude.json` on every session (fragile, timing
races), adoption is explicit: `cm adopt <mcp-name> -- <orig command>`.
The MCP client's entry is replaced by `cm exec -- <orig command>`. On
spawn, the shim reads `$CM_SESSION_DIR/env.json`, merges into
`process.env`, and `exec`s the real command.

Same pattern as `direnv` and `1Password CLI op run`.

## Security posture

- Vault: AES-256-GCM, scrypt KDF for passphrase mode, optional OS
  keychain via `@napi-rs/keyring`.
- Sync (opt-in): client-side encryption with a separate sync passphrase;
  server only sees ciphertext blobs + RLS-protected metadata.
- Adapters must never log secrets. Session manifests and plugin-surfaced
  context carry role/profile *names* and env *keys*, never values.
- All on-disk writes are atomic with restrictive modes (0600 / 0700).

See `SECURITY.md` and `docs/SECURITY_AUDIT.md` for the full write-up.

## Deliverables

- `@connector-manager/core` — types, vault, resolver, adapter SDK.
- `@connector-manager/cli` — the `cm` binary.
- `@connector-manager/adapter-*` — six reference adapters.
- `@connector-manager/adapters` — the default bundle.
- `connector-manager` Claude Code plugin — `plugin.json`, slash
  commands, SessionStart hook.
- `docs/`: `SPEC.md`, `ADAPTERS.md`, `ARCHITECTURE.md`, `DEPLOYMENT.md`,
  `SECURITY_AUDIT.md`, `SYNC.md` (stub).
