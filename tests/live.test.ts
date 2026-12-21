import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLiveEvent } from '../src/domain/live.ts';
const data = { id: 'live-1', title: 'Price drop', body: 'A home changed price', topic: 'Property updates', priority: 'normal', createdAt: '123', inApp: 'true' };

test('FCM data-only payload normalizes timestamp and ignores transport fields', () => {
  assert.deepEqual(parseLiveEvent(data), { id: 'live-1', title: 'Price drop', body: 'A home changed price', topic: 'Property updates', priority: 'normal', createdAt: 123 });
});
test('malformed notification payloads are rejected', () => {
  for (const value of [null, {}, { ...data, id: 'demo-1' }, { ...data, createdAt: 'NaN' }, { ...data, createdAt: '' }, { ...data, topic: 'unknown' }, { ...data, priority: 'urgent' }]) {
    assert.equal(parseLiveEvent(value), null);
  }
});
