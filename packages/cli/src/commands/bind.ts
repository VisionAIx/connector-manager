import { setProjectBinding, canonicalProjectPath } from "@connector-manager/core";
import { buildContext, ensureInitialized } from "../shared/context.js";
import { parseFlags } from "../shared/flags.js";

export async function cmdBind(args: readonly string[]): Promise<number> {
  const flags = parseFlags(args);
  const [role, profilePid] = flags.positional;
  if (!role || !profilePid) {
    process.stderr.write("usage: cm bind <role> <connector>:<profile>\n");
    return 2;
  }
  if (!profilePid.includes(":")) {
    process.stderr.write("profile must be in the form <connector>:<name>\n");
    return 2;
  }
  const ctx = await buildContext(args);
  await ensureInitialized(ctx.paths);
  const exists = await ctx.vault.has(profilePid as `${string}:${string}`);
  if (!exists) {
    process.stderr.write(`profile '${profilePid}' not found in vault. run \`cm list\`.\n`);
    return 1;
  }
  const project = canonicalProjectPath(flags.project ?? process.cwd());
  await setProjectBinding(ctx.paths.bindings, project, role, profilePid as `${string}:${string}`);
  if (ctx.jsonOutput) {
    process.stdout.write(JSON.stringify({ ok: true, project, role, profile: profilePid }) + "\n");
  } else {
    process.stdout.write(`bound role '${role}' → ${profilePid} in ${project}\n`);
  }
  return 0;
}
