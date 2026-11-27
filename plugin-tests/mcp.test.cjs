const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { createInterface } = require('node:readline');

const plugin = join(__dirname, '..', 'plugin', 'server');

test('each host reads only its own quotas and serves its own interactive resource', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'xc-usage-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const reset = Math.floor(Date.now() / 1000) + 3600;
  const fake = join(dir, 'codex');
  await writeFile(fake, [
    '#!/bin/sh',
    'touch "$XC_USAGE_CACHE_DIR/codex-started"',
    'IFS= read -r line',
    'echo \'{"id":1,"result":{}}\'',
    'IFS= read -r line',
    'IFS= read -r line',
    'echo \'{"id":2,"result":{"rateLimitsByLimitId":{"codex":{"primary":{"windowDurationMins":10080,"usedPercent":55,"resetsAt":' + reset + '},"secondary":{"windowDurationMins":300,"usedPercent":39,"resetsAt":' + reset + '}}}}}\'',
  ].join('\n'), { mode: 0o700 });
  const env = { ...process.env, XC_USAGE_CACHE_DIR: dir, XC_USAGE_CODEX: fake };
  const capture = spawnSync(process.execPath, [join(plugin, 'capture.cjs')], { env, input: JSON.stringify({
    session_id: 'must-not-be-stored',
    rate_limits: { five_hour: { used_percentage: 0, resets_at: reset }, seven_day: { used_percentage: 42 } },
  }) });
  assert.equal(capture.status, 0);
  assert.match(capture.stdout.toString(), /5h 0%/);
  assert.doesNotMatch(await readFile(join(dir, 'claude-plugin.json'), 'utf8'), /session_id/);

  function start(...args) {
    const mcp = spawn(process.execPath, [join(plugin, 'index.cjs'), ...args], { env });
    t.after(() => mcp.kill());
    const lines = createInterface({ input: mcp.stdout })[Symbol.asyncIterator]();
    let id = 0;
    return async (method, params) => {
      mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n');
      const reply = JSON.parse((await lines.next()).value);
      assert.equal(reply.id, id);
      assert.equal(reply.error, undefined);
      return reply.result;
    };
  }
  const call = start();
  const init = await call('initialize', { protocolVersion: '2025-11-25' });
  assert.deepEqual(Object.keys(init.capabilities), ['tools', 'resources']);
  const [tool] = (await call('tools/list')).tools;
  const uri = tool._meta.ui.resourceUri;
  const [resource] = (await call('resources/read', { uri })).contents;
  assert.equal(resource.mimeType, 'text/html;profile=mcp-app');
  assert.match(resource.text, /ui\/notifications\/tool-result/);
  assert.match(resource.text, /data-provider="claude"/);
  const result = await call('tools/call', { name: tool.name, arguments: { refresh: true } });
  assert.equal(result._meta.ui.resourceUri, uri);
  assert.deepEqual(Object.keys(result.structuredContent), ['claude']);
  assert.deepEqual(result.structuredContent.claude.windows.map(window => window.used), [0, 42]);
  assert.match(result.content[0].text, /Claude.*5h/);
  assert.doesNotMatch(result.content[0].text, /Codex/);

  const mod = spawnSync(process.execPath, [join(plugin, 'mod-snapshot.cjs')], { env, input: JSON.stringify({
    rate_limits: { five_hour: { used_percentage: 24, resets_at: reset }, seven_day: { used_percentage: 92 } },
  }) });
  assert.equal(mod.status, 0);
  const snapshot = JSON.parse(mod.stdout);
  assert.equal(snapshot.saved, true);
  assert.deepEqual(Object.keys(snapshot), ['saved', 'claude']);
  assert.deepEqual(snapshot.claude.windows.map(window => window.used), [24, 92]);
  const shared = await call('tools/call', { name: tool.name });
  assert.deepEqual(shared.structuredContent.claude.windows, snapshot.claude.windows);
  await assert.rejects(readFile(join(dir, 'codex-started')), { code: 'ENOENT' });

  const codexCall = start('codex');
  const [codexTool] = (await codexCall('tools/list')).tools;
  const [codexResource] = (await codexCall('resources/read', { uri: codexTool._meta.ui.resourceUri })).contents;
  assert.match(codexResource.text, /data-provider="codex"/);
  const codex = await codexCall('tools/call', { name: codexTool.name, arguments: { refresh: true } });
  assert.deepEqual(Object.keys(codex.structuredContent), ['codex']);
  assert.deepEqual(codex.structuredContent.codex.windows.map(window => window.duration), [10080, 300]);
  assert.equal(codex.structuredContent.codex.windows[1].reset, reset);
  assert.match(codex.content[0].text, /Codex.*1w/);
  assert.doesNotMatch(codex.content[0].text, /Claude/);
});
