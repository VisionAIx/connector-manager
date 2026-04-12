# OSS-Fuzz integration kit

Everything in this directory is a drop-in payload for
[google/oss-fuzz](https://github.com/google/oss-fuzz). To enroll
connector-manager in continuous coverage-guided fuzzing:

1. **Pick a real monitored email address** and replace the three
   `security@visionaix.invalid` placeholders in `project.yaml` with it.
   OSS-Fuzz uses it to notify maintainers when new bugs are found (with
   a 90-day embargo).

2. Fork <https://github.com/google/oss-fuzz>, create a branch, and add
   this directory as `projects/connector-manager/`:

   ```bash
   git clone https://github.com/<your-fork>/oss-fuzz
   cd oss-fuzz
   mkdir -p projects/connector-manager
   cp -r <connector-manager repo>/oss-fuzz/* projects/connector-manager/
   ```

3. Verify it builds locally (requires Docker):

   ```bash
   python infra/helper.py build_image --pull connector-manager
   python infra/helper.py build_fuzzers connector-manager
   python infra/helper.py check_build connector-manager
   python infra/helper.py run_fuzzer connector-manager fuzz_vault_deserializer
   ```

4. Open a PR to google/oss-fuzz with the new directory. The OSS-Fuzz
   team typically reviews and merges new-project PRs in 1–2 weeks.

## What each fuzz target covers

| File | Target | Invariant |
|---|---|---|
| `fuzz_vault_deserializer.js` | `deserializeBlob` + `decrypt` | Never crashes; wrong key never returns plaintext silently |
| `fuzz_connectors_yaml.js` | `.connectors.yaml` parser | All malformed input wrapped as `InvalidConnectorsFileError` |
| `fuzz_bindings_json.js` | `bindings.json` reader | Parses or throws; never crashes |

## Scorecard impact

Once accepted into OSS-Fuzz, the `Fuzzing` signal on the OpenSSF
Scorecard flips from 0 to 10, lifting the overall score by ~1 point.
