# connector-manager

**Multi-account switcher for Claude Code MCP servers and CLI tools.** Automatically
activates the right credentials per project, with a local-first encrypted vault
and optional zero-knowledge sync.

> Status: **0.1.0 preview** — the architecture and adapter SDK are stable.
> API surface may still change before 1.0.

---

## The problem

Claude Code can connect to dozens of MCP servers — GitHub, Supabase, Vercel,
Stripe, Cloudflare, Replicate, Atlassian, and so on. Each one stores a single
set of credentials globally. If you work across multiple employers,
client projects, or personas, switching the "active" account means juggling
shell env vars, config files, and browser logins. Worse, it's easy to push
to the wrong GitHub account or run a destructive Supabase migration against
the wrong project.

**connector-manager** fixes this by making the active credential set a
function of the current *project*, not a function of your global shell state.

## How it works (the 60-second version)

1. You create **profiles** in an encrypted vault: `github-cli:work`,
   `github-cli:personal`, `supabase:staging`, `vercel:client-a`, etc.
2. Each project declares the **roles** it needs in a checked-in
   `.connectors.yaml` (e.g. "I need a `github` role and a `db` role").
3. You **bind** roles → profiles locally, per project. Bindings are *not*
   committed — each developer's bindings are their own.
4. On Claude Code session start (or `cm activate` from any shell), the CLI
   resolves the project's roles, asks each adapter to materialize the right
   credentials, and writes a session-scoped `env.json`.
5. MCP servers and CLIs pick up the right env vars / config dirs and run
   under the right identity — with zero risk of bleeding credentials
   between projects.

See [`docs/SPEC.md`](docs/SPEC.md) for the full design and
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the diagrams.

## Quick start (fully local, no cloud)

```bash
# 1. Install the CLI globally
npm i -g @connector-manager/cli

# 2. Initialize (pick passphrase mode for the simplest local setup)
cm init

# 3. Add a couple of profiles
cm login github-cli work
cm login vercel-cli client-a

# 4. In your project, declare the roles you need
cat > .connectors.yaml <<'YAML'
version: 1
roles:
  - id: github
    connector: github-cli
  - id: vercel
    connector: vercel-cli
YAML

# 5. Bind this project's roles to the profiles you want
cm bind github github-cli:work
cm bind vercel vercel-cli:client-a

# 6. Check
cm status

# 7. Install the Claude Code plugin (see below) — from now on, opening Claude
#    Code in this directory automatically activates those profiles.
```

## Install the Claude Code plugin

The plugin is a thin wrapper that ships a `SessionStart:startup` hook plus
slash commands.

```bash
# From the Claude Code marketplace (preferred, once published):
/plugin install connector-manager

# Or locally from a clone:
/plugin install ./packages/plugin
```

Slash commands added:

| command           | purpose                                         |
|-------------------|-------------------------------------------------|
| `/cm`             | top-level help + current status                 |
| `/cm-status`      | show the current project's bindings             |
| `/cm-list`        | list profiles                                   |
| `/cm-use a b`     | bind role `a` to profile `b` here              |
| `/cm-bind a b`    | alias for `/cm-use`                             |
| `/cm-login`       | prints the terminal command to add a profile    |
| `/cm-doctor`      | diagnose vault / bindings / adapter health      |

## Packages

```
packages/
  core/                 — data model, vault, resolver, adapter SDK
  adapters/
    github-cli/         — GitHub CLI (gh) adapter
    vercel-cli/         — Vercel token adapter
    supabase/           — Supabase adapter
    replicate/          — Replicate API-token adapter
    stripe/             — Stripe API-key adapter (prefers restricted keys)
    cloudflare/         — Cloudflare API-token adapter
    index/              — bundle of the above, for the default CLI
  cli/                  — `cm` binary
  plugin/               — Claude Code plugin (plugin.json, commands, hooks)
```

## Writing your own adapter

See [`docs/ADAPTERS.md`](docs/ADAPTERS.md). The adapter interface is ~40 lines
of TypeScript — implement `login`, `activate`, and (optionally) `test`, and
your connector is first-class in the CLI and the plugin.

## Security

See [`SECURITY.md`](SECURITY.md) for the threat model and
[`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md) for the self-audit.

Headlines:

- Credentials are always stored AES-256-GCM encrypted at rest.
- Master key lives in the OS keychain, or is derived from a passphrase using
  scrypt (N=2^17, r=8, p=1). Passphrase mode is the default because it has no
  native dependencies.
- Secrets never leave the local machine unless the user explicitly enables
  sync, and even then they are client-side encrypted with a user-held
  passphrase before upload (zero-knowledge).
- Adapters never log tokens; the plugin's session-start hook reports which
  roles were activated but **never** the credential values.
- All vault files are written with mode `0600`; the state directory with `0700`.

## License

MIT. See [`LICENSE`](LICENSE).
