# Supaflow Code Setup Gate

This GitHub edition is supported only in Claude Code with a local shell on the host. The assistant can use verified local stdio MCP without direct terminal access. In web chat, Desktop chat, or Cowork, stop and direct the user to the hosted edition. Do not install or locate local programs there.

Use the installed command's `--help` and `supaflow --help` for syntax questions without signing in. For private agents or Docker deployment follow the [agent workflow](../manage-supaflow-agent/SKILL.md). For local connector authoring follow the [Python connector workflow](../build-supaflow-connector/SKILL.md).

## Local MCP gate

The plugin's `.mcp.json` runs `supaflow mcp` locally and is not the installation path for Desktop chat. Do not treat hosted OAuth as proof of local access. Resolve actual tool names including any plugin prefix. For example, `mcp__supaflow__auth_status` refers to the CLI-backed server.

Require Supaflow CLI 0.13.0+ for the selected interface. For stdio MCP, check `server/discover` metadata (`_meta["io.modelcontextprotocol/serverInfo"].version`), the legacy handshake (`serverInfo.version`) or the current SessionStart check. Stop if unverified. Require the exact local capability, especially `agent_upgrade` and `jobs_cancel`. Missing tools may require a CLI upgrade and a fresh client session.

## Terminal CLI gate

For terminal commands verify Node.js 20+ and the CLI with `node --version` and `supaflow --version`. Never auto-install Node. For a missing or outdated CLI, offer `npm install -g "@getsupaflow/cli@>=0.13.0"` and wait for explicit confirmation before running it. Recheck after installation. Neither SessionStart warnings nor tool permissions authorize dependency changes. Never restart user-managed services or start an offline agent as setup.

## Workspace access

For a read in an unambiguous current workspace, use the requested tool directly. The CLI checks credentials and workspace access for pipeline, datasource, project, dbt, schedule and job reads, including through local MCP. A successful scoped read verifies access for that call.

- For identity questions or an uncertain account, use local `auth_status` with `verify: true` or `supaflow auth status --verify --json`. Report the verified `app_url`, principal, `organization_name` and `organization_id`. A null ID means personal. A missing name alone proves nothing. For an organization key, `created_by_user_id` identifies its creator. Plain status shows local configuration only. If verification is unavailable, say so.
- For a named workspace or proposed change, match the effective `workspace_id` to the intended target. Verified identity alone does not prove workspace access. Only `workspace_status: accessible` verifies the selection.
- Use `workspaces_list` or `supaflow workspaces list --json` to resolve names, offer choices if none is selected or diagnose access. Stop on a mismatch or ambiguity and ask the user. Switch only for the user's explicit choice with `workspaces_select` or `supaflow workspaces select <id>`. This affects subsequent calls. Recheck the effective ID after a switch or login because overrides can take precedence.
- Before writing within a workspace, verify the target with a current scoped read. Never use a write to test access. If the account, workspace or target changes, stop and review the new scope with the user.
- Stop on authentication, authorization or transport failure. Resolve it before continuing. Never repeat an uncertain mutation through another interface.

## Local sign-in

If unauthenticated, have the user run `supaflow auth login` in their own terminal. Browser OAuth with PKCE is the default. The user reviews the account, organization, permissions and return destination. Never initiate login over MCP, approve consent for the user or switch methods after an OAuth failure. If prompted for a key unexpectedly, check the CLI version. Local stdio MCP shares the CLI login. Never copy a hosted grant or put credentials into MCP configuration.

For headless use or an explicit choice, the user can configure `SUPAFLOW_API_KEY` securely. It overrides stored OAuth. Never accept, request, or echo an API key or token in chat. Never print the environment or credential file. Preserve working logins. Signing in with another method replaces the stored login and requires user intent. Diagnose unexpected accounts via `auth_status` fields `method` and `source` when available.

## API access

An organization administrator or personal-account owner must select the intended account and open [Settings > Admin > API Access](https://app.supa-flow.io/settings/api-access). Check **Enable API access**. For browser login, select **Supaflow CLI** under **OAuth applications**. For key-based access, select **Allow API keys** instead. Click **Save API Access Changes**, review the permissions, then click **Save access settings**. Create keys only in [Settings > API Keys](https://app.supa-flow.io/settings/api-keys) after saving. Access is off by default, including for administrators.

On denial, have the user or administrator check the account and [saved permissions](https://www.supa-flow.io/docs/settings/api-keys#enable-api-access-first). Never change access settings automatically. Hosted Claude access is separate. Existing agent identities and dashboard OTP enrollment or recovery are independent of these flags.
