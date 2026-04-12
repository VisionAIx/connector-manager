import type { Adapter } from "../adapter.js";
import type { Profile, ActivationResult } from "../types.js";

/** Simple scripted adapter for tests. */
export function createFakeAdapter(opts: {
  id: string;
  kind?: string;
  flavor?: "env-var" | "cli" | "oauth";
  activateImpl?: (profile: Profile) => Promise<ActivationResult> | ActivationResult;
}): Adapter {
  const id = opts.id;
  const kind = opts.kind ?? "fake";
  const adapter: Adapter = {
    id,
    displayName: `Fake ${id}`,
    kinds: [kind],
    authFlavor: opts.flavor ?? "env-var",
    async login(_ctx, { name }) {
      return {
        connector: id,
        name,
        kind,
        createdAt: new Date().toISOString(),
        data: { token: `fake-${name}-token` },
      };
    },
    async activate(profile, ctx) {
      if (opts.activateImpl) return opts.activateImpl(profile);
      return {
        role: ctx.role,
        profile: `${profile.connector}:${profile.name}` as const,
        ready: true,
        envDelta: {
          set: { [`${id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_TOKEN`]: String(profile.data["token"] ?? "") },
          unset: [],
        },
        files: [],
      };
    },
  };
  return adapter;
}
