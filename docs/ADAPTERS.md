# Writing an adapter

An adapter is a small module that teaches connector-manager how to
**log in** to, **activate**, and **test** a single connector. All six
built-in adapters follow this interface.

## Interface

```ts
import type { Adapter, Profile, ActivationResult, LoginContext } from "@connector-manager/core";

export const myAdapter: Adapter = {
  id: "my-service",           // stable, kebab-case
  displayName: "My Service",
  kinds: ["my-service-token"],
  authFlavor: "env-var",       // "env-var" | "cli" | "oauth"
  supportsHotSwap: true,

  async login(ctx: LoginContext, { name }) {
    const token = (await ctx.promptText("Paste a token", { secret: true })).trim();
    if (!token) throw new Error("empty token");
    return {
      connector: "my-service",
      name,
      kind: "my-service-token",
      createdAt: new Date().toISOString(),
      data: { token },
    };
  },

  async activate(profile, ctx): Promise<ActivationResult> {
    return {
      role: ctx.role,
      profile: `${profile.connector}:${profile.name}`,
      ready: true,
      envDelta: { set: { MY_SERVICE_TOKEN: String(profile.data.token) }, unset: [] },
      files: [],
    };
  },

  async test(profile) {
    const token = String(profile.data.token ?? "");
    const res = await fetch("https://api.my-service.example/v1/whoami", {
      headers: { authorization: `Bearer ${token}`, "user-agent": "connector-manager" },
    });
    return res.ok
      ? { ok: true, messages: ["token valid"] }
      : { ok: false, messages: [`status ${res.status}`] };
  },
};
```

## Rules

1. **Never log secret values.** Not to stdout, not to stderr, not to
   telemetry. If you need to surface a username, call a read-only
   identity endpoint during `login` and store the echoed username.
2. **Scoped files only.** Any files the adapter writes belong under
   `ctx.scopeDir` (session sandbox). Never write to the user's home
   dir or the project dir.
3. **Probe endpoints are read-only.** `test()` should hit an identity
   endpoint — `/user`, `/account`, `/whoami` — not a data endpoint.
   This is both a safety rule and a rate-limit courtesy.
4. **Env-delta purity.** The values set in `envDelta.set` are the
   *only* way your credentials reach the downstream MCP/CLI.
   Don't rely on global mutation of `process.env`.
5. **No native deps.** Adapters must install and run on any Node
   20.11+ machine without a C++ toolchain.

## Three auth flavors

- **env-var** — by far the simplest. Put tokens in `envDelta.set`, done.
  Reference: `packages/adapters/replicate`.
- **cli** — the connector's CLI stores config in a directory. Set the
  config-dir env var per-session so every adapter-owned config lives
  under `scopeDir/<adapter>/<profile-name>/`. Reference:
  `packages/adapters/github-cli`.
- **oauth** — out of scope for v1. The adapter interface already has
  `supportsHotSwap`; v2 will add `refreshTokens` and a proxy-mode hook.

## Trust model

- A built-in adapter in this repo is vetted by the maintainers.
- A community adapter installed via `npm` runs with your full user
  permissions and has access to any profile you pass to it. **Audit
  adapter source before installing.**
- The core loads adapters explicitly — nothing is auto-discovered from
  `node_modules`. A user must import and register an adapter (or use
  the `@connector-manager/adapters` bundle).

## Testing your adapter

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { myAdapter } from "./index.js";

describe("my-service adapter", () => {
  it("activate emits the expected env", async () => {
    const profile = {
      connector: "my-service",
      name: "work",
      kind: "my-service-token",
      createdAt: new Date().toISOString(),
      data: { token: "t123" },
    };
    const result = await myAdapter.activate(profile, {
      scopeDir: "/tmp/x",
      projectPath: "/tmp/proj",
      sessionId: "test",
      role: "svc",
    });
    assert.equal(result.envDelta.set["MY_SERVICE_TOKEN"], "t123");
  });
});
```
