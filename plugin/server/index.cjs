const { createInterface } = require('node:readline');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { getClaudeUsage, getCodexUsage } = require('./usage.cjs');

const version = '2.2.1';
const provider = process.argv[2] === 'codex' ? 'codex' : 'claude';
const name = provider === 'codex' ? 'Codex' : 'Claude';
const uri = `ui://xc-usage/${provider}-usage.html`;
const mimeType = 'text/html;profile=mcp-app';
const protocols = new Set(['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25', '2026-07-28']);
const descriptor = {
  name: 'xc_usage_get',
  title: 'XC Usage',
  description: `Show ${name} subscription quotas, 5-hour and weekly utilization, and reset times.`,
  inputSchema: {
    type: 'object',
    properties: { refresh: { type: 'boolean', description: `Refresh the ${name} usage display.` } },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  _meta: {
    ui: { resourceUri: uri },
    'ui/resourceUri': uri,
    'openai/outputTemplate': uri,
    'openai/widgetAccessible': true,
    'openai/resultCanProduceWidget': true,
  },
};
const resource = { uri, name: 'XC Usage', description: `${name} usage`, mimeType };

function durationLabel(minutes) {
  if (minutes === 10080) return '1w';
  if (minutes % 1440 === 0) return minutes / 1440 + 'd';
  if (minutes % 60 === 0) return minutes / 60 + 'h';
  return minutes + 'm';
}

function textFallback(data) {
  if (!data.windows.length) {
    const labels = {
      waiting: '等待 Claude Code 同步额度',
      'sign-in': '请用 ChatGPT 账号登录 Codex',
      'no-quota': '当前账号未返回额度窗口',
      missing: '未找到 Codex 的本机运行组件',
    };
    return name + ' · ' + (labels[data.state] || '暂时无法读取额度');
  }
  const parts = data.windows.map(window => {
    const expired = window.reset && window.reset <= Date.now() / 1000;
    const usage = expired ? '待更新' : '已用 ' + window.used + '%';
    const reset = window.reset ? '，重置 ' + new Date(window.reset * 1000).toISOString() : '，重置时间未知';
    return durationLabel(window.duration) + ' ' + usage + reset;
  });
  return name + (data.state === 'stale' ? '（上次同步）' : '') + ' · ' + parts.join(' / ');
}

const rpcError = (code, message) => Object.assign(new Error(message), { code });
async function dispatch(method, params) {
  switch (method) {
    case 'initialize':
      return {
        protocolVersion: protocols.has(params?.protocolVersion) ? params.protocolVersion : '2025-11-25',
        serverInfo: { name: 'xc-usage', title: 'XC Usage', version },
        capabilities: { tools: {}, resources: {} },
      };
    case 'ping': return {};
    case 'tools/list': return { tools: [descriptor] };
    case 'resources/list': return { resources: [resource] };
    case 'resources/templates/list': return { resourceTemplates: [] };
    case 'resources/read':
      if (params?.uri !== uri) throw rpcError(-32002, 'Unknown resource');
      return { contents: [{ uri, mimeType,
        text: (await readFile(join(__dirname, 'dashboard.html'), 'utf8')).replace('data-provider="claude"', `data-provider="${provider}"`),
        _meta: { ui: { prefersBorder: true }, 'openai/widgetPrefersBorder': true } }] };
    case 'tools/call': {
      if (params?.name !== descriptor.name) throw rpcError(-32602, 'Unknown tool');
      const data = provider === 'codex' ? await getCodexUsage(params?.arguments?.refresh === true) : await getClaudeUsage();
      return { content: [{ type: 'text', text: textFallback(data) }], structuredContent: { [provider]: data },
        _meta: { ui: { resourceUri: uri }, 'ui/resourceUri': uri, 'openai/outputTemplate': uri } };
    }
    default: throw rpcError(-32601, 'Method not found');
  }
}

function send(payload) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...payload }) + '\n');
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on('line', async line => {
  let request;
  try { request = JSON.parse(line); }
  catch { return send({ id: null, error: { code: -32700, message: 'Invalid JSON' } }); }
  if (typeof request?.method !== 'string' || request.id === undefined) return;
  const { id, method, params } = request;
  try { send({ id, result: await dispatch(method, params) }); }
  catch (error) { send({ id, error: { code: error.code ?? -32603,
    message: error.code ? error.message : 'XC Usage could not complete the request.' } }); }
});
