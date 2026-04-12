import { homedir } from "node:os";
import { resolve, join, dirname } from "node:path";
import { existsSync, statSync } from "node:fs";

export interface CmPaths {
  readonly home: string;
  readonly vault: string;
  readonly bindings: string;
  readonly runtime: (sessionId: string) => string;
  readonly adoptedMcps: string;
  readonly configDir: string;
  readonly logs: string;
}

export function getPaths(overrideHome?: string): CmPaths {
  const base = overrideHome ?? process.env["CM_HOME"] ?? join(homedir(), ".connector-manager");
  return {
    home: base,
    vault: join(base, "vault.enc"),
    bindings: join(base, "bindings.json"),
    runtime: (sessionId: string) => join(base, "run", sessionId),
    adoptedMcps: join(base, "adopted-mcps.json"),
    configDir: join(base, "config"),
    logs: join(base, "logs"),
  };
}

export function findGitRoot(start: string): string {
  let current = resolve(start);
  while (true) {
    const gitPath = join(current, ".git");
    if (existsSync(gitPath)) {
      try {
        const st = statSync(gitPath);
        if (st.isDirectory() || st.isFile()) return current;
      } catch {}
    }
    const parent = dirname(current);
    if (parent === current) return resolve(start);
    current = parent;
  }
}

export function canonicalProjectPath(start: string): string {
  return findGitRoot(start);
}
