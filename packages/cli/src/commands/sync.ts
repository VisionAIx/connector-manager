import { parseFlags } from "../shared/flags.js";

/**
 * Optional cross-device sync. Disabled by default. See docs/SYNC.md.
 * This stub prints a clear pointer so the command is discoverable.
 */
export async function cmdSync(args: readonly string[]): Promise<number> {
  const flags = parseFlags(args);
  const sub = flags.positional[0] ?? "status";
  const msg =
    `Sync is opt-in and not enabled in this build.\n\n` +
    `See docs/SYNC.md for how to self-host a Supabase instance and enable sync.\n` +
    `Sub-command requested: ${sub}\n`;
  process.stdout.write(msg);
  return 0;
}
