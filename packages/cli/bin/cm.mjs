#!/usr/bin/env node
import { main } from "../dist/index.js";

main(process.argv.slice(2)).then(
  (code) => process.exit(code ?? 0),
  (err) => {
    if (err && typeof err === "object" && "code" in err && "hint" in err) {
      process.stderr.write(`error [${err.code}]: ${err.message}\n`);
      if (err.hint) process.stderr.write(`hint: ${err.hint}\n`);
    } else {
      process.stderr.write(`error: ${err?.stack ?? err}\n`);
    }
    process.exit(1);
  },
);
