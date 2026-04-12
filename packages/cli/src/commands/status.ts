import { readConnectorsFile, getProjectBinding, canonicalProjectPath } from "@connector-manager/core";
import { buildContext, ensureInitialized, readInit } from "../shared/context.js";
import { parseFlags } from "../shared/flags.js";

export async function cmdStatus(args: readonly string[]): Promise<number> {
  const flags = parseFlags(args);
  const ctx = await buildContext(args);
  const init = await readInit(ctx.paths);
  if (!init) {
    process.stdout.write("connector-manager: not initialized. run `cm init`.\n");
    return 0;
  }
  const project = canonicalProjectPath(flags.project ?? process.cwd());
  const cfg = await readConnectorsFile(project);
  const bindings = await getProjectBinding(ctx.paths.bindings, project);
  const unlocked = await ctx.vault.backend.isUnlocked();
  const payload = {
    home: ctx.paths.home,
    project,
    vault: { backend: ctx.vault.backend.describe(), unlocked },
    keySource: init.vault.keySource,
    connectorsFile: cfg ?? null,
    bindings,
  };
  if (ctx.jsonOutput) {
    process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
    return 0;
  }
  process.stdout.write(`home: ${payload.home}\n`);
  process.stdout.write(`project: ${payload.project}\n`);
  process.stdout.write(`vault: ${payload.vault.backend}  (unlocked=${payload.vault.unlocked})\n`);
  process.stdout.write(`keySource: ${payload.keySource}\n`);
  if (!cfg) {
    process.stdout.write(`connectors file: (none)\n`);
  } else {
    process.stdout.write(`connectors file: ${cfg.roles.length} role(s)\n`);
    for (const r of cfg.roles) {
      const prof = bindings[r.id] ?? "(unbound)";
      process.stdout.write(`  ${r.id.padEnd(16)} ${r.connector.padEnd(16)} → ${prof}\n`);
    }
  }
  return 0;
}
