import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseFlags } from "./flags.js";

describe("parseFlags", () => {
  it("parses positional only", () => {
    const f = parseFlags(["a", "b", "c"]);
    assert.deepEqual(f.positional, ["a", "b", "c"]);
  });
  it("parses --key=value", () => {
    const f = parseFlags(["--home=/tmp/x"]);
    assert.equal(f.home, "/tmp/x");
  });
  it("parses --key value", () => {
    const f = parseFlags(["--project", "/proj"]);
    assert.equal(f.project, "/proj");
  });
  it("parses --bool", () => {
    const f = parseFlags(["--json"]);
    assert.equal(f.json, true);
  });
  it("collects args after --", () => {
    const f = parseFlags(["activate", "--project", "/proj", "--", "node", "server.js"]);
    assert.deepEqual(f.raw, ["node", "server.js"]);
    assert.deepEqual(f.positional, ["activate"]);
  });
  it("does not capture -- as a flag", () => {
    const f = parseFlags(["--", "x"]);
    assert.deepEqual(f.raw, ["x"]);
    assert.equal(f.positional.length, 0);
  });
});
