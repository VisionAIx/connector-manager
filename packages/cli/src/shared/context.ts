import { readFile, writeFile, mkdir, access, chmod } from "node:fs/promises";
import { constants as fsC } from "node:fs";
import { dirname } from "node:path";
import { randomBytes } from "node:crypto";
import {
  AdapterRegistry,
  Vault,
  EncryptedFileBackend,
  PassphraseKeySource,
  EnvKeySource,
  KeychainKeySource,
  getPaths,
  SALT_LEN,
  type CmPaths,
} from "@connector-manager/core";
import { registerBuiltins } from "@connector-manager/adapters";
import { promptText } from "./prompt.js";
import { parseFlags } from "./flags.js";

export interface CliContext {
  readonly paths: CmPaths;
  readonly registry: AdapterRegistry;
  readonly vault: Vault;
  readonly jsonOutput: boolean;
}

export interface InitFile {
  readonly version: 1;
  readonly createdAt: string;
  readonly vault: {
    readonly backend: "encrypted-file";
    readonly keySource: "keychain" | "passphrase" | "env";
    readonly passphraseSalt?: string;
  };
}

export const SALT_LEN_BYTES = SALT_LEN;

export async function readInit(paths: CmPaths): Promise<InitFile | null> {
  try {
    const raw = await readFile(`${paths.home}/config.json`, "utf8");
    return JSON.parse(raw) as InitFile;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export async function writeInit(paths: CmPaths, init: InitFile): Promise<void> {
  await mkdir(paths.home, { recursive: true, mode: 0o700 });
  await writeFile(`${paths.home}/config.json`, JSON.stringify(init, null, 2), { mode: 0o600 });
}

export async function buildContext(args: readonly string[]): Promise<CliContext> {
  const flags = parseFlags(args);
  const paths = getPaths(flags.home);
  const registry = new AdapterRegistry();
  registerBuiltins(registry);

  const init = await readInit(paths);
  const backend = await resolveBackend(paths, init);
  const vault = new Vault(backend);
  return { paths, registry, vault, jsonOutput: flags.json };
}

async function resolveBackend(paths: CmPaths, init: InitFile | null): Promise<EncryptedFileBackend> {
  const keySourceKind = init?.vault?.keySource ?? "passphrase";
  if (keySourceKind === "env") {
    return new EncryptedFileBackend({
      path: paths.vault,
      keySource: new EnvKeySource("CM_VAULT_KEY"),
      kdfParams: null,
    });
  }
  if (keySourceKind === "keychain") {
    return new EncryptedFileBackend({
      path: paths.vault,
      keySource: new KeychainKeySource(),
      kdfParams: null,
    });
  }
  // passphrase
  const salt = init?.vault?.passphraseSalt
    ? new Uint8Array(Buffer.from(init.vault.passphraseSalt, "hex"))
    : new Uint8Array(randomBytes(SALT_LEN));
  return new EncryptedFileBackend({
    path: paths.vault,
    keySource: new PassphraseKeySource({
      salt,
      prompt: async () => {
        const envPass = process.env["CM_VAULT_PASSPHRASE"];
        if (envPass) return envPass;
        return promptText("Vault passphrase", { secret: true });
      },
    }),
    saltForNew: salt,
  });
}

export async function ensureInitialized(paths: CmPaths): Promise<InitFile> {
  const init = await readInit(paths);
  if (!init) {
    const err = new Error(
      `connector-manager is not initialized. Run \`cm init\` first (home=${paths.home}).`,
    );
    (err as NodeJS.ErrnoException).code = "CM_NOT_INITIALIZED";
    throw err;
  }
  return init;
}
