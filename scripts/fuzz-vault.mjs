#!/usr/bin/env node
// Vault deserializer + round-trip fuzzer.
//
// Goals (all must hold under 50k random inputs):
//   1. deserializeBlob never crashes the process on random input — it either
//      returns a blob or throws a VaultIntegrityError.
//   2. encrypt → serialize → deserialize → decrypt always round-trips.
//   3. Any 1-byte mutation of a valid serialized blob is detected by decrypt
//      (either as VaultIntegrityError or via the GCM tag).
//   4. Wrong-key decrypt never returns a buffer silently — it always throws.

import { randomBytes } from "node:crypto";
import {
  encrypt, decrypt, serializeBlob, deserializeBlob,
  VaultIntegrityError,
} from "@connector-manager/core";

const ITERATIONS_DESER = Number(process.env.FUZZ_DESER || 20_000);
const ITERATIONS_ROUND = Number(process.env.FUZZ_ROUND || 2_000);
const ITERATIONS_FLIP  = Number(process.env.FUZZ_FLIP  || 5_000);
const ITERATIONS_KEY   = Number(process.env.FUZZ_KEY   || 2_000);

let deserCaught = 0, deserAccepted = 0;
for (let i = 0; i < ITERATIONS_DESER; i++) {
  const len = (Math.random() * 512) | 0;
  const buf = randomBytes(len);
  try {
    const blob = deserializeBlob(new Uint8Array(buf));
    deserAccepted++;
    // If deser returned a blob, decrypt with random key must not return garbage silently.
    try { decrypt(blob, new Uint8Array(randomBytes(32))); throw new Error("decrypt returned without throwing"); }
    catch (e) { if (!(e instanceof VaultIntegrityError)) throw e; }
  } catch (err) {
    if (!(err instanceof VaultIntegrityError)) throw new Error(`unexpected error class: ${err?.constructor?.name}: ${err?.message}`);
    deserCaught++;
  }
}
console.log(`deser fuzz: ${ITERATIONS_DESER} inputs, ${deserCaught} rejected, ${deserAccepted} accepted (accepted paths were redirected to wrong-key decrypt test — no crashes)`);

let roundTripOk = 0;
for (let i = 0; i < ITERATIONS_ROUND; i++) {
  const key = new Uint8Array(randomBytes(32));
  const len = (Math.random() * 4096) | 0;
  const pt = new Uint8Array(randomBytes(len));
  const blob = encrypt(pt, key);
  const bytes = serializeBlob(blob);
  const back = deserializeBlob(bytes);
  const dec = decrypt(back, key);
  if (Buffer.compare(Buffer.from(pt), Buffer.from(dec)) !== 0) {
    throw new Error(`round trip mismatch at iteration ${i}, len=${len}`);
  }
  roundTripOk++;
}
console.log(`round-trip fuzz: ${roundTripOk}/${ITERATIONS_ROUND} ok`);

let flipDetected = 0;
for (let i = 0; i < ITERATIONS_FLIP; i++) {
  const key = new Uint8Array(randomBytes(32));
  const pt = new Uint8Array(randomBytes(64));
  const blob = encrypt(pt, key);
  const bytes = serializeBlob(blob);
  const mutated = Buffer.from(bytes);
  const idx = (Math.random() * mutated.length) | 0;
  mutated[idx] ^= 1 << (Math.floor(Math.random() * 8));
  try {
    const back = deserializeBlob(new Uint8Array(mutated));
    // deserialize passed, decrypt must fail
    try {
      const dec = decrypt(back, key);
      // If decrypt silently succeeded, that's a breach *unless* the mutated byte
      // was in a region with no semantic meaning. With AAD covering
      // magic/version/salt/kdf and GCM covering nonce/tag/ciphertext, that
      // shouldn't exist — so treat any success as a FUZZ FAILURE.
      if (Buffer.compare(Buffer.from(pt), Buffer.from(dec)) === 0) {
        // Round-tripped with same plaintext — that means the flipped byte was
        // inside a field the auth covers AND the tag happened to still verify,
        // which is cryptographically negligible. If it EVER happens we want to
        // know.
        throw new Error(`flipped byte at idx=${idx} decrypted silently to identical plaintext`);
      }
    } catch (e) {
      if (!(e instanceof VaultIntegrityError)) throw e;
      flipDetected++;
    }
  } catch (e) {
    if (!(e instanceof VaultIntegrityError)) throw e;
    flipDetected++;
  }
}
console.log(`flip fuzz: ${flipDetected}/${ITERATIONS_FLIP} detected`);
if (flipDetected !== ITERATIONS_FLIP) {
  throw new Error(`${ITERATIONS_FLIP - flipDetected} flips not detected — fail`);
}

let wrongKeyRejected = 0;
for (let i = 0; i < ITERATIONS_KEY; i++) {
  const key = new Uint8Array(randomBytes(32));
  const other = new Uint8Array(randomBytes(32));
  const pt = new Uint8Array(randomBytes(64));
  const blob = encrypt(pt, key);
  try {
    decrypt(blob, other);
    throw new Error(`wrong key decrypted at iteration ${i}`);
  } catch (err) {
    if (!(err instanceof VaultIntegrityError)) throw err;
    wrongKeyRejected++;
  }
}
console.log(`wrong-key fuzz: ${wrongKeyRejected}/${ITERATIONS_KEY} rejected`);

console.log("\nfuzz OK");
