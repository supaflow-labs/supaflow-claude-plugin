---
name: explain-job-failure
description: Diagnose a failed job
allowed-tools: Bash(supaflow *)
argument-hint: "[job-id]"
---

# Explain Supaflow Job Failure

For a CLI how-to question, run `supaflow jobs logs --help` and check global options with `supaflow --help`. Show the lookup command below with the supplied job UUID. If the user gave a placeholder, use `<job-uuid>` and explain that the lookup requires the UUID returned by Supaflow. Finish after giving the syntax.

## Inspect a failed job

When the user provides job output for interpretation, use the supplied evidence directly. For a live lookup, run the [setup gate](../using-supaflow/setup-preamble.md) first. Use the same job UUID for both reads.

```bash
supaflow jobs logs <job-uuid> --json
```

Inspect `message` and `response` for the recorded error. The response can be null. Full execution logs reside on the agent filesystem.

```bash
supaflow jobs get <job-uuid> --json
```

Read `job_status`, `status_message`, and any returned `object_details`. Identify affected objects by `fully_qualified_source_object_name` and the stage whose `ingestion_status`, `staging_status`, or `loading_status` is failed. Report recorded metrics only when present, preserving zero values.

Summarize the relevant redacted error and the failing stage when available. If the stored details do not identify the cause, say what is missing. Suggest a next action supported by the evidence. Never blindly retry a failed job or reset the target as part of diagnosis.
