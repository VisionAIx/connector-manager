import { buildContext, ensureInitialized } from "../shared/context.js";

export async function cmdUnlock(args: readonly string[]): Promise<number> {
  const ctx = await buildContext(args);
  await ensureInitialized(ctx.paths);
  // Force a load which triggers key material retrieval.
  await ctx.vault.list();
  process.stdout.write(`vault unlocked (${ctx.vault.backend.describe()})\n`);
  return 0;
}
