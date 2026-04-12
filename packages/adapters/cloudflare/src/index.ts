import type { Adapter, Profile, ActivationResult, LoginContext } from "@connector-manager/core";

/**
 * cloudflare adapter
 *
 * Auth flavor: env-var. Wrangler and the Cloudflare MCP honor
 * CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. API tokens at
 * https://dash.cloudflare.com/profile/api-tokens.
 */
export const cloudflareAdapter: Adapter = {
  id: "cloudflare",
  displayName: "Cloudflare",
  kinds: ["cloudflare-api-token"],
  authFlavor: "env-var",
  supportsHotSwap: true,

  async login(ctx: LoginContext, { name }) {
    const token = (await ctx.promptText("Paste a Cloudflare API token", { secret: true })).trim();
    if (!token) throw new Error("empty token");
    const accountId = (await ctx.promptText("Cloudflare account ID (optional)")).trim();
    const probe = await probeToken(token);
    if (!probe.ok) throw new Error(`Cloudflare token rejected: ${probe.error}`);
    return {
      connector: "cloudflare",
      name,
      kind: "cloudflare-api-token",
      createdAt: new Date().toISOString(),
      data: { token, ...(accountId ? { accountId } : {}) },
    };
  },

  async activate(profile: Profile, ctx): Promise<ActivationResult> {
    const token = String(profile.data["token"] ?? "");
    const accountId = profile.data["accountId"];
    const set: Record<string, string> = { CLOUDFLARE_API_TOKEN: token };
    if (typeof accountId === "string" && accountId) {
      set["CLOUDFLARE_ACCOUNT_ID"] = accountId;
    }
    return {
      role: ctx.role,
      profile: `${profile.connector}:${profile.name}`,
      ready: true,
      envDelta: { set, unset: [] },
      files: [],
    };
  },

  async test(profile) {
    const token = String(profile.data["token"] ?? "");
    const res = await probeToken(token);
    return res.ok
      ? { ok: true, messages: ["token valid"] }
      : { ok: false, messages: [res.error] };
  },
};

async function probeToken(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", {
      headers: { authorization: `Bearer ${token}`, "user-agent": "connector-manager" },
    });
    if (!res.ok) return { ok: false, error: `status ${res.status}` };
    const body = (await res.json()) as { success?: boolean };
    return body.success ? { ok: true } : { ok: false, error: "token verification failed" };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export default cloudflareAdapter;
