import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { profileId } from "@connector-manager/core";
import { buildContext, ensureInitialized } from "../shared/context.js";
import { parseFlags } from "../shared/flags.js";
import { promptText } from "../shared/prompt.js";

export async function cmdLogin(args: readonly string[]): Promise<number> {
  const flags = parseFlags(args);
  const [connector, nameArg] = flags.positional;
  if (!connector) {
    process.stderr.write("usage: cm login <connector> [name]\n");
    return 2;
  }
  const ctx = await buildContext(args);
  await ensureInitialized(ctx.paths);
  const adapter = ctx.registry.get(connector);
  const name = nameArg ?? (await promptText("Profile name (e.g. work, personal)")).trim();
  if (!name) {
    process.stderr.write("profile name is required\n");
    return 2;
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(name)) {
    process.stderr.write(`name must match [a-z0-9][a-z0-9_-]*\n`);
    return 2;
  }
  const scopeDir = join(ctx.paths.home, "login-scratch", `${Date.now()}`);
  await mkdir(scopeDir, { recursive: true, mode: 0o700 });
  const profile = await adapter.login(
    {
      promptText: (label: string, o?: { secret?: boolean }) => promptText(label, o ?? {}),
      openBrowser: async (url: string) => {
        process.stdout.write(`\nopen this URL in a browser: ${url}\n`);
      },
      scopeDir,
      env: process.env,
    },
    { name },
  );
  await ctx.vault.put(profile);
  if (ctx.jsonOutput) {
    process.stdout.write(JSON.stringify({ ok: true, profile: profileId(profile) }) + "\n");
  } else {
    process.stdout.write(`added profile ${profileId(profile)}\n`);
  }
  return 0;
}
