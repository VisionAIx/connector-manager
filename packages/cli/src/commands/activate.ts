import { resolveSession, canonicalProjectPath, ConnectorManagerError } from "@connector-manager/core";
import { buildContext, ensureInitialized } from "../shared/context.js";
import { parseFlags } from "../shared/flags.js";

export async function cmdActivate(args: readonly string[]): Promise<number> {
  const flags = parseFlags(args);
  const ctx = await buildContext(args);
  await ensureInitialized(ctx.paths);
  const project = canonicalProjectPath(flags.project ?? process.cwd());
  try {
    const manifest = await resolveSession({
      projectPath: project,
      registry: ctx.registry,
      vault: ctx.vault,
      bindingsPath: ctx.paths.bindings,
      allowEmpty: true,
    });
    if (ctx.jsonOutput) {
      process.stdout.write(JSON.stringify(manifest, null, 2) + "\n");
      return 0;
    }
    if (manifest.activations.length === 0) {
      process.stdout.write(`no roles to activate for ${project}\n`);
      for (const w of manifest.warnings) process.stdout.write(`  warning: ${w}\n`);
      return 0;
    }
    process.stdout.write(`session ${manifest.sessionId}\n`);
    process.stdout.write(`project ${manifest.project}\n`);
    for (const a of manifest.activations) {
      process.stdout.write(`  ${a.role} → ${a.profile}  [${Object.keys(a.envDelta.set).join(",")}]\n`);
    }
    for (const w of manifest.warnings) process.stdout.write(`  warning: ${w}\n`);
    return 0;
  } catch (err) {
    if (err instanceof ConnectorManagerError) {
      process.stderr.write(`error [${err.code}]: ${err.message}\n`);
      if (err.hint) process.stderr.write(`hint: ${err.hint}\n`);
      return 1;
    }
    throw err;
  }
}
