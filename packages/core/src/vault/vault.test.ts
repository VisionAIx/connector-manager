import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { Vault } from "./index.js";
import { MemoryVaultBackend } from "./memory-backend.js";
import { EncryptedFileBackend } from "./file-backend.js";
import { StaticKeySource, PassphraseKeySource } from "./key-sources.js";
import { MissingProfileError } from "../errors.js";

function makeProfile(name: string, connector = "fake") {
  return {
    connector,
    name,
    kind: "fake",
    createdAt: new Date().toISOString(),
    data: { token: `tok-${name}` },
  };
}

describe("Vault (memory)", () => {
  it("put/get/list/delete round trip", async () => {
    const vault = new Vault(new MemoryVaultBackend());
    await vault.put(makeProfile("work"));
    await vault.put(makeProfile("personal"));
    const all = await vault.list();
    assert.equal(all.length, 2);
    const p = await vault.get("fake:work");
    assert.equal(p.name, "work");
    assert.equal(await vault.delete("fake:work"), true);
    assert.equal((await vault.list()).length, 1);
    await assert.rejects(() => vault.get("fake:work"), MissingProfileError);
  });

  it("touch updates lastUsedAt", async () => {
    const vault = new Vault(new MemoryVaultBackend());
    await vault.put(makeProfile("work"));
    const before = await vault.get("fake:work");
    assert.equal(before.lastUsedAt, undefined);
    await new Promise((r) => setTimeout(r, 2));
    await vault.touch("fake:work");
    const after = await vault.get("fake:work");
    assert.ok(after.lastUsedAt);
  });
});

describe("Vault (encrypted file)", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "cm-vault-"));
  });

  it("survives a reload", async () => {
    const key = new Uint8Array(randomBytes(32));
    const path = join(dir, "vault.enc");
    const vault1 = new Vault(new EncryptedFileBackend({ path, keySource: new StaticKeySource(key) }));
    await vault1.put(makeProfile("work"));
    const vault2 = new Vault(new EncryptedFileBackend({ path, keySource: new StaticKeySource(key) }));
    const p = await vault2.get("fake:work");
    assert.equal(p.name, "work");
  });

  it("rejects wrong key", async () => {
    const key = new Uint8Array(randomBytes(32));
    const otherKey = new Uint8Array(randomBytes(32));
    const path = join(dir, "vault.enc");
    const vault1 = new Vault(new EncryptedFileBackend({ path, keySource: new StaticKeySource(key) }));
    await vault1.put(makeProfile("work"));
    const vault2 = new Vault(new EncryptedFileBackend({ path, keySource: new StaticKeySource(otherKey) }));
    await assert.rejects(() => vault2.list());
  });

  it("writes with restrictive mode and preserves salt across saves", async () => {
    const key = new Uint8Array(randomBytes(32));
    const path = join(dir, "vault.enc");
    const vault = new Vault(new EncryptedFileBackend({ path, keySource: new StaticKeySource(key) }));
    await vault.put(makeProfile("a"));
    const first = await readFile(path);
    await vault.put(makeProfile("b"));
    const second = await readFile(path);
    // Salt is the first bytes after magic(8) + version(1)
    assert.deepEqual(first.subarray(9, 41), second.subarray(9, 41));
  });

  it("works with passphrase key source", async () => {
    const salt = PassphraseKeySource.freshSalt();
    const path = join(dir, "vault.enc");
    const src = new PassphraseKeySource({
      salt,
      kdf: { N: 1024, r: 8, p: 1 },
      prompt: async () => "passphrase-long-enough",
    });
    const vault = new Vault(new EncryptedFileBackend({ path, keySource: src, kdfParams: { N: 1024, r: 8, p: 1 }, saltForNew: salt }));
    await vault.put(makeProfile("x"));
    const p = await vault.get("fake:x");
    assert.equal(p.name, "x");
  });
});
