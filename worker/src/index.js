import Anthropic from '@anthropic-ai/sdk';
import { validateInput } from './validate.js';
import { callClaude as realCallClaude } from './claude.js';

export { RateLimiter } from './ratelimit.js';

function corsHeaders(origin, env) {
  const headers = {
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
  };
  if (origin === env.ALLOWED_ORIGIN) {
    headers['access-control-allow-origin'] = origin;
  }
  return headers;
}

function json(body, status, origin, env) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...corsHeaders(origin, env) },
  });
}

export async function handleCheck(request, env, deps = {}) {
  const callClaude = deps.callClaude ?? realCallClaude;
  const origin = request.headers.get('origin') ?? '';
  if (origin !== env.ALLOWED_ORIGIN) return json({ error: 'forbidden' }, 403, origin, env);

  let payload;
  try { payload = await request.json(); } catch { return json({ error: 'bad_json' }, 400, origin, env); }

  const v = validateInput(payload?.text);
  if (!v.ok) return json({ error: v.error }, 400, origin, env);

  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const dateStr = new Date().toISOString().slice(0, 10);
  const limiter = env.RATE_LIMITER.getByName('daily');
  let denied;
  // 횟수를 세지 못하면 비용을 막을 수 없으므로 점검하지 않는다
  try { denied = await limiter.take(ip, dateStr); } catch { return json({ error: 'limiter_error' }, 503, origin, env); }
  if (denied) return json({ error: denied }, 429, origin, env);

  try {
    // SDK 는 실패한 호출을 기본으로 두 번 더 보낸다. 센 횟수와 API 호출 수가 같도록 끈다.
    const client = deps.client ?? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0 });
    const result = await callClaude({ client, userText: v.value });
    return json(result, 200, origin, env);
  } catch (err) {
    // API가 오류로 응답했거나 연결하지 못한 경우만 IP 횟수를 되돌린다.
    // 응답을 받은 뒤의 실패(잘림, 형식 오류)는 비용이 이미 났고, 시간 초과는 서버에서 처리됐을 수 있어
    // 그대로 센다. 전체 상한은 어떤 실패에도 되돌리지 않는다.
    const notBilled = err instanceof Anthropic.APIError && !(err instanceof Anthropic.APIConnectionTimeoutError);
    if (notBilled) await limiter.refund(ip, dateStr).catch(() => {});
    return json({ error: 'model_error' }, 502, origin, env);
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') ?? '';
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin, env) });
    }
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/check') {
      return handleCheck(request, env);
    }
    return json({ error: 'not_found' }, 404, origin, env);
  },
};
