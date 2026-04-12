import type { Adapter } from "@connector-manager/core";
import { buildContext, ensureInitialized } from "../shared/context.js";
import { parseFlags } from "../shared/flags.js";
import { fmtProfile } from "../shared/format.js";

export async function cmdList(args: readonly string[]): Promise<number> {
  const flags = parseFlags(args);
  const ctx = await buildContext(args);
  if (flags.booleans["adapters"]) {
    const rows = ctx.registry.list().map((a: Adapter) => ({
      id: a.id,
      displayName: a.displayName,
      flavor: a.authFlavor,
      hotSwap: a.supportsHotSwap ?? false,
    }));
    if (ctx.jsonOutput) {
      process.stdout.write(JSON.stringify(rows, null, 2) + "\n");
    } else {
      process.stdout.write("Available adapters:\n");
      for (const r of rows) process.stdout.write(`  ${r.id.padEnd(18)} ${r.flavor.padEnd(8)} ${r.displayName}\n`);
    }
    return 0;
  }
  await ensureInitialized(ctx.paths);
  const profiles = await ctx.vault.list();
  if (ctx.jsonOutput) {
    process.stdout.write(JSON.stringify(profiles, null, 2) + "\n");
    return 0;
  }
  if (profiles.length === 0) {
    process.stdout.write("no profiles yet. run `cm login <connector>`\n");
    return 0;
  }
  const byConnector = new Map<string, typeof profiles[number][]>();
  for (const p of profiles) {
    const arr = byConnector.get(p.connector) ?? [];
    arr.push(p);
    byConnector.set(p.connector, arr);
  }
  for (const [conn, arr] of byConnector) {
    process.stdout.write(`${conn}:\n`);
    for (const p of arr) process.stdout.write(fmtProfile(p) + "\n");
  }
  return 0;
}
