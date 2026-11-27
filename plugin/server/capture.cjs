const { spawnSync } = require('node:child_process');
const { cacheWrite, fromClaude } = require('./usage.cjs');

async function main() {
  const chunks = [];
  for await (const part of process.stdin) chunks.push(part);
  const input = Buffer.concat(chunks);
  let snapshot;
  try {
    snapshot = fromClaude(JSON.parse(input.toString('utf8')));
    if (snapshot) await cacheWrite('claude', snapshot);
  } catch (error) {
    process.stderr.write('XC Usage: ' + error.message + '\n');
  }

  const prior = process.argv[2];
  if (prior) {
    const command = Buffer.from(prior, 'base64').toString('utf8');
    const result = spawnSync('/bin/sh', ['-c', command], { input, stdio: ['pipe', 'inherit', 'inherit'] });
    process.exitCode = result.status ?? 1;
  } else if (snapshot) {
    const parts = snapshot.windows.map(window => {
      const label = window.duration === 300 ? '5h' : '1w';
      return label + ' ' + Math.round(window.used) + '%';
    });
    process.stdout.write('XC Usage | ' + parts.join(' / ') + '\n');
  }
}

main().catch(() => { process.exitCode = 1; });
