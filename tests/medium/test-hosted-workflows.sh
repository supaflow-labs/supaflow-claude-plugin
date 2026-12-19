#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
node --test "$SCRIPT_DIR/hosted-workflows.mjs"
