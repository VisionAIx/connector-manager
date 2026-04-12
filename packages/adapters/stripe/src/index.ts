import type { Adapter, Profile, ActivationResult, LoginContext } from "@connector-manager/core";

/**
 * stripe adapter
 *
 * Auth flavor: env-var. The Stripe MCP and CLI honor STRIPE_API_KEY / STRIPE_SECRET_KEY.
 * Restricted keys are strongly recommended — the adapter detects them and
 * surfaces a warning if a live "sk_live_" root key is used.
 */
export const stripeAdapter: Adapter = {
  id: "stripe",
  displayName: "Stripe",
  kinds: ["stripe-api-key"],
  authFlavor: "env-var",
  supportsHotSwap: true,

  async login(ctx: LoginContext, { name }) {
    const key = (await ctx.promptText("Paste a Stripe API key (rk_* restricted key recommended)", { secret: true })).trim();
    if (!key) throw new Error("empty key");
    if (!/^(sk_|rk_|pk_)/.test(key)) {
      throw new Error("key must start with sk_, rk_, or pk_");
    }
    const probe = await probeKey(key);
    if (!probe.ok) throw new Error(`Stripe key rejected: ${probe.error}`);
    const warnings: string[] = [];
    if (key.startsWith("sk_live_")) {
      warnings.push("Live secret key detected — strongly prefer a restricted (rk_) key.");
    }
    return {
      connector: "stripe",
      name,
      kind: "stripe-api-key",
      createdAt: new Date().toISOString(),
      label: probe.accountName,
      data: { token: key, accountName: probe.accountName, warnings },
    };
  },

  async activate(profile: Profile, ctx): Promise<ActivationResult> {
    const key = String(profile.data["token"] ?? "");
    return {
      role: ctx.role,
      profile: `${profile.connector}:${profile.name}`,
      ready: true,
      envDelta: {
        set: { STRIPE_API_KEY: key, STRIPE_SECRET_KEY: key },
        unset: [],
      },
      files: [],
      ...(Array.isArray(profile.data["warnings"]) && (profile.data["warnings"] as string[]).length > 0
        ? { notes: profile.data["warnings"] as string[] }
        : {}),
    };
  },

  async test(profile) {
    const key = String(profile.data["token"] ?? "");
    const res = await probeKey(key);
    return res.ok
      ? { ok: true, messages: [`authenticated as ${res.accountName}`] }
      : { ok: false, messages: [res.error] };
  },
};

async function probeKey(key: string): Promise<{ ok: true; accountName: string } | { ok: false; error: string }> {
  try {
    const res = await fetch("https://api.stripe.com/v1/account", {
      headers: { authorization: `Bearer ${key}`, "user-agent": "connector-manager" },
    });
    if (!res.ok) return { ok: false, error: `status ${res.status}` };
    const body = (await res.json()) as { business_profile?: { name?: string }; id?: string };
    return { ok: true, accountName: body.business_profile?.name ?? body.id ?? "unknown" };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export default stripeAdapter;
