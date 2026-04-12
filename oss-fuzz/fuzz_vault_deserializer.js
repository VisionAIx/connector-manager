/**
 * OSS-Fuzz target: vault deserializer robustness.
 *
 * Invariants (all must hold):
 *  1. deserializeBlob(random) never crashes the process.
 *  2. deserializeBlob(random) either returns a blob or throws
 *     VaultIntegrityError. No other error class.
 *  3. decrypt(anyBlob, randomKey) always throws VaultIntegrityError
 *     or succeeds — it must never return plaintext silently that
 *     differs from what was encrypted.
 */
"use strict";
const {
  deserializeBlob,
  decrypt,
  VaultIntegrityError,
} = require("@connector-manager/core");

/**
 * @param {Buffer} data
 */
module.exports.fuzz = function (data) {
  const key = Buffer.alloc(32, 0xAB); // deterministic key; we only care
                                      // about auth/fail behavior
  try {
    const blob = deserializeBlob(new Uint8Array(data));
    try {
      decrypt(blob, new Uint8Array(key));
    } catch (err) {
      if (!(err instanceof VaultIntegrityError)) throw err;
    }
  } catch (err) {
    if (!(err instanceof VaultIntegrityError)) throw err;
  }
};
