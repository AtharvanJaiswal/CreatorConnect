import {
  getPrismaClient,
  type PayoutAccount,
  type Prisma,
  type PrismaClient,
} from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import type { PayoutAccountType, PayoutVerificationStatus } from '@creatorconnect/contracts';
import { BadRequestError, ConflictError } from '../../errors/app-error.js';

export type PayoutAccountWithUser = PayoutAccount & {
  user?: { id?: string; email: string; firstName: string | null; lastName: string | null } | null;
};

export interface CreatePayoutAccountPersistenceInput {
  userId: string;
  accountType: PayoutAccountType;
  accountHolderName: string;
  encryptedAccountNumber: string | null;
  maskedAccountNumber: string | null;
  encryptedIfscCode: string | null;
  bankName: string | null;
  encryptedVpa: string | null;
  maskedVpa: string | null;
  encryptedPanNumber: string | null;
  maskedPanNumber: string | null;
  setAsPrimary: boolean;
}

export class PayoutAccountRepository {
  constructor(private readonly prisma: PrismaClient = getPrismaClient()) {}

  private rethrowKnownPrismaError(err: unknown): never {
    const code = (err as any)?.code;
    if (code === 'P2002') {
      throw new ConflictError('A matching payout account already exists for this profile.');
    }
    if (code === 'P2003') {
      throw new BadRequestError('Referenced user account does not exist for payout registration.');
    }
    throw err;
  }

  public async createAccount(
    data: CreatePayoutAccountPersistenceInput,
    onCreatedInTx?: (account: PayoutAccount, tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<PayoutAccount> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (data.setAsPrimary) {
          await tx.payoutAccount.updateMany({
            where: { userId: data.userId, isActive: true },
            data: { isPrimary: false },
          });
        }

        const existingCount = await tx.payoutAccount.count({
          where: { userId: data.userId, isActive: true },
        });

        const created = await tx.payoutAccount.create({
          data: {
            id: generateUuidV7(),
            userId: data.userId,
            accountType: data.accountType,
            accountHolderName: data.accountHolderName,
            encryptedAccountNumber: data.encryptedAccountNumber,
            maskedAccountNumber: data.maskedAccountNumber,
            encryptedIfscCode: data.encryptedIfscCode,
            bankName: data.bankName,
            encryptedVpa: data.encryptedVpa,
            maskedVpa: data.maskedVpa,
            encryptedPanNumber: data.encryptedPanNumber,
            maskedPanNumber: data.maskedPanNumber,
            verificationStatus: 'PENDING',
            isPrimary: data.setAsPrimary || existingCount === 0,
            isActive: true,
          },
        });

        if (onCreatedInTx) {
          await onCreatedInTx(created, tx);
        }

        return created;
      });
    } catch (err) {
      this.rethrowKnownPrismaError(err);
    }
  }

  public async listActiveByUserId(userId: string): Promise<PayoutAccount[]> {
    return this.prisma.payoutAccount.findMany({
      where: { userId, isActive: true },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
    });
  }

  public async findById(accountId: string): Promise<PayoutAccount | null> {
    return this.prisma.payoutAccount.findUnique({ where: { id: accountId } });
  }

  public async findByIdWithUser(accountId: string): Promise<PayoutAccountWithUser | null> {
    return this.prisma.payoutAccount.findUnique({
      where: { id: accountId },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
    });
  }

  public async countActiveInFlightPayouts(accountId: string): Promise<number> {
    return this.prisma.payoutRequest.count({
      where: {
        payoutAccountId: accountId,
        status: {
          in: ['PENDING_REVIEW', 'APPROVED_STAGE_1', 'APPROVED_STAGE_2', 'QUEUED', 'PROCESSING'],
        },
      },
    });
  }

  public async deactivate(accountId: string): Promise<void> {
    await this.prisma.payoutAccount.update({
      where: { id: accountId },
      data: { isActive: false, isPrimary: false },
    });
  }

  public async adminList(status?: string): Promise<PayoutAccountWithUser[]> {
    return this.prisma.payoutAccount.findMany({
      where: status
        ? { verificationStatus: status as PayoutVerificationStatus, isActive: true }
        : { isActive: true },
      include: {
        user: { select: { email: true, firstName: true, lastName: true } },
      },
      orderBy: [{ createdAt: 'asc' }],
      take: 100,
    });
  }
}

export const payoutAccountRepository = new PayoutAccountRepository();
