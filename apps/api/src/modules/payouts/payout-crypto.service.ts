import { decryptSecret, encryptSecret, parseEncryptionKey } from '@creatorconnect/utils';

const DEV_TEST_FALLBACK_HEX = '00'.repeat(32);

export class PayoutCryptoService {
  private getKeyMaterial(): string {
    const raw = (process.env.PAYOUT_ENCRYPTION_KEY || '').trim();
    if (!raw || raw.startsWith('<')) {
      const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);
      const isMockNonProd =
        process.env.NODE_ENV !== 'production' &&
        (process.env.PAYMENTS_PROVIDER || '').trim().toLowerCase() === 'mock';
      if (isTest || isMockNonProd) {
        return DEV_TEST_FALLBACK_HEX;
      }
      throw new Error(
        'PAYOUT_ENCRYPTION_KEY must be configured with a 32-byte hex or base64 key for payout encryption.',
      );
    }
    // Validate 32-byte key length upfront using shared parser
    parseEncryptionKey(raw);
    return raw;
  }

  public encrypt(plaintext: string): string {
    return encryptSecret(plaintext, this.getKeyMaterial());
  }

  public decrypt(ciphertext: string): string {
    return decryptSecret(ciphertext, this.getKeyMaterial());
  }

  public maskAccountNumber(accountNumber: string): string {
    const clean = accountNumber.trim();
    if (clean.length <= 4) return 'X'.repeat(clean.length);
    return `${'X'.repeat(clean.length - 4)}${clean.slice(-4)}`;
  }

  public maskIfsc(ifscCode: string): string {
    const clean = ifscCode.trim().toUpperCase();
    if (clean.length < 7) return clean;
    return `${clean.slice(0, 5)}***${clean.slice(-3)}`;
  }

  public maskVpa(vpa: string): string {
    const parts = vpa.trim().split('@');
    const local = parts[0] ?? '';
    const domain = parts[1];
    if (!domain) return '***';
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${domain}`;
  }

  public maskPan(pan: string): string {
    const clean = pan.trim().toUpperCase();
    if (clean.length <= 4) return 'XXXX';
    return `${'X'.repeat(clean.length - 4)}${clean.slice(-4)}`;
  }
}

export const payoutCryptoService = new PayoutCryptoService();
