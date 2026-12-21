import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, notificationReducer, routeEvent } from '../src/domain/notifications.ts';
import type { NotificationEvent } from '../src/domain/notifications.ts';

const event = (id = 'evt-1'): NotificationEvent => ({
  id, topic: 'Messages', title: 'New message', body: 'Hello', createdAt: 1, priority: 'normal',
});
const receive = (state = initialState(), input = event()) =>
  notificationReducer(state, { type: 'receive', event: input });

test('new event routes to enabled channels and becomes unread', () => {
  const state = receive();
  assert.equal(state.feed[0].read, false);
  assert.deepEqual(state.deliveries[0].routed, ['In-app', 'Push', 'Email']);
});

test('duplicate delivery returns same state reference', () => {
  const state = receive();
  assert.strictEqual(receive(state), state);
});

test('disabled in-app channel suppresses feed while other channels remain routed', () => {
  const state = notificationReducer(initialState(), { type: 'preference', topic: 'Messages', channel: 'In-app', enabled: false });
  const next = receive(state);
  assert.strictEqual(next.feed, state.feed);
  assert.deepEqual(next.deliveries[0].routed, ['Push', 'Email']);
  assert.deepEqual(next.deliveries[0].suppressed, ['In-app']);
  assert.strictEqual(receive(next), next);
});

test('preference changes affect future events, not historical feed', () => {
  const state = receive();
  const next = notificationReducer(state, { type: 'preference', topic: 'Messages', channel: 'In-app', enabled: false });
  assert.strictEqual(next.feed, state.feed);
  assert.equal(receive(next, event('evt-2')).feed.length, 1);
});

test('reading one row preserves unchanged row references', () => {
  const state = receive(receive(), event('evt-2'));
  const next = notificationReducer(state, { type: 'read', id: 'evt-2' });
  assert.equal(next.feed[0].read, true);
  assert.strictEqual(next.feed[1], state.feed[1]);
  assert.strictEqual(notificationReducer(next, { type: 'read', id: 'evt-2' }), next);
});

test('mark all read is idempotent', () => {
  const state = receive(receive(), event('evt-2'));
  const next = notificationReducer(state, { type: 'readAll' });
  assert.ok(next.feed.every(item => item.read));
  assert.strictEqual(notificationReducer(next, { type: 'readAll' }), next);
});

test('dismissing an alert does not mark it read', () => {
  const state = receive(initialState(), { ...event(), priority: 'high' });
  const next = notificationReducer(state, { type: 'dismissBanner', id: event().id });
  assert.equal(next.feed[0].dismissed, true);
  assert.equal(next.feed[0].read, false);
});

test('all disabled channels produce no routes and still deduplicate', () => {
  let state = initialState();
  for (const channel of ['In-app', 'Push', 'Email'] as const)
    state = notificationReducer(state, { type: 'preference', topic: 'Messages', channel, enabled: false });
  assert.deepEqual(routeEvent(event(), state.preferences).routed, []);
  const next = receive(state);
  assert.equal(next.feed.length, 0);
  assert.strictEqual(receive(next), next);
});

test('routing log is bounded at eight records', () => {
  let state = initialState();
  for (let i = 0; i < 10; i++) state = receive(state, event(String(i)));
  assert.equal(state.deliveries.length, 8);
  assert.equal(state.deliveries[0].id, '9');
  assert.equal(state.feed.length, 10);
});

test('real inbox reconciliation uses original routing and preserves prior read state', () => {
  const live = { ...event('live-1'), createdAt: 99 };
  const state = notificationReducer(initialState(), { type: 'preference', topic: 'Messages', channel: 'In-app', enabled: false });
  const received = notificationReducer(state, { type: 'receiveLive', events: [live, live] });
  assert.equal(received.feed.length, 1);
  assert.equal(received.deliveries.length, 0);
  const read = notificationReducer(received, { type: 'read', id: live.id });
  assert.strictEqual(notificationReducer(read, { type: 'receiveLive', events: [live] }), read);
  assert.equal(read.feed[0].read, true);
});
