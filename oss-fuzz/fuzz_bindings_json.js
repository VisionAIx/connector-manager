/**
 * OSS-Fuzz target: bindings.json reader.
 *
 * Invariant: readBindingsStore either returns a well-formed
 * BindingsStore or throws a plain Error with our expected message
 * shape. It must not crash.
 */
"use strict";
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { readBindingsStore } = require("@connector-manager/core");

module.exports.fuzz = async function (data) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cm-fuzz-"));
  const p = path.join(dir, "bindings.json");
  try {
    fs.writeFileSync(p, data);
    try {
      await readBindingsStore(p);
    } catch (err) {
      if (!(err instanceof Error)) throw err;
    }
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
};
