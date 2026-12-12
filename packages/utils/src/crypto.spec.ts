import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import {
  decryptSecret,
  encryptSecret,
  generateOAuthStateToken,
  generateVerificationChallengeCode,
  normalizeSocialHandle,
  parseEncryptionKey,
} from './crypto.js';

describe('crypto and social verification utilities', () => {
  const validHexKey = crypto.randomBytes(32).toString('hex');
  const validBase64Key = crypto.randomBytes(32).toString('base64');

  it('parses valid 32-byte hex and base64 encryption keys and rejects invalid lengths', () => {
    expect(parseEncryptionKey(validHexKey)).toHaveLength(32);
    expect(parseEncryptionKey(validBase64Key)).toHaveLength(32);
    expect(() => parseEncryptionKey('too-short')).toThrow();
    expect(() => parseEncryptionKey('')).toThrow();
  });

  it('performs AES-256-GCM encryption and decryption round-trips with unique IVs', () => {
    const token = 'ya29.a0AfB_byD-mock-oauth-token-12345';
    const encrypted1 = encryptSecret(token, validHexKey);
    const encrypted2 = encryptSecret(token, validHexKey);

    expect(encrypted1).not.toEqual(encrypted2);
    expect(encrypted1.startsWith('v1:')).toBe(true);
    expect(decryptSecret(encrypted1, validHexKey)).toBe(token);
    expect(decryptSecret(encrypted2, validHexKey)).toBe(token);
  });

  it('rejects tampered ciphertext or wrong key during AES-256-GCM decryption', () => {
    const encrypted = encryptSecret('secret-refresh-token', validHexKey);
    const parts = encrypted.split(':');
    const tamperedCipher = parts[3].slice(0, -2) + (parts[3].endsWith('AA') ? 'BB' : 'AA');
    const tamperedPayload = [parts[0], parts[1], parts[2], tamperedCipher].join(':');

    expect(() => decryptSecret(tamperedPayload, validHexKey)).toThrow();
    expect(() => decryptSecret(encrypted, validBase64Key)).toThrow();
  });

  it('generates high-entropy OAuth state tokens and #CC-XXXXXX challenge codes', () => {
    const state1 = generateOAuthStateToken();
    const state2 = generateOAuthStateToken();
    expect(state1.length).toBeGreaterThanOrEqual(32);
    expect(state1).not.toBe(state2);

    const code = generateVerificationChallengeCode();
    expect(code).toMatch(/^#CC-[A-Z2-9]{6}$/);
  });

  it('normalizes Instagram and YouTube handles and profile URLs deterministically', () => {
    expect(normalizeSocialHandle('INSTAGRAM', '  @Priya.Creates/  ')).toEqual({
      handle: 'Priya.Creates',
      normalizedHandle: 'priya.creates',
      profileUrl: 'https://www.instagram.com/Priya.Creates',
    });

    expect(
      normalizeSocialHandle('YOUTUBE', 'https://www.youtube.com/@TechWithAarav?sub_confirmation=1'),
    ).toEqual({
      handle: 'TechWithAarav',
      normalizedHandle: 'techwithaarav',
      profileUrl: 'https://www.youtube.com/@TechWithAarav',
    });

    expect(() => normalizeSocialHandle('INSTAGRAM', '   ')).toThrow();
    expect(() => normalizeSocialHandle('YOUTUBE', 'has spaces')).toThrow();
  });
});
