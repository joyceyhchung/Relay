import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { defaultPreferences, topics, channels } from '../src/domain/notifications.ts';
import { scenarios } from '../src/domain/demo.ts';

const port = Number(process.env.RELAY_PORT || 8787);
const dataDir = process.env.RELAY_DATA_DIR || fileURLToPath(new URL('./data/', import.meta.url));
const dbPath = dataDir.replace(/\/$/, '') + '/devices.json';
mkdirSync(dataDir, { recursive: true, mode: 0o700 });
let devices = {};
try { devices = JSON.parse(readFileSync(dbPath, 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }

// This intentionally small single-process demo uses atomic disk replacement.
// It saves the in-app record BEFORE contacting FCM; delivery failure does not
// erase the inbox. A production service should use a transaction/outbox.
function persist() {
  writeFileSync(dbPath + '.tmp', JSON.stringify(devices), { mode: 0o600 });
  renameSync(dbPath + '.tmp', dbPath);
}

const projectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT;
const app = projectId ? initializeApp({ credential: applicationDefault(), projectId }) : null;
const validKey = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

function decodePreferences(value) {
  if (!value || typeof value !== 'object') throw new Error('Invalid preferences.');
  const result = defaultPreferences();
  for (const topic of topics) for (const channel of channels) {
    if (typeof value[topic]?.[channel] !== 'boolean') throw new Error('Invalid preferences.');
    result[topic][channel] = value[topic][channel];
  }
  return result;
}

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}

async function body(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new Error('Expected JSON.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16000) throw new Error('Request too large.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// Local-only demonstration: reject foreign origins and hosts, and require an
// unguessable per-browser installation capability on every stateful request.
// This is not account authentication; do not deploy this API publicly.
const allowedOrigins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:8787', 'http://127.0.0.1:8787']);
const allowedHosts = new Set(['localhost:' + port, '127.0.0.1:' + port]);
const server = http.createServer(async (req, res) => {
  try {
    if (!allowedHosts.has(req.headers.host) || (req.headers.origin && !allowedOrigins.has(req.headers.origin))) return json(res, 403, { error: 'Local Relay requests only.' });
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/api/health' && req.method === 'GET') return json(res, 200, { configured: Boolean(app) });

    const key = req.headers['x-relay-installation'];
    if (!validKey(key)) return json(res, 400, { error: 'Invalid installation key.' });
    if (path === '/api/register' && req.method === 'PUT') {
      const input = await body(req);
      if (typeof input.token !== 'string' || !input.token || input.token.length > 4096) return json(res, 400, { error: 'Invalid FCM registration token.' });
      const preferences = decodePreferences(input.preferences);
      devices[key] = { token: input.token, preferences, inbox: devices[key]?.inbox ?? [] };
      persist();
      return json(res, 200, { registered: true });
    }
    const device = devices[key];
    if (!device) return json(res, 404, { error: 'Enable live notifications on this browser first.' });
    if (path === '/api/inbox' && req.method === 'GET') return json(res, 200, { events: device.inbox });
    if (path === '/api/preferences' && req.method === 'PUT') {
      device.preferences = decodePreferences(await body(req));
      persist();
      return json(res, 200, { saved: true });
    }
    if (path === '/api/send' && req.method === 'POST') {
      const input = await body(req);
      if (!Number.isInteger(input.scenario) || !scenarios[input.scenario]) return json(res, 400, { error: 'Invalid scenario.' });
      if (input.preferences) device.preferences = decodePreferences(input.preferences);
      const event = { ...scenarios[input.scenario], id: 'live-' + randomUUID(), createdAt: Date.now() };
      const prefs = device.preferences[event.topic];
      if (prefs['In-app']) device.inbox.unshift(event);
      persist();
      let push = 'suppressed';
      if (prefs.Push) {
        try {
          if (!app) throw new Error('Firebase Admin project is not configured.');
          // FCM data payload values must be strings. Shared event ID lets the
          // foreground handler and durable inbox deduplicate the same message.
          await getMessaging(app).send({
            token: device.token,
            data: { ...event, createdAt: String(event.createdAt), inApp: String(prefs['In-app']) },
            webpush: { headers: { TTL: '86400', Urgency: event.priority === 'high' ? 'high' : 'normal' } },
          });
          push = 'accepted';
        } catch (error) {
          // A successful send means FCM accepted it, not that a device displayed it.
          console.error('FCM send failed:', error.code || error.name);
          push = 'failed';
        }
      }
      return json(res, 200, { id: event.id, inApp: prefs['In-app'], push });
    }
    return json(res, 404, { error: 'Unknown route.' });
  } catch (error) {
    // Avoid returning credentials, tokens or internal stack traces to clients.
    console.error('Relay request failed:', error.name);
    return json(res, 400, { error: 'Request failed. Check the submitted values and server logs.' });
  }
});
server.listen(port, '127.0.0.1', () => console.log('Relay API listening on http://127.0.0.1:' + port));
