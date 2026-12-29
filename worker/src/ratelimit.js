// NOTE: get-increment-put is not atomic; concurrent requests from the same IP
// may slightly exceed the limit. Acceptable for MVP (3/day); revisit with
// Durable Objects if the service is monetized.
export async function checkAndIncrement(kv, ip, dateStr, limit = 3) {
  const key = `rl:${ip}:${dateStr}`;
  const current = parseInt((await kv.get(key)) ?? '0', 10);
  if (current >= limit) return { allowed: false, remaining: 0 };
  await kv.put(key, String(current + 1), { expirationTtl: 172800 });
  return { allowed: true, remaining: limit - (current + 1) };
}

// 차감한 1회를 되돌린다(모델 호출 실패 등).
export async function release(kv, ip, dateStr) {
  const key = `rl:${ip}:${dateStr}`;
  const current = parseInt((await kv.get(key)) ?? '0', 10);
  if (current > 0) await kv.put(key, String(current - 1), { expirationTtl: 172800 });
}
