# Security

## Reporting a vulnerability

Please report security issues privately by opening a
[GitHub Security Advisory](https://github.com/connector-manager/connector-manager/security/advisories)
or emailing the maintainers listed in `CODEOWNERS`. Do not file public issues
for undisclosed vulnerabilities.

We aim to acknowledge within 72 hours and patch critical issues within 7 days.

## Threat model (summary)

connector-manager holds credentials that — if stolen — grant access to
source-control, cloud providers, and paid APIs. The design targets two
realistic threats:

1. **Local attacker with filesystem read (non-root)** — a stolen laptop
   with a locked screen, a compromised npm package running as your user,
   a backup that leaked, a shared machine.
2. **Remote attacker with vault ciphertext** — in sync-enabled deployments,
   whoever owns the sync backend sees blobs but no plaintext.

The design does **not** defend against:

- **Root / kernel-level compromise** — if an attacker can read your process
  memory, no userspace secret manager can help.
- **Clipboard / shoulder-surf** during `cm login` — you'll be pasting tokens
  and the usual warnings apply.
- **Malicious adapter code** — adapters receive profile data. Only install
  adapters you trust (see `docs/ADAPTERS.md` § "Trust model").

## How credentials are protected

### Encryption

- **Algorithm:** AES-256-GCM (authenticated encryption with 128-bit tag).
- **Nonce:** 12 random bytes per save, via `node:crypto.randomBytes`.
- **AAD:** a JSON header binding the magic, version, salt, and KDF params.
  Tampering with any of these breaks decryption.
- **Serialization:** fixed header (magic + version) followed by salt, nonce,
  tag, and a length-prefixed KDF blob. Any structural mismatch is caught by
  the magic and the GCM tag check.

### Key sources

- **Passphrase** (default) — derived via `scrypt` with parameters
  `N=2^17, r=8, p=1, maxmem=256MiB`. The derived key is held in process
  memory for the lifetime of the `cm` process only.
- **OS keychain** — requires the optional `@napi-rs/keyring` dep. Key is a
  32-byte random blob generated on first use and stored under
  `service=connector-manager` / `account=vault-master-key`. macOS Keychain,
  Windows Credential Manager, and `libsecret` on Linux are all supported.
- **Env** (`CM_VAULT_KEY`) — base64-encoded 32-byte key. For CI/automation
  only; obviously less safe than the above.

### Filesystem hygiene

- `~/.connector-manager` is created mode `0700`.
- Vault files and bindings are written mode `0600`.
- Save is atomic: write to `vault.enc.tmp.<pid>.<ts>`, `rename` previous to
  `vault.enc.backup`, then `rename` new into place.
- Session-scoped env (`~/.connector-manager/run/<sessionId>/env.json`) is
  also `0600`.

### Adapter contract

- Adapters MUST treat profile data as a bag of secrets. They MUST NOT log
  token values, print them to stdout/stderr, include them in error messages,
  or ship them to their own telemetry.
- Adapters MUST NOT persist credentials outside of `scopeDir` (the session
  sandbox). Writes to `scopeDir` are inherited by the session's mode-0700
  directory.
- Adapter probes (`test()`) should hit the connector's "identity" endpoint
  and nothing else, to minimize attack surface.

## Sync (if enabled)

Sync is **disabled by default** and must be explicitly turned on per
machine. When enabled:

- The vault plaintext is encrypted **client-side** with a sync-specific key
  derived from a separate passphrase. The sync server never sees plaintext
  and never sees the master key.
- Supabase RLS (see `docs/SYNC.md`) restricts each row to its owner.
- The server is considered untrusted; compromise of the sync DB only
  reveals ciphertext blobs and metadata (update times, approximate size).

## What we log

Nothing over the network, ever, unless sync is enabled.

`cm` writes human-readable logs to `~/.connector-manager/logs/` (currently
disabled by default). Logs never include secret values — adapter probes
report only success/fail + the identity the connector API echoed back.
