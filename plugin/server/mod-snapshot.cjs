const { cacheWrite, fromClaude, getClaudeUsage } = require('./usage.cjs');

async function main() {
  let input = '';
  for await (const chunk of process.stdin.setEncoding('utf8')) input += chunk;
  const snapshot = fromClaude(JSON.parse(input));
  const saved = !snapshot || await cacheWrite('claude', snapshot).then(() => true, () => false);
  process.stdout.write(JSON.stringify({ saved, claude: await getClaudeUsage() }));
}

main().catch(() => { process.exitCode = 1; });
