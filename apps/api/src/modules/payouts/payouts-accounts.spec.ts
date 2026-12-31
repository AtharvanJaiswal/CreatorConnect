import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PayoutsService } from './payouts.service.js';
import { PayoutCryptoService } from './payout-crypto.service.js';
import { PayoutAccountRepository } from './payout-account.repository.js';
import { PayoutAccountValidator } from './payout-account.validator.js';

describe('Payout Accounts Validation, Encryption & Persistence', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const testHexKey = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  let storedRows: any[];
  let cryptoSvc: PayoutCryptoService;
  let payoutsService: PayoutsService;

  beforeEach(() => {
    process.env.PAYOUT_ENCRYPTION_KEY = testHexKey;
    storedRows = [];
    cryptoSvc = new PayoutCryptoService();

    const tx = {
      payoutAccount: {
        updateMany: vi.fn(async ({ where, data }: any) => {
          for (const row of storedRows) {
            if (row.userId === where.userId && row.isActive === where.isActive) {
              Object.assign(row, data);
            }
          }
          return { count: storedRows.length };
        }),
        count: vi.fn(
          async ({ where }: any) =>
            storedRows.filter((r) => r.userId === where.userId && r.isActive === where.isActive)
              .length,
        ),
        create: vi.fn(async ({ data }: any) => {
          const now = new Date('2026-12-31T10:00:00.000Z');
          const row = {
            ...data,
            razorpayContactId: null,
            razorpayFundAccountId: null,
            verifiedAt: null,
            rejectionReason: null,
            createdAt: now,
            updatedAt: now,
          };
          storedRows.push(row);
          return row;
        }),
      },
      auditLog: {
        create: vi.fn(async () => ({})),
      },
    };

    const mockPrisma = {
      $transaction: vi.fn(async (cb: (client: any) => Promise<any>) => cb(tx)),
      payoutAccount: {
        findMany: vi.fn(async ({ where }: any) =>
          storedRows.filter((r) => r.userId === where.userId && r.isActive === where.isActive),
        ),
      },
    } as any;

    const accountRepo = new PayoutAccountRepository(mockPrisma);

    payoutsService = new PayoutsService(
      mockPrisma,
      cryptoSvc,
      {} as any,
      {} as any,
      { recordAudit: vi.fn().mockResolvedValue(undefined) } as any,
      accountRepo,
      new PayoutAccountValidator(),
    );
  });

  it('persists UPI and UPI_VPA alias with blank/omitted PAN and returns masked VPA', async () => {
    const first = await payoutsService.createPayoutAccount(userId, {
      accountType: 'UPI_VPA',
      accountHolderName: 'Atharvan Jaiswal',
      vpa: '  Atharvan.Creator@OKAxis  ',
      panNumber: '',
      setAsPrimary: true,
    });

    expect(first.accountType).toBe('UPI');
    expect(first.accountHolderName).toBe('Atharvan Jaiswal');
    expect(first.maskedVpa).toBe('at***@okaxis');
    expect(first.maskedPanNumber).toBeNull();
    expect(first.verificationStatus).toBe('PENDING');
    expect(first.isPrimary).toBe(true);

    // Ensure plaintext VPA is never stored unencrypted
    expect(storedRows[0]?.encryptedVpa).toBeTruthy();
    expect(storedRows[0]?.encryptedVpa).not.toContain('okaxis');
    expect(cryptoSvc.decrypt(storedRows[0].encryptedVpa)).toBe('atharvan.creator@okaxis');

    // Listing returns the persisted masked account without throwing 500
    const list = await payoutsService.listMyPayoutAccounts(userId);
    expect(list).toHaveLength(1);
    expect(list[0]?.maskedVpa).toBe('at***@okaxis');
  });

  it('persists BANK_ACCOUNT with confirmAccountNumber, uppercase IFSC, bankName, and optional PAN', async () => {
    const created = await payoutsService.createPayoutAccount(userId, {
      accountType: 'BANK_ACCOUNT',
      accountHolderName: 'Atharvan Jaiswal',
      accountNumber: '12345678901234',
      confirmAccountNumber: '12345678901234',
      ifscCode: 'hdfc0001234',
      bankName: 'HDFC Bank',
      panNumber: 'abcde1234f',
      setAsPrimary: true,
    });

    expect(created.accountType).toBe('BANK_ACCOUNT');
    expect(created.maskedAccountNumber).toBe('XXXXXXXXXX1234');
    expect(created.ifscCode).toBe(cryptoSvc.maskIfsc('HDFC0001234'));
    expect(created.ifscCode).not.toBe('HDFC0001234');
    expect(created.bankName).toBe('HDFC Bank');
    expect(created.maskedPanNumber).toBe('XXXXXX234F');
    expect(created.isPrimary).toBe(true);

    expect(cryptoSvc.decrypt(storedRows[0].encryptedAccountNumber)).toBe('12345678901234');
    expect(cryptoSvc.decrypt(storedRows[0].encryptedIfscCode)).toBe('HDFC0001234');
    expect(cryptoSvc.decrypt(storedRows[0].encryptedPanNumber)).toBe('ABCDE1234F');

    const listed = await payoutsService.listMyPayoutAccounts(userId);
    expect(listed[0]?.maskedAccountNumber).toBe('XXXXXXXXXX1234');
    expect(listed[0]?.ifscCode).toBe(cryptoSvc.maskIfsc('HDFC0001234'));
    expect(listed[0]?.bankName).toBe('HDFC Bank');
  });

  it('treats blank optional bankName on BANK_ACCOUNT as null and rejects mismatched confirmAccountNumber or bad IFSC/PAN', async () => {
    const noBankName = await payoutsService.createPayoutAccount(userId, {
      accountType: 'BANK_ACCOUNT',
      accountHolderName: 'Atharvan Jaiswal',
      accountNumber: '9876543210',
      ifscCode: 'SBIN0004321',
      bankName: '   ',
      panNumber: '',
    });
    expect(noBankName.bankName).toBeNull();
    expect(noBankName.maskedPanNumber).toBeNull();

    await expect(
      payoutsService.createPayoutAccount(userId, {
        accountType: 'BANK_ACCOUNT',
        accountHolderName: 'Atharvan Jaiswal',
        accountNumber: '9876543210',
        confirmAccountNumber: '9876543219',
        ifscCode: 'SBIN0004321',
      }),
    ).rejects.toThrow(/must match/i);

    await expect(
      payoutsService.createPayoutAccount(userId, {
        accountType: 'BANK_ACCOUNT',
        accountHolderName: 'Atharvan Jaiswal',
        accountNumber: '9876543210',
        ifscCode: 'INVALID123',
      }),
    ).rejects.toThrow(/IFSC/i);

    await expect(
      payoutsService.createPayoutAccount(userId, {
        accountType: 'UPI',
        accountHolderName: 'Atharvan Jaiswal',
        vpa: 'name@okaxis',
        panNumber: 'BADPAN',
      }),
    ).rejects.toThrow(/PAN/i);
  });
});
