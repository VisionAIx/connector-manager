import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import type { Binding, BindingsStore, ProfileId } from "../types.js";

export async function readBindingsStore(path: string): Promise<BindingsStore> {
  try {
    const raw = await readFile(path, "utf8");
    const parsed = JSON.parse(raw) as BindingsStore;
    if (parsed.version !== 1 || typeof parsed.bindings !== "object" || parsed.bindings === null) {
      throw new Error(`malformed bindings store at ${path}`);
    }
    return parsed;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return { version: 1, bindings: {} };
    }
    throw err;
  }
}

export async function writeBindingsStore(path: string, store: BindingsStore): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify(store, null, 2), { mode: 0o600 });
}

export async function getProjectBinding(
  path: string,
  projectPath: string,
): Promise<Binding> {
  const store = await readBindingsStore(path);
  return store.bindings[projectPath] ?? {};
}

export async function setProjectBinding(
  path: string,
  projectPath: string,
  role: string,
  profile: ProfileId,
): Promise<void> {
  const store = await readBindingsStore(path);
  const next: BindingsStore = {
    version: 1,
    bindings: {
      ...store.bindings,
      [projectPath]: { ...(store.bindings[projectPath] ?? {}), [role]: profile },
    },
  };
  await writeBindingsStore(path, next);
}

export async function removeProjectBinding(
  path: string,
  projectPath: string,
  role?: string,
): Promise<void> {
  const store = await readBindingsStore(path);
  if (!store.bindings[projectPath]) return;
  if (!role) {
    const { [projectPath]: _omit, ...rest } = store.bindings;
    await writeBindingsStore(path, { version: 1, bindings: rest });
    return;
  }
  const existing = store.bindings[projectPath];
  const { [role]: _role, ...restRoles } = existing;
  const nextBindings = { ...store.bindings, [projectPath]: restRoles };
  if (Object.keys(restRoles).length === 0) {
    delete (nextBindings as Record<string, Binding>)[projectPath];
  }
  await writeBindingsStore(path, { version: 1, bindings: nextBindings });
}
