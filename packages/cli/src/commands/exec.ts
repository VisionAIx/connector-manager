import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { resolveSession, canonicalProjectPath, getPaths } from "@connector-manager/core";
import { buildContext, ensureInitialized } from "../shared/context.js";
import { parseFlags } from "../shared/flags.js";

export async function cmdExec(args: readonly string[]): Promise<number> {
  const flags = parseFlags(args);
  if (flags.raw.length === 0) {
    process.stderr.write("usage: cm exec -- <command> [args...]\n");
    return 2;
  }
  const ctx = await buildContext(args);
  await ensureInitialized(ctx.paths);

  let envMap: Record<string, string>;
  const existingSession = process.env["CM_SESSION_DIR"];
  if (existingSession) {
    const raw = await readFile(join(existingSession, "env.json"), "utf8");
    envMap = JSON.parse(raw) as Record<string, string>;
  } else {
    const project = canonicalProjectPath(flags.project ?? process.cwd());
    const manifest = await resolveSession({
      projectPath: project,
      registry: ctx.registry,
      vault: ctx.vault,
      bindingsPath: ctx.paths.bindings,
      allowEmpty: true,
    });
    envMap = {};
    for (const a of manifest.activations) {
      for (const [k, v] of Object.entries(a.envDelta.set)) envMap[k] = v;
    }
    process.env["CM_SESSION_DIR"] = getPaths().runtime(manifest.sessionId);
  }

  const [cmd, ...rest] = flags.raw;
  const child = spawn(cmd!, rest, {
    stdio: "inherit",
    env: { ...process.env, ...envMap },
    shell: false,
  });
  return await new Promise<number>((resolve) => {
    child.on("exit", (code, signal) => {
      if (signal) resolve(128);
      else resolve(code ?? 0);
    });
    child.on("error", (err) => {
      process.stderr.write(`cm exec: ${err.message}\n`);
      resolve(127);
    });
  });
}
