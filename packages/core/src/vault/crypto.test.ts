import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  encrypt, decrypt, serializeBlob, deserializeBlob, deriveKey, SALT_LEN,
} from "./crypto.js";
import { VaultIntegrityError } from "../errors.js";

describe("crypto", () => {
  it("encrypts and decrypts a round trip", () => {
    const key = new Uint8Array(randomBytes(32));
    const pt = new TextEncoder().encode("hello world");
    const blob = encrypt(pt, key);
    const roundtrip = decrypt(blob, key);
    assert.equal(new TextDecoder().decode(roundtrip), "hello world");
  });

  it("fails decryption with wrong key", () => {
    const key = new Uint8Array(randomBytes(32));
    const other = new Uint8Array(randomBytes(32));
    const blob = encrypt(new TextEncoder().encode("secret"), key);
    assert.throws(() => decrypt(blob, other), VaultIntegrityError);
  });

  it("detects bit-flip in ciphertext", () => {
    const key = new Uint8Array(randomBytes(32));
    const blob = encrypt(new TextEncoder().encode("secret"), key);
    const tampered = { ...blob, ciphertext: new Uint8Array(blob.ciphertext) };
    const first = tampered.ciphertext[0] ?? 0;
    tampered.ciphertext[0] = first ^ 1;
    assert.throws(() => decrypt(tampered, key), VaultIntegrityError);
  });

  it("serializes and deserializes a blob", () => {
    const key = new Uint8Array(randomBytes(32));
    const blob = encrypt(new TextEncoder().encode("payload"), key, {
      kdf: { N: 1024, r: 8, p: 1 },
    });
    const bytes = serializeBlob(blob);
    const back = deserializeBlob(bytes);
    assert.deepEqual(Array.from(back.salt), Array.from(blob.salt));
    assert.deepEqual(Array.from(back.nonce), Array.from(blob.nonce));
    assert.deepEqual(back.kdf, blob.kdf);
    const decrypted = decrypt(back, key);
    assert.equal(new TextDecoder().decode(decrypted), "payload");
  });

  it("deriveKey is deterministic for same passphrase + salt", () => {
    const salt = new Uint8Array(randomBytes(SALT_LEN));
    const a = deriveKey("correct horse battery", salt, { N: 1024, r: 8, p: 1 });
    const b = deriveKey("correct horse battery", salt, { N: 1024, r: 8, p: 1 });
    assert.deepEqual(Array.from(a), Array.from(b));
    assert.equal(a.length, 32);
  });

  it("deriveKey rejects short passphrases", () => {
    const salt = new Uint8Array(randomBytes(SALT_LEN));
    assert.throws(() => deriveKey("short", salt));
  });
});
