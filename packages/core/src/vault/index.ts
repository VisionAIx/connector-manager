import type { Profile, ProfileId } from "../types.js";
import { profileId } from "../types.js";
import { MissingProfileError, VaultLockedError } from "../errors.js";

export interface VaultRecord {
  readonly version: 1;
  readonly profiles: Record<ProfileId, Profile>;
  readonly updatedAt: string;
}

export interface VaultBackend {
  /** Load the vault, throws VaultLockedError if key not available. */
  load(): Promise<VaultRecord>;
  /** Persist the vault. */
  save(record: VaultRecord): Promise<void>;
  /** Whether the backend is currently unlocked (key material available). */
  isUnlocked(): Promise<boolean>;
  /** Discard any cached key material. */
  lock?(): Promise<void>;
  /** Describe the backend for diagnostics. */
  describe(): string;
}

export interface MasterKeySource {
  /** Obtain a 32-byte key. May prompt, may fetch from keychain. */
  getKey(): Promise<Uint8Array>;
  /** Whether the key is immediately available without user interaction. */
  isAvailable(): Promise<boolean>;
  /** Forget any cached material. */
  forget?(): Promise<void>;
  /** Describe for diagnostics. */
  describe(): string;
}

export class Vault {
  #backend: VaultBackend;

  constructor(backend: VaultBackend) {
    this.#backend = backend;
  }

  get backend(): VaultBackend {
    return this.#backend;
  }

  async list(): Promise<readonly Profile[]> {
    const rec = await this.#loadOrEmpty();
    return Object.values(rec.profiles);
  }

  async get(pid: ProfileId): Promise<Profile> {
    const rec = await this.#loadOrEmpty();
    const p = rec.profiles[pid];
    if (!p) throw new MissingProfileError(pid);
    return p;
  }

  async has(pid: ProfileId): Promise<boolean> {
    const rec = await this.#loadOrEmpty();
    return Object.hasOwn(rec.profiles, pid);
  }

  async put(profile: Profile): Promise<void> {
    const rec = await this.#loadOrEmpty();
    const pid = profileId(profile);
    const next: VaultRecord = {
      version: 1,
      profiles: { ...rec.profiles, [pid]: profile },
      updatedAt: new Date().toISOString(),
    };
    await this.#backend.save(next);
  }

  async delete(pid: ProfileId): Promise<boolean> {
    const rec = await this.#loadOrEmpty();
    if (!Object.hasOwn(rec.profiles, pid)) return false;
    const next: VaultRecord = {
      version: 1,
      profiles: Object.fromEntries(
        Object.entries(rec.profiles).filter(([k]) => k !== pid),
      ) as Record<ProfileId, Profile>,
      updatedAt: new Date().toISOString(),
    };
    await this.#backend.save(next);
    return true;
  }

  async touch(pid: ProfileId): Promise<void> {
    const rec = await this.#loadOrEmpty();
    const existing = rec.profiles[pid];
    if (!existing) return;
    const updated: Profile = { ...existing, lastUsedAt: new Date().toISOString() };
    await this.put(updated);
  }

  async #loadOrEmpty(): Promise<VaultRecord> {
    try {
      return await this.#backend.load();
    } catch (err) {
      if (err instanceof VaultLockedError) throw err;
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return { version: 1, profiles: {}, updatedAt: new Date().toISOString() };
      }
      throw err;
    }
  }
}

export { MemoryVaultBackend } from "./memory-backend.js";
export { EncryptedFileBackend } from "./file-backend.js";
export { PassphraseKeySource, EnvKeySource, KeychainKeySource, StaticKeySource } from "./key-sources.js";
