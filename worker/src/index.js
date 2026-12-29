import Anthropic from '@anthropic-ai/sdk';
import { validateInput } from './validate.js';
import { checkAndIncrement, release } from './ratelimit.js';
import { callClaude as realCallClaude } from './claude.js';

const IP_DAILY_LIMIT = 3;
// IP를 바꿔 가며 호출해도 API 비용이 끝없이 늘지 않게 하는 전체 일일 상한
const GLOBAL_DAILY_LIMIT = 100;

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
  const rl = await checkAndIncrement(env.RATE_LIMIT, ip, dateStr, IP_DAILY_LIMIT);
  if (!rl.allowed) return json({ error: 'rate_limited' }, 429, origin, env);
  const global = await checkAndIncrement(env.RATE_LIMIT, 'global', dateStr, GLOBAL_DAILY_LIMIT);
  if (!global.allowed) {
    await release(env.RATE_LIMIT, ip, dateStr);
    return json({ error: 'global_limited' }, 429, origin, env);
  }

  try {
    const client = deps.client ?? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    const result = await callClaude({ client, userText: v.value });
    return json(result, 200, origin, env);
  } catch (err) {
    // API가 오류로 응답했거나 연결하지 못한 경우만 IP 횟수를 되돌린다.
    // 응답을 받은 뒤의 실패(잘림, 형식 오류)는 비용이 이미 났고, 시간 초과는 서버에서 처리됐을 수 있어
    // 그대로 센다. 전체 상한은 어떤 실패에도 되돌리지 않는다.
    const notBilled = err instanceof Anthropic.APIError && !(err instanceof Anthropic.APIConnectionTimeoutError);
    if (notBilled) await release(env.RATE_LIMIT, ip, dateStr);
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
