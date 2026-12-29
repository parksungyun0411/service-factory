import { describe, it, expect } from 'vitest';
import { validateInput } from '../src/validate.js';

describe('validateInput', () => {
  it('빈 문자열은 empty 에러', () => {
    expect(validateInput('   ')).toEqual({ ok: false, error: 'empty' });
  });
  it('4000자 초과는 too_long 에러', () => {
    expect(validateInput('가'.repeat(4001))).toEqual({ ok: false, error: 'too_long' });
  });
  it('정상 입력은 trim된 값 반환', () => {
    expect(validateInput('  광고 카피  ')).toEqual({ ok: true, value: '광고 카피' });
  });
  it('문자열이 아니면 empty 에러', () => {
    expect(validateInput(1)).toEqual({ ok: false, error: 'empty' });
    expect(validateInput({ a: 1 })).toEqual({ ok: false, error: 'empty' });
    expect(validateInput(undefined)).toEqual({ ok: false, error: 'empty' });
  });
});
