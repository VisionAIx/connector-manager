import { randomBytes } from "node:crypto";
import type { MasterKeySource } from "./index.js";
import { deriveKey, KEY_LEN, SALT_LEN, type KdfParams, DEFAULT_KDF } from "./crypto.js";
import { VaultLockedError } from "../errors.js";

/**
 * Passphrase-derived key. Caches derived key in memory for the process
 * lifetime once unlocked. Never persists the passphrase.
 */
export class PassphraseKeySource implements MasterKeySource {
  #cached: Uint8Array | null = null;
  #salt: Uint8Array;
  #params: KdfParams;
  #prompt: () => Promise<string>;

  constructor(opts: {
    salt: Uint8Array;
    kdf?: KdfParams;
    prompt: () => Promise<string>;
  }) {
    if (opts.salt.length !== SALT_LEN) throw new Error(`salt must be ${SALT_LEN} bytes`);
    this.#salt = opts.salt;
    this.#params = opts.kdf ?? DEFAULT_KDF;
    this.#prompt = opts.prompt;
  }

  static freshSalt(): Uint8Array {
    return new Uint8Array(randomBytes(SALT_LEN));
  }

  async isAvailable(): Promise<boolean> {
    return this.#cached !== null;
  }

  async getKey(): Promise<Uint8Array> {
    if (this.#cached) return this.#cached;
    const passphrase = await this.#prompt();
    if (!passphrase) throw new VaultLockedError();
    this.#cached = deriveKey(passphrase, this.#salt, this.#params);
    return this.#cached;
  }

  async forget(): Promise<void> {
    if (this.#cached) this.#cached.fill(0);
    this.#cached = null;
  }

  describe(): string {
    return "passphrase (scrypt-derived, in-memory)";
  }
}

/**
 * Reads 32-byte base64-encoded key from env var.
 * Intended ONLY for automation/CI. Documented warning in SECURITY.md.
 */
export class EnvKeySource implements MasterKeySource {
  #envVar: string;
  constructor(envVar: string = "CM_VAULT_KEY") { this.#envVar = envVar; }

  async isAvailable(): Promise<boolean> {
    return Boolean(process.env[this.#envVar]);
  }

  async getKey(): Promise<Uint8Array> {
    const raw = process.env[this.#envVar];
    if (!raw) throw new VaultLockedError();
    const buf = Buffer.from(raw, "base64");
    if (buf.length !== KEY_LEN) {
      throw new Error(`${this.#envVar} must decode to ${KEY_LEN} bytes (got ${buf.length})`);
    }
    return new Uint8Array(buf);
  }

  describe(): string {
    return `env:${this.#envVar}`;
  }
}

/** Fixed-key source, for tests only. */
export class StaticKeySource implements MasterKeySource {
  #key: Uint8Array;
  constructor(key: Uint8Array) {
    if (key.length !== KEY_LEN) throw new Error(`key must be ${KEY_LEN} bytes`);
    this.#key = key;
  }
  async isAvailable(): Promise<boolean> { return true; }
  async getKey(): Promise<Uint8Array> { return this.#key; }
  describe(): string { return "static (test only)"; }
}

/**
 * OS keychain key source, via @napi-rs/keyring.
 * Dynamically imported so the package works without the optional native dep.
 */
export class KeychainKeySource implements MasterKeySource {
  #service: string;
  #account: string;
  #cached: Uint8Array | null = null;

  constructor(opts: { service?: string; account?: string } = {}) {
    this.#service = opts.service ?? "connector-manager";
    this.#account = opts.account ?? "vault-master-key";
  }

  async #loadKeyring(): Promise<{ Entry: new (s: string, a: string) => { getPassword(): string | null; setPassword(v: string): void; deletePassword(): boolean } } | null> {
    try {
      const mod = await import("@napi-rs/keyring" as string);
      return mod as unknown as {
        Entry: new (s: string, a: string) => { getPassword(): string | null; setPassword(v: string): void; deletePassword(): boolean };
      };
    } catch {
      return null;
    }
  }

  async isAvailable(): Promise<boolean> {
    if (this.#cached) return true;
    const kr = await this.#loadKeyring();
    if (!kr) return false;
    try {
      const entry = new kr.Entry(this.#service, this.#account);
      return entry.getPassword() !== null;
    } catch {
      return false;
    }
  }

  async getKey(): Promise<Uint8Array> {
    if (this.#cached) return this.#cached;
    const kr = await this.#loadKeyring();
    if (!kr) throw new VaultLockedError();
    const entry = new kr.Entry(this.#service, this.#account);
    const stored = entry.getPassword();
    if (stored) {
      const buf = Buffer.from(stored, "base64");
      if (buf.length !== KEY_LEN) throw new Error("keychain-stored key has wrong length");
      this.#cached = new Uint8Array(buf);
      return this.#cached;
    }
    const fresh = randomBytes(KEY_LEN);
    entry.setPassword(fresh.toString("base64"));
    this.#cached = new Uint8Array(fresh);
    return this.#cached;
  }

  async remove(): Promise<void> {
    const kr = await this.#loadKeyring();
    if (!kr) return;
    try {
      const entry = new kr.Entry(this.#service, this.#account);
      entry.deletePassword();
    } catch {}
    if (this.#cached) this.#cached.fill(0);
    this.#cached = null;
  }

  describe(): string {
    return `os-keychain:${this.#service}/${this.#account}`;
  }
}
