# Security audit plan

This document describes the **layered audit strategy** for connector-manager.
It combines continuous automated checks (free, running on every push) with
a plan for third-party review before 1.0.

| Layer | Tool | Runs | Covers |
|---|---|---|---|
| 1 | [CodeQL](../.github/workflows/codeql.yml) | push + weekly | JS/TS security + quality queries |
| 2 | [Semgrep](../.github/workflows/semgrep.yml) | push + weekly | OWASP Top 10, secrets, crypto anti-patterns |
| 3 | [OpenSSF Scorecard](../.github/workflows/scorecard.yml) | push + weekly | supply-chain posture (pinned deps, signed commits, branch protection, etc.) |
| 4 | [Dependabot](../.github/dependabot.yml) | weekly | npm + github-actions dep CVEs |
| 5 | [Fuzz harness](../scripts/fuzz-vault.mjs) | push + daily | deserializer crashes, round-trip correctness, 1-bit-flip detection, wrong-key rejection |
| 6 | [Unit tests incl. KAT](../packages/core/src/vault) | push | frozen byte layout, AAD composition, every code path |
| 7 | [Self-audit](#self-audit-010) | per release | human review of the above |
| 8 | **External crypto audit** | before 1.0 | see [§ External audit plan](#external-audit-plan) |

## Automated results

After the workflows land, this section will link to:

- CodeQL results: `https://github.com/VisionAIx/connector-manager/security/code-scanning`
- Scorecard badge: `https://api.securityscorecards.dev/projects/github.com/VisionAIx/connector-manager/badge`
- Semgrep SARIF in the same code-scanning tab
- Fuzz runs in Actions → `fuzz`

## Self-audit (0.1.0)

This is a deliberate self-review. It is **not** a substitute for a
third-party audit — see § External audit plan below.

### Assumptions audited

1. **No secret value reaches disk in plaintext.**
2. **No secret value reaches the Claude Code transcript.**
3. **Wrong key → vault read fails loudly, not silently.**
4. **Adapter code cannot accidentally leak a token via stdout.**
5. **Session env is not exposed to unrelated processes.**

### Findings

#### ✅ Plaintext-at-rest: clean

- `EncryptedFileBackend.save` never writes the plaintext `VaultRecord`
  to disk — it is `JSON.stringify`d into a Buffer, immediately passed
  to AES-256-GCM, and serialized.
- The temp-file swap (`.tmp.<pid>.<ts>` → rename) preserves mode
  `0600` on both the temp and the final file.
- The previous vault is renamed to `vault.enc.backup`, which **is**
  still ciphertext — no plaintext at rest even in the backup.

#### ✅ Key material in memory: minimized

- `PassphraseKeySource` holds the derived key only in a class field;
  it is `Uint8Array#fill(0)`-zeroed on `forget()`.
- `KeychainKeySource` caches at most one copy and zeroes it on
  `remove()`.
- `StaticKeySource` is marked "test only" in its `describe()` output.

**Caveat:** Node does not guarantee heap memory is zeroed even after
`fill(0)`. This mitigation raises the bar for a naive memory scrape
but does not defeat a live attacker with ptrace.

#### ✅ Transcript leakage: no secret values

- The SessionStart hook (`hooks/session-start.mjs`) writes only
  role/profile names and env *keys* to `additionalContext`:
  `` a.role, a.profile, Object.keys(a.envDelta.set).join(", ") ``.
- `cmdActivate` prints the same redacted summary in human mode.
- `cmdStatus` never reads the vault payload.
- `cmdList` prints profile names + labels, never the `data` field's contents.
- **Asserted** in `scripts/e2e-smoke.mjs` (steps 6 & 7).

#### ✅ Adapter stdout: no accidents

Every built-in adapter writes to `stdout`/`stderr` only through
thrown `Error`s or explicit `console.error` strings that don't
reference the token variable.

#### ✅ Vault integrity: tamper-evident

- GCM tag detects ciphertext bit-flips (verified by 5,000-iteration
  flip fuzzer in `scripts/fuzz-vault.mjs`).
- Magic + version + salt are bound into the AAD; any rewrite of the
  header fails the tag check.
- Wrong key fails with `VaultIntegrityError`, not a silent
  empty-vault return.

#### ⚠ Mode 0600 on Windows: limited

POSIX file modes are not strictly enforced on Windows. On NTFS,
`chmod 0600` translates to a weaker "read-only" bit. The vault is
still protected by the user's profile ACL, but a concurrent user on
the same machine can read the file.

**Mitigation:** on Windows, the OS keychain key source is strongly
recommended since the Credential Manager applies its own user-scoped
protection (DPAPI) that file-ACLs cannot bypass.

#### ⚠ Session env inheritance

When `cm exec -- <cmd>` runs a child process, the child inherits the
entire merged env map. This is the same semantics as `direnv` and
`op run` — correct behavior — but users should understand that
`cm exec` is transitive.

#### ⚠ `CM_VAULT_PASSPHRASE` env source

The passphrase source falls back to reading `CM_VAULT_PASSPHRASE`
if the stdin prompt can't be shown. Convenient for CI but the
passphrase becomes visible to any process in the same user scope.
Documented as CI-only; prefer the keychain source or `CM_VAULT_KEY`
(a 32-byte random key, not a low-entropy password) for production.

#### ✅ KDF parameters reviewed

`scrypt(N=2¹⁷, r=8, p=1, maxmem=256MiB)` is above the modern
recommendation (RFC 7914 suggests `N≥2¹⁴` for interactive use).
Derivation takes ~0.5–1s on a 2024-era laptop — a deliberate cost
that limits brute-force to ~1–2 unlocks per second.

#### ✅ No network calls unless user-triggered

grep for `fetch(` across `packages/core` and `packages/cli`:
**zero hits**. All network calls are in adapter code, and each
adapter's network call is gated by `login` or `test`, both of which
are user-initiated.

#### ✅ No telemetry

grep for `analytics`, `posthog`, `segment`, `datadog`, `mixpanel`,
`sentry`: **zero hits**.

## External audit plan

### Phase 1 — free community review (0.1.x → 0.2.0)

1. **Open "Security review" GitHub Discussion** linking to
   `SECURITY.md`, `crypto.ts`, and this document. Invite public
   scrutiny.
2. **Submit to OpenSSF Best Practices** (`bestpractices.coreinfrastructure.org`)
   and aim for the Silver or Gold badge. Free, takes ~an afternoon
   to self-certify.
3. **Post the crypto primitives to `crypto.stackexchange.com`** for
   composition review (AAD content, key separation, scrypt parameters).
4. **Apply to OSS-Fuzz** for continuous coverage-guided fuzzing.
   Free for OSS projects.

### Phase 2 — paid third-party audit (before 1.0)

We will engage a reputable OSS-friendly firm for a scoped crypto
review. Candidates (alphabetical, no endorsement implied):

- **Cure53** — extensive OSS portfolio, strong JS/web-crypto track
  record.
- **NCC Group** (formerly iSEC Partners) — deep cryptographic
  engineering bench.
- **Trail of Bits** — known for Sigstore/npm ecosystem audits.

Scope of the engagement:

1. `packages/core/src/vault/crypto.ts` — AEAD + KDF composition.
2. `packages/core/src/vault/file-backend.ts` — atomic-write and
   backup policy.
3. `packages/core/src/vault/key-sources.ts` — key lifetime and
   zeroization.
4. `packages/core/src/resolver.ts` — scope-dir isolation and env-delta
   minimization.
5. Threat-model validation of `SECURITY.md`.
6. Spot-check of any adapter flagged by automated tools.

Budget estimate: $15–40k USD depending on firm and scope. The plan
is to open a public funding page once the project hits a first
adoption milestone (500 GitHub stars or 10k weekly npm installs).

Once the audit lands, the findings will be published — redacted for
active vulnerabilities under embargo — to `docs/AUDIT-<year>.md`.

## Reporting a new vulnerability

Please use GitHub Security Advisories rather than public issues:
<https://github.com/VisionAIx/connector-manager/security/advisories/new>
