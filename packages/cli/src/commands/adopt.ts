import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { buildContext, ensureInitialized } from "../shared/context.js";
import { parseFlags } from "../shared/flags.js";

interface AdoptedRegistry {
  readonly version: 1;
  readonly entries: Record<string, { readonly command: string; readonly args: string[] }>;
}

export async function cmdAdopt(args: readonly string[]): Promise<number> {
  const flags = parseFlags(args);
  const [name] = flags.positional;
  if (!name) {
    process.stderr.write("usage: cm adopt <mcp-name> -- <original command> [args...]\n");
    return 2;
  }
  if (flags.raw.length === 0) {
    process.stderr.write("missing original command after `--`\n");
    return 2;
  }
  const ctx = await buildContext(args);
  await ensureInitialized(ctx.paths);
  const registryPath = ctx.paths.adoptedMcps;
  let registry: AdoptedRegistry;
  try {
    registry = JSON.parse(await readFile(registryPath, "utf8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    registry = { version: 1, entries: {} };
  }
  const [cmd, ...rest] = flags.raw;
  const next: AdoptedRegistry = {
    version: 1,
    entries: { ...registry.entries, [name]: { command: cmd!, args: rest } },
  };
  await mkdir(ctx.paths.home, { recursive: true, mode: 0o700 });
  await writeFile(registryPath, JSON.stringify(next, null, 2), { mode: 0o600 });
  process.stdout.write(
    `adopted '${name}'.\n\n` +
    `Point your MCP client at:\n  command: cm\n  args: [exec, --, ${cmd}, ${rest.join(", ")}]\n\n` +
    `or call \`cm plugin mcp-entry ${name}\` to print a drop-in JSON block.\n`,
  );
  return 0;
}
