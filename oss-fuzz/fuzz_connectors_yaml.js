/**
 * OSS-Fuzz target: .connectors.yaml parser.
 *
 * Invariant: parseConnectorsFile throws a structured
 * InvalidConnectorsFileError for any malformed input; never a
 * TypeError / ReferenceError / RangeError from the YAML library
 * leaking through.
 */
"use strict";
const {
  parseConnectorsFile,
  InvalidConnectorsFileError,
} = require("@connector-manager/core");

module.exports.fuzz = function (data) {
  try {
    parseConnectorsFile(data.toString("utf8"));
  } catch (err) {
    if (!(err instanceof InvalidConnectorsFileError)) {
      // Allow YAML library's own errors only if they bubble up through
      // our wrapper — our parser catches and wraps them. Re-throw here
      // so OSS-Fuzz flags the unwrapped case.
      throw err;
    }
  }
};
