import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import type { ConnectorsFile, RoleSpec } from "../types.js";
import { InvalidConnectorsFileError } from "../errors.js";

export const CONNECTORS_FILE_NAME = ".connectors.yaml";

export function parseConnectorsFile(raw: string): ConnectorsFile {
  let parsed: unknown;
  try {
    parsed = parseYaml(raw);
  } catch (err) {
    throw new InvalidConnectorsFileError(`YAML parse: ${(err as Error).message}`);
  }
  if (!parsed || typeof parsed !== "object") {
    throw new InvalidConnectorsFileError("root must be an object");
  }
  const obj = parsed as Record<string, unknown>;
  if (obj["version"] !== 1) {
    throw new InvalidConnectorsFileError(`unsupported version ${obj["version"]!}, expected 1`);
  }
  const rolesRaw = obj["roles"];
  if (!Array.isArray(rolesRaw)) {
    throw new InvalidConnectorsFileError("'roles' must be an array");
  }
  const seen = new Set<string>();
  const roles: RoleSpec[] = rolesRaw.map((r, idx) => {
    if (!r || typeof r !== "object") {
      throw new InvalidConnectorsFileError(`roles[${idx}] must be an object`);
    }
    const ro = r as Record<string, unknown>;
    const id = ro["id"];
    const connector = ro["connector"];
    if (typeof id !== "string" || !id) {
      throw new InvalidConnectorsFileError(`roles[${idx}].id must be a non-empty string`);
    }
    if (!/^[a-z0-9][a-z0-9_-]*$/i.test(id)) {
      throw new InvalidConnectorsFileError(`roles[${idx}].id '${id}' must match [a-z0-9][a-z0-9_-]*`);
    }
    if (seen.has(id)) {
      throw new InvalidConnectorsFileError(`duplicate role id '${id}'`);
    }
    seen.add(id);
    if (typeof connector !== "string" || !connector) {
      throw new InvalidConnectorsFileError(`roles[${idx}].connector must be a non-empty string`);
    }
    const scopesRaw = ro["scopes"];
    const scopes: string[] | undefined = Array.isArray(scopesRaw)
      ? scopesRaw.map((s, i) => {
          if (typeof s !== "string") throw new InvalidConnectorsFileError(`roles[${idx}].scopes[${i}] must be string`);
          return s;
        })
      : undefined;
    const spec: RoleSpec = {
      id,
      connector,
      ...(typeof ro["description"] === "string" ? { description: ro["description"] as string } : {}),
      ...(scopes ? { scopes } : {}),
      ...(typeof ro["env"] === "string" ? { env: ro["env"] as string } : {}),
      ...(typeof ro["required"] === "boolean" ? { required: ro["required"] as boolean } : {}),
    };
    return spec;
  });
  return {
    version: 1,
    ...(typeof obj["project"] === "string" ? { project: obj["project"] as string } : {}),
    roles,
  };
}

export async function readConnectorsFile(projectRoot: string): Promise<ConnectorsFile | null> {
  const path = join(projectRoot, CONNECTORS_FILE_NAME);
  try {
    const raw = await readFile(path, "utf8");
    return parseConnectorsFile(raw);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}
