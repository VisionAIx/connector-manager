import type { Adapter, Profile, ActivationResult, LoginContext } from "@connector-manager/core";

/**
 * replicate adapter
 *
 * Auth flavor: env-var (REPLICATE_API_TOKEN). Tokens from
 * https://replicate.com/account/api-tokens.
 */
export const replicateAdapter: Adapter = {
  id: "replicate",
  displayName: "Replicate",
  kinds: ["replicate-token"],
  authFlavor: "env-var",
  supportsHotSwap: true,

  async login(ctx: LoginContext, { name }) {
    const token = (await ctx.promptText("Paste a Replicate API token (r8_...)", { secret: true })).trim();
    if (!token) throw new Error("empty token");
    if (!token.startsWith("r8_")) throw new Error("expected token beginning with 'r8_'");
    const probe = await probeToken(token);
    if (!probe.ok) throw new Error(`Replicate token rejected: ${probe.error}`);
    return {
      connector: "replicate",
      name,
      kind: "replicate-token",
      createdAt: new Date().toISOString(),
      label: probe.username,
      data: { token, username: probe.username },
    };
  },

  async activate(profile: Profile, ctx): Promise<ActivationResult> {
    const token = String(profile.data["token"] ?? "");
    return {
      role: ctx.role,
      profile: `${profile.connector}:${profile.name}`,
      ready: true,
      envDelta: { set: { REPLICATE_API_TOKEN: token }, unset: [] },
      files: [],
    };
  },

  async test(profile) {
    const token = String(profile.data["token"] ?? "");
    if (!token) return { ok: false, messages: ["missing token"] };
    const res = await probeToken(token);
    return res.ok
      ? { ok: true, messages: [`authenticated as ${res.username}`] }
      : { ok: false, messages: [res.error] };
  },
};

async function probeToken(token: string): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  try {
    const res = await fetch("https://api.replicate.com/v1/account", {
      headers: { authorization: `Bearer ${token}`, "user-agent": "connector-manager" },
    });
    if (!res.ok) return { ok: false, error: `status ${res.status}` };
    const body = (await res.json()) as { username?: string };
    return { ok: true, username: body.username ?? "unknown" };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export default replicateAdapter;
