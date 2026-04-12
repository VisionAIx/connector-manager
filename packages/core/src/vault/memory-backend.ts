import type { VaultBackend, VaultRecord } from "./index.js";

export class MemoryVaultBackend implements VaultBackend {
  #record: VaultRecord = { version: 1, profiles: {}, updatedAt: new Date().toISOString() };

  async load(): Promise<VaultRecord> {
    return structuredClone(this.#record);
  }

  async save(record: VaultRecord): Promise<void> {
    this.#record = structuredClone(record);
  }

  async isUnlocked(): Promise<boolean> {
    return true;
  }

  describe(): string {
    return "memory (ephemeral)";
  }
}
