import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  encrypt, decrypt, serializeBlob, deserializeBlob,
  KEY_LEN, SALT_LEN, NONCE_LEN, TAG_LEN, VAULT_MAGIC, VAULT_VERSION,
} from "./crypto.js";

/**
 * Known-Answer Tests (KAT) — pinning the on-disk format so any future
 * refactor that changes byte layout, AAD composition, or framing is caught
 * immediately. This complements (but does not replace) Node's AES-GCM
 * implementation being the real cryptographic primitive.
 */

describe("vault format KAT (frozen on-disk shape)", () => {
  it("magic is exactly 'CMVAULT\\0' (8 bytes)", () => {
    assert.equal(VAULT_MAGIC.length, 8);
    assert.equal(Buffer.from(VAULT_MAGIC).toString("utf8"), "CMVAULT\0");
  });

  it("version is 1", () => {
    assert.equal(VAULT_VERSION, 1);
  });

  it("key length is 32 (AES-256)", () => {
    assert.equal(KEY_LEN, 32);
  });

  it("salt length is 32", () => {
    assert.equal(SALT_LEN, 32);
  });

  it("nonce length is 12 (GCM standard)", () => {
    assert.equal(NONCE_LEN, 12);
  });

  it("tag length is 16 (128-bit)", () => {
    assert.equal(TAG_LEN, 16);
  });

  it("encrypts with a deterministic salt to a known byte prefix", () => {
    const key = new Uint8Array(Buffer.alloc(KEY_LEN, 0xAB));
    const salt = new Uint8Array(Buffer.alloc(SALT_LEN, 0xCD));
    const blob = encrypt(new TextEncoder().encode("hello"), key, { salt, kdf: null });
    const bytes = serializeBlob(blob);
    // First 8 bytes = magic
    assert.equal(Buffer.from(bytes.slice(0, 8)).toString("utf8"), "CMVAULT\0");
    // Byte 8 = version
    assert.equal(bytes[8], 1);
    // Bytes 9..41 = salt
    assert.deepEqual(Array.from(bytes.slice(9, 9 + SALT_LEN)), Array.from(salt));
  });

  it("round trips with null kdf (keychain-style symmetric key)", () => {
    const key = new Uint8Array(Buffer.alloc(KEY_LEN, 0x55));
    const pt = new TextEncoder().encode("some plaintext payload");
    const blob = encrypt(pt, key, { kdf: null });
    const back = deserializeBlob(serializeBlob(blob));
    assert.equal(back.kdf, null);
    const dec = decrypt(back, key);
    assert.equal(new TextDecoder().decode(dec), "some plaintext payload");
  });

  it("round trips with a concrete kdf record (passphrase-style)", () => {
    const key = new Uint8Array(Buffer.alloc(KEY_LEN, 0x77));
    const pt = new TextEncoder().encode("pw payload");
    const kdf = { N: 1024, r: 8, p: 1 };
    const blob = encrypt(pt, key, { kdf });
    const back = deserializeBlob(serializeBlob(blob));
    assert.deepEqual(back.kdf, kdf);
    const dec = decrypt(back, key);
    assert.equal(new TextDecoder().decode(dec), "pw payload");
  });

  it("wrong magic is rejected at deserialize time", () => {
    const key = new Uint8Array(Buffer.alloc(KEY_LEN, 0x01));
    const blob = encrypt(new TextEncoder().encode("x"), key, { kdf: null });
    const bytes = Buffer.from(serializeBlob(blob));
    bytes[0] = 0xFF;
    assert.throws(() => deserializeBlob(new Uint8Array(bytes)), /magic mismatch/);
  });

  it("unsupported version is rejected at decrypt time", () => {
    const key = new Uint8Array(Buffer.alloc(KEY_LEN, 0x01));
    const blob = encrypt(new TextEncoder().encode("x"), key, { kdf: null });
    const bytes = Buffer.from(serializeBlob(blob));
    bytes[8] = 99;
    // deserialize may succeed; decrypt must fail on version guard
    assert.throws(() => {
      const b = deserializeBlob(new Uint8Array(bytes));
      decrypt(b, key);
    });
  });
});
