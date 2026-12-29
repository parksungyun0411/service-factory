import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeText } from '../parse.js';

test('decodeText: BOM 유무와 관계없이 UTF-8을, 아니면 CP949를 푼다', () => {
  const utf8 = new TextEncoder().encode('주문번호');
  assert.equal(decodeText(utf8), '주문번호');
  assert.equal(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8])), '주문번호');
  assert.equal(decodeText(new Uint8Array([0xc1, 0xd6, 0xb9, 0xae, 0xb9, 0xf8, 0xc8, 0xa3])), '주문번호');
  assert.equal(decodeText(new Uint8Array([0xff, 0xfe, 0xfc, 0xc8])), '주');
});
