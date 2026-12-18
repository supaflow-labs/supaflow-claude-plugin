import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL: ${name} (${error.message})`);
  }
}
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const text = (file) => fs.readFileSync(file, 'utf8');
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    assert(!entry.isSymbolicLink(), `packaged symlink: ${file}`);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
function frontmatter(file) {
  const match = text(file).match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  assert(match, `missing frontmatter: ${file}`);
  return match[1];
}

console.log('Testing independently installable package boundaries...');
const marketplace = json(path.join(repo, '.claude-plugin/marketplace.json'));
check('existing marketplace name is preserved', () => assert.equal(marketplace.name, 'supaflow'));
check('marketplace lists exactly two distinct package IDs', () => {
  assert.deepEqual(marketplace.plugins.map((p) => p.name).sort(), ['supaflow', 'supaflow-code']);
});
check('root is a catalog, not a legacy installable plugin', () => {
  for (const old of ['.claude-plugin/plugin.json', '.mcp.json']) {
    assert(!fs.existsSync(path.join(repo, old)), `legacy root runtime remains: ${old}`);
  }
  for (const old of ['commands', 'skills', 'hooks']) {
    const dir = path.join(repo, old);
    // Empty directories and ignored Finder metadata are not Git package content.
    if (fs.existsSync(dir)) assert.equal(walk(dir).filter((f) => path.basename(f) !== '.DS_Store').length, 0,
      `legacy root runtime remains: ${old}`);
  }
});

const commands = ['check-job', 'create-datasource', 'create-pipeline', 'create-schedule',
  'delete-pipeline', 'edit-datasource', 'edit-pipeline', 'explain-job-failure', 'sync-pipeline'];
for (const entry of marketplace.plugins) {
  const root = path.resolve(repo, entry.source);
  check(`${entry.name}: source is a contained independent package`, () => {
    assert.equal(entry.source, `./plugins/${entry.name}`);
    assert(!entry.source.split('/').includes('..'));
    assert(root.startsWith(`${repo}${path.sep}plugins${path.sep}`));
    assert(fs.statSync(root).isDirectory());
  });
  const manifest = json(path.join(root, '.claude-plugin/plugin.json'));
  check(`${entry.name}: manifest identity, version and metadata`, () => {
    assert.equal(manifest.name, entry.name);
    assert.equal(manifest.displayName, entry.name === 'supaflow' ? 'Supaflow Data' : 'Supaflow Code');
    if (entry.name === 'supaflow') {
      assert.equal(manifest.supportUrl, 'https://www.supa-flow.io/contact-us');
      assert.equal(manifest.termsOfServiceUrl, 'https://www.supa-flow.io/legal/terms-of-use');
    }
    assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
    const [major, minor] = manifest.version.split('.').map(Number);
    assert(major > 0 || minor >= 3, 'the split must advance the previous 0.2.x version');
    assert.equal(manifest.author.name, 'Supaflow, LLC');
    assert.match(entry.description, /\bSupaflow Data\b/);
    assert.match(manifest.description, /\bSupaflow Data\b/);
    assert(manifest.description.length > 40);
    const workflow = text(path.join(root, 'skills/using-supaflow/SKILL.md'));
    assert.match(workflow, /Before `dbt_git_discard`[^.]*explicit confirmation/);
    assert.match(workflow, /expected_working_blob_sha256/);
    assert.match(workflow, /poll the returned `init_job_id`.*before listing or editing files/);
    assert.match(workflow, /credentialGate\.selectedCredentialId/);
    assert.match(workflow, /credentialGate\.compatibleAccounts\[\]\.id/);
    assert.equal(manifest.author.email, 'support@supa-flow.io');
    assert.equal(manifest.homepage, entry.name === 'supaflow'
      ? 'https://www.supa-flow.io/agentic-data-pipelines/claude-plugin'
      : 'https://www.supa-flow.io/docs');
    assert.equal(manifest.license, 'MIT');
  });
  check(`${entry.name}: package README and license are standalone`, () => {
    const words = text(path.join(root, 'README.md')).replace(/```[\s\S]*?```/g, '').match(/\S+/g);
    assert(words.length >= 40);
    assert.equal(text(path.join(root, 'LICENSE')), text(path.join(repo, 'LICENSE')));
  });
  check(`${entry.name}: setup enables the intended OAuth client on the API Access page`, () => {
    const hosted = entry.name === 'supaflow';
    const setup = hosted ? 'skills/setup/SKILL.md' : 'skills/using-supaflow/setup-preamble.md';
    for (const file of ['README.md', setup]) {
      const guidance = text(path.join(root, file));
      assert(guidance.includes('https://app.supa-flow.io/settings/api-access'), file);
      assert(guidance.includes(hosted ? '**Claude**' : '**Supaflow CLI**'), file);
      assert.match(guidance, /Enable API access[\s\S]*OAuth applications[\s\S]*Save API Access Changes[\s\S]*Save access settings/);
      const keys = 'https://app.supa-flow.io/settings/api-keys';
      if (hosted) assert(!guidance.includes(keys), file);
      else assert(guidance.indexOf(keys) > guidance.indexOf('Save access settings'), file);
    }
  });
  const tasks = entry.name === 'supaflow' ? [...commands, 'setup'] : commands;
  check(`${entry.name}: task skill inventory`, () => {
    assert(!fs.existsSync(path.join(root, 'commands')));
    const actual = fs.readdirSync(path.join(root, 'skills')).filter(name =>
      /^argument-hint:/m.test(frontmatter(path.join(root, 'skills', name, 'SKILL.md'))));
    assert.deepEqual(actual.sort(), [...tasks].sort());
  });
  const files = walk(root);
  for (const file of files.filter((f) => f.endsWith('.md'))) {
    check(`${entry.name}: contained Markdown links in ${path.relative(root, file)}`, () => {
      for (const [, target] of text(file).matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
        if (/^(?:https?:|mailto:|#)/.test(target)) continue;
        const resolved = path.resolve(path.dirname(file), target.split('#')[0]);
        assert(resolved.startsWith(`${root}${path.sep}`), `cross-package link: ${target}`);
        assert(fs.existsSync(resolved), `missing link target: ${target}`);
      }
    });
  }
  for (const file of files.filter((f) => f.endsWith('/SKILL.md'))) {
    check(`${entry.name}: skill identity/trigger in ${path.relative(root, file)}`, () => {
      const fm = frontmatter(file);
      assert.match(fm, new RegExp(`^name: ${path.basename(path.dirname(file))}$`, 'm'));
      assert.match(fm, /^description: .{15,}$/m);
    });
  }
  for (const task of tasks) {
    const file = path.join(root, 'skills', task, 'SKILL.md');
    check(entry.name + ': task frontmatter in ' + task, () => {
      const fm = frontmatter(file);
      assert.match(fm, /^description: .+$/m);
      assert.match(fm, /^argument-hint: .+$/m);
      assert.doesNotMatch(fm, /^user-invocable:\s*false/m);
      if (entry.name === 'supaflow') {
        assert(!/^allowed-tools:/m.test(fm));
        if (task === 'setup') return;
        const domain = task.includes('job') ? 'jobs' : task.split('-').at(-1) + 's';
        for (const target of ['using-supaflow/SKILL.md', 'using-supaflow/safety.md', 'supaflow-' + domain + '/SKILL.md']) {
          assert(text(file).includes('(../' + target + ')'), task + ' must route to ' + target);
        }
        assert.match(text(file), /workspace_id/);
      } else {
        if (task === 'delete-pipeline') {
          assert.doesNotMatch(fm, /^allowed-tools:/m);
        } else {
          assert.match(fm, /^allowed-tools: .*Bash\(supaflow \*\)/m);
        }
        assert.match(text(file), /setup-preamble\.md/);
        assert.doesNotMatch(text(file), /supaflow auth status --json/, 'use the shared local setup gate');
      }
    });
  }

  const mcp = json(path.join(root, '.mcp.json'));
  check(`${entry.name}: exact MCP execution boundary`, () => {
    assert.deepEqual(Object.keys(mcp), ['mcpServers']);
    assert.deepEqual(Object.keys(mcp.mcpServers), ['supaflow']);
    assert.deepEqual(mcp.mcpServers.supaflow, entry.name === 'supaflow'
      ? { type: 'http', url: 'https://app.supa-flow.io/mcp' }
      : { command: 'supaflow', args: ['mcp'] });
  });
  if (entry.name === 'supaflow') {
    check('hosted: setup provides read-only onboarding without OpenAI-only wiring', () => {
      assert.equal(entry.homepage, manifest.homepage);
      assert.equal(manifest.onboardingSkill, undefined);
      assert.equal(manifest.extensions, undefined);
      const setup = text(path.join(root, 'skills/setup/SKILL.md'));
      assert(!fs.existsSync(path.join(root, 'skills/supaflow-setup')));
      assert.match(setup, /^argument-hint: "\[workspace-name\]"$/m);
      assert.match(setup, /read-only/);
      for (const field of ['auth_status', 'workspaces_list', 'workspace_id', 'datasources_list']) {
        assert(setup.includes('`' + field + '`'), 'missing onboarding contract ' + field);
      }
      assert(text(path.join(root, 'skills/using-supaflow/SKILL.md')).includes('(../setup/SKILL.md)'));
      for (const skill of ['manage-supaflow-agent', 'build-supaflow-connector']) {
        assert(setup.includes(`(../${skill}/SKILL.md)`), `missing setup route to ${skill}`);
      }
    });
    check('hosted: directory icon and privacy policy are present', () => {
      assert.equal(manifest.privacyPolicyUrl, 'https://www.supa-flow.io/legal/privacy-policy');
      assert.equal(manifest.icon, '.claude-plugin/icon.png');
      const icon = fs.readFileSync(path.join(root, manifest.icon));
      assert(icon.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
      assert.equal(icon.toString('ascii', 12, 16), 'IHDR');
      const width = icon.readUInt32BE(16);
      assert.equal(width, icon.readUInt32BE(20));
      assert(width >= 512 && width <= 2048);
      assert(icon.length < 2 * 1024 * 1024);
    });
    check('hosted: no local runtime, scripts, hooks, or Code-only agent skill', () => {
      for (const component of ['hooks', 'bin', 'scripts', 'skills/supaflow-agents']) {
        assert(!fs.existsSync(path.join(root, component)), `local component: ${component}`);
      }
      for (const file of files) {
        assert(file.endsWith('.md') || file.endsWith('.json') || path.basename(file) === 'LICENSE'
          || file === path.join(root, manifest.icon),
          `unexpected executable/asset: ${file}`);
      }
    });
    for (const [skill, pin] of [['build-supaflow-connector', 'connector'], ['manage-supaflow-agent', 'agent']]) {
      check(`hosted: ${skill} matches its upstream digest`, () => {
        const bytes = fs.readFileSync(path.join(root, 'skills', skill, 'SKILL.md'));
        const expected = text(path.join(repo, 'tests/fast', `${pin}-skill.sha256`)).trim();
        assert.equal(createHash('sha256').update(bytes).digest('hex'), expected);
      });
    }
    const localSkills = ['build-supaflow-connector', 'manage-supaflow-agent']
      .map((name) => path.join(root, 'skills', name, 'SKILL.md'));
    check('hosted: optional CLI skills contain only instructions and check host access', () => {
      for (const file of localSkills) {
        assert.deepEqual(walk(path.dirname(file)), [file]);
        assert.doesNotMatch(frontmatter(file), /^allowed-tools:/m);
        assert.match(text(file), /intended (?:machine|host)/);
        assert.match(text(file), /supaflow (?:connectors|agent) --help/);
      }
    });
    for (const file of files.filter((f) => /\/(?:skills|commands)\//.test(f) && f.endsWith('.md'))) {
      if (localSkills.includes(file)) continue;
      check(`hosted: no CLI leakage in ${path.relative(root, file)}`, () => {
        assert(!/(?:Bash\(|```(?:bash|shell|sh)\b|^allowed-tools:|supaflow (?:auth login|mcp|agent (?:start|stop|upgrade|remove))|npm install|claude_desktop_config)/m.test(text(file)));
      });
    }
    check('hosted: no local credential/client/callback defaults', () => {
      assert(!/client_secret|client_id|redirect_uri|callback|bearer|headers|env/i.test(JSON.stringify(mcp)));
    });
  } else {
    check('Code: installation and setup advertise the same minimums as the SessionStart check', () => {
      const setup = text(path.join(root, 'skills/using-supaflow/setup-preamble.md'));
      for (const source of [entry.description, manifest.description, text(path.join(root, 'README.md')), setup]) {
        assert.match(source, /Node\.js 20\b/);
        assert.match(source, /Supaflow CLI 0\.13\.0\b/);
      }
      assert(setup.includes('server/discover') && setup.includes('serverInfo.version'));
      for (const source of [entry.description, manifest.description]) {
        assert.match(source, /Python 3 for the setup hook/);
      }
    });
    check('Code: workflow lookups use shared workspace guidance', () => {
      const workflows = text(path.join(root, 'skills/using-supaflow/mcp-workflows.md'));
      assert.doesNotMatch(workflows, /mcp__supaflow__auth_status/);
    });
    check('Code: standalone icon matches the hosted logo', () => {
      assert.equal(manifest.icon, '.claude-plugin/icon.png');
      assert.deepEqual(fs.readFileSync(path.join(root, manifest.icon)),
        fs.readFileSync(path.join(repo, 'plugins/supaflow/.claude-plugin/icon.png')));
    });
    check('Code: pipeline deletion requires a fresh exact confirmation on both transports', () => {
      const cli = text(path.join(root, 'skills/delete-pipeline/SKILL.md'));
      const mcp = text(path.join(root, 'skills/using-supaflow/mcp-safe-executor.md'));
      const confirmation = 'new user message containing exactly `YES`';
      assert.match(cli, /<pipeline-api-name>.*<workspace-id>/);
      assert(cli.includes(confirmation));
      assert(cli.indexOf(confirmation) < cli.indexOf('supaflow pipelines delete'));
      assert.match(cli, /Any other reply cancels/);
      assert.doesNotMatch(cli, /yes, YES, y|explicit affirmative/);
      assert(mcp.split('\n').some(line => line.includes('mcp__supaflow__pipelines_delete') && line.includes(confirmation)));
    });
    check('Code: local hook and agent support retained', () => {
      const hooks = json(path.join(root, 'hooks/hooks.json'));
      assert.equal(hooks.hooks.SessionStart[0].hooks[0].command,
        'bash "${CLAUDE_PLUGIN_ROOT}/hooks/check-setup.sh"');
      assert(fs.existsSync(path.join(root, 'hooks/check-setup.sh')));
      assert(!fs.existsSync(path.join(root, 'skills/supaflow-agents')));
      assert(fs.existsSync(path.join(root, 'skills/manage-supaflow-agent/local-mcp.md')));
      for (const name of ['build-supaflow-connector', 'manage-supaflow-agent']) {
        const skill = path.join('skills', name, 'SKILL.md');
        assert.deepEqual(fs.readFileSync(path.join(root, skill)), fs.readFileSync(path.join(repo, 'plugins/supaflow', skill)));
      }
      assert.match(text(path.join(root, 'skills/using-supaflow/setup-preamble.md')),
        /supported only in Claude Code with a local shell/);
    });
  }
}

console.log(`\nResults: ${passed}/${passed + failed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
