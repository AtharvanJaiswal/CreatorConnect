import { describe, expect, it } from 'vitest';
import {
  isDuplicateAccountError,
  isRateLimitedOtpError,
  isValidEmail,
  normalizeIndianPhone,
  parseLoginIdentifier,
  sanitizeRedirectPath,
  scorePasswordStrength,
} from './auth-validation';

describe('auth-validation', () => {
  describe('normalizeIndianPhone', () => {
    it('normalizes valid 10-digit and +91 Indian mobile numbers to E.164', () => {
      expect(normalizeIndianPhone('9876543210')).toBe('+919876543210');
      expect(normalizeIndianPhone('98765 43210')).toBe('+919876543210');
      expect(normalizeIndianPhone('+91 98765-43210')).toBe('+919876543210');
      expect(normalizeIndianPhone('09876543210')).toBe('+919876543210');
    });

    it('rejects invalid prefixes and incorrect digit counts', () => {
      expect(normalizeIndianPhone('5876543210')).toBeNull();
      expect(normalizeIndianPhone('987654321')).toBeNull();
      expect(normalizeIndianPhone('abc')).toBeNull();
    });
  });

  describe('parseLoginIdentifier', () => {
    it('distinguishes email and +91 mobile numbers', () => {
      expect(parseLoginIdentifier(' Anjana@CreatorConnect.in ')).toEqual({
        kind: 'email',
        value: 'anjana@creatorconnect.in',
      });
      expect(parseLoginIdentifier('9876543210')).toEqual({
        kind: 'phone',
        value: '+919876543210',
      });
      expect(parseLoginIdentifier('bad@')).toBeNull();
      expect(isValidEmail('user@example.com')).toBe(true);
    });
  });

  describe('scorePasswordStrength', () => {
    it('computes S = I(len>=8) + I(digit) + I(special) + I(len>=12) and tone mapping', () => {
      expect(scorePasswordStrength('abc')).toMatchObject({ score: 0, tone: 'error' });
      expect(scorePasswordStrength('abcdefgh')).toMatchObject({ score: 1, tone: 'error' });
      expect(scorePasswordStrength('Creator2')).toMatchObject({ score: 2, tone: 'warning' });
      expect(scorePasswordStrength('Creator26!')).toMatchObject({ score: 3, tone: 'success' });
      expect(scorePasswordStrength('StrongPass#2026')).toMatchObject({
        score: 4,
        tone: 'success',
      });
    });
  });

  describe('sanitizeRedirectPath', () => {
    it('accepts safe relative paths and rejects open-redirect payloads', () => {
      expect(sanitizeRedirectPath('/dashboard')).toBe('/dashboard');
      expect(sanitizeRedirectPath('/onboarding/profile-setup?step=2')).toBe(
        '/onboarding/profile-setup?step=2',
      );
      expect(sanitizeRedirectPath('https://evil.example/phish')).toBe('/dashboard');
      expect(sanitizeRedirectPath('//evil.example')).toBe('/dashboard');
      expect(sanitizeRedirectPath('/\\evil.example')).toBe('/dashboard');
      expect(sanitizeRedirectPath('/dashboard\r\nLocation: evil')).toBe('/dashboard');
      expect(sanitizeRedirectPath(null, '/login')).toBe('/login');
    });
  });

  describe('error classifiers', () => {
    it('detects duplicate accounts and OTP rate limits cleanly', () => {
      expect(isDuplicateAccountError('User already registered')).toBe(true);
      expect(isDuplicateAccountError('Conflict', 409)).toBe(true);
      expect(isDuplicateAccountError('Invalid password', 400)).toBe(false);

      expect(isRateLimitedOtpError('Too many requests', 429)).toBe(true);
      expect(isRateLimitedOtpError('over_sms_send_rate_limit')).toBe(true);
      expect(isRateLimitedOtpError('Invalid OTP', 400)).toBe(false);
    });
  });
});
