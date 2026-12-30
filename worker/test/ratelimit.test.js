import { describe, it, expect } from 'vitest';
import { RateLimiter } from '../src/ratelimit.js';
import { fakeStorage } from './fake-storage.js';

const DAY = '2026-06-22';

function open() {
  const storage = fakeStorage();
  return { storage, limiter: new RateLimiter({ storage }) };
}

describe('RateLimiter', () => {
  it('IP당 하루 3회까지 세고 4회째는 막음', async () => {
    const { limiter } = open();
    for (let i = 0; i < 3; i++) expect(await limiter.take('1.1.1.1', DAY)).toBeNull();
    expect(await limiter.take('1.1.1.1', DAY)).toBe('rate_limited');
    expect(await limiter.take('2.2.2.2', DAY)).toBeNull();
  });
  it('전체 100회를 넘으면 IP가 달라도 막고, 막힌 요청은 세지 않음', async () => {
    const { limiter, storage } = open();
    for (let i = 0; i < 100; i++) expect(await limiter.take(`10.0.0.${i}`, DAY)).toBeNull();
    expect(await limiter.take('10.0.1.1', DAY)).toBe('global_limited');
    expect(storage.kv.get('usage').total).toBe(100);
    expect(storage.kv.get('usage').ips['10.0.1.1']).toBeUndefined();
  });
  it('날짜가 바뀌면 새로 세고 전날 IP 기록은 남기지 않음', async () => {
    const { limiter, storage } = open();
    for (let i = 0; i < 3; i++) await limiter.take('1.1.1.1', DAY);
    expect(await limiter.take('2.2.2.2', '2026-06-23')).toBeNull();
    expect(storage.kv.get('usage')).toEqual({ day: '2026-06-23', total: 1, ips: { '2.2.2.2': 1 } });
  });
  it('자정 직전 요청이 늦게 와도 새 날짜의 횟수를 지우지 않음', async () => {
    const { limiter, storage } = open();
    await limiter.take('1.1.1.1', '2026-06-23');
    await limiter.take('2.2.2.2', DAY);
    expect(storage.kv.get('usage')).toMatchObject({ day: '2026-06-23', total: 2 });
  });
  it('refund 는 IP 횟수만 1회 되돌리고 0 아래로 내려가지 않음', async () => {
    const { limiter, storage } = open();
    for (let i = 0; i < 3; i++) await limiter.take('1.1.1.1', DAY);
    await limiter.refund('1.1.1.1', DAY);
    expect(await limiter.take('1.1.1.1', DAY)).toBeNull();
    expect(await limiter.take('1.1.1.1', DAY)).toBe('rate_limited');
    await limiter.refund('9.9.9.9', DAY);
    await limiter.refund('1.1.1.1', '2026-06-21');
    expect(storage.kv.get('usage')).toEqual({ day: DAY, total: 4, ips: { '1.1.1.1': 3 } });
  });
  it('마지막 점검에서 이틀 뒤에 기록을 지움', async () => {
    const { limiter, storage } = open();
    await limiter.take('1.1.1.1', DAY);
    expect(storage.alarmAt - Date.now()).toBeGreaterThan(47 * 60 * 60 * 1000);
    await limiter.alarm();
    expect(storage.kv.get('usage')).toBeUndefined();
  });
});
