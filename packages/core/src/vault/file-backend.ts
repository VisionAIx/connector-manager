import { readFile, writeFile, mkdir, rename, chmod, access } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { dirname } from "node:path";
import { randomBytes } from "node:crypto";
import type { VaultBackend, VaultRecord, MasterKeySource } from "./index.js";
import { encrypt, decrypt, serializeBlob, deserializeBlob, SALT_LEN, type KdfParams } from "./crypto.js";
import { VaultIntegrityError } from "../errors.js";

export interface EncryptedFileBackendOptions {
  readonly path: string;
  readonly keySource: MasterKeySource;
  /** Only used for passphrase-derived keys. Null for symmetric key sources. */
  readonly kdfParams?: KdfParams | null;
  /** Override for tests only. */
  readonly saltForNew?: Uint8Array;
}

export class EncryptedFileBackend implements VaultBackend {
  #path: string;
  #keySource: MasterKeySource;
  #kdfParams: KdfParams | null;
  #saltForNew: Uint8Array | undefined;

  constructor(opts: EncryptedFileBackendOptions) {
    this.#path = opts.path;
    this.#keySource = opts.keySource;
    this.#kdfParams = opts.kdfParams ?? null;
    this.#saltForNew = opts.saltForNew;
  }

  async isUnlocked(): Promise<boolean> {
    return this.#keySource.isAvailable();
  }

  async load(): Promise<VaultRecord> {
    const raw = await readFile(this.#path);
    const blob = deserializeBlob(new Uint8Array(raw));
    const key = await this.#keySource.getKey();
    const plain = decrypt(blob, key);
    try {
      return JSON.parse(Buffer.from(plain).toString("utf8")) as VaultRecord;
    } catch (err) {
      throw new VaultIntegrityError(`JSON parse: ${(err as Error).message}`);
    }
  }

  async save(record: VaultRecord): Promise<void> {
    await mkdir(dirname(this.#path), { recursive: true, mode: 0o700 });
    const key = await this.#keySource.getKey();
    const plain = Buffer.from(JSON.stringify(record), "utf8");
    let salt: Uint8Array;
    try {
      const existing = await readFile(this.#path);
      const blob = deserializeBlob(new Uint8Array(existing));
      salt = blob.salt;
    } catch {
      salt = this.#saltForNew ?? new Uint8Array(randomBytes(SALT_LEN));
    }
    const blob = encrypt(new Uint8Array(plain), key, { salt, kdf: this.#kdfParams });
    const bytes = serializeBlob(blob);
    const tmp = `${this.#path}.tmp.${process.pid}.${Date.now()}`;
    await writeFile(tmp, bytes, { mode: 0o600 });
    try {
      await chmod(tmp, 0o600);
    } catch {}
    try {
      await access(this.#path, fsConstants.F_OK);
      const backup = `${this.#path}.backup`;
      try { await rename(this.#path, backup); } catch {}
    } catch {}
    await rename(tmp, this.#path);
    try { await chmod(this.#path, 0o600); } catch {}
  }

  describe(): string {
    return `encrypted-file:${this.#path} (${this.#keySource.describe()})`;
  }
}
