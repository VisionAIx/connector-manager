import { mkdir, writeFile, symlink, rm, access } from "node:fs/promises";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { constants as fsC } from "node:fs";
import type { Adapter, Profile, ActivationResult, LoginContext } from "@connector-manager/core";

/**
 * github-cli adapter
 *
 * Auth flavor: CLI (gh auth). The gh CLI keeps its state in GH_CONFIG_DIR
 * (defaults to ~/.config/gh). We give each profile its own config dir under
 * the vault-root and point the MCP/CLI at it via GH_CONFIG_DIR per session.
 * This means switching is a clean env change, nothing is ever "globally logged in".
 */
export const githubCliAdapter: Adapter = {
  id: "github-cli",
  displayName: "GitHub CLI",
  kinds: ["gh-cli"],
  authFlavor: "cli",
  supportsHotSwap: false,

  async login(ctx: LoginContext, { name }) {
    const configDir = profileConfigDir(ctx.scopeDir, name);
    await mkdir(configDir, { recursive: true, mode: 0o700 });
    const token = await ctx.promptText(
      "Paste a GitHub personal access token (classic or fine-grained)",
      { secret: true },
    );
    if (!token.trim()) throw new Error("empty token");
    await writeFile(join(configDir, "hosts.yml"), renderHostsYml(token.trim(), name), { mode: 0o600 });
    const login = await resolveLogin(token.trim()).catch(() => name);
    return {
      connector: "github-cli",
      name,
      kind: "gh-cli",
      createdAt: new Date().toISOString(),
      data: {
        login,
        configDirTemplate: "<scope>/github-cli/<name>",
        token,
      },
    };
  },

  async activate(profile: Profile, ctx): Promise<ActivationResult> {
    const target = join(ctx.scopeDir, "github-cli", profile.name);
    await mkdir(target, { recursive: true, mode: 0o700 });
    const token = String(profile.data["token"] ?? "");
    const login = String(profile.data["login"] ?? profile.name);
    await writeFile(join(target, "hosts.yml"), renderHostsYml(token, login), { mode: 0o600 });
    return {
      role: ctx.role,
      profile: `${profile.connector}:${profile.name}`,
      ready: true,
      envDelta: {
        set: {
          GH_CONFIG_DIR: target,
          GITHUB_TOKEN: token,
          GH_TOKEN: token,
        },
        unset: [],
      },
      files: [{ path: join(target, "hosts.yml"), purpose: "gh-cli hosts config" }],
    };
  },

  async test(profile) {
    const token = String(profile.data["token"] ?? "");
    if (!token) return { ok: false, messages: ["missing token"] };
    const res = await probeToken(token);
    return res.ok
      ? { ok: true, messages: [`authenticated as ${res.login}`] }
      : { ok: false, messages: [res.error] };
  },

  async logout(profile) {
    const token = String(profile.data["token"] ?? "");
    if (!token) return;
    // Best-effort: PATs can't be revoked via API without the user's password.
    // We just instruct the user where to revoke.
    console.error(
      `gh-cli: please revoke the token at https://github.com/settings/tokens for profile '${profile.name}'`,
    );
  },
};

function profileConfigDir(scopeDir: string, name: string): string {
  return join(scopeDir, "github-cli", name);
}

function renderHostsYml(token: string, user: string): string {
  return [
    "github.com:",
    `  user: ${user}`,
    `  oauth_token: ${token}`,
    "  git_protocol: https",
    "",
  ].join("\n");
}

async function resolveLogin(token: string): Promise<string> {
  const res = await fetch("https://api.github.com/user", {
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "user-agent": "connector-manager",
    },
  });
  if (!res.ok) throw new Error(`GitHub API /user returned ${res.status}`);
  const body = (await res.json()) as { login?: string };
  if (!body.login) throw new Error("GitHub API returned no login");
  return body.login;
}

async function probeToken(token: string): Promise<{ ok: true; login: string } | { ok: false; error: string }> {
  try {
    const login = await resolveLogin(token);
    return { ok: true, login };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export default githubCliAdapter;
