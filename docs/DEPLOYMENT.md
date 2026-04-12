# Deployment

connector-manager is **local-first**. A normal install needs no network
service, no external database, no auth provider, and no cloud account.

## Option A — Fully local (recommended default)

```bash
npm i -g @connector-manager/cli
cm init         # pick [2] passphrase when prompted
cm --version
```

Everything lives under `~/.connector-manager/`:

```
~/.connector-manager/
├── config.json           # key source choice
├── vault.enc             # encrypted profile vault
├── vault.enc.backup      # previous version (atomic replace)
├── bindings.json         # per-project role→profile map
├── adopted-mcps.json     # MCP entries rewritten via `cm adopt`
└── run/<sessionId>/      # session-scoped env + manifest (mode 0700)
    ├── manifest.json
    └── env.json          # mode 0600
```

### Installing the Claude Code plugin

From a local clone:

```
/plugin install ./packages/plugin
```

Or from a marketplace (once published):

```
/plugin install connector-manager
```

The plugin's `SessionStart:startup` hook invokes `cm activate`, which
must be on your `PATH`. If `cm` isn't found, the hook emits a friendly
warning rather than failing the session.

### Cleaning up stale run directories

Add a weekly cron (or scheduled task on Windows) that prunes run dirs
older than 7 days:

```bash
# Linux/macOS
find ~/.connector-manager/run -maxdepth 1 -mindepth 1 -type d -mtime +7 -exec rm -rf {} +
```

## Option B — Local + keychain key source

If you install the optional native dep, `cm` stores the vault master
key in your OS keychain, so you never need to enter a passphrase.

```bash
npm i -g @connector-manager/cli @napi-rs/keyring
cm init      # pick [1] OS keychain
```

Supported:

- macOS Keychain
- Windows Credential Manager
- Linux libsecret (GNOME Keyring / KWallet)

## Option C — CI / automation

Set `CM_VAULT_KEY` (base64, 32 bytes) in the CI environment. Never
store this value in code.

```yaml
# GitHub Actions example
env:
  CM_VAULT_KEY: ${{ secrets.CM_VAULT_KEY }}
steps:
  - run: cm init --json   # idempotent; picks up key from env
  - run: cm activate --project $PWD
  - run: cm exec -- npm run integration-test
```

## Option D — Self-hosted sync (optional)

Sync is disabled by default. If you want cross-device profile sync,
see `docs/SYNC.md` for the Supabase schema + RLS policies. The sync
client:

- Encrypts blobs **client-side** with a sync-specific passphrase
  before upload.
- Supabase only sees ciphertext + row metadata; it cannot decrypt.
- Compromise of the Supabase project leaks ciphertext blobs and
  approximate update timestamps, nothing more.

You can host it yourself on a free-tier Supabase project or on the
Vercel Marketplace's Supabase integration.

## Upgrading

```bash
npm update -g @connector-manager/cli
cm doctor    # verifies vault integrity, adapter wiring, and token health
```

The vault file format (`CMVAULT\x00` magic, 1-byte version) is
versioned; future CLI releases will migrate in place when needed.
