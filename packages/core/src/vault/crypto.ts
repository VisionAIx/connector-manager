import { randomBytes, createCipheriv, createDecipheriv, scryptSync, timingSafeEqual } from "node:crypto";
import { VaultIntegrityError } from "../errors.js";

export const VAULT_MAGIC = Buffer.from("CMVAULT\0", "utf8");
export const VAULT_VERSION = 1;
export const KEY_LEN = 32;
export const SALT_LEN = 32;
export const NONCE_LEN = 12;
export const TAG_LEN = 16;

export interface KdfParams {
  readonly N: number;
  readonly r: number;
  readonly p: number;
}

export const DEFAULT_KDF: KdfParams = { N: 1 << 17, r: 8, p: 1 };

export function deriveKey(passphrase: string, salt: Uint8Array, params: KdfParams = DEFAULT_KDF): Uint8Array {
  if (passphrase.length < 8) {
    throw new Error("passphrase must be at least 8 characters");
  }
  const maxmem = 256 * 1024 * 1024;
  return new Uint8Array(scryptSync(passphrase.normalize("NFKC"), Buffer.from(salt), KEY_LEN, { ...params, maxmem }));
}

export interface EncryptedBlob {
  readonly magic: Uint8Array;
  readonly version: number;
  readonly salt: Uint8Array;
  readonly nonce: Uint8Array;
  readonly tag: Uint8Array;
  readonly kdf: KdfParams | null;
  readonly ciphertext: Uint8Array;
}

export function encrypt(plaintext: Uint8Array, key: Uint8Array, opts: { salt?: Uint8Array; kdf?: KdfParams | null } = {}): EncryptedBlob {
  if (key.length !== KEY_LEN) throw new Error(`key must be ${KEY_LEN} bytes`);
  const salt = opts.salt ?? randomBytes(SALT_LEN);
  const nonce = randomBytes(NONCE_LEN);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key), Buffer.from(nonce), { authTagLength: TAG_LEN });
  const aad = buildAad(opts.kdf ?? null, salt);
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(Buffer.from(plaintext)), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    magic: VAULT_MAGIC,
    version: VAULT_VERSION,
    salt: new Uint8Array(salt),
    nonce: new Uint8Array(nonce),
    tag: new Uint8Array(tag),
    kdf: opts.kdf ?? null,
    ciphertext: new Uint8Array(ciphertext),
  };
}

export function decrypt(blob: EncryptedBlob, key: Uint8Array): Uint8Array {
  if (key.length !== KEY_LEN) throw new Error(`key must be ${KEY_LEN} bytes`);
  if (!timingSafeEqual(Buffer.from(blob.magic), VAULT_MAGIC)) {
    throw new VaultIntegrityError("magic mismatch");
  }
  if (blob.version !== VAULT_VERSION) {
    throw new VaultIntegrityError(`unsupported version ${blob.version}`);
  }
  if (blob.tag.length !== TAG_LEN) {
    throw new VaultIntegrityError(`auth tag must be exactly ${TAG_LEN} bytes, got ${blob.tag.length}`);
  }
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(key), Buffer.from(blob.nonce), { authTagLength: TAG_LEN });
  const aad = buildAad(blob.kdf, blob.salt);
  decipher.setAAD(aad);
  decipher.setAuthTag(Buffer.from(blob.tag));
  try {
    const pt = Buffer.concat([decipher.update(Buffer.from(blob.ciphertext)), decipher.final()]);
    return new Uint8Array(pt);
  } catch (err) {
    throw new VaultIntegrityError((err as Error).message);
  }
}

function buildAad(kdf: KdfParams | null, salt: Uint8Array): Buffer {
  const header = {
    m: VAULT_MAGIC.toString("hex"),
    v: VAULT_VERSION,
    s: Buffer.from(salt).toString("hex"),
    k: kdf,
  };
  return Buffer.from(JSON.stringify(header), "utf8");
}

export function serializeBlob(blob: EncryptedBlob): Uint8Array {
  const kdfJson = Buffer.from(JSON.stringify(blob.kdf ?? null), "utf8");
  const kdfLen = Buffer.alloc(2);
  kdfLen.writeUInt16BE(kdfJson.length);
  const versionBuf = Buffer.alloc(1);
  versionBuf.writeUInt8(blob.version);
  return new Uint8Array(
    Buffer.concat([
      Buffer.from(blob.magic),
      versionBuf,
      Buffer.from(blob.salt),
      Buffer.from(blob.nonce),
      Buffer.from(blob.tag),
      kdfLen,
      kdfJson,
      Buffer.from(blob.ciphertext),
    ]),
  );
}

export function deserializeBlob(raw: Uint8Array): EncryptedBlob {
  const buf = Buffer.from(raw);
  const HEADER_MIN = VAULT_MAGIC.length + 1 + SALT_LEN + NONCE_LEN + TAG_LEN + 2;
  if (buf.length < HEADER_MIN) {
    throw new VaultIntegrityError(`input too short (${buf.length} < ${HEADER_MIN})`);
  }
  let off = 0;
  const magic = buf.subarray(off, off + VAULT_MAGIC.length); off += VAULT_MAGIC.length;
  if (magic.length !== VAULT_MAGIC.length || !timingSafeEqual(magic, VAULT_MAGIC)) {
    throw new VaultIntegrityError("magic mismatch");
  }
  const version = buf.readUInt8(off); off += 1;
  const salt = buf.subarray(off, off + SALT_LEN); off += SALT_LEN;
  const nonce = buf.subarray(off, off + NONCE_LEN); off += NONCE_LEN;
  const tag = buf.subarray(off, off + TAG_LEN); off += TAG_LEN;
  const kdfLen = buf.readUInt16BE(off); off += 2;
  if (off + kdfLen > buf.length) {
    throw new VaultIntegrityError(`truncated kdf section (declared ${kdfLen}, available ${buf.length - off})`);
  }
  const kdfJson = buf.subarray(off, off + kdfLen).toString("utf8"); off += kdfLen;
  const ciphertext = buf.subarray(off);
  let kdf: KdfParams | null = null;
  try { kdf = JSON.parse(kdfJson); } catch { throw new VaultIntegrityError("kdf parse"); }
  return {
    magic: new Uint8Array(magic),
    version,
    salt: new Uint8Array(salt),
    nonce: new Uint8Array(nonce),
    tag: new Uint8Array(tag),
    kdf,
    ciphertext: new Uint8Array(ciphertext),
  };
}
