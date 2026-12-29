import { describe, it, expect } from 'vitest';
import { RULESET } from '../src/rules.js';
import { buildSystemPrompt, RESPONSE_SCHEMA } from '../src/prompt.js';

describe('RULESET', () => {
  it('항목은 category/phrase/basis/why를 가진다', () => {
    expect(RULESET.length).toBeGreaterThanOrEqual(15);
    for (const r of RULESET) {
      expect(typeof r.category).toBe('string');
      expect(typeof r.phrase).toBe('string');
      expect(typeof r.basis).toBe('string');
      expect(typeof r.why).toBe('string');
    }
  });
});

describe('buildSystemPrompt', () => {
  it('규칙셋 phrase와 basis가 프롬프트에 포함된다', () => {
    const p = buildSystemPrompt(RULESET);
    expect(p).toContain(RULESET[0].phrase);
    expect(p).toContain(RULESET[0].basis);
  });
  it('규칙셋 밖 조항 생성 금지 지시를 포함한다', () => {
    expect(buildSystemPrompt(RULESET)).toContain('규칙셋');
  });
  it('응답이 잘리지 않게 findings 개수 상한을 지시한다', () => {
    expect(buildSystemPrompt(RULESET)).toContain('최대 10개');
  });
});

describe('RESPONSE_SCHEMA', () => {
  it('필수 최상위 필드를 정의한다', () => {
    expect(RESPONSE_SCHEMA.type).toBe('object');
    expect(RESPONSE_SCHEMA.properties).toHaveProperty('overall_risk');
    expect(RESPONSE_SCHEMA.properties).toHaveProperty('findings');
    expect(RESPONSE_SCHEMA.properties).toHaveProperty('disclaimer');
    expect(RESPONSE_SCHEMA.additionalProperties).toBe(false);
  });
});
