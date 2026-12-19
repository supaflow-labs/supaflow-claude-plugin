# Supaflow

Build and monitor data pipelines in Claude. Check your connections, schedule syncs, work on dbt Core™ models and investigate failed jobs in the Supaflow workspace you choose.

## Connect your account

You need a Supaflow account with access to the intended workspace. An organization administrator or personal account owner can enable Claude under **Settings → Admin → API Access** in Supaflow. In Claude, open the Supaflow connector and complete OAuth. Enter credentials only in the sign-in form.

In Claude Code, you can install the plugin from its marketplace.

```text
/plugin install supaflow --marketplace supaflow-labs/supaflow-claude-plugin
```

See the [Claude setup guide](https://www.supa-flow.io/agentic-data-pipelines/claude-plugin) for connection help.

## Try it

- “Which Supaflow workspaces can I access?”
- “Show my last five pipeline runs and explain the latest failure.”
- “Plan a nightly Salesforce sync to Snowflake. Show the selected tables before creating anything.”

## What the plugin does

The plugin includes one workflow skill and a connection to [Supaflow's hosted MCP server](https://app.supa-flow.io/mcp). When you ask Claude to use Supaflow, it sends the relevant tool arguments to Supaflow over HTTPS. These can include workspace and resource IDs, connection settings, pipeline selections, schedules, SQL or dbt project files. Claude receives the requested results, which can include metadata, previews, files, job logs and row counts.

Depending on your request and permissions, Supaflow can change or delete resources, run syncs and dbt commands, or update Git branches. Jobs run on your configured Supaflow infrastructure and can read and write connected systems. Review the target and scope before approving changes.

On supported clients, the connector can also provide Markdown workflow guides and reference files through Skills over MCP. Claude may ask before loading them. Tool availability depends on your account and workspace permissions. The plugin includes no scripts, local server or hooks. Connecting alone runs no jobs.

[Privacy policy](https://www.supa-flow.io/legal/privacy-policy) · [Terms of use](https://www.supa-flow.io/legal/terms-of-use) · [Support](https://www.supa-flow.io/contact-us)
