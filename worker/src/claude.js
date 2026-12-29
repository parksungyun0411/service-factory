import { buildSystemPrompt, RESPONSE_SCHEMA } from './prompt.js';
import { RULESET } from './rules.js';

const RISK = new Set(['high', 'medium', 'low', 'none']);
const SEV = new Set(['red', 'yellow']);
const CAT = new Set(['화장품/건기식', '의료광고', '일반 표시광고']);

export function isValidResponse(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (!RISK.has(obj.overall_risk)) return false;
  if (typeof obj.disclaimer !== 'string') return false;
  if (!Array.isArray(obj.findings)) return false;
  return obj.findings.every((f) =>
    f && typeof f === 'object' &&
    typeof f.excerpt === 'string' &&
    SEV.has(f.severity) &&
    CAT.has(f.category) &&
    typeof f.basis === 'string' &&
    typeof f.explanation === 'string' &&
    typeof f.suggestion === 'string');
}

export async function callClaude({ client, userText, model = 'claude-sonnet-4-6' }) {
  const response = await client.messages.create({
    model,
    max_tokens: 4096,
    system: buildSystemPrompt(RULESET),
    output_config: { format: { type: 'json_schema', schema: RESPONSE_SCHEMA } },
    messages: [{ role: 'user', content: userText }],
  });
  // 출력 한도에서 잘린 응답. 이 시점에는 토큰 비용이 이미 청구됐다.
  if (response.stop_reason === 'max_tokens') throw new Error('truncated');
  const textBlock = response.content.find((b) => b.type === 'text');
  let parsed;
  try {
    parsed = JSON.parse(textBlock?.text ?? '');
  } catch {
    throw new Error('invalid_model_response');
  }
  if (!isValidResponse(parsed)) throw new Error('invalid_model_response');
  return parsed;
}
