import { describe, it, expect } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import worker, { handleCheck } from '../src/index.js';

const ORIGIN = 'https://parksungyun0411.github.io';

function fakeKV() {
  const store = new Map();
  return { store, async get(k){return store.has(k)?store.get(k):null;}, async put(k,v){store.set(k,v);} };
}
function req(body, origin = ORIGIN, ip = '2.2.2.2') {
  return new Request('https://api.example/check', {
    method: 'POST',
    headers: { origin, 'cf-connecting-ip': ip, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
const okResult = { overall_risk: 'none', findings: [], disclaimer: '법률 자문이 아닌 위험 점검 보조 도구입니다.' };
const deps = { callClaude: async () => okResult };

describe('handleCheck', () => {
  it('정상 요청 → 200 + 결과 + CORS 헤더', async () => {
    const res = await handleCheck(req({ text: '안전한 카피' }), { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() }, deps);
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(await res.json()).toEqual(okResult);
  });
  it('빈 입력 → 400', async () => {
    const res = await handleCheck(req({ text: '   ' }), { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() }, deps);
    expect(res.status).toBe(400);
  });
  it('허용 안 된 오리진 → 403 + ACAO 헤더 없음', async () => {
    const res = await handleCheck(req({ text: 'x' }, 'https://evil.com'), { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() }, deps);
    expect(res.status).toBe(403);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
  it('허용 출처는 ALLOWED_ORIGIN 설정을 따름', async () => {
    const env = { ALLOWED_ORIGIN: 'http://localhost:8080', RATE_LIMIT: fakeKV() };
    const res = await handleCheck(req({ text: '카피' }, 'http://localhost:8080'), env, deps);
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:8080');
    expect((await handleCheck(req({ text: '카피' }), env, deps)).status).toBe(403);
  });
  it('빈 입력(400) → CORS 헤더 있음', async () => {
    const res = await handleCheck(req({ text: '   ' }), { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() }, deps);
    expect(res.status).toBe(400);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });
  it('4회째 → 429 + CORS 헤더 있음', async () => {
    const kv = fakeKV(); const env = { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: kv };
    for (let i = 0; i < 3; i++) await handleCheck(req({ text: '카피' }), env, deps);
    const res = await handleCheck(req({ text: '카피' }), env, deps);
    expect(res.status).toBe(429);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect((await res.json()).error).toBe('rate_limited');
  });
  it('모델 오류 → 502', async () => {
    const failDeps = { callClaude: async () => { throw new Error('invalid_model_response'); } };
    const res = await handleCheck(req({ text: '카피' }), { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() }, failDeps);
    expect(res.status).toBe(502);
  });
  it('API 호출 실패(연결 오류)는 IP 횟수를 되돌림', async () => {
    const env = { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() };
    const failDeps = { callClaude: async () => { throw new Anthropic.APIConnectionError({ message: 'down' }); } };
    for (let i = 0; i < 3; i++) {
      expect((await handleCheck(req({ text: '카피' }), env, failDeps)).status).toBe(502);
    }
    const res = await handleCheck(req({ text: '카피' }), env, deps);
    expect(res.status).toBe(200);
  });
  it('시간 초과는 IP 횟수를 그대로 셈', async () => {
    const env = { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() };
    const failDeps = { callClaude: async () => { throw new Anthropic.APIConnectionTimeoutError(); } };
    for (let i = 0; i < 3; i++) await handleCheck(req({ text: '카피' }), env, failDeps);
    const res = await handleCheck(req({ text: '카피' }), env, deps);
    expect(res.status).toBe(429);
  });
  it('응답을 받은 뒤의 실패(형식 오류·잘림)는 IP 횟수를 그대로 셈', async () => {
    const env = { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() };
    const errs = ['invalid_model_response', 'truncated', 'invalid_model_response'];
    for (const m of errs) {
      const failDeps = { callClaude: async () => { throw new Error(m); } };
      expect((await handleCheck(req({ text: '카피' }), env, failDeps)).status).toBe(502);
    }
    const res = await handleCheck(req({ text: '카피' }), env, deps);
    expect(res.status).toBe(429);
  });
  it('전체 상한 카운터는 API 호출 실패에도 되돌리지 않음', async () => {
    const env = { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() };
    const failDeps = { callClaude: async () => { throw new Anthropic.APIConnectionError({ message: 'down' }); } };
    await handleCheck(req({ text: '카피' }), env, failDeps);
    const globalKeys = [...env.RATE_LIMIT.store.keys()].filter((k) => k.startsWith('rl:global:'));
    expect(globalKeys.length).toBe(1);
    expect(env.RATE_LIMIT.store.get(globalKeys[0])).toBe('1');
  });
  it('문자열이 아닌 text → 400 + CORS 헤더 있음', async () => {
    const res = await handleCheck(req({ text: 1 }), { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() }, deps);
    expect(res.status).toBe(400);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });
  it('전체 일일 상한(100회)을 넘으면 IP가 달라도 429', async () => {
    const env = { ALLOWED_ORIGIN: ORIGIN, RATE_LIMIT: fakeKV() };
    for (let i = 0; i < 100; i++) {
      const res = await handleCheck(req({ text: '카피' }, ORIGIN, `10.0.${Math.floor(i / 3)}.${i % 3}`), env, deps);
      expect(res.status).toBe(200);
    }
    const res = await handleCheck(req({ text: '카피' }, ORIGIN, '10.9.9.9'), env, deps);
    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe('global_limited');
  });
});

describe('default export', () => {
  it('OPTIONS → 204 + CORS', async () => {
    const res = await worker.fetch(new Request('https://api/check', { method: 'OPTIONS', headers: { origin: ORIGIN } }), { ALLOWED_ORIGIN: ORIGIN });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });
  it('GET → 404', async () => {
    const res = await worker.fetch(new Request('https://api/check', { method: 'GET', headers: { origin: ORIGIN } }), { ALLOWED_ORIGIN: ORIGIN });
    expect(res.status).toBe(404);
  });
});
