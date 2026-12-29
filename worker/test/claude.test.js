import { describe, it, expect } from 'vitest';
import { isValidResponse, callClaude } from '../src/claude.js';

const good = {
  overall_risk: 'low',
  findings: [{
    excerpt: '여드름 치료', severity: 'red', category: '화장품/건기식',
    basis: '화장품법 제13조', explanation: '의약품 오인', suggestion: '여드름 피부 진정에 도움',
  }],
  disclaimer: '법률 자문이 아닌 위험 점검 보조 도구입니다.',
};

describe('isValidResponse', () => {
  it('정상 응답은 true', () => expect(isValidResponse(good)).toBe(true));
  it('overall_risk 누락은 false', () => {
    const bad = { ...good }; delete bad.overall_risk;
    expect(isValidResponse(bad)).toBe(false);
  });
  it('findings가 배열이 아니면 false', () => {
    expect(isValidResponse({ ...good, findings: 'x' })).toBe(false);
  });
  it('finding의 severity가 잘못된 enum이면 false', () => {
    const bad = { ...good, findings: [{ ...good.findings[0], severity: 'purple' }] };
    expect(isValidResponse(bad)).toBe(false);
  });
  it('finding의 category가 잘못된 enum이면 false', () => {
    const bad = { ...good, findings: [{ ...good.findings[0], category: 'foo' }] };
    expect(isValidResponse(bad)).toBe(false);
  });
});

describe('callClaude', () => {
  it('모델 text 블록을 파싱해 검증된 객체 반환', async () => {
    const fakeClient = {
      messages: {
        create: async () => ({ content: [{ type: 'text', text: JSON.stringify(good) }] }),
      },
    };
    const res = await callClaude({ client: fakeClient, userText: '여드름 치료 크림' });
    expect(res).toEqual(good);
  });
  it('스키마 위반 응답은 throw', async () => {
    const fakeClient = {
      messages: { create: async () => ({ content: [{ type: 'text', text: '{"x":1}' }] }) },
    };
    await expect(callClaude({ client: fakeClient, userText: 'x' }))
      .rejects.toThrow('invalid_model_response');
  });
  it('max_tokens 로 잘린 응답은 truncated throw', async () => {
    const fakeClient = {
      messages: { create: async () => ({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"overall_risk":"high","findings":[' }] }) },
    };
    await expect(callClaude({ client: fakeClient, userText: 'x' }))
      .rejects.toThrow('truncated');
  });
  it('API 호출 오류는 바꾸지 않고 그대로 전파', async () => {
    const apiErr = new Error('connection');
    const fakeClient = { messages: { create: async () => { throw apiErr; } } };
    let caught;
    try { await callClaude({ client: fakeClient, userText: 'x' }); } catch (e) { caught = e; }
    expect(caught).toBe(apiErr);
  });
  it('model 인수 생략 시 claude-sonnet-4-6 사용', async () => {
    let capturedArgs;
    const fakeClient = {
      messages: {
        create: async (args) => {
          capturedArgs = args;
          return { content: [{ type: 'text', text: JSON.stringify(good) }] };
        },
      },
    };
    await callClaude({ client: fakeClient, userText: '테스트' });
    expect(capturedArgs.model).toBe('claude-sonnet-4-6');
  });
});
