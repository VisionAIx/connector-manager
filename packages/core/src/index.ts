export * from "./types.js";
export * from "./errors.js";
export * from "./paths.js";
export * from "./adapter.js";
export * from "./registry.js";
export * from "./resolver.js";
export * from "./config/connectors-file.js";
export * from "./config/bindings.js";
export {
  Vault,
  MemoryVaultBackend,
  EncryptedFileBackend,
  PassphraseKeySource,
  EnvKeySource,
  KeychainKeySource,
  StaticKeySource,
} from "./vault/index.js";
export type { VaultBackend, VaultRecord, MasterKeySource } from "./vault/index.js";
export {
  SALT_LEN, KEY_LEN, NONCE_LEN, TAG_LEN, DEFAULT_KDF,
  encrypt, decrypt, serializeBlob, deserializeBlob, deriveKey,
  VAULT_MAGIC, VAULT_VERSION,
} from "./vault/crypto.js";
export type { KdfParams, EncryptedBlob } from "./vault/crypto.js";
