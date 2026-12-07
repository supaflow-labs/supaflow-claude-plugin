---
name: supaflow-jobs
description: Look up job status, metrics, or logs, and safely cancel an active job
---

# Supaflow Jobs

This skill belongs to Supaflow Code and is supported only in Claude Code with a local shell. Read [the setup gate](../using-supaflow/setup-preamble.md) and [entry rules](../using-supaflow/SKILL.md) first. Use the hosted Supaflow edition in web chat, Desktop chat, or Cowork; do not treat a hosted connection as local CLI authentication.

For job inspection, use `/supaflow-code:check-job` or `/supaflow-code:explain-job-failure`. This skill also defines the guarded workflow for job cancellation and provides background knowledge about job status, per-object metrics, and log analysis.

Jobs are async execution records created by pipeline syncs, datasource tests, and schema refreshes. Every `pipelines sync`, `datasources create`, `datasources test`, and `datasources refresh` command creates a job.

Job inspection workflows require authentication and an active workspace. The direct cancel command requires authentication; `cancel_job(p_job_id)` resolves access through job RLS, so it does not perform a separate selected-workspace validation query.

## Listing Jobs

```bash
# List recent jobs
supaflow jobs list --json

# Filter by status
supaflow jobs list --filter status=running --json
supaflow jobs list --filter status=failed --json
supaflow jobs list --filter status=completed --json
supaflow jobs list --filter status=queued --json

# Filter by pipeline
supaflow jobs list --filter pipeline=<pipeline-uuid> --json
```

List output follows the standard contract:

```json
{
  "data": [
    {
      "id": "13cfe303-c67e-...",
      "job_type": "pipeline_run",
      "job_status": "completed",
      "reference_id": "3d72f887-...",
      "reference_type": "pipeline",
      "created_at": "2026-03-25T10:00:00Z",
      "updated_at": "2026-03-25T10:01:00Z"
    }
  ],
  "total": 5,
  "limit": 25,
  "offset": 0
}
```

Available filters: `status` (by job_status), `pipeline` (by pipeline UUID), `type` (by job_type). Supports `--limit <n>` (default 25) and `--offset <n>` for pagination.

## Viewing Job Details

```bash
supaflow jobs get <job-id> --json
```

**`jobs get` is context-aware:** while a job is running, it may return only lightweight status. Once the job reaches a terminal state (completed, failed, etc.), it includes full per-object details with metrics. Even so, prefer `jobs status` for polling and use `jobs get` only after terminal state.

Local MCP `jobs_status` runs `jobs status --summary` and returns `job.status` and `job.statusMessage`. The plain CLI JSON examples below return top-level `job_status` and `status_message`.

**Polling pattern for agents:**
```bash
# Plain JSON includes job_response. Use --summary for compact polling.
supaflow jobs status <job-id> --json
# While running: { "id": "...", "job_status": "running", "status_message": "...", "job_response": null }
# After terminal: { "id": "...", "job_status": "completed", "status_message": "...", "job_response": { "total_objects": 2, ... } }

# Once terminal (completed/failed), use `jobs get` for per-object breakdown
supaflow jobs get <job-id> --json
# Returns: job header + object_details with per-object metrics
```

**IMPORTANT: In polling loops, NEVER use `status` as a shell variable name.** It is a read-only builtin in zsh. Use `job_status` or `poll_status` instead.

For compact polling use `supaflow jobs status <id> --summary --json` and read `job.status`. Plain `--json` includes the full `job_response` by default. Use `jobs get` for per-object details.

Job details (only in terminal state) include per-object metrics showing the three-stage pipeline execution:

- **Ingestion**: Read records from source
- **Staging**: Write records to temporary storage
- **Loading**: Merge records into destination

Human-readable output format:

```
Job:      13cfe303-c67e-...
Type:     pipeline_run
Status:   completed
Duration: 58s

Object Details:
OBJECT                    INGESTION   STAGING     LOADING     ROWS
public.accounts           completed   completed   completed   14
public.contacts           completed   completed   completed   16
public.tasks              completed   completed   completed   3
```

**`jobs get` JSON field names** -- use EXACTLY these names, do NOT guess alternatives:

For a terminal job, summarize only fields actually present. Preserve recorded zero values and report missing or null counts and durations as unavailable.

**Field name cheat sheet (do NOT invent alternatives):**
- Job header: `job_status`, `status_message`, `execution_duration_ms`, `job_type`, `reference_id`, `reference_type`, `job_response`
- Job response: `total_objects`, `total_rows_source`, `total_rows_destination`, `total_failed`, `total_skipped`
- Object details array: `object_details` (NOT `objects` or `object_statuses`)
- Object name: `fully_qualified_source_object_name` (NOT `object_name` or `name`)
- Object stages: `ingestion_status`, `staging_status`, `loading_status` (NOT `status` or `object_status`)
- Object metrics: `ingestion_metrics.output_row_count` (NOT `rows_extracted` or `rows_read`)

**`jobs logs` uses DIFFERENT field names** (not `job_status`/`status_message`/`job_response`):
```json
{ "id": "...", "status": "completed", "message": null, "response": { ... } }
```

## Job Logs

View the job response and log output:

```bash
supaflow jobs logs <job-id> --json
```

Inspect the returned `message` and `response` for stored error detail. A null response means no response was stored. Full execution logs reside on the agent filesystem.

## Cancelling a Job

Cancellation is destructive and requires an explicit user confirmation. An MCP approval prompt is tool approval only and does not replace this workflow confirmation.

Before starting the cancellation workflow, verify that the active execution surface supports it:

- Local stdio MCP in Claude Code: require the exact `mcp__supaflow__jobs_cancel` tool. If it is missing, tell the user to upgrade the host Supaflow CLI/MCP server and restart the session, then STOP.
- Terminal CLI: run `supaflow jobs cancel --help`. If the command is missing, tell the user to upgrade the Supaflow CLI, then STOP.

Then follow this sequence:

1. Read the job with `mcp__supaflow__jobs_status` or `supaflow jobs status <job-id> --json`.
2. Continue only when `job_status` is `queued`, `picked`, or `running`. A terminal job cannot be cancelled.
3. Show the exact job `id`, `job_status`, and `status_message`. Explain that cancellation stops further processing and ask exactly one explicit confirmation question.
4. After confirmation, call `mcp__supaflow__jobs_cancel` or run `supaflow jobs cancel <job-id> --json`.
5. Parse exactly `id` and `job_status`. Successful cancellation returns `{ "id": "<job-id>", "job_status": "cancelled" }`.
6. Re-read `jobs status` and report the verified database state. The agent process may observe the cancellation asynchronously, but the job status and actor-stamped status message are updated atomically by `cancel_job(p_job_id)`.

The cancel command itself makes one cancellation RPC call. The status reads above exist for user confirmation and post-action verification; they are not command-side validation calls. The RPC owns authorization, workspace access, active-state validation, the state transition, and the actor-stamped status message. A false result is intentionally reported generically because the job may be terminal, inaccessible, or missing.

## Job Statuses

| Status | Meaning |
|--------|---------|
| `queued` | Waiting for agent pickup |
| `picked` | Picked up by an agent |
| `running` | Currently executing |
| `completed` | Finished successfully |
| `completed_with_warning` | Finished but with non-fatal issues |
| `failed` | Execution failed |
| `skipped` | Finished without executing the work |
| `timed_out` | Execution timed out |
| `cancelled` | Manually or automatically cancelled |

## Job Types

| Type | Created by |
|------|-----------|
| `pipeline_run` | `pipelines sync` |
| `datasource_test` | `datasources create`, `datasources test` |
| `datasource_schema_refresh` | `datasources refresh`, `datasources catalog --refresh` |

## Diagnosing Failures

Follow [Explain job failure](../../commands/explain-job-failure.md) to verify the CLI syntax for a how-to request or inspect the stored error and failed object stages for a live diagnosis.

## Common Operations

### Trigger sync and poll for completion

```bash
# Start the sync
supaflow pipelines sync my_pipeline --json
# Returns: { "job_id": "...", "pipeline_id": "...", "status": "queued" }

# Poll with the full CLI status shape
supaflow jobs status <job-id> --json
# Repeat until job_status reaches a terminal state (including skipped and timed_out)

# Get full details after terminal state
supaflow jobs get <job-id> --json
```

### Find failed jobs in the last batch

```bash
supaflow jobs list --filter status=failed --json
```

### Get row counts from a completed job

```bash
supaflow jobs get <job-id> --json
# Parse per-object row counts from the response
```

### Check if any jobs are currently running

```bash
supaflow jobs list --filter status=running --json
# Check if data array is non-empty
```

## Identifier Resolution

Job commands use the job UUID (returned by sync, create, test, and refresh commands):

```bash
supaflow jobs get 13cfe303-c67e-4a5b-8f9d-1e2f3a4b5c6d --json
supaflow jobs logs 13cfe303-c67e-4a5b-8f9d-1e2f3a4b5c6d --json
supaflow jobs cancel 13cfe303-c67e-4a5b-8f9d-1e2f3a4b5c6d --json
```
