#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
source "$SCRIPT_DIR/../test-helpers.sh"

echo "Testing hook output..."

# Run hook with a fully controlled PATH.
# Only mock_dir + /usr/bin + /bin are on PATH, plus python3 is symlinked into mock_dir.
# This ensures removing a mock truly simulates a missing command.
run_hook_with_mocks() {
    local mock_dir="$1"
    # Symlink python3 into mock dir so the hook's escape function works
    local python3_path
    python3_path="$(command -v python3)"
    ln -sf "$python3_path" "$mock_dir/python3"
    # Also need printf, sed, sort, head, grep, bash from system
    ORIGINAL_PATH="$PATH"
    export PATH="$mock_dir:/usr/bin:/bin"
    # Skip Homebrew PATH injection so removing a mock truly simulates missing command
    export _SUPAFLOW_HOOK_TEST=1
    local output
    # Execute the configured command with an install path that contains spaces.
    local hook_command
    hook_command=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["hooks"]["SessionStart"][0]["hooks"][0]["command"])' "$PLUGIN_ROOT/hooks/hooks.json")
    ln -s "$PLUGIN_ROOT" "$mock_dir/Plugin With Spaces"
    output=$(CLAUDE_PLUGIN_ROOT="$mock_dir/Plugin With Spaces" bash -c "$hook_command")
    unset _SUPAFLOW_HOOK_TEST
    export PATH="$ORIGINAL_PATH"
    rm -rf "$mock_dir"
    echo "$output"
}

# Scenario 1: Healthy env - valid JSON shape, correct hookEventName, has HARD RULES, no [SETUP]
mock_dir=$(create_mock_cli)
output=$(run_hook_with_mocks "$mock_dir")

json_shape=$(echo "$output" | python3 -c "
import json, sys
try:
    d = json.load(sys.stdin)
    h = d['hookSpecificOutput']
    assert h['hookEventName'] == 'SessionStart'
    assert isinstance(h['additionalContext'], str)
    print('valid_shape')
except Exception as e:
    print('invalid: ' + str(e))
" 2>/dev/null || echo "parse_error")
assert_contains "$json_shape" "^valid_shape$" "healthy env: output is valid JSON with correct hookSpecificOutput shape"

hook_event=$(echo "$output" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['hookSpecificOutput']['hookEventName'])" 2>/dev/null || echo "")
assert_contains "$hook_event" "SessionStart" "healthy env: hookEventName is SessionStart"

additional_ctx=$(echo "$output" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['hookSpecificOutput']['additionalContext'])" 2>/dev/null || echo "")
assert_contains "$additional_ctx" "HARD RULES" "healthy env: additionalContext contains HARD RULES"
assert_contains "$additional_ctx" "Available Commands" "healthy env: additionalContext contains commands table"
assert_contains "$additional_ctx" "Parser Contracts" "healthy env: additionalContext contains parser contracts"
assert_contains "$additional_ctx" "Local MCP gate" "healthy env: additionalContext contains local MCP gate"

# The setup gate must be injected, and ahead of the entry skill.
assert_contains "$additional_ctx" "Supaflow Code Setup Gate" "healthy env: additionalContext contains the setup gate"
gate_order=$(echo "$output" | python3 -c "
import json, sys
c = json.load(sys.stdin)['hookSpecificOutput']['additionalContext']
ok = ('Supaflow Code Setup Gate' in c and '# Supaflow Code\n' in c
      and c.index('Supaflow Code Setup Gate') < c.index('# Supaflow Code\n'))
print('before' if ok else 'not_before')
" 2>/dev/null || echo "err")
assert_contains "$gate_order" "^before$" "healthy env: setup gate is injected before the entry skill"

assert_not_contains "$output" "\[SETUP:CLI\]" "healthy env: no CLI setup warnings"

# Scenario 2: Missing CLI - supaflow not on PATH
mock_dir=$(create_mock_cli)
rm -f "$mock_dir/supaflow"
output=$(run_hook_with_mocks "$mock_dir")
assert_contains "$output" "\[SETUP:CLI\]" "missing CLI: output contains CLI setup warning"
assert_contains "$output" "not installed" "missing CLI: output contains 'not installed'"

# Scenario 3: Fail closed before authentication on unsupported runtimes.
export MOCK_AUTH_STATUS='{"authenticated":false}'
for version in v19.9.9 v20.0.0-rc.1 invalid; do
  mock_dir=$(create_mock_cli)
  output=$(MOCK_NODE_VERSION="$version" run_hook_with_mocks "$mock_dir")
  assert_contains "$output" "\[SETUP:CLI\].*Node.js v20.0.0+" "reject Node.js $version"
  assert_not_contains "$output" "CLI is not authenticated" "skip auth for unsupported Node.js $version"
done
for version in 0.12.99 0.13.0-beta.1 invalid; do
  mock_dir=$(create_mock_cli)
  output=$(MOCK_CLI_VERSION="$version" run_hook_with_mocks "$mock_dir")
  assert_contains "$output" "\[SETUP:CLI\].*requires v0.13.0+" "reject CLI $version"
  assert_not_contains "$output" "CLI is not authenticated" "skip auth for unsupported CLI $version"
done
unset MOCK_AUTH_STATUS
mock_dir=$(create_mock_cli)
output=$(MOCK_NODE_VERSION=v22.0.0 MOCK_CLI_VERSION=0.14.0 run_hook_with_mocks "$mock_dir")
assert_not_contains "$output" "\[SETUP:CLI\]" "newer Node.js and CLI versions supported"

# Scenario 4: Unauthenticated
mock_dir=$(create_mock_cli)
export MOCK_AUTH_STATUS='{"authenticated":false}'
output=$(run_hook_with_mocks "$mock_dir")
unset MOCK_AUTH_STATUS
assert_contains "$output" "not authenticated" "unauthenticated: output contains 'not authenticated'"

# Scenario 5: No workspace selected
mock_dir=$(create_mock_cli)
export MOCK_AUTH_STATUS='{"authenticated":true,"workspace_id":null}'
output=$(run_hook_with_mocks "$mock_dir")
unset MOCK_AUTH_STATUS
assert_contains "$output" "No workspace" "no workspace: output contains 'No workspace'"

# Both CLI auth methods must satisfy readiness without credential output.
for auth_method in oauth api_key; do
  mock_dir=$(create_mock_cli)
  export MOCK_AUTH_STATUS="{\"authenticated\":true,\"method\":\"$auth_method\",\"workspace_id\":\"ws_test\",\"refresh_token\":\"fixture-sensitive-marker\"}"
  output=$(run_hook_with_mocks "$mock_dir")
  unset MOCK_AUTH_STATUS
  assert_not_contains "$output" "\\[SETUP:CLI\\]" "$auth_method: no CLI setup warnings"
  assert_not_contains "$output" "fixture-sensitive-marker" "$auth_method: credentials stay out of hook context"
done

# Scenario 6: Missing Node.js
mock_dir=$(create_mock_cli)
rm -f "$mock_dir/node"
output=$(run_hook_with_mocks "$mock_dir")
assert_contains "$output" "Node.js" "missing node: output contains 'Node.js'"

print_summary
