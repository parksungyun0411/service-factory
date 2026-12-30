import { DurableObject } from 'cloudflare:workers';

const IP_DAILY_LIMIT = 3;
// IP를 바꿔 가며 호출해도 API 비용이 끝없이 늘지 않게 하는 전체 일일 상한
const GLOBAL_DAILY_LIMIT = 100;

const KEEP_MS = 2 * 24 * 60 * 60 * 1000;

// 하루 점검 횟수를 세는 Durable Object. 모든 요청이 객체 하나로 모이고, 읽고 비교하고 쓰는 사이에
// await 가 없어서 동시에 온 요청도 하나씩 차례로 센다. KV 는 읽고 쓰는 사이에 다른 요청이 끼어든다.
export class RateLimiter extends DurableObject {
  // 1회를 센다. 셌으면 null, 한도를 넘었으면 이유를 돌려주고 세지 않는다.
  async take(ip, day) {
    const { kv } = this.ctx.storage;
    let usage = kv.get('usage');
    if (!usage || usage.day < day) usage = { day, total: 0, ips: {} };
    const used = usage.ips[ip] ?? 0;
    if (used >= IP_DAILY_LIMIT) return 'rate_limited';
    if (usage.total >= GLOBAL_DAILY_LIMIT) return 'global_limited';
    usage.total += 1;
    usage.ips[ip] = used + 1;
    kv.put('usage', usage);
    // 마지막 점검에서 이틀이 지나면 IP 기록까지 지운다
    await this.ctx.storage.setAlarm(Date.now() + KEEP_MS);
    return null;
  }

  // IP 횟수 1회를 되돌린다. 전체 횟수는 되돌리지 않는다.
  async refund(ip, day) {
    const { kv } = this.ctx.storage;
    const usage = kv.get('usage');
    if (usage?.day !== day || !usage.ips[ip]) return;
    usage.ips[ip] -= 1;
    kv.put('usage', usage);
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
