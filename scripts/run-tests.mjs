#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function findTests(root) {
  const hits = [];
  function walk(dir) {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        if (entry === "node_modules") continue;
        walk(full);
      } else if (entry.endsWith(".test.js") && full.includes(`${"dist"}${process.platform === "win32" ? "\\" : "/"}`)) {
        hits.push(full);
      }
    }
  }
  walk(root);
  return hits;
}

const pkgsDir = join(process.cwd(), "packages");
const tests = findTests(pkgsDir);
if (tests.length === 0) {
  console.error("no compiled .test.js files found under packages/**/dist");
  process.exit(1);
}
console.log(`running ${tests.length} test files`);
const res = spawnSync(process.execPath, ["--test", "--test-reporter=spec", ...tests], {
  stdio: "inherit",
});
process.exit(res.status ?? 1);
