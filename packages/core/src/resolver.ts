import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { AdapterRegistry } from "./registry.js";
import type { Vault } from "./vault/index.js";
import type { ActivationResult, ConnectorsFile, SessionManifest } from "./types.js";
import { profileId } from "./types.js";
import { MissingBindingError, UnknownConnectorError } from "./errors.js";
import { getProjectBinding } from "./config/bindings.js";
import { readConnectorsFile } from "./config/connectors-file.js";
import { canonicalProjectPath, getPaths } from "./paths.js";

export interface ResolveOptions {
  readonly projectPath: string;
  readonly registry: AdapterRegistry;
  readonly vault: Vault;
  readonly bindingsPath?: string;
  readonly runtimeRoot?: string;
  /** If false, missing .connectors.yaml becomes a noop (empty manifest). */
  readonly allowEmpty?: boolean;
}

export async function resolveSession(opts: ResolveOptions): Promise<SessionManifest> {
  const project = canonicalProjectPath(opts.projectPath);
  const paths = getPaths();
  const bindingsPath = opts.bindingsPath ?? paths.bindings;

  const cfg = await readConnectorsFile(project);
  const sessionId = randomUUID();
  const scopeDir = opts.runtimeRoot
    ? join(opts.runtimeRoot, sessionId)
    : paths.runtime(sessionId);
  await mkdir(scopeDir, { recursive: true, mode: 0o700 });

  if (!cfg) {
    if (opts.allowEmpty === false) {
      throw new Error(`No .connectors.yaml found at ${project}`);
    }
    return emitManifest(scopeDir, {
      sessionId,
      project,
      createdAt: new Date().toISOString(),
      activations: [],
      warnings: ["No .connectors.yaml found; no roles to activate."],
    });
  }

  const bindings = await getProjectBinding(bindingsPath, project);
  const activations: ActivationResult[] = [];
  const warnings: string[] = [];

  for (const role of cfg.roles) {
    const profIdRaw = bindings[role.id];
    if (!profIdRaw) {
      if (role.required === false) {
        warnings.push(`Optional role '${role.id}' unbound; skipping.`);
        continue;
      }
      throw new MissingBindingError(role.id, project);
    }
    if (!opts.registry.has(role.connector)) {
      throw new UnknownConnectorError(role.connector);
    }
    const adapter = opts.registry.get(role.connector);
    const profile = await opts.vault.get(profIdRaw);
    const result = await adapter.activate(profile, {
      scopeDir,
      projectPath: project,
      sessionId,
      role: role.id,
    });
    activations.push(result);
    await opts.vault.touch(profileId(profile));
  }

  const manifest: SessionManifest = {
    sessionId,
    project,
    createdAt: new Date().toISOString(),
    activations,
    warnings,
  };
  return emitManifest(scopeDir, manifest);
}

async function emitManifest(scopeDir: string, manifest: SessionManifest): Promise<SessionManifest> {
  await writeFile(join(scopeDir, "manifest.json"), JSON.stringify(manifest, null, 2), { mode: 0o600 });
  const mergedEnv: Record<string, string> = {};
  for (const a of manifest.activations) {
    for (const [k, v] of Object.entries(a.envDelta.set)) mergedEnv[k] = v;
  }
  await writeFile(join(scopeDir, "env.json"), JSON.stringify(mergedEnv, null, 2), { mode: 0o600 });
  return manifest;
}

export function requiredConnectors(cfg: ConnectorsFile): readonly string[] {
  return Array.from(new Set(cfg.roles.map((r) => r.connector)));
}
