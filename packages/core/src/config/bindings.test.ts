import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  getProjectBinding,
  setProjectBinding,
  removeProjectBinding,
  readBindingsStore,
} from "./bindings.js";

describe("bindings store", () => {
  let dir: string;
  let path: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "cm-bindings-"));
    path = join(dir, "bindings.json");
  });

  it("returns empty binding when file is missing", async () => {
    const b = await getProjectBinding(path, "/proj/a");
    assert.deepEqual(b, {});
  });

  it("sets and retrieves a binding", async () => {
    await setProjectBinding(path, "/proj/a", "github", "github-cli:work");
    const b = await getProjectBinding(path, "/proj/a");
    assert.equal(b["github"], "github-cli:work");
  });

  it("multiple roles per project, multiple projects", async () => {
    await setProjectBinding(path, "/proj/a", "github", "github-cli:work");
    await setProjectBinding(path, "/proj/a", "db", "supabase:staging");
    await setProjectBinding(path, "/proj/b", "github", "github-cli:personal");
    const a = await getProjectBinding(path, "/proj/a");
    const b = await getProjectBinding(path, "/proj/b");
    assert.equal(a["github"], "github-cli:work");
    assert.equal(a["db"], "supabase:staging");
    assert.equal(b["github"], "github-cli:personal");
  });

  it("removes a single role binding", async () => {
    await setProjectBinding(path, "/proj/a", "github", "github-cli:work");
    await setProjectBinding(path, "/proj/a", "db", "supabase:staging");
    await removeProjectBinding(path, "/proj/a", "github");
    const a = await getProjectBinding(path, "/proj/a");
    assert.equal(a["github"], undefined);
    assert.equal(a["db"], "supabase:staging");
  });

  it("removes entire project when last role goes", async () => {
    await setProjectBinding(path, "/proj/a", "github", "github-cli:work");
    await removeProjectBinding(path, "/proj/a", "github");
    const store = await readBindingsStore(path);
    assert.equal(Object.keys(store.bindings).length, 0);
  });
});
