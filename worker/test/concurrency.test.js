import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Miniflare } from 'miniflare';
import { handleCheck } from '../src/index.js';

// 흉내 낸 저장소로는 동시 실행을 확인할 수 없어, Cloudflare 런타임(workerd)에서 실제 Durable Object 를 돌린다.
const ORIGIN = 'https://parksungyun0411.github.io';
const source = new URL('../src/ratelimit.js', import.meta.url);

describe('동시에 온 요청', () => {
  let mf;
  beforeAll(async () => {
    const modules = {
      'main.js': { type: 'esm', contents: "export { RateLimiter } from './ratelimit.js'; export default {};" },
      'ratelimit.js': { type: 'esm', contents: readFileSync(source, 'utf8') },
    };
    mf = new Miniflare({
      telemetry: { enabled: false },
      workers: [{
        config: {
          name: 'limiter',
          compatibilityDate: '2026-06-01',
          manifest: { mainModule: 'main.js', modules },
          env: { RATE_LIMITER: { type: 'durable-object', worker: 'limiter', exportName: 'RateLimiter' } },
          exports: { RateLimiter: { type: 'durable-object', storage: 'sqlite' } },
        },
      }],
    });
    await mf.ready;
  }, 60_000);
  afterAll(() => mf?.dispose());

  // 같은 저장소를 이어 쓰므로 앞 테스트에서 센 횟수도 전체 상한에 들어간다
  async function send(count, ipOf) {
    const env = { ALLOWED_ORIGIN: ORIGIN, RATE_LIMITER: await mf.getDurableObjectNamespace('RATE_LIMITER') };
    let calls = 0;
    const deps = { callClaude: async () => { calls++; return {}; } };
    const responses = await Promise.all(Array.from({ length: count }, (_, i) => handleCheck(new Request('https://api.example/check', {
      method: 'POST',
      headers: { origin: ORIGIN, 'cf-connecting-ip': ipOf(i) },
      body: JSON.stringify({ text: '카피' }),
    }), env, deps)));
    const errors = await Promise.all(responses.filter((r) => r.status !== 200).map(async (r) => (await r.json()).error));
    return { calls, passed: responses.filter((r) => r.status === 200).length, errors: [...new Set(errors)] };
  }

  it('한 IP 에서 300번 보내도 3번만 통과함', async () => {
    expect(await send(300, () => '2.2.2.2')).toEqual({ calls: 3, passed: 3, errors: ['rate_limited'] });
  }, 60_000);
  it('IP 를 바꿔 가며 300번 보내도 전체 100번에서 멈춤', async () => {
    expect(await send(300, (i) => `10.0.${i >> 8}.${i & 255}`)).toEqual({ calls: 97, passed: 97, errors: ['global_limited'] });
  }, 60_000);
});
