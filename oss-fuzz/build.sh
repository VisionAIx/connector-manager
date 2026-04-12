#!/bin/bash -eu
# Copyright 2026 The connector-manager authors
# Licensed under MIT. See LICENSE in the project root.

cd $SRC/connector-manager

# OSS-Fuzz provides Node + Jazzer.js pre-installed. We just need to build
# our own packages and then compile the fuzz targets.
npm install --no-audit --no-fund
npm run build

# One compile step per fuzz target.
compile_javascript_fuzzer \
  connector-manager \
  oss-fuzz/fuzz_vault_deserializer.js \
  --sync

compile_javascript_fuzzer \
  connector-manager \
  oss-fuzz/fuzz_connectors_yaml.js \
  --sync

compile_javascript_fuzzer \
  connector-manager \
  oss-fuzz/fuzz_bindings_json.js \
  --sync
