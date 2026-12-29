export function validateInput(text, maxLen = 4000) {
  const value = typeof text === 'string' ? text.trim() : '';
  if (value.length === 0) return { ok: false, error: 'empty' };
  if (value.length > maxLen) return { ok: false, error: 'too_long' };
  return { ok: true, value };
}
