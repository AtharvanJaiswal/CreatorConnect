import crypto from 'node:crypto';

const ENVELOPE_VERSION = 'v1';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const REQUIRED_KEY_BYTES = 32;
const CHALLENGE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Parses and validates a 256-bit (32-byte) symmetric encryption key from hex (64 chars) or base64 (44 chars).
 */
export function parseEncryptionKey(keyMaterial: string | Buffer): Buffer {
  if (Buffer.isBuffer(keyMaterial)) {
    if (keyMaterial.length !== REQUIRED_KEY_BYTES) {
      throw new Error(
        `Invalid AES-256-GCM key buffer length: expected ${REQUIRED_KEY_BYTES} bytes, received ${keyMaterial.length}.`,
      );
    }
    return keyMaterial;
  }

  const trimmed = (keyMaterial ?? '').trim();
  if (!trimmed) {
    throw new Error('SOCIAL_TOKEN_ENCRYPTION_KEY is required and cannot be empty.');
  }

  let keyBuf: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    keyBuf = Buffer.from(trimmed, 'hex');
  } else {
    keyBuf = Buffer.from(trimmed, 'base64');
  }

  if (keyBuf.length !== REQUIRED_KEY_BYTES) {
    throw new Error(
      `Invalid SOCIAL_TOKEN_ENCRYPTION_KEY length: expected 32 bytes (64-char hex or base64), decoded ${keyBuf.length} bytes.`,
    );
  }
  return keyBuf;
}

/**
 * Encrypts a sensitive token using AES-256-GCM with a fresh 96-bit random IV.
 * Output format: `v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>`
 */
export function encryptSecret(plaintext: string, keyMaterial: string | Buffer): string {
  if (typeof plaintext !== 'string' || plaintext.length === 0) {
    throw new Error('Plaintext secret must be a non-empty string.');
  }
  const key = parseEncryptionKey(keyMaterial);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    ENVELOPE_VERSION,
    iv.toString('base64'),
    authTag.toString('base64'),
    ciphertext.toString('base64'),
  ].join(':');
}

/**
 * Decrypts and authenticates an AES-256-GCM envelope produced by `encryptSecret`.
 */
export function decryptSecret(payload: string, keyMaterial: string | Buffer): string {
  const parts = (payload ?? '').split(':');
  if (parts.length !== 4 || parts[0] !== ENVELOPE_VERSION) {
    throw new Error('Invalid encrypted secret envelope format.');
  }

  const [, ivB64, tagB64, cipherB64] = parts;
  if (!ivB64 || !tagB64 || !cipherB64) {
    throw new Error('Invalid encrypted secret envelope format.');
  }
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(cipherB64, 'base64');

  if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
    throw new Error('Invalid encrypted secret envelope metadata.');
  }

  const key = parseEncryptionKey(keyMaterial);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString('utf8');
}

/**
 * Generates an unguessable >= 192-bit base64url OAuth state token for CSRF protection.
 */
export function generateOAuthStateToken(byteLength = 24): string {
  const safeLength = Math.max(16, byteLength);
  return crypto.randomBytes(safeLength).toString('base64url');
}

/**
 * Generates a collision-resistant uppercase verification token (`#CC-XXXXXX`).
 */
export function generateVerificationChallengeCode(prefix = 'CC', length = 6): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase() || 'CC';
  const safeLen = Math.max(6, length);
  let code = '';
  for (let i = 0; i < safeLen; i++) {
    const idx = crypto.randomInt(0, CHALLENGE_ALPHABET.length);
    code += CHALLENGE_ALPHABET.charAt(idx);
  }
  return `#${cleanPrefix}-${code}`;
}

/**
 * Deterministic SHA-256 idempotency key for at-most-once notification creation across retries.
 */
export function computeNotificationIdempotencyKey(params: {
  eventType: string;
  actorId?: string | null | undefined;
  recipientId: string;
  entityId?: string | null | undefined;
  bucketTimestamp: string | number;
}): string {
  const raw = [
    params.eventType,
    params.actorId ?? 'system',
    params.recipientId,
    params.entityId ?? 'global',
    String(params.bucketTimestamp),
  ].join(':');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export { normalizeSocialHandle } from './text.js';
