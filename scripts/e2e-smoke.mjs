#!/usr/bin/env node
// End-to-end smoke test. Seeds a vault, binds a role, resolves, and asserts.
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  Vault, EncryptedFileBackend, PassphraseKeySource, getPaths,
} from "@connector-manager/core";

const repoRoot = join(fileURLToPath(import.meta.url), "..", "..");
const cm = join(repoRoot, "packages", "cli", "bin", "cm.mjs");
const home = mkdtempSync(join(tmpdir(), "cm-e2e-home-"));
const proj = mkdtempSync(join(tmpdir(), "cm-e2e-proj-"));

const PASS = "passphrase-long";

try {
  writeFileSync(join(proj, ".connectors.yaml"), `version: 1
roles:
  - id: required-gh
    connector: github-cli
`);

  const env = { ...process.env, CM_VAULT_PASSPHRASE: PASS };

  function run(args, opts = {}) {
    const r = spawnSync(process.execPath, [cm, ...args], {
      env, stdio: "pipe", encoding: "utf8", ...opts,
    });
    if (r.status !== 0 && !opts.allowFail) {
      console.error(`FAIL (exit ${r.status}) ${args.join(" ")}\nstdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
      process.exit(1);
    }
    return r;
  }

  console.log("step 1: init");
  run(["init", "--home", home, "--key-source", "passphrase"]);

  console.log("step 2: seed vault (simulates cm login) — uses default KDF to match cm");
  const paths = getPaths(home);
  const init = JSON.parse(readFileSync(paths.home + "/config.json", "utf8"));
  const salt = new Uint8Array(Buffer.from(init.vault.passphraseSalt, "hex"));
  const src = new PassphraseKeySource({ salt, prompt: async () => PASS });
  const backend = new EncryptedFileBackend({ path: paths.vault, keySource: src, saltForNew: salt });
  const vault = new Vault(backend);
  await vault.put({
    connector: "github-cli", name: "work", kind: "gh-cli",
    createdAt: new Date().toISOString(),
    data: { token: "ghp_FAKE_xxxxxxxxxxxxxxxx", login: "alice" },
  });

  console.log("step 3: list");
  const list = run(["list", "--home", home]);
  if (!list.stdout.includes("github-cli:work")) throw new Error(`list missing profile:\n${list.stdout}`);

  console.log("step 4: bind");
  run(["bind", "--home", home, "--project", proj, "required-gh", "github-cli:work"]);

  console.log("step 5: activate (should emit GH env keys)");
  const act = run(["activate", "--home", home, "--project", proj, "--json"]);
  const manifest = JSON.parse(act.stdout);
  if (manifest.activations.length !== 1) throw new Error("expected 1 activation");
  const a = manifest.activations[0];
  if (a.role !== "required-gh") throw new Error(`role=${a.role}`);
  if (a.profile !== "github-cli:work") throw new Error(`profile=${a.profile}`);
  if (!a.envDelta.set.GH_CONFIG_DIR) throw new Error("missing GH_CONFIG_DIR");
  if (!a.envDelta.set.GITHUB_TOKEN) throw new Error("missing GITHUB_TOKEN");

  console.log("step 6: non-JSON output does NOT leak token values");
  const actHuman = run(["activate", "--home", home, "--project", proj]);
  if (actHuman.stdout.includes("ghp_FAKE")) throw new Error("human activate leaked token!");
  if (actHuman.stdout.includes("ghp_")) throw new Error("human activate leaked token prefix!");

  console.log("step 7: status human output does NOT leak token values");
  const stat = run(["status", "--home", home, "--project", proj]);
  if (!stat.stdout.includes("github-cli:work")) throw new Error(`status missing binding:\n${stat.stdout}`);
  if (stat.stdout.includes("ghp_FAKE")) throw new Error("status leaked token!");

  console.log("step 8: cm exec -- <cmd> inherits env");
  const execRes = spawnSync(process.execPath, [cm, "exec", "--home", home, "--project", proj, "--", process.execPath, "-e", "console.log(process.env.GITHUB_TOKEN)"], {
    env, stdio: "pipe", encoding: "utf8",
  });
  if (!execRes.stdout.includes("ghp_FAKE")) throw new Error(`exec did not inject env:\n${execRes.stdout}\n${execRes.stderr}`);

  console.log("step 9: doctor");
  const doc = run(["doctor", "--home", home], { allowFail: true });
  if (!doc.stdout.includes("6 registered")) throw new Error(`doctor missing adapter count:\n${doc.stdout}`);

  console.log("\nALL E2E STEPS PASSED");
} finally {
  rmSync(home, { recursive: true, force: true });
  rmSync(proj, { recursive: true, force: true });
}
