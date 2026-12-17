---
name: create-schedule
description: Schedule a pipeline on a cron
allowed-tools: Bash(supaflow *)
argument-hint: "[pipeline-name]"
---

# Create a Supaflow Schedule

## Setup Check

**Run the setup gate first** (`skills/using-supaflow/setup-preamble.md`, injected at session start) -- it is BLOCKING and owns all setup policy. This command preapproves `Bash(supaflow *)`, but does not authorize installing the CLI; if any prerequisite is unmet, STOP and surface the exact fix, and do NOT proceed.

```bash
supaflow auth status --json | python3 -c "
import sys,json; d=json.load(sys.stdin)
if 'error' in d: print('ERROR: ' + d['error']['message']); sys.exit(1)
if not d.get('authenticated'): print('NOT AUTHENTICATED. Run: supaflow auth login'); sys.exit(1)
if not d.get('workspace_id'): print('NO WORKSPACE SELECTED. Run: supaflow workspaces select'); sys.exit(1)
print(f\"OK | workspace={d['workspace_name']} ({d['workspace_id']})\")
"
```

If exit code is non-zero: STOP. Tell the user exactly what failed. Do NOT proceed.

## Step 1: Identify Pipeline

If the user provides an `api_name` or UUID, resolve it directly with `pipelines get`. If they provide a display name or no argument, list pipelines to find the match. `pipelines get` only resolves `api_name` or UUID -- display names must be mapped from the list first.

**If api_name or UUID is known:**
```bash
supaflow pipelines get <PIPELINE_API_NAME> --json | python3 -c "
import sys,json; d=json.load(sys.stdin)
if 'error' in d: print('ERROR: ' + d['error']['message']); sys.exit(1)
print(f\"id={d['id']} api_name={d['api_name']} name={d['name']}\")
"
```

**If only a display name is known, or no argument given -- list and match:**
```bash
python3 -c "
import subprocess, json, sys
target = '<USER_INPUT>'  # may be name, api_name, or empty
all_pipelines = []
offset = 0
limit = 200
while True:
    result = subprocess.run(
        ['supaflow', 'pipelines', 'list', '--limit', str(limit), '--offset', str(offset), '--json'],
        capture_output=True, text=True
    )
    d = json.loads(result.stdout)
    if 'error' in d: print(d['error']['message']); sys.exit(1)
    batch = d.get('data', [])
    all_pipelines.extend(batch)
    if len(batch) < limit: break
    offset += limit
if not target:
    for p in all_pipelines:
        src = p['source']; dst = p['destination']
        print(f\"{p['name']} | {src['name']} ({src['connector_name']}) -> {dst['name']} ({dst['connector_name']}) | api_name={p['api_name']} | state={p['state']}\")
    print(f'Total: {len(all_pipelines)} pipelines')
else:
    matches = [p for p in all_pipelines if p.get('name') == target or p.get('api_name') == target or p.get('id') == target]
    if not matches: print(f'NOT FOUND: no pipeline matching {repr(target)}'); sys.exit(1)
    if len(matches) > 1:
        print(f'AMBIGUOUS: {len(matches)} pipelines match {repr(target)}. Please choose by api_name:')
        for p in matches:
            print(f\"  api_name={p['api_name']}  id={p['id']}  name={p['name']}\")
        sys.exit(1)
    m = matches[0]
    print(f\"id={m['id']} api_name={m['api_name']} name={m['name']}\")
"
```

Capture BOTH the pipeline's `api_name` (for `--pipeline` flag) and `id` (UUID, for matching against `target_id` in schedules).

## Step 2: Check Existing Schedules

Before asking for any schedule details, check whether schedules already exist for this pipeline.

```bash
supaflow schedules list --json | python3 -c "
import sys,json; d=json.load(sys.stdin)
if 'error' in d: print(d['error']['message']); sys.exit(1)
for s in d['data']:
    print(f\"{s['name']} | {s['cron_schedule']} | target={s.get('target_type','?')}:{s.get('target_id','?')} | state={s['state']}\")
"
```

Filter the output to find any schedule whose `target_id` matches the selected pipeline. If a schedule for this pipeline already exists:

Tell the user the existing schedule name, cron expression, and state. Then ask:
1. Edit the existing schedule?
2. Create an additional schedule for the same pipeline?
3. Cancel -- do nothing?

Wait for the user's choice before continuing. Do NOT proceed to Step 3 until the user responds.

## Step 3: Ask for Schedule Details

Ask for schedule details ONE question at a time. Do NOT present all questions at once.

**Question 1 -- Frequency:**

Ask: "How often should this pipeline run? Here are common patterns:"

```
every hour          ->  0 * * * *
every 6 hours       ->  0 */6 * * *
daily at 2am UTC    ->  0 2 * * *
weekdays at 9am UTC ->  0 9 * * 1-5
```

"You can also enter a custom cron expression."

Wait for the user's answer. Capture the cron expression.

**Question 2 -- Timezone:**

The scheduler executes the cron expression in UTC. Convert the requested local time and weekday to UTC before submitting. The timezone is display metadata. For a DST-observing zone, explain the seasonal shift of a fixed UTC cron and confirm the intended behavior.

Ask: "What timezone should the schedule use? (Press Enter to use UTC, or specify a timezone like `America/New_York` or `Europe/London`.)"

Wait for the user's answer. Default to `UTC` if the user presses Enter or says "UTC" or "default".

**Question 3 -- Schedule Name:**

Ask: "What should this schedule be called? (Press Enter to use the suggested default: `<pipeline_api_name>_<frequency_hint>` where frequency_hint is `hourly`, `daily`, etc. based on the cron expression.)"

Wait for the user's answer. If the user presses Enter, use the suggested default name.

## Step 4: Confirm and Create

Show a confirmation summary and wait for explicit yes before creating.

```
Schedule:   <SCHEDULE_NAME>
Pipeline:   <PIPELINE_NAME>
Cron:       <UTC_CRON_EXPRESSION> (UTC)
Timezone:   <TIMEZONE>

Create this schedule?
```

Do NOT call `schedules create` until the user explicitly confirms with "yes" or equivalent.

Once confirmed, run:

```bash
supaflow schedules create \
  --name "<SCHEDULE_NAME>" \
  --pipeline <PIPELINE_API_NAME> \
  --cron "<CRON_EXPRESSION>" \
  --timezone "<TIMEZONE>" \
  --json | python3 -c "
import sys,json; d=json.load(sys.stdin)
if 'error' in d: print('ERROR: ' + d['error']['message']); sys.exit(1)
print(f\"Created schedule: {d['name']} | cron: {d['cron']} | state: {d['state']}\")
"
```

If the command fails, show the relevant error with any credential material redacted. Do NOT retry automatically. Ask the user how to proceed.

## Step 5: Verify

After creation, confirm the new schedule appears in the list.

```bash
supaflow schedules list --json | python3 -c "
import sys,json; d=json.load(sys.stdin)
if 'error' in d: print(d['error']['message']); sys.exit(1)
for s in d['data']:
    print(f\"{s['name']} | {s['cron_schedule']} | target={s.get('target_type','?')}:{s.get('target_id','?')} | state={s['state']}\")
"
```

Confirm the new schedule name appears in the output with the correct `cron_schedule` field. Report the result to the user.
