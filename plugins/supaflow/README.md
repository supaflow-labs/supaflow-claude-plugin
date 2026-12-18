# Supaflow Data

Build and run data pipelines directly in Claude. Move data across SaaS apps, databases, data warehouses, and data lakes. Transform data using dbt Core™ models and sync data to your business apps with reverse ETL. Orchestrate pipelines, manage schedules, and troubleshoot issues—all through conversation.

Hosted workflows use OAuth and the Supaflow MCP service. Hosted access works in Claude web, Desktop chat, Cowork, and Claude Code without installing a local executable or configuring local files.

## Enable hosted access before connecting

An organization administrator or personal-account owner must select the intended account and open [Settings > Admin > API Access](https://app.supa-flow.io/settings/api-access). Check **Enable API access**. Under **OAuth applications**, select **Claude**. Click **Save API Access Changes**, review the permissions, then click **Save access settings**. Then connect or retry OAuth. Hosted workflows need no API key or local CLI. Access is off by default, including for administrators. Verify tool access even if the account is labeled connected.

If access is denied, check the active Supaflow account and saved permissions before reconnecting. Do not automatically enable access, substitute CLI authentication, or request secrets in chat. See the [API access guide](https://www.supa-flow.io/docs/settings/api-keys#enable-api-access-first). Native agents and OTP enrollment/recovery are unaffected by these flags.

## Connect

You need a Supaflow account: [create one](https://app.supa-flow.io/sign-up) or [sign in](https://app.supa-flow.io/sign-in). See the [Claude setup guide](https://www.supa-flow.io/agentic-data-pipelines/claude-plugin) for the hosted and separate Code editions.

1. Install **Supaflow Data** from its directory listing, or upload this plugin folder as a ZIP for private testing.

   In Claude Code 2.1.275 or later, you can install the hosted plugin with this slash command.

   ```text
   /plugin install supaflow --marketplace supaflow-labs/supaflow-claude-plugin
   ```

2. In Claude, open the installed plugin and look under **Overview → Connectors** for **supaflow**. Choose **Connect** if needed, or use **Finish setup** if offered.
3. Complete OAuth for the intended Supaflow account. If password sign-in is needed and an email-code page appears, choose **Use another method** and then **Sign in with your password**. Enter credentials only in Supaflow's sign-in form, never in chat.
4. Ask Claude to verify the authenticated identity and accessible workspaces. Choose a workspace if more than one matches your request.
5. Ask **“Help me get started with Supaflow: check my workspace and connections, and explain what I need next.”** Where slash commands are supported, use `/supaflow:setup`. The bundled onboarding skill performs read-only checks and explains missing setup; it does not run automatically on installation or authorize changes. Configure missing source/destination credentials securely in the Supaflow dashboard before creating or running pipelines.

The bundled server is `https://app.supa-flow.io/mcp`. It is the production server, not localhost and not a local process. The plugin does not ship credentials, a hard-coded OAuth client ID/secret, or a callback URL; the host and server handle discovery and authentication.

## Example prompts

- List my available datasources, showing each name, connector type, and state.
- List my pipelines and show their sources and destinations.
- Show my five most recent jobs, newest first.
- Show the source, destination, and selected objects for my Salesforce-to-Snowflake pipeline.
- Run my Salesforce-to-Snowflake pipeline using a normal sync, monitor that job to completion, and summarize its outcome.

Names are examples, not preconfigured resources. Resolve them from the connected account. Missing metrics/configuration are reported as unavailable rather than invented.

## Workflows

The `using-supaflow` skill resolves the connection and workspace and routes to datasource, pipeline, job, or schedule skills. Task skills support natural language. Where slash commands are supported, use names such as `/supaflow:sync-pipeline` or `/supaflow:create-pipeline`.

A normal sync preserves selected objects and configuration and uses `full_resync: false` and `reset_target: false`. New resources require review of the actual configuration and object scope. Deletion, job cancellation, catalog reset, full resync, and target reset require explicit confirmation. For Python source and structured destination development with a compatible CLI, use the [connector skill](skills/build-supaflow-connector/SKILL.md) in a session with shell access to the intended host and its Supaflow CLI. To deploy the wheel, use the [agent skill](skills/manage-supaflow-agent/SKILL.md) on the Docker host. Each skill checks the session capabilities first. Hosted workflows remain available independently.

## Permissions and data

OAuth access is limited by the consenting user's Supaflow permissions and scopes. Every resource operation passes an explicitly resolved workspace ID. A personal account can legitimately have no organization ID.

Claude sends authorized tool arguments to Supaflow's hosted MCP server, which returns accessible metadata, configuration defaults/plans, object selections, job metrics, and stored job responses. Datasource credential configs are not returned; plaintext secrets must not be supplied through chat or tool input. The plugin contains instructions and a server reference, not a separate data store. Conversations and tool results are also processed by the Claude host under its own policies.

Claude's **Tool permissions** settings are user/administrator controls. This package does not preapprove tools or bypass confirmation. Read-only tools can be allowed persistently by the user; write/destructive tools should be reviewed according to the account's risk policy.

Documentation: https://www.supa-flow.io/docs

Support: support@supa-flow.io

License: MIT
