# Supaflow Code Local MCP Safe Executor

Use only the CLI-backed stdio server bundled by Supaflow Code, not the hosted OAuth server. Read this before calling any `mcp__supaflow__*` tool that changes host state, workspace state, files, datasources, pipelines, schedules, jobs, or object selections.

## Tool classes

Workflow read-only calls: `agent_status`, `agent_logs`, `auth_status`, `workspaces_list`, `connectors_list`, `datasources_list`, `datasources_get` without `output_file`, `datasources_catalog` without `output_file` or `refresh`, `pipelines_list`, `pipelines_get`, `pipelines_schema_list`, `projects_list`, `jobs_list`, `jobs_status`, `jobs_get`, `jobs_logs`, `schedules_list`, `schedules_history`, `docs` without `output_file` or `refresh`.

MCP annotations are per tool, not per argument. Tools that can write host files or refresh data are annotated conservatively even when a specific call is workflow-read-only.

Host-file tools: `datasources_get` with `output_file`, `datasources_catalog` with `output_file`, `docs` with `output_file`, `datasources_init`, `pipelines_init`, `pipelines_prepare_create`. These write to the host filesystem where the MCP server runs. Use explicit host paths and tell the user which path is being written. `pipelines_prepare_create` also calls `datasources catalog`; set `refresh_catalog: true` only after the user explicitly asks to refresh the source catalog.

These paths belong to the local MCP process on the Claude Code machine. Verify a file is actually accessible before reading or editing it. If a workflow requires editing a host-generated env/config/object file and no dedicated MCP tool performs that exact edit, STOP and ask the user to edit the host file themselves or switch to a terminal CLI session. Do not claim the file was edited unless a tool actually edited the host file. Do not assume paths exist on another machine.

Workspace- or host-mutating tools: `workspaces_select`, `datasources_create`, `datasources_edit`, `datasources_test`, `datasources_enable`, `datasources_disable`, `datasources_refresh`, `pipelines_create_from_plan`, `pipelines_create`, `pipelines_edit`, `pipelines_schema_select`, `pipelines_schema_add`, `pipelines_enable`, `pipelines_disable`, `pipelines_sync`, `projects_create`, `schedules_create`, `schedules_edit`, `schedules_enable`, `schedules_disable`, `schedules_run`, `agent_start` (use `approve: true` only with explicit authorization for job routing), `agent_stop`.

Destructive tools: `projects_delete` (includes dependent pipelines), `datasources_reset_catalog` (pauses affected activity), `dbt_git_discard` (loses selected working changes), `datasources_delete`, `pipelines_delete`, `schedules_delete`, `jobs_cancel`, `agent_remove` (always -- it force-removes the container; with `purge: true` it also deletes the agent identity volume, and new enrollment requires separate confirmation), `agent_upgrade` (CLI/MCP 0.5.0+; stops and replaces the current container but preserves the identity volume and attempts rollback), and `pipelines_sync` when `reset_target: true`.

Credential-bearing outputs: `datasources_get`, env-file exports, and some logs can include `configs`, encrypted secret blobs, token-like values, or other credential-shaped data. Never paste those values into chat. When reporting datasource details, use only safe fields: `name`, `api_name`, `id`, `state`, `connector_name`, `connector_type`, project linkage, counts, and non-secret capability summaries.

That rule is about **chat hygiene, not disk hygiene**. Sensitive datasource fields are stored encrypted -- a `BEFORE INSERT OR UPDATE` trigger (`encrypt_datasource_config`) encrypts them server-side, and the CLI holds no decryption key. So `datasources_get` returns `enc:` envelopes, and `output_file` exports write those same envelopes. Writing an env-file export to disk is safe and is the intended way to edit a datasource: **do not refuse `output_file` on secret-hygiene grounds.** What you must not do is echo envelopes (or key fingerprints) into the transcript, because the transcript is durable and the blobs are noise.

## dbt and connector workflows

Read-only dbt tools include project and run lists, project get, file list/get, run results, lineage, catalog, docs get, and Git status/diff. Connector list and doctor are read-only. Local connector init, check, manifest check/generate, test, lock and build may run code or write host files. Use the intended host and an explicitly scoped project directory.

For `dbt_files_save` and `dbt_docs_save`, confirm overwrites against the reviewed path and revision. For `dbt_compile` and `dbt_docs_generate`, check whether the selected project macros write to the warehouse and confirm their effects. Obtain explicit user confirmation of the target and scope for `dbt_seed`, `dbt_run`, `dbt_snapshot`, `dbt_build`, and tests that persist failures. Confirm any full refresh explicitly. A requested connector build covers its documented local checks and `connectors_build`. Within that approved scope, verify inputs and results at each step and continue without asking again. Scope other writes (docs save, preview, import, branch, switch, commit and pull) to the requested operation. Show the exact paths and obtain immediate confirmation before discard. Obtain authorization for the branch and remote before push. Project creation and destructive operations retain their confirmation gates.

## Required sequence for other non-read-only MCP calls

1. Read current state first with the narrowest read-only tool that proves the target exists.
2. Present the exact operation in plain language, including workspace, target name/api_name/id, changed fields, file path if any, and blast radius.
3. Ask exactly one confirmation question and wait. Do not infer approval from edits, object-scope answers, or MCP's own approval prompt.
4. Call the mutating MCP tool only after explicit user confirmation.
5. Re-read state after the tool call and report verified live state, not assumptions.

## Additional hard gates

- In local stdio MCP mode, prefer `mcp__supaflow__pipelines_prepare_create` then `mcp__supaflow__pipelines_create_from_plan` for pipeline creation. Do not use raw `mcp__supaflow__pipelines_create` unless the user explicitly asks for the low-level tool.
- Before `mcp__supaflow__pipelines_create_from_plan`: present `config_summary`, object count/preview, final config changes, and object scope from the prepared plan; require final explicit confirmation; pass `confirmed: true` only after that confirmation.
- Before raw `mcp__supaflow__pipelines_create`: follow [the local pipeline creation workflow](../create-pipeline/SKILL.md); run `pipelines_init`; present actual config values; require object-scope choice; require final explicit confirmation.
- Before `mcp__supaflow__pipelines_schema_select`: read the current selected schema with `pipelines_schema_list(with_fields:true)` unless the user explicitly needs currently deselected objects. Use `all:true` only for bulk-adding deselected objects because it scans the full catalog. Edit only the selected/field flags requested by the user, show selected counts, then confirm.
- Before `mcp__supaflow__pipelines_sync` with `full_resync` or `reset_target`: state whether cursors reset and whether destination tables are dropped/recreated; require explicit confirmation.
- Before `mcp__supaflow__pipelines_delete`, follow the [pipeline deletion review](../delete-pipeline/SKILL.md#step-4-ask-for-explicit-confirmation). Show the resolved workspace, pipeline and impact. Wait for a new user message containing exactly `YES`. Any other reply cancels the deletion. MCP approval alone is insufficient. Use the approved MCP operation once, without running the CLI deletion as well.
- Before any other delete: show the resolved target details and ask the user to confirm deletion by name or with an unambiguous yes. MCP approval alone is not confirmation.
- Before `mcp__supaflow__jobs_cancel`: require the exact tool to be present, call `jobs_status`, continue only for a `queued`, `picked`, or `running` job, show its exact id/status/message and cancellation impact, then get explicit confirmation. MCP approval alone is not confirmation. After cancellation, call `jobs_status` again and report the verified database state.
- For all agent changes, including `agent_remove` and `agent_upgrade`, follow the [agent workflow](../manage-supaflow-agent/SKILL.md) for status, identity protection and separate confirmation. Use the [local tool inputs](../manage-supaflow-agent/local-mcp.md).
- After any sync trigger: capture `job_id`; if polling, use `jobs_status` only for polling; once terminal, call `jobs_get` before giving the final result.

## Error handling

If a mutating tool returns an error, STOP. Show the relevant error with any credential material redacted. Do not retry with a different name, prefix, target, object list, cron, or config unless the user explicitly chooses that correction after seeing the error. For an uncertain timeout, reconcile current state before proposing a retry.
