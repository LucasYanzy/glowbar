const fs = require('node:fs/promises');
const { homedir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { randomUUID } = require('node:crypto');

function quote(value) { return "'" + value.replaceAll("'", "'\\''") + "'"; }

async function main() {
  const directory = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
  const defaultPath = join(directory, 'settings.json');
  const path = await fs.realpath(defaultPath).catch(error => {
    if (error.code === 'ENOENT') return defaultPath;
    throw error;
  });
  const original = await fs.readFile(path, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  const config = original === null ? {} : JSON.parse(original);
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Claude settings must be a JSON object.');

  const node = resolve(process.execPath);
  const capture = join(__dirname, 'plugin', 'server', 'capture.cjs');
  const current = quote(node) + ' ' + quote(capture);
  const prior = config.statusLine;
  let suffix = '';
  if (prior != null) {
    if (prior.type !== 'command' || typeof prior.command !== 'string') throw new Error('Unsupported existing Claude status line.');
    if (prior.command === current || prior.command.startsWith(current + ' ')) {
      console.log('Claude Code 状态行已连接到插件。');
      return;
    }
    const legacy = quote(join(homedir(), 'Applications', 'XC Usage.app', 'Contents', 'MacOS', 'XCUsage')) + ' --claude-capture';
    if (prior.command === legacy || prior.command.startsWith(legacy + ' ')) {
      suffix = prior.command.slice(legacy.length);
    } else {
      suffix = ' ' + quote(Buffer.from(prior.command, 'utf8').toString('base64'));
    }
  }
  config.statusLine = { ...prior, type: 'command', command: current + suffix };

  await fs.mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const id = randomUUID();
  let mode = 0o600;
  if (original !== null) {
    mode = (await fs.stat(path)).mode & 0o777;
    const backup = join(dirname(path), 'settings.xc-usage-' + id + '.backup.json');
    await fs.writeFile(backup, original, { flag: 'wx', mode: 0o600 });
    console.log('原设置已备份到 ' + backup);
  }
  const temporary = join(dirname(path), '.settings.xc-usage-' + id + '.tmp');
  try {
    await fs.writeFile(temporary, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode });
    await fs.rename(temporary, path);
  } finally {
    await fs.unlink(temporary).catch(() => {});
  }
  console.log('Claude Code 状态行已连接到插件。');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
