import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AdapterRegistry } from "./registry.js";
import { Vault } from "./vault/index.js";
import { MemoryVaultBackend } from "./vault/memory-backend.js";
import { resolveSession } from "./resolver.js";
import { createFakeAdapter } from "./testing/index.js";
import { setProjectBinding } from "./config/bindings.js";
import { MissingBindingError, UnknownConnectorError } from "./errors.js";

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), "cm-resolver-"));
  const project = join(dir, "project");
  await mkdir(project, { recursive: true });
  const bindingsPath = join(dir, "bindings.json");
  const runtimeRoot = join(dir, "run");
  return { dir, project, bindingsPath, runtimeRoot };
}

describe("resolveSession", () => {
  it("returns empty manifest if no .connectors.yaml", async () => {
    const { project, bindingsPath, runtimeRoot } = await setup();
    const registry = new AdapterRegistry();
    registry.register(createFakeAdapter({ id: "fake" }));
    const vault = new Vault(new MemoryVaultBackend());
    const manifest = await resolveSession({
      projectPath: project, registry, vault, bindingsPath, runtimeRoot,
    });
    assert.equal(manifest.activations.length, 0);
    assert.ok(manifest.warnings[0]?.includes("No .connectors.yaml"));
  });

  it("activates a role happy path", async () => {
    const { project, bindingsPath, runtimeRoot } = await setup();
    await writeFile(
      join(project, ".connectors.yaml"),
      "version: 1\nroles:\n  - { id: gh, connector: fake }\n",
    );
    const registry = new AdapterRegistry();
    registry.register(createFakeAdapter({ id: "fake" }));
    const vault = new Vault(new MemoryVaultBackend());
    await vault.put({
      connector: "fake", name: "work", kind: "fake",
      createdAt: new Date().toISOString(), data: { token: "tok-work" },
    });
    await setProjectBinding(bindingsPath, project, "gh", "fake:work");
    const manifest = await resolveSession({
      projectPath: project, registry, vault, bindingsPath, runtimeRoot,
    });
    assert.equal(manifest.activations.length, 1);
    assert.equal(manifest.activations[0]?.role, "gh");
    assert.equal(manifest.activations[0]?.profile, "fake:work");
    assert.equal(manifest.activations[0]?.envDelta.set["FAKE_TOKEN"], "tok-work");
  });

  it("throws MissingBindingError for unbound required role", async () => {
    const { project, bindingsPath, runtimeRoot } = await setup();
    await writeFile(
      join(project, ".connectors.yaml"),
      "version: 1\nroles:\n  - { id: gh, connector: fake }\n",
    );
    const registry = new AdapterRegistry();
    registry.register(createFakeAdapter({ id: "fake" }));
    const vault = new Vault(new MemoryVaultBackend());
    await assert.rejects(
      () => resolveSession({ projectPath: project, registry, vault, bindingsPath, runtimeRoot }),
      MissingBindingError,
    );
  });

  it("skips unbound optional role with warning", async () => {
    const { project, bindingsPath, runtimeRoot } = await setup();
    await writeFile(
      join(project, ".connectors.yaml"),
      "version: 1\nroles:\n  - { id: gh, connector: fake, required: false }\n",
    );
    const registry = new AdapterRegistry();
    registry.register(createFakeAdapter({ id: "fake" }));
    const vault = new Vault(new MemoryVaultBackend());
    const m = await resolveSession({ projectPath: project, registry, vault, bindingsPath, runtimeRoot });
    assert.equal(m.activations.length, 0);
    assert.ok(m.warnings.find((w) => w.includes("gh")));
  });

  it("throws UnknownConnectorError for unregistered connector", async () => {
    const { project, bindingsPath, runtimeRoot } = await setup();
    await writeFile(
      join(project, ".connectors.yaml"),
      "version: 1\nroles:\n  - { id: gh, connector: nope }\n",
    );
    const registry = new AdapterRegistry();
    const vault = new Vault(new MemoryVaultBackend());
    await setProjectBinding(bindingsPath, project, "gh", "nope:any");
    await assert.rejects(
      () => resolveSession({ projectPath: project, registry, vault, bindingsPath, runtimeRoot }),
      UnknownConnectorError,
    );
  });
});
