import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { defaultPreferences } from '../src/domain/notifications.ts';

test('local API keeps inbox durable across restart, even when FCM is unconfigured', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'relay-test-'));
  const port = 18787;
  const base = 'http://127.0.0.1:' + port + '/api/';
  const key = randomUUID();
  let processHandle: ChildProcess | undefined;
  async function start() {
    processHandle = spawn(process.execPath, ['server/index.mjs'], { env: {
      ...process.env, VITE_FIREBASE_PROJECT_ID: '', GOOGLE_CLOUD_PROJECT: '', RELAY_DATA_DIR: temp, RELAY_PORT: String(port),
    }, stdio: 'ignore' });
    for (let i = 0; i < 80; i++) {
      try { if ((await fetch(base + 'health')).ok) return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('Server failed to start');
  }
  async function stop() {
    if (!processHandle || processHandle.exitCode !== null) return;
    const done = new Promise(resolve => processHandle!.once('exit', resolve));
    processHandle.kill(); await done;
  }
  async function call(path: string, method = 'GET', payload?: unknown, installation = key) {
    return fetch(base + path, { method, headers: { 'X-Relay-Installation': installation,
      ...(payload ? { 'Content-Type': 'application/json' } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  }
  try {
    await start();
    const prefs = defaultPreferences();
    assert.equal((await call('register', 'PUT', { token: 'fake-test-token', preferences: prefs })).status, 200);
    const sent = await (await call('send', 'POST', { scenario: 1 })).json();
    assert.equal(sent.push, 'failed');
    assert.equal(sent.inApp, true);
    const initial = await (await call('inbox')).json();
    assert.equal(initial.events[0].id, sent.id);
    assert.equal((await call('inbox', 'GET', undefined, randomUUID())).status, 404);
    prefs.Messages['In-app'] = false; prefs.Messages.Push = false;
    assert.equal((await call('preferences', 'PUT', prefs)).status, 200);
    const suppressed = await (await call('send', 'POST', { scenario: 1 })).json();
    assert.equal(suppressed.push, 'suppressed'); assert.equal(suppressed.inApp, false);
    await stop(); await start();
    const persisted = await (await call('inbox')).json();
    assert.deepEqual(persisted.events, initial.events);
  } finally { await stop(); await rm(temp, { recursive: true, force: true }); }
});
