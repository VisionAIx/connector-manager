import type { Adapter } from "./adapter.js";
import { UnknownConnectorError } from "./errors.js";

export class AdapterRegistry {
  #adapters = new Map<string, Adapter>();

  register(adapter: Adapter): void {
    if (this.#adapters.has(adapter.id)) {
      throw new Error(`Adapter '${adapter.id}' already registered`);
    }
    this.#adapters.set(adapter.id, adapter);
  }

  get(id: string): Adapter {
    const a = this.#adapters.get(id);
    if (!a) throw new UnknownConnectorError(id);
    return a;
  }

  has(id: string): boolean {
    return this.#adapters.has(id);
  }

  list(): readonly Adapter[] {
    return [...this.#adapters.values()];
  }
}
