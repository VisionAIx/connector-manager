import { mkdir, access } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { getPaths, SALT_LEN } from "@connector-manager/core";
import { parseFlags } from "../shared/flags.js";
import { readInit, writeInit, type InitFile } from "../shared/context.js";
import { confirm, promptText } from "../shared/prompt.js";

export async function cmdInit(args: readonly string[]): Promise<number> {
  const flags = parseFlags(args);
  const paths = getPaths(flags.home);
  await mkdir(paths.home, { recursive: true, mode: 0o700 });

  const existing = await readInit(paths);
  if (existing) {
    process.stdout.write(
      `connector-manager already initialized at ${paths.home}\n` +
      `vault: ${paths.vault} (keySource=${existing.vault.keySource})\n`,
    );
    return 0;
  }

  const nonInteractiveChoice = flags.strings["key-source"];
  const interactive = process.stdin.isTTY && !nonInteractiveChoice;
  let choice: string;
  if (nonInteractiveChoice) {
    choice = { keychain: "1", passphrase: "2", env: "3" }[nonInteractiveChoice] ?? nonInteractiveChoice;
  } else if (interactive) {
    process.stdout.write(
      `Initializing connector-manager at ${paths.home}\n\n` +
      `Choose a vault key source:\n` +
      `  [1] OS keychain  — requires @napi-rs/keyring installed, zero prompts after init\n` +
      `  [2] Passphrase   — prompt per shell session, no native deps (RECOMMENDED default)\n` +
      `  [3] Env variable — CI only. Expects CM_VAULT_KEY (base64, 32 bytes)\n`,
    );
    choice = (await promptText("Choice [1/2/3]")).trim() || "2";
  } else {
    choice = "2"; // sensible non-interactive default
  }
  let init: InitFile;
  switch (choice) {
    case "1":
      init = {
        version: 1,
        createdAt: new Date().toISOString(),
        vault: { backend: "encrypted-file", keySource: "keychain" },
      };
      break;
    case "3":
      init = {
        version: 1,
        createdAt: new Date().toISOString(),
        vault: { backend: "encrypted-file", keySource: "env" },
      };
      break;
    default: {
      const salt = randomBytes(SALT_LEN);
      init = {
        version: 1,
        createdAt: new Date().toISOString(),
        vault: {
          backend: "encrypted-file",
          keySource: "passphrase",
          passphraseSalt: salt.toString("hex"),
        },
      };
    }
  }
  await writeInit(paths, init);
  process.stdout.write(`\nInitialized. Config: ${paths.home}/config.json\n`);
  process.stdout.write(`Next steps:\n  - cm login <connector>\n  - echo "version: 1" > .connectors.yaml (and fill in roles)\n  - cm bind <role> <connector>:<profile>\n`);
  return 0;
}
