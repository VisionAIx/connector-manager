# Self-audit (0.1.0)

This is a deliberate self-review. It is **not** a substitute for a
third-party audit — see `SECURITY.md` for how to report issues.

## Assumptions audited

1. **No secret value reaches disk in plaintext.**
2. **No secret value reaches the Claude Code transcript.**
3. **Wrong key → vault read fails loudly, not silently.**
4. **Adapter code cannot accidentally leak a token via stdout.**
5. **Session env is not exposed to unrelated processes.**

## Findings

### ✅ Plaintext-at-rest: clean

- `EncryptedFileBackend.save` never writes the plaintext `VaultRecord`
  to disk — it is `JSON.stringify`d into a Buffer, immediately passed
  to AES-256-GCM, and serialized.
- The temp-file swap (`.tmp.<pid>.<ts>` → rename) preserves mode
  `0600` on both the temp and the final file.
- The previous vault is renamed to `vault.enc.backup`, which **is**
  still ciphertext — no plaintext at rest even in the backup.

### ✅ Key material in memory: minimized

- `PassphraseKeySource` holds the derived key only in a class field;
  it is `Uint8Array#fill(0)`-zeroed on `forget()`.
- `KeychainKeySource` caches at most one copy and zeroes it on
  `remove()`.
- `StaticKeySource` is marked "test only" in its `describe()` output.

**Caveat:** Node does not guarantee heap memory is zeroed even after
`fill(0)`. This mitigation raises the bar for a naive memory scrape
but does not defeat a live attacker with ptrace.

### ✅ Transcript leakage: no secret values

- The SessionStart hook (`hooks/session-start.mjs`) writes only
  role/profile names and env *keys* to `additionalContext`:
  `` a.role, a.profile, Object.keys(a.envDelta.set).join(", ") ``.
- `cmdActivate` prints the same redacted summary in human mode.
- `cmdStatus` never reads the vault payload — it uses
  `vault.backend.isUnlocked()` and the adapters' declared connector
  names only.
- `cmdList` prints profile names + labels, never the `data` field's
  contents. `format.ts::redact` exists for future use.

**Verified:** grep for `console.log(.*token)` across packages returns
only adapter `login` code paths that don't log tokens (they prompt
and return them in the profile object).

### ✅ Adapter stdout: no accidents

Every built-in adapter writes to `stdout`/`stderr` only through
thrown `Error`s or explicit `console.error` strings that don't
reference the token variable. The GitHub adapter's `logout`
instruction includes a URL but no token.

### ✅ Vault integrity: tamper-evident

- GCM tag detects ciphertext bit-flips (see `crypto.test.ts §
  "detects bit-flip"`).
- Magic + version + salt are bound into the AAD; any rewrite of the
  header fails the tag check.
- Wrong key fails with `VaultIntegrityError`, not a silent
  empty-vault return.

### ⚠ Mode 0600 on Windows: limited

POSIX file modes are not strictly enforced on Windows. On NTFS,
`chmod 0600` translates to a weaker "read-only" bit. The vault is
still protected by the user's profile ACL, but a concurrent user on
the same machine can read the file. This is called out in
`docs/DEPLOYMENT.md`.

**Mitigation:** on Windows, using the OS keychain key source is
strongly recommended since the Credential Manager applies its own
user-scoped protection (DPAPI) that ACLs cannot bypass.

### ⚠ Session env inheritance

When `cm exec -- <cmd>` runs a child process, the child inherits the
entire merged env map. If that child spawns other processes, they
inherit too. This is the same semantics as `direnv` and `op run`,
and it is the correct behavior — but users should understand that
`cm exec` is transitive.

**Documented in** `docs/SECURITY_AUDIT.md` (this file) and
`docs/DEPLOYMENT.md` § Option C.

### ⚠ `CM_VAULT_PASSPHRASE` env source

The passphrase source falls back to reading
`CM_VAULT_PASSPHRASE` if the stdin prompt can't be shown. This is
convenient for CI but means:

1. The passphrase value is visible to any process that can read the
   parent env (same user).
2. It may end up in process listings on some systems (Linux ≥ 4.12
   masks process env in `/proc/<pid>/environ` for non-owners).

**Documented** in `SECURITY.md` as the reason we prefer the keychain
source or `CM_VAULT_KEY` (which is itself a 32-byte random key, not
a low-entropy human password).

### ✅ KDF parameters reviewed

`scrypt(N=2^17, r=8, p=1, maxmem=256MiB)` is above the modern
recommendation (RFC 7914 suggests `N≥2^14` for interactive use).
Derivation takes ~0.5–1s on a 2024-era laptop — a deliberate cost
that also limits `cm` to ~1–2 unlocks per second in a brute-force
scenario.

### ✅ No network calls unless user-triggered

grep for `fetch(` across `packages/core` and `packages/cli`:
**zero hits**. All network calls are in adapter code, and each
adapter's network call is gated by `login` or `test`, both of which
are user-initiated.

### ✅ No telemetry

There is no telemetry code in this repo. grep for `analytics`,
`posthog`, `segment`, `datadog`, `mixpanel`, `sentry`: **zero hits**.

## Open items for a future audit

- [ ] External cryptographer review of `crypto.ts` AAD composition.
- [ ] Fuzz testing of `deserializeBlob` (truncated / oversized
      `kdfLen` / magic mismatch at various byte offsets).
- [ ] Mutation testing of the resolver to confirm `MissingBinding`
      fails fast on every missing-role path.
- [ ] OS-keychain adapter coverage on Linux without `libsecret`
      installed (fallback behavior).
- [ ] Windows-specific test for path canonicalization with case-
      insensitive drive letters.
