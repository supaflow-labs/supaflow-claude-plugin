# Supaflow plugins for Claude

This marketplace offers two plugins from [Supaflow Data](https://www.supa-flow.io). Both use the existing Supaflow platform. Choose one edition per workflow to keep hosted OAuth and local CLI credentials separate.

| Package | Installable name | Intended use | Execution surface |
| --- | --- | --- | --- |
| [Supaflow](plugins/supaflow/README.md) | `supaflow` | Claude web, Desktop chat, Cowork and hosted workflows in Claude Code | Hosted HTTP MCP with OAuth and one bundled workflow skill |
| [Supaflow Code](plugins/supaflow-code/README.md) | `supaflow-code` | GitHub installs in Claude Code with a local shell | Local CLI-backed stdio MCP, CLI commands, and private-agent lifecycle support |

## Install from GitHub in Claude Code

- **Supaflow** — Follow the [Claude setup guide](https://www.supa-flow.io/agentic-data-pipelines/claude-plugin) and [enable Claude under OAuth applications](https://www.supa-flow.io/docs/settings/api-keys#enable-api-access-first). Ask “Which Supaflow workspaces can I access?” for a read-only check.
- **Supaflow Code** — In a local Claude Code session with Node.js 20+ and Python 3, [install and authenticate Supaflow CLI 0.13.0 or newer](plugins/supaflow-code/README.md#local-prerequisites). The local MCP server uses the CLI’s credentials.

Register the repository as a marketplace, then install the desired edition by its full ID:

```bash
claude plugin marketplace add https://github.com/supaflow-labs/supaflow-claude-plugin.git
claude plugin install supaflow-code@supaflow
```

For MCP-only workflows in Claude Code, choose `supaflow@supaflow` instead. Installing the repository's marketplace does not install both plugins. These commands fetch the published GitHub revision, not uncommitted local changes.

For Claude web, Desktop chat, and Cowork, use the **Supaflow** package. Add a published marketplace through **Customize > Plugins > Add > Add marketplace**, or upload only the `plugins/supaflow` folder as a ZIP for a private test. Find **supaflow** under **Overview → Connectors**, choose **Connect** and complete OAuth for the intended account.

## Layout

```text
.claude-plugin/marketplace.json
plugins/
  supaflow/
    .claude-plugin/plugin.json
    .mcp.json
    skills/
    README.md
    LICENSE
  supaflow-code/
    .claude-plugin/plugin.json
    .mcp.json
    skills/
    hooks/
    README.md
    LICENSE
tests/
docs/
```

The repository root is a marketplace, not an installable plugin. Every marketplace `source` points at one self-contained folder. There are no cross-package symlinks or runtime imports.

## Where skills live

The hosted plugin bundles [supaflow-workflow](plugins/supaflow/skills/supaflow-workflow/SKILL.md) and its [safety reference](plugins/supaflow/skills/supaflow-workflow/safety.md). These cover setup, workspace selection, approvals and verification even when Claude cannot load server skills. Ask for a task in plain language. The former hosted task shortcuts such as `/supaflow:setup` are no longer bundled.

Supported clients can discover the detailed workflows through the hosted MCP server. Edit those guides in [supaflow-ai-plugins](https://github.com/supaflow-labs/supaflow-ai-plugins#check-the-mcp-skill-catalogs) and regenerate the server catalog there. Keep the hosted plugin independent of the detailed skill tree.

Supaflow Code keeps its CLI setup, task shortcuts, Python connector and private agent skills. Both plugin repositories compare the local `manage-supaflow-agent` directory in CI. For changes to that directory, use matching branches. Otherwise CI checks the peer's main branch.

## Develop and validate without installing

```bash
claude plugin validate .
claude plugin validate ./plugins/supaflow
claude plugin validate ./plugins/supaflow-code
bash tests/run-tests.sh
bash tests/run-tests.sh --medium
```

The default suite checks both package boundaries, manifests, skills, local hook behavior, and command frontmatter. Medium adds offline hosted-contract regressions and existing CLI parser/workflow guards. No dependency installation or authenticated service calls are required.

For an explicitly authorized interactive local test, load one package, not the repository root:

```bash
claude --plugin-dir ./plugins/supaflow-code
```

This starts a real session and can launch the configured local MCP process. Validate/static-test commands do not install a plugin or launch a test session.

`--slow`, `--live`, and `--all` use Claude or an authenticated Supaflow CLI and may call external services or mutate a workspace. They are opt-in and require explicit authorization. Do not use them as offline verification.

## Migration and distribution

Existing users who installed `supaflow` for local stdio MCP workflows should install `supaflow-code@supaflow` instead. The original `supaflow` identity is retained for hosted MCP. CLI credentials and hosted OAuth grants remain separate; do not reuse a connection label as proof of identity.

See [distribution and migration](docs/PLUGIN_DISTRIBUTION.md) for package-only submission boundaries, account verification, host permission controls, and live-test expectations. Runtime edits increment the affected package's version.

## License

MIT. Each installable package includes the repository license.
