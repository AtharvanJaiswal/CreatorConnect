import { describe, expect, it } from 'vitest';
import { extractDigits, escapeCsvCell, maskEmail, maskPhone } from './pii.js';

describe('PII masking utilities', () => {
  it('masks emails deterministically while preserving domain', () => {
    expect(maskEmail('priya.sharma@gmail.com')).toBe('priya.s****@gmail.com');
    expect(maskEmail('a@test.in')).toBe('a****@test.in');
    expect(maskEmail('ab@test.in')).toBe('a****@test.in');
    expect(maskEmail('')).toBe('—');
    expect(maskEmail(null)).toBe('—');
  });

  it('masks Indian and international phone numbers revealing only last 4 digits', () => {
    expect(maskPhone('+91 98201 44819')).toBe('+91 ••••• •4819');
    expect(maskPhone('9820144819')).toBe('••••• •4819');
    expect(maskPhone('+1 415 555 0199')).toBe('+1 ••••• •0199');
    expect(maskPhone(null)).toBe('—');
    expect(extractDigits('+91 98201 44819').slice(-4)).toBe('4819');
  });

  it('escapes CSV values and prefixes formula-triggering characters safely', () => {
    expect(escapeCsvCell('hello "world"')).toBe('"hello ""world"""');
    expect(escapeCsvCell('=CMD()')).toBe('"\'=CMD()"');
    expect(escapeCsvCell('+1234')).toBe('"\'+1234"');
  });
});
