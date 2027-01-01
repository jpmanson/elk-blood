#!/bin/sh
# Builds the demo page in web/site. Needs a clang with the wasm32 target and its wasm-ld, for example those of
# https://github.com/WebAssembly/wasi-sdk: set BLOOD_CC and BLOOD_WASM_LD to their paths.
set -eu
cd "$(dirname "$0")/.."
blood build elk.web --target wasm32-unknown-unknown --emit cdylib --release --opt z -o web/site/elk.wasm
chmod 644 web/site/elk.wasm
mkdir -p web/site/examples
cp examples/*.json web/site/examples/
