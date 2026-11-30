import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequestCache } from '../src/utils/requestCache.js';

test('concurrent callers share a request, with separate account scopes and expiry', async () => {
  let now = 0;
  let calls = 0;
  const cache = createRequestCache<number>(30, () => now);
  const loader = async () => ++calls;
  const first = cache.read('account-a', loader);
  assert.equal(cache.read('account-a', loader), first);
  assert.equal(await first, 1);
  assert.equal(await cache.read('account-b', loader), 2);
  now = 29;
  assert.equal(await cache.read('account-a', loader), 1);
  now = 31;
  assert.equal(await cache.read('account-a', loader), 3);
});

test('failed loads can retry immediately', async () => {
  const cache = createRequestCache<string>(30_000);
  await assert.rejects(cache.read('a', async () => { throw new Error('offline'); }));
  assert.equal(await cache.read('a', async () => 'restored'), 'restored');
});

test('a late old response cannot replace a forced refresh', async () => {
  const cache = createRequestCache<string>(30_000);
  let finish!: (value: string) => void;
  const old = cache.read('a', () => new Promise<string>(resolve => { finish = resolve; }));
  await Promise.resolve();
  assert.equal(await cache.read('a', async () => 'updated', true), 'updated');
  finish('old');
  await old;
  assert.equal(await cache.read('a', async () => 'unexpected'), 'updated');
  cache.invalidate('a');
  assert.equal(await cache.read('a', async () => 'fresh'), 'fresh');
});
