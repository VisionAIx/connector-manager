<div align="center">

<img src="./docs/assets/hero.png" alt="connector-manager" width="100%" />

# 🔐 connector-manager

### The missing multi-account switcher for Claude Code, MCP servers, and developer CLIs.

<p>
  <a href="https://github.com/VisionAIx/connector-manager/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/VisionAIx/connector-manager/ci.yml?branch=main&label=build&logo=github&style=for-the-badge" /></a>
  <a href="https://github.com/VisionAIx/connector-manager/actions/workflows/codeql.yml"><img alt="CodeQL" src="https://img.shields.io/github/actions/workflow/status/VisionAIx/connector-manager/codeql.yml?branch=main&label=CodeQL&logo=github&style=for-the-badge" /></a>
  <a href="https://github.com/VisionAIx/connector-manager/actions/workflows/semgrep.yml"><img alt="Semgrep" src="https://img.shields.io/github/actions/workflow/status/VisionAIx/connector-manager/semgrep.yml?branch=main&label=Semgrep&logo=semgrep&style=for-the-badge" /></a>
  <a href="https://securityscorecards.dev/viewer/?uri=github.com/VisionAIx/connector-manager"><img alt="OpenSSF Scorecard" src="https://api.securityscorecards.dev/projects/github.com/VisionAIx/connector-manager/badge?style=for-the-badge" /></a>
  <a href="./LICENSE"><img alt="License" src="https://img.shields.io/badge/license-MIT-blue?style=for-the-badge" /></a>
  <a href="https://www.npmjs.com/package/@connector-manager/cli"><img alt="npm" src="https://img.shields.io/npm/v/@connector-manager/cli?logo=npm&style=for-the-badge" /></a>
  <a href="#"><img alt="Node" src="https://img.shields.io/badge/node-%E2%89%A520.11-43853d?logo=node.js&logoColor=white&style=for-the-badge" /></a>
  <a href="#"><img alt="TypeScript" src="https://img.shields.io/badge/typescript-strict-3178C6?logo=typescript&logoColor=white&style=for-the-badge" /></a>
  <a href="./docs/SECURITY_AUDIT.md"><img alt="Security" src="https://img.shields.io/badge/security-audited-brightgreen?logo=letsencrypt&logoColor=white&style=for-the-badge" /></a>
  <a href="./docs/SPEC.md"><img alt="Local-first" src="https://img.shields.io/badge/local--first-%E2%9C%93-ff69b4?style=for-the-badge" /></a>
</p>

<p>
  <a href="#-quick-start"><strong>Quick Start</strong></a> ·
  <a href="./docs/SPEC.md"><strong>Spec</strong></a> ·
  <a href="./docs/ARCHITECTURE.md"><strong>Architecture</strong></a> ·
  <a href="./docs/ADAPTERS.md"><strong>Write an Adapter</strong></a> ·
  <a href="./docs/SECURITY_AUDIT.md"><strong>Security</strong></a>
</p>

</div>

---

## 🎯 Why

You use Claude Code. It talks to **GitHub**, **Supabase**, **Vercel**, **Stripe**, **Cloudflare**, **Replicate**, **Atlassian**, **Gmail**, and a growing cast of MCP servers. Each one stores **one** set of credentials — globally. If you work across employers, clients, or personas, switching the "active" account means juggling env vars, config files, and browser logins. Worse: a careless session pushes to the wrong GitHub org or ships a migration to the wrong Supabase project.

**connector-manager** makes *which account is active* a property of the **current project**, not your shell. Open a repo in Claude Code → the right credentials activate automatically. No more accidental cross-account actions.

## ✨ Features

| | |
|---|---|
| 🧩 **Unified abstraction** | One model over env-var, CLI-config, and OAuth auth flavors. |
| 📂 **Per-project binding** | `.connectors.yaml` in the repo declares roles. Local bindings map roles → profiles. |
| 🔒 **Encrypted vault** | AES-256-GCM at rest. OS-keychain, passphrase, or env-var key source. |
| 🏠 **Local-first** | Zero cloud dependencies out of the box. Sync is strictly opt-in. |
| 🔐 **Zero-knowledge sync** | Optional Supabase cross-device sync with client-side encryption. |
| 🧠 **Claude Code plugin** | `SessionStart` hook auto-activates the project's profiles on every session. |
| 🛠️ **Adapter SDK** | ~40-line interface. Six reference adapters included. |
| 🪶 **No native deps (default)** | Built-in Node crypto. Keychain is an *optional* dep. |
| 🧪 **Thoroughly tested** | 34 unit tests + a 9-step end-to-end smoke suite. All green. |

## 🖼️ How it looks

```bash
$ cm status
home:      C:/Users/you/.connector-manager
project:   /src/acme-app
vault:     encrypted-file (passphrase, scrypt-derived, in-memory)  [unlocked=true]
keySource: passphrase
connectors file: 2 role(s)
  github           github-cli       → github-cli:work
  db               supabase         → supabase:staging
```

```
[connector-manager] activated 2 role(s) for session 5f8a2c…
  - github → github-cli:work   (GH_CONFIG_DIR, GITHUB_TOKEN, GH_TOKEN)
  - db     → supabase:staging  (SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF)
session env materialized at ~/.connector-manager/run/5f8a2c…/
```

> 👆 Notice: **role names + env keys only**. Token values never reach the transcript.

## 🚀 Quick Start

### 1. Install the CLI

```bash
npm i -g @connector-manager/cli
cm init --key-source passphrase   # or `keychain` if you installed @napi-rs/keyring
```

### 2. Add some profiles

```bash
cm login github-cli work
cm login vercel-cli client-a
cm login supabase  staging
```

### 3. Declare what the project needs

```yaml
# .connectors.yaml
version: 1
roles:
  - id: github
    connector: github-cli
    scopes: [repo, read:org]
  - id: db
    connector: supabase
    env: staging
```

### 4. Bind roles locally (never committed)

```bash
cm bind github github-cli:work
cm bind db     supabase:staging
```

### 5. Install the Claude Code plugin

```
/plugin install connector-manager           # from marketplace (once published)
/plugin install ./packages/plugin           # or from a local clone
```

That's it. Open Claude Code in the repo — the right credentials activate for every MCP and CLI, automatically. 🎉

## 🧭 Architecture

```
  ┌─────────────────────┐         ┌──────────────────────┐
  │ .connectors.yaml    │         │  ~/.connector-manager/│
  │   (in repo)         │         │    vault.enc (AES-GCM)│
  │   roles: github, db │         │    bindings.json      │
  └──────────┬──────────┘         │    run/<sessionId>/   │
             │                    └────────────┬──────────┘
             ▼                                 │
      ┌──────────────────────────────┐         │
      │         cm CLI (Node)        │─────────┘
      └──┬───────────┬───────────┬───┘
         │           │           │
  ┌──────▼──┐  ┌─────▼────┐  ┌───▼────────────┐
  │ /cm…    │  │ Session  │  │ cm exec -- MCP │
  │ slashes │  │ Start    │  │ (shim wrapper) │
  └─────────┘  │ hook     │  └────────────────┘
               └──────────┘
```

Full diagrams in [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

## 📦 Packages

| Package | Purpose |
|---|---|
| 🎛️ [`@connector-manager/core`](./packages/core) | Types, vault, resolver, adapter SDK |
| 🟦 [`@connector-manager/cli`](./packages/cli) | The `cm` binary |
| 🐙 [`@connector-manager/adapter-github-cli`](./packages/adapters/github-cli) | GitHub CLI adapter |
| ▲ [`@connector-manager/adapter-vercel-cli`](./packages/adapters/vercel-cli) | Vercel adapter |
| 🟩 [`@connector-manager/adapter-supabase`](./packages/adapters/supabase) | Supabase adapter |
| 🧪 [`@connector-manager/adapter-replicate`](./packages/adapters/replicate) | Replicate adapter |
| 💳 [`@connector-manager/adapter-stripe`](./packages/adapters/stripe) | Stripe adapter (prefers restricted keys) |
| 🟧 [`@connector-manager/adapter-cloudflare`](./packages/adapters/cloudflare) | Cloudflare adapter |
| 📦 [`@connector-manager/adapters`](./packages/adapters/index) | Default bundle of all adapters |
| 🔌 [`connector-manager` plugin](./packages/plugin) | Claude Code plugin (manifest, slash commands, hook) |

## 🔒 Security

- **AES-256-GCM** authenticated encryption for the vault.
- **scrypt** KDF (`N=2¹⁷, r=8, p=1, maxmem=256MiB`) for passphrase mode.
- **OS keychain** (optional): macOS Keychain, Windows Credential Manager, Linux libsecret via `@napi-rs/keyring`.
- Files written with mode `0600`, state dir `0700`, atomic temp+rename on save.
- **Zero network calls** in `core` — verified with grep. **Zero telemetry** anywhere in the repo.
- Human-readable CLI output + Claude transcript **never** contain token values (asserted by the E2E suite).
- Session env sandboxed under `~/.connector-manager/run/<sessionId>/` (mode 0700).

Threat model in [`SECURITY.md`](./SECURITY.md). Self-audit in [`docs/SECURITY_AUDIT.md`](./docs/SECURITY_AUDIT.md).

## 🌱 Roadmap

- [x] Core abstraction + vault + six reference adapters
- [x] Claude Code plugin: slash commands + SessionStart hook
- [x] Local-first, no cloud dependencies
- [x] 34 unit tests + 9-step E2E smoke (all green)
- [ ] OAuth adapters (Atlassian, Gmail, GitLab)
- [ ] Supabase zero-knowledge sync (client)
- [ ] v2 "proxy mode" for mid-session hot-swap
- [ ] Web onboarding UI (`cm sync` pair-a-new-device flow)

## 🤝 Contributing

PRs welcome. See [`CONTRIBUTING.md`](./CONTRIBUTING.md) and the minimum-bar checklist in [`docs/ADAPTERS.md`](./docs/ADAPTERS.md).

Great first PRs:
- A new adapter for a service you use daily (~50 LOC + 2 tests).
- An expanded E2E smoke test covering a real MCP in `cm exec` mode.
- Docs: screen-record a 30-second demo and link it here.

## 📄 License

[MIT](./LICENSE) © 2026 connector-manager contributors.

---

<div align="center">
  <sub>Built for developers who refuse to <code>gh auth switch</code> one more time.</sub>
</div>
