import type { Adapter, Profile, ActivationResult, LoginContext } from "@connector-manager/core";

/**
 * vercel-cli adapter
 *
 * Auth flavor: env-var (VERCEL_TOKEN). The Vercel CLI and MCP honor
 * VERCEL_TOKEN + VERCEL_ORG_ID + VERCEL_PROJECT_ID, so per-profile switching
 * is a clean env-only operation. Tokens are created at
 * https://vercel.com/account/tokens.
 */
export const vercelCliAdapter: Adapter = {
  id: "vercel-cli",
  displayName: "Vercel",
  kinds: ["vercel-token"],
  authFlavor: "env-var",
  supportsHotSwap: true,

  async login(ctx: LoginContext, { name }) {
    const token = (await ctx.promptText("Paste a Vercel access token", { secret: true })).trim();
    if (!token) throw new Error("empty token");
    const orgId = (await ctx.promptText("Vercel team/org ID (optional, leave blank for personal)")).trim();
    const probe = await probeToken(token);
    if (!probe.ok) throw new Error(`Vercel token rejected: ${probe.error}`);
    return {
      connector: "vercel-cli",
      name,
      kind: "vercel-token",
      createdAt: new Date().toISOString(),
      label: probe.username,
      data: {
        token,
        username: probe.username,
        ...(orgId ? { orgId } : {}),
      },
    };
  },

  async activate(profile: Profile, ctx): Promise<ActivationResult> {
    const token = String(profile.data["token"] ?? "");
    const orgId = profile.data["orgId"];
    const set: Record<string, string> = { VERCEL_TOKEN: token };
    if (typeof orgId === "string" && orgId) set["VERCEL_ORG_ID"] = orgId;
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
    if (!token) return { ok: false, messages: ["missing token"] };
    const res = await probeToken(token);
    return res.ok
      ? { ok: true, messages: [`authenticated as ${res.username}`] }
      : { ok: false, messages: [res.error] };
  },
};

async function probeToken(token: string): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  try {
    const res = await fetch("https://api.vercel.com/v2/user", {
      headers: { authorization: `Bearer ${token}`, "user-agent": "connector-manager" },
    });
    if (!res.ok) return { ok: false, error: `status ${res.status}` };
    const body = (await res.json()) as { user?: { username?: string } };
    return { ok: true, username: body.user?.username ?? "unknown" };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export default vercelCliAdapter;
