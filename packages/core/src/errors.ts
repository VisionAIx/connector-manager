export class ConnectorManagerError extends Error {
  readonly code: string;
  readonly hint?: string;
  constructor(code: string, message: string, hint?: string) {
    super(message);
    this.name = "ConnectorManagerError";
    this.code = code;
    if (hint !== undefined) this.hint = hint;
  }
}

export class VaultLockedError extends ConnectorManagerError {
  constructor() {
    super("VAULT_LOCKED", "Vault is locked", "Run `cm unlock` or configure a keychain master key");
  }
}

export class VaultIntegrityError extends ConnectorManagerError {
  constructor(detail: string) {
    super("VAULT_INTEGRITY", `Vault integrity check failed: ${detail}`,
      "The vault file may be corrupted or tampered with. Restore from backup.");
  }
}

export class UnknownConnectorError extends ConnectorManagerError {
  constructor(connector: string) {
    super("UNKNOWN_CONNECTOR", `No adapter registered for connector '${connector}'`,
      "Check `cm list --adapters` to see available adapters, or install one via `npm i @connector-manager/adapter-<name>`.");
  }
}

export class MissingBindingError extends ConnectorManagerError {
  constructor(role: string, project: string) {
    super("MISSING_BINDING", `Role '${role}' has no profile bound in project ${project}`,
      `Run \`cm bind ${role} <profile>\` to resolve.`);
  }
}

export class MissingProfileError extends ConnectorManagerError {
  constructor(pid: string) {
    super("MISSING_PROFILE", `Profile '${pid}' not found in vault`,
      "Run `cm list` to see available profiles or `cm login <connector>` to create one.");
  }
}

export class InvalidConnectorsFileError extends ConnectorManagerError {
  constructor(detail: string) {
    super("INVALID_CONNECTORS_FILE", `.connectors.yaml is invalid: ${detail}`);
  }
}
