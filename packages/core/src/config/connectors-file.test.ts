import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseConnectorsFile } from "./connectors-file.js";
import { InvalidConnectorsFileError } from "../errors.js";

describe("parseConnectorsFile", () => {
  it("parses a minimal valid file", () => {
    const cfg = parseConnectorsFile(`
version: 1
roles:
  - id: github
    connector: github-cli
`);
    assert.equal(cfg.version, 1);
    assert.equal(cfg.roles.length, 1);
    assert.equal(cfg.roles[0]?.id, "github");
    assert.equal(cfg.roles[0]?.connector, "github-cli");
  });

  it("parses scopes, description, env, required", () => {
    const cfg = parseConnectorsFile(`
version: 1
project: demo
roles:
  - id: github
    connector: github-cli
    description: The main GitHub repo.
    scopes: [repo, read:org]
    required: true
  - id: staging
    connector: supabase
    env: staging
    required: false
`);
    assert.equal(cfg.project, "demo");
    assert.deepEqual(cfg.roles[0]?.scopes, ["repo", "read:org"]);
    assert.equal(cfg.roles[0]?.required, true);
    assert.equal(cfg.roles[1]?.env, "staging");
    assert.equal(cfg.roles[1]?.required, false);
  });

  it("rejects unsupported version", () => {
    assert.throws(
      () => parseConnectorsFile("version: 2\nroles: []"),
      InvalidConnectorsFileError,
    );
  });

  it("rejects duplicate role ids", () => {
    assert.throws(
      () => parseConnectorsFile(`
version: 1
roles:
  - { id: x, connector: a }
  - { id: x, connector: b }
`),
      InvalidConnectorsFileError,
    );
  });

  it("rejects invalid role id syntax", () => {
    assert.throws(
      () => parseConnectorsFile(`
version: 1
roles:
  - { id: "has spaces", connector: a }
`),
      InvalidConnectorsFileError,
    );
  });

  it("rejects non-object root", () => {
    assert.throws(() => parseConnectorsFile("just a string"), InvalidConnectorsFileError);
  });
});
