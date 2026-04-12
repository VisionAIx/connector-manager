import type { Adapter, Profile, ActivationResult, LoginContext } from "@connector-manager/core";

/**
 * supabase adapter
 *
 * Auth flavor: env-var. Supports both the Supabase CLI and the
 * @supabase/mcp-server-supabase MCP, which both honor SUPABASE_ACCESS_TOKEN.
 * Optional per-profile SUPABASE_PROJECT_REF scopes the MCP to a single
 * project (recommended for least-privilege per role).
 *
 * Personal access tokens: https://supabase.com/dashboard/account/tokens
 */
export const supabaseAdapter: Adapter = {
  id: "supabase",
  displayName: "Supabase",
  kinds: ["supabase-pat"],
  authFlavor: "env-var",
  supportsHotSwap: true,

  async login(ctx: LoginContext, { name }) {
    const token = (await ctx.promptText("Paste a Supabase personal access token", { secret: true })).trim();
    if (!token) throw new Error("empty token");
    if (!token.startsWith("sbp_")) {
      throw new Error("expected a token starting with 'sbp_'");
    }
    const projectRef = (await ctx.promptText("Project ref (optional, scopes MCP to this project)")).trim();
    const probe = await probeToken(token);
    if (!probe.ok) throw new Error(`Supabase token rejected: ${probe.error}`);
    return {
      connector: "supabase",
      name,
      kind: "supabase-pat",
      createdAt: new Date().toISOString(),
      label: probe.email,
      data: {
        token,
        email: probe.email,
        ...(projectRef ? { projectRef } : {}),
      },
    };
  },

  async activate(profile: Profile, ctx): Promise<ActivationResult> {
    const token = String(profile.data["token"] ?? "");
    const projectRef = profile.data["projectRef"];
    const set: Record<string, string> = {
      SUPABASE_ACCESS_TOKEN: token,
      SUPABASE_AUTH_TOKEN: token,
    };
    if (typeof projectRef === "string" && projectRef) {
      set["SUPABASE_PROJECT_REF"] = projectRef;
      set["SUPABASE_PROJECT_ID"] = projectRef;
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
    if (!token) return { ok: false, messages: ["missing token"] };
    const res = await probeToken(token);
    return res.ok
      ? { ok: true, messages: [`authenticated as ${res.email}`] }
      : { ok: false, messages: [res.error] };
  },
};

async function probeToken(token: string): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  try {
    const res = await fetch("https://api.supabase.com/v1/organizations", {
      headers: { authorization: `Bearer ${token}`, "user-agent": "connector-manager" },
    });
    if (!res.ok) return { ok: false, error: `status ${res.status}` };
    return { ok: true, email: "(hidden by API)" };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export default supabaseAdapter;
