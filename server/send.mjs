// Trusted local operator can send a real event while the Relay tab is closed.
// Usage: npm run send -- <installation-key> 0|1|2
const [key, scenario] = process.argv.slice(2);
if (!key || !['0', '1', '2'].includes(scenario)) {
  console.error('Usage: npm run send -- <installation-key> 0|1|2');
  process.exit(1);
}
const response = await fetch('http://127.0.0.1:8787/api/send', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Relay-Installation': key },
  body: JSON.stringify({ scenario: Number(scenario) }),
});
const result = await response.json();
console.log(result);
if (!response.ok || result.push === 'failed') process.exitCode = 1;
