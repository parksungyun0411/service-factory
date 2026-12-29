import { describe, it, expect } from 'vitest';
import { checkAndIncrement, release } from '../src/ratelimit.js';

function fakeKV() {
  const store = new Map();
  return {
    store,
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
  };
}

describe('checkAndIncrement', () => {
  it('첫 호출은 allowed, remaining 2', async () => {
    const kv = fakeKV();
    expect(await checkAndIncrement(kv, '1.1.1.1', '2026-06-22', 3))
      .toEqual({ allowed: true, remaining: 2 });
  });
  it('limit 도달 시 차단', async () => {
    const kv = fakeKV();
    for (let i = 0; i < 3; i++) await checkAndIncrement(kv, '1.1.1.1', '2026-06-22', 3);
    expect(await checkAndIncrement(kv, '1.1.1.1', '2026-06-22', 3))
      .toEqual({ allowed: false, remaining: 0 });
  });
  it('다른 날짜는 카운터 분리', async () => {
    const kv = fakeKV();
    await checkAndIncrement(kv, '1.1.1.1', '2026-06-22', 3);
    expect(await checkAndIncrement(kv, '1.1.1.1', '2026-06-23', 3))
      .toEqual({ allowed: true, remaining: 2 });
  });
  it('release 는 차감한 1회를 되돌리고 0 아래로 내려가지 않음', async () => {
    const kv = fakeKV();
    for (let i = 0; i < 3; i++) await checkAndIncrement(kv, '1.1.1.1', '2026-06-22', 3);
    await release(kv, '1.1.1.1', '2026-06-22');
    expect(await checkAndIncrement(kv, '1.1.1.1', '2026-06-22', 3))
      .toEqual({ allowed: true, remaining: 0 });
    await release(kv, '9.9.9.9', '2026-06-22');
    expect(kv.store.has('rl:9.9.9.9:2026-06-22')).toBe(false);
  });
});
