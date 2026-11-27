const { spawn } = require('node:child_process');
const { accessSync, constants } = require('node:fs');
const { mkdir, readFile, rename, writeFile, unlink } = require('node:fs/promises');
const { homedir } = require('node:os');
const { delimiter, join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { createInterface } = require('node:readline');

const fiveHours = 300;
const oneWeek = 10080;
const cacheDir = process.env.XC_USAGE_CACHE_DIR || join(homedir(), 'Library', 'Application Support', 'XC Usage');

function quota(duration, used, reset) {
  if (!Number.isSafeInteger(duration) || duration <= 0 || !Number.isFinite(used)) return null;
  return {
    duration,
    used: Math.min(100, Math.max(0, used)),
    reset: Number.isFinite(reset) && reset > 0 && reset < 253402300800 ? reset : null,
  };
}

const observed = () => Math.floor(Date.now() / 1000);

function fromClaude(input) {
  const limits = input?.rate_limits;
  const windows = [
    quota(fiveHours, limits?.five_hour?.used_percentage, limits?.five_hour?.resets_at),
    quota(oneWeek, limits?.seven_day?.used_percentage, limits?.seven_day?.resets_at),
  ].filter(Boolean);
  return windows.length > 0 ? { observedAt: observed(), windows } : null;
}

function fromCodex(result) {
  const limits = result?.rateLimitsByLimitId?.codex ??
    (result?.rateLimits?.limitId == null || result.rateLimits.limitId === 'codex' ? result?.rateLimits : null);
  const mapped = [limits?.primary, limits?.secondary].flatMap(window => {
    const normalized = quota(window?.windowDurationMins, window?.usedPercent, window?.resetsAt);
    return normalized ? [normalized] : [];
  });
  const windows = mapped.filter((window, index) =>
    mapped.findIndex(item => item.duration === window.duration) === index);
  return { observedAt: observed(), windows };
}

async function cacheRead(provider) {
  const read = async filename => {
    try { return JSON.parse(await readFile(join(cacheDir, filename), 'utf8')); }
    catch { return null; }
  };
  const current = await read(provider + '-plugin.json');
  if (current && Number.isFinite(current.observedAt) && Array.isArray(current.windows)) {
    return { observedAt: current.observedAt, windows: current.windows.flatMap(window => {
      const normalized = quota(window?.duration, window?.used, window?.reset);
      return normalized ? [normalized] : [];
    }) };
  }

  // The previous macOS build encoded dates relative to January 1, 2001.
  if (provider !== 'claude') return null;
  const legacy = await read('claude.json');
  if (!legacy || !Number.isFinite(legacy.observedAt) || !Array.isArray(legacy.windows)) return null;
  const swiftEpoch = 978307200;
  const windows = legacy.windows.map(window => quota(
    window?.durationMinutes, window?.usedPercent,
    Number.isFinite(window?.resetsAt) ? window.resetsAt + swiftEpoch : null
  )).filter(Boolean);
  return { observedAt: legacy.observedAt + swiftEpoch, windows };
}

async function cacheWrite(provider, snapshot) {
  await mkdir(cacheDir, { recursive: true, mode: 0o700 });
  const temporary = join(cacheDir, provider + '-' + randomUUID() + '.tmp');
  try {
    await writeFile(temporary, JSON.stringify(snapshot), { mode: 0o600, flag: 'wx' });
    await rename(temporary, join(cacheDir, provider + '-plugin.json'));
  } finally {
    await unlink(temporary).catch(() => {});
  }
}

const extraPath = [join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'];
const path = [process.env.PATH, ...extraPath].filter(Boolean).join(delimiter);
const candidates = [...new Set([
  process.env.XC_USAGE_CODEX,
  ...path.split(delimiter).filter(Boolean).map(folder => join(folder, 'codex')),
  '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex',
  '/Applications/Codex.app/Contents/Resources/codex',
  join(homedir(), 'Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex'),
].filter(Boolean))];

function askCodex(executable) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, ['app-server', '--listen', 'stdio://'], {
      cwd: homedir(), env: { ...process.env, PATH: path }, stdio: ['pipe', 'pipe', 'ignore'],
    });
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    let ready = false;
    let done = false;
    const fail = kind => finish(Object.assign(new Error(kind), { kind }));
    const timeout = setTimeout(() => fail('timeout'), 10000);

    function finish(error, result) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      lines.close();
      child.stdin.destroy();
      child.kill();
      if (error) reject(error);
      else resolve(result);
    }

    function send(message) {
      child.stdin.write(JSON.stringify(message) + '\n');
    }

    child.on('error', () => fail('startup'));
    child.on('exit', () => fail(ready ? 'unavailable' : 'startup'));
    child.stdin.on('error', () => fail(ready ? 'unavailable' : 'startup'));
    lines.on('line', line => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message?.id === 1) {
        if (!message.result) return fail('startup');
        ready = true;
        send({ method: 'initialized' });
        send({ id: 2, method: 'account/rateLimits/read' });
      } else if (message?.id === 2) {
        if (message.result) return finish(null, fromCodex(message.result));
        const reason = String(message.error?.message || '');
        fail(/not logged in|authentication required|not authenticated|requires chatgpt|401 unauthorized/i.test(reason)
          ? 'sign-in' : 'unavailable');
      }
    });
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'xc_usage', version: '2.0.0' } } });
  });
}

async function liveCodex() {
  let attempted = false;
  for (const executable of candidates) {
    try { accessSync(executable, constants.X_OK); } catch { continue; }
    attempted = true;
    try { return await askCodex(executable); }
    catch (error) { if (error.kind !== 'startup') throw error; }
  }
  throw Object.assign(new Error('Codex unavailable'), { kind: attempted ? 'startup' : 'missing' });
}

let pending;
async function getCodexUsage(force = false) {
  const cached = await cacheRead('codex');
  if (!force && cached && observed() - cached.observedAt < 120) {
    return { ...cached, state: cached.windows.length ? 'ok' : 'no-quota' };
  }
  if (!pending) {
    pending = liveCodex().then(async fresh => {
      await cacheWrite('codex', fresh).catch(() => {});
      return { ...fresh, state: fresh.windows.length ? 'ok' : 'no-quota' };
    }).catch(async error => {
      if (error.kind === 'sign-in') {
        await unlink(join(cacheDir, 'codex-plugin.json')).catch(() => {});
        return { state: 'sign-in', windows: [] };
      }
      if (cached?.windows.length) return { ...cached, state: 'stale' };
      return { state: error.kind || 'unavailable', windows: [] };
    }).finally(() => { pending = undefined; });
  }
  return pending;
}

async function getClaudeUsage() {
  const claude = await cacheRead('claude');
  return claude ? { ...claude, state: observed() - claude.observedAt >= 900 ? 'stale' : 'ok' }
    : { state: 'waiting', windows: [] };
}

module.exports = { cacheWrite, fromClaude, fromCodex, getClaudeUsage, getCodexUsage };
