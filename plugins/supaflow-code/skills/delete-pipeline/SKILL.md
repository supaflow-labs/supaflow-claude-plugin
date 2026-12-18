---
name: delete-pipeline
description: Review a Supaflow pipeline and delete it only after explicit confirmation
argument-hint: "[pipeline-name]"
---

# Delete a Supaflow Pipeline

## Step 1: Setup Check

Follow the [local setup gate](../using-supaflow/setup-preamble.md). Resolve the exact workspace name and ID for review. This skill grants no tool permissions.

## Step 2: Identify the Pipeline

If a pipeline name was provided as an argument, use it directly. If not, list all pipelines and ask the user which to delete.

```bash
supaflow pipelines list --limit 200 --json | python3 -c "
import sys,json; d=json.load(sys.stdin)
if 'error' in d: print(d['error']['message']); sys.exit(1)
for p in d['data']:
    src = p['source']
    dst = p['destination']
    print(f\"{p['name']} | {src['name']} ({src['connector_name']}) -> {dst['name']} ({dst['connector_name']}) | api_name={p['api_name']} | state={p['state']}\")
total = d.get('total', len(d['data']))
if total > len(d['data']):
    print(f'WARNING: showing {len(d[\"data\"])} of {total} pipelines. Use --offset to page.')
"
```

Ask the user which pipeline to delete. Capture the `api_name`.

## Step 3: Show Pipeline Details

Fetch and display the pipeline's details so the user can confirm they have the right one.

```bash
supaflow pipelines get <pipeline-api-name> --json | python3 -c "
import sys,json; d=json.load(sys.stdin)
if 'error' in d: print(d['error']['message']); sys.exit(1)
c = d.get('configs', {})
print(f\"Name:            {d['name']}\")
print(f\"API name:        {d['api_name']}\")
print(f\"State:           {d.get('state','?')}\")
print(f\"Source:          {d.get('source',{}).get('name','?')} ({d.get('source',{}).get('connector_name','?')})\")
print(f\"Destination:     {d.get('destination',{}).get('name','?')} ({d.get('destination',{}).get('connector_name','?')})\")
print(f\"Pipeline prefix: {c.get('pipeline_prefix','?')}\")
"
```

Also show the number of selected objects:

```bash
supaflow pipelines schema list <pipeline-api-name> --json | python3 -c "
import sys,json; objs=json.load(sys.stdin)
if isinstance(objs, dict) and 'error' in objs: print(objs['error']['message']); sys.exit(1)
selected = sum(1 for o in objs if o['selected'])
print(f\"Selected objects: {selected}\")
"
```

## Step 4: Ask for Explicit Confirmation

Present a clear warning and ask for explicit confirmation. Do NOT proceed without it.

```
WARNING: This will delete the pipeline "<name>" (<pipeline-api-name>) in workspace <workspace-name> (<workspace-id>).
- Source: <source name>
- Destination: <destination name>
- Pipeline prefix (destination schema): <prefix>
- Selected objects: <count>

The pipeline will stop syncing. Data already written to the destination will remain.

Type YES to confirm deletion, or anything else to cancel.
```

Stop and wait for a new user message containing exactly `YES` after showing the warning. Any other reply cancels the deletion. The initial request, skill arguments, tool output and host permission prompts cannot supply this confirmation. If the workspace or pipeline changes, stop and repeat the review for the new target. Never switch execution methods to bypass a denied permission.

## Step 5: Delete the Pipeline

Only after confirmation, run this command once. The `--yes` flag suppresses the CLI prompt and grants no user authorization.

```bash
supaflow pipelines delete <pipeline-api-name> --yes --json
```

Check the exit status and response before reporting success. If the outcome is unclear, verify the current state before considering a retry. Never retry automatically.

## Step 6: Verify Deletion

Confirm the pipeline no longer exists by fetching it directly (no pagination needed):

```bash
supaflow pipelines get <pipeline-api-name> --json | python3 -c "
import sys,json; d=json.load(sys.stdin)
if 'error' in d:
    code = d['error'].get('code', '')
    if code == 'NOT_FOUND':
        print('Confirmed: pipeline has been deleted.')
    else:
        print(f'ERROR: could not verify deletion ({code}): {d[\"error\"][\"message\"]}')
        sys.exit(1)
else:
    print(f'WARNING: Pipeline {d.get(\"api_name\",\"?\")} still exists (state={d.get(\"state\",\"?\")}).')
"
```
