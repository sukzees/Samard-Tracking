const crypto = require('node:crypto');

async function main() {
  let token = '';
  for await (const chunk of process.stdin) token += chunk;
  token = token.trim();
  if (!token) throw new Error('Telegram bot token was not provided on stdin.');
  const secret = crypto.createHash('sha256').update(token).digest('hex');
  const url = 'https://asia-southeast1-my-samard-tracking-app.cloudfunctions.net/telegramWebhook';
  const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, secret_token: secret, allowed_updates: ['message'] }),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.description || `Telegram returned ${response.status}`);
  process.stdout.write(`Telegram webhook configured: ${url}\n`);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
