import {
  getPrismaClient,
  type PayoutAccount,
  type PayoutRequest,
  type Prisma,
  type PrismaClient,
} from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import type {
  AdminPayoutSummaryResponse,
  AdminRejectPayoutInput,
  AdminVerifyPayoutAccountInput,
  CreatePayoutAccountInput,
  CreatePayoutRequestInput,
  PayoutAccountResponse,
  PayoutRequestResponse,
  PayoutWalletSummaryResponse,
} from '@creatorconnect/contracts';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  PayoutDualApprovalConflictError,
  PayoutInsufficientBalanceError,
  PayoutModeLimitExceededError,
} from '../../errors/app-error.js';
import {
  monetizationSettingsService,
  type MonetizationSettingsService,
} from '../monetization/monetization-settings.service.js';
import { ledgerService, type LedgerService } from '../payments/ledger/ledger.service.js';
import {
  razorpayGatewayService,
  type RazorpayGatewayService,
} from '../subscriptions/razorpay-gateway.service.js';
import { payoutCryptoService, type PayoutCryptoService } from './payout-crypto.service.js';
import { payoutAccountValidator, type PayoutAccountValidator } from './payout-account.validator.js';
import { PayoutAccountRepository } from './payout-account.repository.js';
import { notificationsService } from '../notifications/notifications.service.js';

export class PayoutsService {
  private readonly validator: PayoutAccountValidator;
  private readonly accountRepo: PayoutAccountRepository;

  constructor(
    private readonly prisma: PrismaClient = getPrismaClient(),
    private readonly cryptoSvc: PayoutCryptoService = payoutCryptoService,
    private readonly ledger: LedgerService = ledgerService,
    private readonly gateway: RazorpayGatewayService = razorpayGatewayService,
    private readonly settingsSvc: MonetizationSettingsService = monetizationSettingsService,
    accountRepo?: PayoutAccountRepository,
    validator?: PayoutAccountValidator,
  ) {
    this.accountRepo = accountRepo || new PayoutAccountRepository(this.prisma);
    this.validator = validator || payoutAccountValidator;
  }

  // ============================================================================
  // Creator Payout Accounts (AES-256-GCM Encrypted + Masked)
  // ============================================================================

  public async createPayoutAccount(
    userId: string,
    input: CreatePayoutAccountInput,
  ): Promise<PayoutAccountResponse> {
    const normalized = this.validator.validateAndNormalize(input);

    const encryptedAccountNumber = normalized.accountNumber
      ? this.cryptoSvc.encrypt(normalized.accountNumber)
      : null;
    const maskedAccountNumber = normalized.accountNumber
      ? this.cryptoSvc.maskAccountNumber(normalized.accountNumber)
      : null;
    const encryptedIfscCode = normalized.ifscCode
      ? this.cryptoSvc.encrypt(normalized.ifscCode)
      : null;
    const encryptedVpa = normalized.vpa ? this.cryptoSvc.encrypt(normalized.vpa) : null;
    const maskedVpa = normalized.vpa ? this.cryptoSvc.maskVpa(normalized.vpa) : null;
    const encryptedPanNumber = normalized.panNumber
      ? this.cryptoSvc.encrypt(normalized.panNumber)
      : null;
    const maskedPanNumber = normalized.panNumber
      ? this.cryptoSvc.maskPan(normalized.panNumber)
      : null;

    const created = await this.accountRepo.createAccount(
      {
        userId,
        accountType: normalized.accountType,
        accountHolderName: normalized.accountHolderName,
        encryptedAccountNumber,
        maskedAccountNumber,
        encryptedIfscCode,
        bankName: normalized.bankName,
        encryptedVpa,
        maskedVpa,
        encryptedPanNumber,
        maskedPanNumber,
        setAsPrimary: normalized.setAsPrimary,
      },
      async (account, tx) => {
        await this.settingsSvc.recordAudit(
          {
            actorUserId: userId,
            actorRole: 'USER',
            action: 'PAYOUT_ACCOUNT_CREATED',
            entityType: 'PayoutAccount',
            entityId: account.id,
            afterJson: this.mapPayoutAccount(account),
          },
          tx,
        );
      },
    );

    return this.mapPayoutAccount(created);
  }

  public async listMyPayoutAccounts(userId: string): Promise<PayoutAccountResponse[]> {
    const accounts = await this.accountRepo.listActiveByUserId(userId);
    return accounts.map((a) => this.mapPayoutAccount(a));
  }

  public async deletePayoutAccount(userId: string, accountId: string): Promise<void> {
    const account = await this.accountRepo.findById(accountId);
    if (!account || account.userId !== userId || !account.isActive) {
      throw new NotFoundError('Payout account not found.');
    }

    const activePayouts = await this.accountRepo.countActiveInFlightPayouts(accountId);
    if (activePayouts > 0) {
      throw new ConflictError('Cannot delete payout account with active in-flight payouts.');
    }

    await this.accountRepo.deactivate(accountId);
  }

  // ============================================================================
  // Admin KYC Verification & RazorpayX Fund Account Linking
  // ============================================================================

  public async adminListPayoutAccounts(status?: string): Promise<PayoutAccountResponse[]> {
    const rows = await this.accountRepo.adminList(status);
    return rows.map((r) => this.mapPayoutAccount(r));
  }

  public async adminGetPayoutAccountDetails(
    adminUserId: string,
    accountId: string,
  ): Promise<
    PayoutAccountResponse & {
      accountNumber: string | null;
      ifscCode: string | null;
      vpa: string | null;
      panNumber: string | null;
      verifiedByAdminId: string | null;
      verifiedAt: string | null;
      creatorUserId: string;
    }
  > {
    const account = await this.accountRepo.findByIdWithUser(accountId);
    if (!account || !account.isActive) {
      throw new NotFoundError('Payout account not found.');
    }

    const accountNumber = account.encryptedAccountNumber
      ? this.cryptoSvc.decrypt(account.encryptedAccountNumber)
      : null;
    const ifscCode = account.encryptedIfscCode
      ? this.cryptoSvc.decrypt(account.encryptedIfscCode)
      : null;
    const vpa = account.encryptedVpa ? this.cryptoSvc.decrypt(account.encryptedVpa) : null;
    const panNumber = account.encryptedPanNumber
      ? this.cryptoSvc.decrypt(account.encryptedPanNumber)
      : null;

    await this.settingsSvc.recordAudit({
      actorUserId: adminUserId,
      actorRole: 'ADMIN',
      action: 'PAYOUT_ACCOUNT_DETAILS_VIEWED',
      entityType: 'PayoutAccount',
      entityId: account.id,
      afterJson: { creatorUserId: account.userId, accountType: account.accountType },
    });

    return {
      ...this.mapPayoutAccount(account),
      accountNumber,
      ifscCode,
      vpa,
      panNumber,
      verifiedByAdminId: account.verifiedByAdminId ?? null,
      verifiedAt: account.verifiedAt ? account.verifiedAt.toISOString() : null,
      creatorUserId: account.userId,
    };
  }

  public async adminVerifyPayoutAccount(
    adminUserId: string,
    accountId: string,
    input: AdminVerifyPayoutAccountInput,
  ): Promise<PayoutAccountResponse> {
    const account = await this.accountRepo.findByIdWithUser(accountId);
    if (!account || !account.isActive) {
      throw new NotFoundError('Payout account not found.');
    }

    if (input.decision === 'REJECTED') {
      if (!input.rejectionReason) {
        throw new BadRequestError('rejectionReason is required when rejecting KYC verification.');
      }
      const rejected = await this.prisma.$transaction(async (tx) => {
        const next = await tx.payoutAccount.update({
          where: { id: accountId },
          data: {
            verificationStatus: 'REJECTED',
            verifiedByAdminId: adminUserId,
            verifiedAt: new Date(),
            rejectionReason: input.rejectionReason!,
          },
        });
        await this.settingsSvc.recordAudit(
          {
            actorUserId: adminUserId,
            actorRole: 'ADMIN',
            action: 'PAYOUT_ACCOUNT_KYC_REJECTED',
            entityType: 'PayoutAccount',
            entityId: accountId,
            afterJson: this.mapPayoutAccount(next),
            reason: input.rejectionReason!,
          },
          tx,
        );
        return next;
      });
      void notificationsService.enqueueSafe({
        recipientId: rejected.userId,
        actorId: adminUserId,
        type: 'KYC_REJECTED',
        title: 'KYC Verification Action Needed',
        body: 'Action needed: KYC verification could not be approved',
        entityType: 'PayoutAccount',
        entityId: rejected.id,
        deepLink: '/membership',
        bucketTimestamp: `${rejected.id}:REJECTED`,
        data: { payoutAccountId: rejected.id, reason: input.rejectionReason },
      });
      return this.mapPayoutAccount(rejected);
    }

    // Create RazorpayX Contact & Fund Account outside DB tx using decrypted details in memory only
    let contactId = account.razorpayContactId;
    if (!contactId) {
      const fullName =
        [account.user?.firstName, account.user?.lastName].filter(Boolean).join(' ') ||
        account.accountHolderName;
      const contactRes = await this.gateway.createContact({
        userId: account.userId,
        name: fullName,
        email: account.user?.email || '',
      });
      contactId = contactRes.razorpayContactId;
    }

    let fundAccountId = account.razorpayFundAccountId;
    if (!fundAccountId) {
      const faRes = await this.gateway.createFundAccount({
        contactId,
        accountType: account.accountType,
        accountHolderName: account.accountHolderName,
        ...(account.accountType === 'BANK_ACCOUNT'
          ? {
              accountNumber: this.cryptoSvc.decrypt(account.encryptedAccountNumber!),
              ifscCode: this.cryptoSvc.decrypt(account.encryptedIfscCode!),
            }
          : {
              vpa: this.cryptoSvc.decrypt(account.encryptedVpa!),
            }),
      });
      fundAccountId = faRes.razorpayFundAccountId;
    }

    const verified = await this.prisma.$transaction(async (tx) => {
      const next = await tx.payoutAccount.update({
        where: { id: accountId },
        data: {
          verificationStatus: 'VERIFIED',
          verifiedByAdminId: adminUserId,
          verifiedAt: new Date(),
          rejectionReason: null,
          razorpayContactId: contactId,
          razorpayFundAccountId: fundAccountId,
        },
      });
      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'PAYOUT_ACCOUNT_KYC_VERIFIED',
          entityType: 'PayoutAccount',
          entityId: accountId,
          afterJson: this.mapPayoutAccount(next),
        },
        tx,
      );
      return next;
    });

    void notificationsService.enqueueSafe({
      recipientId: verified.userId,
      actorId: adminUserId,
      type: 'KYC_VERIFIED',
      title: 'KYC Verified',
      body: 'Your KYC verification is approved — withdrawals unlocked',
      entityType: 'PayoutAccount',
      entityId: verified.id,
      deepLink: '/membership',
      bucketTimestamp: `${verified.id}:VERIFIED`,
      data: { payoutAccountId: verified.id },
    });

    return this.mapPayoutAccount(verified);
  }

  // ============================================================================
  // Authoritative Wallet Balance & Creator Payout Requests
  // ============================================================================

  public async getWalletSummary(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PayoutWalletSummaryResponse> {
    const db = tx || this.prisma;
    const now = new Date();

    const settingsMap = await this.settingsSvc.getMany(
      [
        'platform.payout.min_amount_paise',
        'platform.payout.max_single_paise',
        'platform.payout.escrow_hold_days',
      ],
      tx,
    );
    const minPayoutPaise = this.toInt(settingsMap.get('platform.payout.min_amount_paise'), 10000);
    const maxSinglePayoutPaise = this.toInt(
      settingsMap.get('platform.payout.max_single_paise'),
      20000000,
    );
    const escrowHoldDays = Math.max(
      0,
      this.toInt(settingsMap.get('platform.payout.escrow_hold_days'), 0),
    );

    const ledgerBalance = await this.ledger.getCreatorPayableBalance(userId, tx);

    const [coolingIntents, inFlightAgg, settledAgg] = await Promise.all([
      db.paymentIntent.findMany({
        where: {
          project: { talentId: userId },
          status: 'SUCCEEDED',
          escrowReleasedAt: { not: null },
          withdrawableAfter: { gt: now },
        },
        select: {
          amount: true,
          platformFee: true,
          creatorNetReceivablePaise: true,
        },
      }),
      db.payoutRequest.aggregate({
        where: {
          userId,
          status: {
            in: ['PENDING_REVIEW', 'APPROVED_STAGE_1', 'APPROVED_STAGE_2', 'QUEUED', 'PROCESSING'],
          },
        },
        _sum: { grossAmountPaise: true },
      }),
      db.payoutRequest.aggregate({
        where: { userId, status: 'PROCESSED' },
        _sum: { grossAmountPaise: true },
      }),
    ]);

    const inCoolingPeriodPaise = coolingIntents.reduce(
      (sum, row) =>
        sum + (row.creatorNetReceivablePaise ?? Math.max(0, row.amount - row.platformFee)),
      0,
    );
    const pendingOrProcessingPayoutsPaise = inFlightAgg._sum.grossAmountPaise ?? 0;
    const settledPayoutsPaise = settledAgg._sum.grossAmountPaise ?? 0;

    // Pending/processing payouts reserve funds from ledgerBalance until Stage 2 debits ledger;
    // Once Stage 2 debits ledger and transitions to PROCESSING, exclude 'QUEUED'/'PROCESSING' already debited?
    // Let's keep it exact: Stage 1 (`PENDING_REVIEW`, `APPROVED_STAGE_1`) is pre-debit reserve;
    // Stage 2 (`APPROVED_STAGE_2`, `QUEUED`, `PROCESSING`) has ALREADY debited `LIABILITIES:CREATOR_PAYABLE:{userId}`!
    const preDebitReservedAgg = await db.payoutRequest.aggregate({
      where: {
        userId,
        status: { in: ['PENDING_REVIEW', 'APPROVED_STAGE_1'] },
      },
      _sum: { grossAmountPaise: true },
    });
    const preDebitReservedPaise = preDebitReservedAgg._sum.grossAmountPaise ?? 0;

    const withdrawablePaise = Math.max(
      0,
      ledgerBalance - inCoolingPeriodPaise - preDebitReservedPaise,
    );

    return {
      userId,
      currency: 'INR',
      totalReleasedEarnedPaise: ledgerBalance + settledPayoutsPaise,
      inCoolingPeriodPaise,
      pendingOrProcessingPayoutsPaise,
      settledPayoutsPaise,
      withdrawablePaise,
      minPayoutPaise,
      maxSinglePayoutPaise,
      escrowHoldDays,
    };
  }

  public async requestPayout(
    userId: string,
    input: CreatePayoutRequestInput,
  ): Promise<PayoutRequestResponse> {
    const idempotencyKey =
      input.idempotencyKey?.trim() || `pout_idem_${generateUuidV7().replace(/-/g, '')}`;

    const existingIdem = await this.prisma.payoutRequest.findUnique({
      where: { idempotencyKey },
    });
    if (existingIdem) {
      if (existingIdem.userId !== userId) {
        throw new ConflictError('Idempotency key belongs to another user.');
      }
      return this.mapPayoutRequest(existingIdem);
    }

    const request = await this.prisma.$transaction(async (tx) => {
      // Lock creator's ledger account row for serializable concurrency protection
      const payableCode = `LIABILITIES:CREATOR_PAYABLE:${userId}`;
      const lockedAccounts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM ledger_accounts WHERE code = ${payableCode} FOR UPDATE
      `;
      if (lockedAccounts.length === 0) {
        throw new PayoutInsufficientBalanceError(
          'Creator payable ledger account has zero balance.',
        );
      }

      const account = await tx.payoutAccount.findUnique({
        where: { id: input.payoutAccountId },
      });
      if (!account || account.userId !== userId || !account.isActive) {
        throw new NotFoundError('Payout account not found.');
      }
      if (account.verificationStatus !== 'VERIFIED') {
        throw new BadRequestError(
          'Payout account must be KYC VERIFIED before requesting a withdrawal.',
        );
      }

      // Validate mode vs account type and dynamic PlatformSetting thresholds
      const settingsMap = await this.settingsSvc.getMany(
        [
          'platform.payout.min_amount_paise',
          'platform.payout.max_single_paise',
          'platform.payout.upi_max_paise',
          'platform.payout.imps_max_paise',
          'platform.payout.rtgs_min_paise',
          'platform.payout.fee_upi_paise',
          'platform.payout.fee_imps_paise',
          'platform.payout.fee_neft_paise',
          'platform.payout.fee_rtgs_paise',
          'platform.tax.tds_on_payout_bps',
          'payments.tds_rate_bps',
        ],
        tx,
      );

      const minAmount = this.toInt(settingsMap.get('platform.payout.min_amount_paise'), 10000);
      const maxSingle = this.toInt(settingsMap.get('platform.payout.max_single_paise'), 20000000);
      const upiMax = this.toInt(settingsMap.get('platform.payout.upi_max_paise'), 10000000);
      const impsMax = this.toInt(settingsMap.get('platform.payout.imps_max_paise'), 50000000);
      const rtgsMin = this.toInt(settingsMap.get('platform.payout.rtgs_min_paise'), 20000000);
      const primaryTdsBps = this.toInt(settingsMap.get('platform.tax.tds_on_payout_bps'), 0);
      const aliasTdsBps = this.toInt(settingsMap.get('payments.tds_rate_bps'), 0);
      const tdsBps = Math.max(0, primaryTdsBps > 0 ? primaryTdsBps : aliasTdsBps);

      const grossAmountPaise = Math.floor(input.amountPaise);
      if (grossAmountPaise < minAmount) {
        throw new PayoutModeLimitExceededError(`Minimum withdrawal amount is ${minAmount} paise.`);
      }
      if (grossAmountPaise > maxSingle) {
        throw new PayoutModeLimitExceededError(
          `Single withdrawal cannot exceed ${maxSingle} paise.`,
        );
      }

      if (input.mode === 'UPI') {
        if (account.accountType !== 'UPI') {
          throw new BadRequestError('UPI payout mode requires a verified UPI VPA account.');
        }
        if (grossAmountPaise > upiMax) {
          throw new PayoutModeLimitExceededError(`UPI payouts cannot exceed ${upiMax} paise.`);
        }
      } else {
        if (account.accountType !== 'BANK_ACCOUNT') {
          throw new BadRequestError(`${input.mode} payout mode requires a verified BANK_ACCOUNT.`);
        }
        if (input.mode === 'IMPS' && grossAmountPaise > impsMax) {
          throw new PayoutModeLimitExceededError(`IMPS payouts cannot exceed ${impsMax} paise.`);
        }
        if (input.mode === 'RTGS' && grossAmountPaise < rtgsMin) {
          throw new PayoutModeLimitExceededError(
            `RTGS payouts require a minimum of ${rtgsMin} paise.`,
          );
        }
      }

      const summary = await this.getWalletSummary(userId, tx);
      if (grossAmountPaise > summary.withdrawablePaise) {
        throw new PayoutInsufficientBalanceError(
          `Requested amount (${grossAmountPaise} paise) exceeds withdrawable balance (${summary.withdrawablePaise} paise).`,
        );
      }

      const feeKey = `platform.payout.fee_${input.mode.toLowerCase()}_paise`;
      const payoutFeePaise = Math.max(0, this.toInt(settingsMap.get(feeKey), 0));
      const tdsPaise = Math.floor((grossAmountPaise * tdsBps) / 10000);
      const netAmountPaise = grossAmountPaise - payoutFeePaise - tdsPaise;
      if (netAmountPaise <= 0) {
        throw new BadRequestError('Net payout after fees and TDS must be greater than zero.');
      }

      const created = await tx.payoutRequest.create({
        data: {
          id: generateUuidV7(),
          userId,
          payoutAccountId: account.id,
          mode: input.mode,
          grossAmountPaise,
          payoutFeePaise,
          tdsPaise,
          netAmountPaise,
          currency: 'INR',
          status: 'PENDING_REVIEW',
          idempotencyKey,
        },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: userId,
          actorRole: 'USER',
          action: 'PAYOUT_REQUEST_CREATED',
          entityType: 'PayoutRequest',
          entityId: created.id,
          afterJson: created,
        },
        tx,
      );

      return created;
    });

    return this.mapPayoutRequest(request);
  }

  public async listMyPayoutRequests(userId: string): Promise<PayoutRequestResponse[]> {
    const rows = await this.prisma.payoutRequest.findMany({
      where: { userId },
      orderBy: [{ requestedAt: 'desc' }],
      take: 100,
    });
    return rows.map((r) => this.mapPayoutRequest(r));
  }

  // ============================================================================
  // Admin Dual-Approval Payout Queue & Dispatch
  // ============================================================================

  public async adminListPayoutRequests(status?: string): Promise<PayoutRequestResponse[]> {
    const rows = await this.prisma.payoutRequest.findMany({
      where: status ? { status: status as any } : {},
      include: {
        user: { select: { email: true, firstName: true, lastName: true } },
      },
      orderBy: [{ requestedAt: 'asc' }],
      take: 100,
    });
    return rows.map((r) => this.mapPayoutRequest(r));
  }

  public async adminGetPayoutSummary(): Promise<AdminPayoutSummaryResponse> {
    const grouped = await this.prisma.payoutRequest.groupBy({
      by: ['status'],
      _count: { _all: true },
      _sum: { grossAmountPaise: true, netAmountPaise: true },
    });

    const stats = new Map(
      grouped.map((g) => [
        g.status,
        {
          count: g._count._all,
          gross: g._sum.grossAmountPaise ?? 0,
          net: g._sum.netAmountPaise ?? 0,
        },
      ]),
    );

    const pendingReview = stats.get('PENDING_REVIEW') ?? { count: 0, gross: 0, net: 0 };
    const stage1 = stats.get('APPROVED_STAGE_1') ?? { count: 0, gross: 0, net: 0 };
    const stage2 = stats.get('APPROVED_STAGE_2') ?? { count: 0, gross: 0, net: 0 };
    const queued = stats.get('QUEUED') ?? { count: 0, gross: 0, net: 0 };
    const processing = stats.get('PROCESSING') ?? { count: 0, gross: 0, net: 0 };
    const processed = stats.get('PROCESSED') ?? { count: 0, gross: 0, net: 0 };
    const failed = stats.get('FAILED') ?? { count: 0, gross: 0, net: 0 };
    const reversed = stats.get('REVERSED') ?? { count: 0, gross: 0, net: 0 };

    const pendingApprovedTotalPaise = stage1.net + stage2.net + queued.net;

    let balanceInfo: {
      balancePaise: number | null;
      currency: string;
      isMock: boolean;
      accountNumberMasked: string | null;
    } = {
      balancePaise: null,
      currency: 'INR',
      isMock: this.gateway.isMockMode(),
      accountNumberMasked: this.gateway.maskAccountNumber(this.gateway.getAccountNumber()),
    };

    try {
      balanceInfo = await this.gateway.fetchBusinessBalance();
    } catch {
      // Non-fatal: still return operational queue summary even if RazorpayX balance API fails
    }

    const lowBalanceWarning =
      balanceInfo.balancePaise !== null && balanceInfo.balancePaise < pendingApprovedTotalPaise;

    return {
      pendingReviewCount: pendingReview.count,
      pendingReviewPaise: pendingReview.gross,
      awaitingStage2Count: stage1.count,
      awaitingStage2Paise: stage1.gross,
      inFlightCount: stage2.count + queued.count + processing.count,
      inFlightPaise: stage2.net + queued.net + processing.net,
      processedCount: processed.count,
      processedPaise: processed.net,
      failedOrReversedCount: failed.count + reversed.count,
      pendingApprovedTotalPaise,
      razorpayBalancePaise: balanceInfo.balancePaise,
      lowBalanceWarning,
      isMockGateway: balanceInfo.isMock,
      accountNumberMasked: balanceInfo.accountNumberMasked,
    };
  }

  public async approveStage1(
    adminUserId: string,
    payoutRequestId: string,
  ): Promise<PayoutRequestResponse> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; status: string }>>`
        SELECT id, status FROM payout_requests WHERE id = ${payoutRequestId}::uuid FOR UPDATE
      `;
      if (locked.length === 0) throw new NotFoundError('Payout request not found.');

      const existing = await tx.payoutRequest.findUniqueOrThrow({ where: { id: payoutRequestId } });
      if (existing.status !== 'PENDING_REVIEW') {
        throw new ConflictError(`Cannot Stage 1 approve payout in '${existing.status}' status.`);
      }

      const next = await tx.payoutRequest.update({
        where: { id: payoutRequestId },
        data: {
          status: 'APPROVED_STAGE_1',
          approver1AdminId: adminUserId,
          approved1At: new Date(),
        },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'PAYOUT_APPROVED_STAGE_1',
          entityType: 'PayoutRequest',
          entityId: payoutRequestId,
          beforeJson: existing,
          afterJson: next,
        },
        tx,
      );

      return next;
    });

    return this.mapPayoutRequest(updated);
  }

  public async approveStage2AndDispatch(
    adminUserId: string,
    payoutRequestId: string,
  ): Promise<PayoutRequestResponse> {
    const prepared = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM payout_requests WHERE id = ${payoutRequestId}::uuid FOR UPDATE
      `;
      if (locked.length === 0) throw new NotFoundError('Payout request not found.');

      const existing = await tx.payoutRequest.findUniqueOrThrow({
        where: { id: payoutRequestId },
        include: { payoutAccount: true },
      });

      const settings = await this.settingsSvc.getMany(
        ['platform.payout.dual_approval_threshold_paise', 'payments.auto_approve_max_paise'],
        tx,
      );
      const dualThreshold = Math.max(
        0,
        this.toInt(settings.get('platform.payout.dual_approval_threshold_paise'), 0),
        this.toInt(settings.get('payments.auto_approve_max_paise'), 0),
      );
      const requiresDualApproval = existing.grossAmountPaise >= dualThreshold;

      if (requiresDualApproval && existing.status !== 'APPROVED_STAGE_1') {
        throw new ConflictError(
          `Payout must be in 'APPROVED_STAGE_1' status before Stage 2 approval (current: '${existing.status}').`,
        );
      }

      if (
        !requiresDualApproval &&
        !['PENDING_REVIEW', 'APPROVED_STAGE_1'].includes(existing.status)
      ) {
        throw new ConflictError(`Cannot approve payout in '${existing.status}' status.`);
      }

      // Enforce strict separation of duties: Stage 2 admin MUST differ from Stage 1 admin
      if (existing.approver1AdminId && existing.approver1AdminId === adminUserId) {
        throw new PayoutDualApprovalConflictError();
      }

      if (!this.gateway.isMockMode() && !this.gateway.getAccountNumber()) {
        throw new BadRequestError(
          'RAZORPAYX_ACCOUNT_NUMBER must be configured when PAYMENTS_PROVIDER=razorpay.',
        );
      }
      if (!this.gateway.isMockMode() && !existing.payoutAccount.razorpayFundAccountId) {
        throw new BadRequestError('Payout account is not linked with a RazorpayX fund account.');
      }

      const payableCode = `LIABILITIES:CREATOR_PAYABLE:${existing.userId}`;
      const ledgerAcc = await tx.$queryRaw<Array<{ id: string; balance: bigint }>>`
        SELECT id, balance FROM ledger_accounts WHERE code = ${payableCode} FOR UPDATE
      `;
      const currentLedgerBalance = Number(ledgerAcc[0]?.balance ?? 0);
      if (currentLedgerBalance < existing.grossAmountPaise) {
        throw new PayoutInsufficientBalanceError();
      }

      const entries: any[] = [
        {
          accountCode: payableCode,
          accountType: 'LIABILITY',
          direction: 'DEBIT',
          amount: existing.grossAmountPaise,
          currency: existing.currency,
          userId: existing.userId,
        },
        {
          accountCode: 'ASSETS:BANK_PAYOUT_CLEARING',
          accountName: 'RazorpayX Nodal Payout Clearing',
          accountType: 'ASSET',
          direction: 'CREDIT',
          amount: existing.netAmountPaise,
          currency: existing.currency,
        },
      ];

      if (existing.payoutFeePaise > 0) {
        entries.push({
          accountCode: 'REVENUE:PAYOUT_FEES',
          accountName: 'Creator Payout Processing Fees',
          accountType: 'REVENUE',
          direction: 'CREDIT',
          amount: existing.payoutFeePaise,
          currency: existing.currency,
        });
      }

      if (existing.tdsPaise > 0) {
        entries.push({
          accountCode: 'LIABILITIES:TDS_PAYABLE',
          accountName: 'Withholding TDS Payable',
          accountType: 'LIABILITY',
          direction: 'CREDIT',
          amount: existing.tdsPaise,
          currency: existing.currency,
        });
      }

      await this.ledger.postTransaction(
        {
          type: 'PAYOUT_DISPATCHED',
          description: `Dispatched payout ${existing.id} via ${existing.mode}`,
          entries,
        },
        tx,
      );

      const staged = await tx.payoutRequest.update({
        where: { id: payoutRequestId },
        data: {
          status: 'APPROVED_STAGE_2',
          approver2AdminId: adminUserId,
          approved2At: new Date(),
        },
      });

      return { staged, payoutAccount: existing.payoutAccount };
    });

    // External RazorpayX call OUTSIDE transaction
    try {
      const configuredAccount = this.gateway.getAccountNumber();
      if (!this.gateway.isMockMode() && !configuredAccount) {
        throw new BadRequestError(
          'RAZORPAYX_ACCOUNT_NUMBER must be configured when PAYMENTS_PROVIDER=razorpay.',
        );
      }
      const accountNumber = configuredAccount || '2323230000000001';
      let fundAccountId = prepared.payoutAccount.razorpayFundAccountId;
      if (!fundAccountId) {
        if (!this.gateway.isMockMode()) {
          throw new BadRequestError('Payout account is not linked with a RazorpayX fund account.');
        }
        fundAccountId = `fa_mock_${prepared.payoutAccount.id.slice(0, 8)}`;
      }

      const rzp = await this.gateway.createPayout({
        accountNumber,
        fundAccountId,
        amountPaise: prepared.staged.netAmountPaise,
        currency: prepared.staged.currency,
        mode: prepared.staged.mode,
        idempotencyKey: prepared.staged.idempotencyKey,
        referenceId: prepared.staged.id,
        narration: 'CreatorPeep Payout',
      });

      const finalStatus =
        rzp.status === 'processed'
          ? 'PROCESSED'
          : rzp.status === 'queued'
            ? 'QUEUED'
            : 'PROCESSING';

      const dispatched = await this.prisma.$transaction(async (tx) => {
        const next = await tx.payoutRequest.update({
          where: { id: payoutRequestId },
          data: {
            status: finalStatus,
            razorpayPayoutId: rzp.razorpayPayoutId,
            ...(rzp.utr ? { utr: rzp.utr } : {}),
            ...(finalStatus === 'PROCESSED' ? { processedAt: new Date() } : {}),
          },
        });
        await this.settingsSvc.recordAudit(
          {
            actorUserId: adminUserId,
            actorRole: 'ADMIN',
            action: 'PAYOUT_DISPATCHED_STAGE_2',
            entityType: 'PayoutRequest',
            entityId: payoutRequestId,
            beforeJson: prepared.staged,
            afterJson: next,
          },
          tx,
        );
        return next;
      });

      void notificationsService.enqueueSafe({
        recipientId: dispatched.userId,
        type: finalStatus === 'PROCESSED' ? 'PAYOUT_COMPLETED' : 'PAYOUT_UPDATED',
        title:
          finalStatus === 'PROCESSED'
            ? 'Payout Completed'
            : `Payout ${finalStatus === 'QUEUED' ? 'Queued' : 'Processing'}`,
        body:
          finalStatus === 'PROCESSED'
            ? 'Your creator payout has been processed to your verified account.'
            : `Your payout request is now ${finalStatus.toLowerCase()}.`,
        entityType: 'PayoutRequest',
        entityId: dispatched.id,
        deepLink: '/membership',
        bucketTimestamp: `${dispatched.id}:${finalStatus}`,
        data: { payoutRequestId: dispatched.id, status: finalStatus },
      });

      return this.mapPayoutRequest(dispatched);
    } catch (err: any) {
      const msg = String(err?.message || '');
      const statusMatch = /RazorpayX payout dispatch failed \((\d{3})\)/.exec(msg);
      const httpStatus = statusMatch ? Number(statusMatch[1]) : null;
      const isDefinitiveClientRejection =
        httpStatus !== null && httpStatus >= 400 && httpStatus < 500 && httpStatus !== 429;

      if (isDefinitiveClientRejection) {
        // Definitive 4xx rejection -> RazorpayX did not accept payout; safely reverse ledger & mark FAILED
        const failed = await this.prisma.$transaction(async (tx) => {
          await this.reversePayoutLedger(
            tx,
            prepared.staged,
            `Definitive gateway rejection (${httpStatus}): ${msg}`,
          );
          const next = await tx.payoutRequest.update({
            where: { id: payoutRequestId },
            data: {
              status: 'FAILED',
              failureReason: msg || 'RazorpayX rejected payout request',
            },
          });
          await this.settingsSvc.recordAudit(
            {
              actorUserId: adminUserId,
              actorRole: 'ADMIN',
              action: 'PAYOUT_DISPATCH_REJECTED_4XX',
              entityType: 'PayoutRequest',
              entityId: payoutRequestId,
              afterJson: { status: 'FAILED', httpStatus },
              reason: msg,
            },
            tx,
          );
          return next;
        });
        void notificationsService.enqueueSafe({
          recipientId: failed.userId,
          type: 'PAYOUT_FAILED',
          title: 'Payout Failed',
          body: `Action needed: your payout request failed (${msg || 'gateway error'}). Balance has been restored.`,
          entityType: 'PayoutRequest',
          entityId: failed.id,
          deepLink: '/membership',
          bucketTimestamp: `${failed.id}:FAILED`,
          data: { payoutRequestId: failed.id, status: 'FAILED', reason: msg },
        });
        return this.mapPayoutRequest(failed);
      }

      // Ambiguous timeout / network error / 5xx / 429 -> DO NOT reverse ledger or mark FAILED!
      // Keep status PROCESSING so PayoutReconciliationWorker or webhook confirms actual RazorpayX state.
      const pending = await this.prisma.$transaction(async (tx) => {
        const next = await tx.payoutRequest.update({
          where: { id: payoutRequestId },
          data: {
            status: 'PROCESSING',
            failureReason: `Ambiguous gateway response (${msg || 'timeout/network error'}) — awaiting RazorpayX reconciliation.`,
          },
        });
        await this.settingsSvc.recordAudit(
          {
            actorUserId: adminUserId,
            actorRole: 'ADMIN',
            action: 'PAYOUT_DISPATCH_AMBIGUOUS_PENDING_RECONCILIATION',
            entityType: 'PayoutRequest',
            entityId: payoutRequestId,
            afterJson: { status: 'PROCESSING' },
            reason: msg || 'Ambiguous network timeout',
          },
          tx,
        );
        return next;
      });
      return this.mapPayoutRequest(pending);
    }
  }

  public async adminRejectPayout(
    adminUserId: string,
    payoutRequestId: string,
    input: AdminRejectPayoutInput,
  ): Promise<PayoutRequestResponse> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.payoutRequest.findUnique({ where: { id: payoutRequestId } });
      if (!existing) throw new NotFoundError('Payout request not found.');

      if (!['PENDING_REVIEW', 'APPROVED_STAGE_1'].includes(existing.status)) {
        throw new ConflictError(`Cannot reject payout in '${existing.status}' status.`);
      }

      const next = await tx.payoutRequest.update({
        where: { id: payoutRequestId },
        data: {
          status: 'CANCELLED',
          rejectedByAdminId: adminUserId,
          rejectedAt: new Date(),
          rejectionReason: input.reason,
        },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'PAYOUT_REJECTED',
          entityType: 'PayoutRequest',
          entityId: payoutRequestId,
          beforeJson: existing,
          afterJson: next,
          reason: input.reason,
        },
        tx,
      );

      return next;
    });

    return this.mapPayoutRequest(updated);
  }

  public async adminRetryPayout(
    adminUserId: string,
    payoutRequestId: string,
  ): Promise<PayoutRequestResponse> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.payoutRequest.findUnique({ where: { id: payoutRequestId } });
      if (!existing) throw new NotFoundError('Payout request not found.');

      if (existing.status !== 'FAILED') {
        throw new ConflictError(
          `Only FAILED payouts can be retried (current: '${existing.status}').`,
        );
      }

      const next = await tx.payoutRequest.update({
        where: { id: payoutRequestId },
        data: {
          status: 'PENDING_REVIEW',
          approver1AdminId: null,
          approved1At: null,
          approver2AdminId: null,
          approved2At: null,
          razorpayPayoutId: null,
          failureReason: null,
          idempotencyKey: `retry_${generateUuidV7().replace(/-/g, '')}`,
        },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'PAYOUT_RETRIED',
          entityType: 'PayoutRequest',
          entityId: payoutRequestId,
          beforeJson: existing,
          afterJson: next,
        },
        tx,
      );

      return next;
    });

    return this.mapPayoutRequest(updated);
  }

  public async adminReconcilePayout(
    adminUserId: string,
    payoutRequestId: string,
  ): Promise<PayoutRequestResponse> {
    const existing = await this.prisma.payoutRequest.findUnique({ where: { id: payoutRequestId } });
    if (!existing) throw new NotFoundError('Payout request not found.');

    if (!['QUEUED', 'PROCESSING'].includes(existing.status)) {
      throw new ConflictError(
        `Only QUEUED or PROCESSING payouts can be reconciled (current: '${existing.status}').`,
      );
    }
    if (!existing.razorpayPayoutId) {
      throw new BadRequestError('Payout does not have a RazorpayX payout ID yet.');
    }

    const remote = await this.gateway.fetchPayoutStatus(existing.razorpayPayoutId);
    const now = new Date();

    if (remote.status === 'processed') {
      const updated = await this.prisma.$transaction(async (tx) => {
        const next = await tx.payoutRequest.update({
          where: { id: payoutRequestId },
          data: {
            status: 'PROCESSED',
            utr: remote.utr || existing.utr,
            processedAt: now,
          },
        });
        await this.settingsSvc.recordAudit(
          {
            actorUserId: adminUserId,
            actorRole: 'ADMIN',
            action: 'PAYOUT_RECONCILED_PROCESSED',
            entityType: 'PayoutRequest',
            entityId: payoutRequestId,
            beforeJson: existing,
            afterJson: next,
          },
          tx,
        );
        return next;
      });
      void notificationsService.enqueueSafe({
        recipientId: updated.userId,
        type: 'PAYOUT_COMPLETED',
        title: 'Payout Completed',
        body: 'Your creator payout has been settled to your bank/UPI account.',
        entityType: 'PayoutRequest',
        entityId: updated.id,
        deepLink: '/membership',
        bucketTimestamp: `${updated.id}:PROCESSED`,
        data: { payoutRequestId: updated.id, status: 'PROCESSED', utr: updated.utr },
      });
      return this.mapPayoutRequest(updated);
    }

    if (['reversed', 'rejected', 'failed', 'cancelled'].includes(remote.status)) {
      const terminalStatus = remote.status === 'reversed' ? 'REVERSED' : 'FAILED';
      const reason = remote.failureReason || `RazorpayX status: ${remote.status}`;

      const updated = await this.prisma.$transaction(async (tx) => {
        await this.reversePayoutLedger(tx, existing, reason);
        const next = await tx.payoutRequest.update({
          where: { id: payoutRequestId },
          data: {
            status: terminalStatus,
            failureReason: reason,
            ...(terminalStatus === 'REVERSED' ? { reversedAt: now } : {}),
          },
        });
        await this.settingsSvc.recordAudit(
          {
            actorUserId: adminUserId,
            actorRole: 'ADMIN',
            action: 'PAYOUT_RECONCILED_REVERSED',
            entityType: 'PayoutRequest',
            entityId: payoutRequestId,
            beforeJson: existing,
            afterJson: next,
            reason,
          },
          tx,
        );
        return next;
      });
      void notificationsService.enqueueSafe({
        recipientId: updated.userId,
        type: 'PAYOUT_FAILED',
        title: `Payout ${terminalStatus === 'REVERSED' ? 'Reversed' : 'Failed'}`,
        body: `Your payout request could not be completed (${reason}). Balance has been restored.`,
        entityType: 'PayoutRequest',
        entityId: updated.id,
        deepLink: '/membership',
        bucketTimestamp: `${updated.id}:${terminalStatus}`,
        data: { payoutRequestId: updated.id, status: terminalStatus, reason },
      });
      return this.mapPayoutRequest(updated);
    }

    return this.mapPayoutRequest(existing);
  }

  public async handleRazorpayPayoutWebhook(
    tx: Prisma.TransactionClient,
    eventType: string,
    payoutEntity: any,
  ): Promise<void> {
    const rzpPayoutId: string | undefined = payoutEntity?.id;
    const referenceId: string | undefined = payoutEntity?.reference_id;
    const payout = rzpPayoutId
      ? await tx.payoutRequest.findFirst({ where: { razorpayPayoutId: rzpPayoutId } })
      : referenceId
        ? await tx.payoutRequest.findUnique({ where: { id: referenceId } })
        : null;

    if (!payout) return;
    const now = new Date();

    if (eventType === 'payout.processed') {
      if (payout.status !== 'PROCESSED') {
        await tx.payoutRequest.update({
          where: { id: payout.id },
          data: {
            status: 'PROCESSED',
            utr: payoutEntity?.utr || payout.utr,
            processedAt: now,
          },
        });
        void notificationsService.enqueueSafe({
          recipientId: payout.userId,
          type: 'PAYOUT_COMPLETED',
          title: 'Payout Completed',
          body: 'Your creator payout has been settled to your bank/UPI account.',
          entityType: 'PayoutRequest',
          entityId: payout.id,
          deepLink: '/membership',
          bucketTimestamp: `${payout.id}:WEBHOOK_PROCESSED`,
          data: {
            payoutRequestId: payout.id,
            status: 'PROCESSED',
            utr: payoutEntity?.utr || payout.utr,
          },
        });
      }
      return;
    }

    if (
      eventType === 'payout.reversed' ||
      eventType === 'payout.failed' ||
      eventType === 'payout.rejected'
    ) {
      if (payout.status === 'REVERSED' || payout.status === 'FAILED') {
        return;
      }

      const terminalTarget = eventType === 'payout.reversed' ? 'REVERSED' : 'FAILED';
      const reason =
        payoutEntity?.failure_reason || payoutEntity?.status_details?.description || eventType;

      // Only reverse ledger if Stage 2 actually posted the PAYOUT_DISPATCHED debit
      if (['APPROVED_STAGE_2', 'QUEUED', 'PROCESSING', 'PROCESSED'].includes(payout.status)) {
        await this.reversePayoutLedger(tx, payout, reason);
      }

      await tx.payoutRequest.update({
        where: { id: payout.id },
        data: {
          status: terminalTarget,
          failureReason: reason,
          ...(terminalTarget === 'REVERSED' ? { reversedAt: now } : {}),
        },
      });
      void notificationsService.enqueueSafe({
        recipientId: payout.userId,
        type: 'PAYOUT_FAILED',
        title: `Payout ${terminalTarget === 'REVERSED' ? 'Reversed' : 'Failed'}`,
        body: `Your payout request could not be completed (${reason}). Balance has been restored.`,
        entityType: 'PayoutRequest',
        entityId: payout.id,
        deepLink: '/membership',
        bucketTimestamp: `${payout.id}:WEBHOOK_${terminalTarget}`,
        data: { payoutRequestId: payout.id, status: terminalTarget, reason },
      });
    }
  }

  public async reversePayoutLedger(
    tx: Prisma.TransactionClient,
    payout: PayoutRequest,
    reason: string,
  ): Promise<void> {
    const entries: any[] = [
      {
        accountCode: 'ASSETS:BANK_PAYOUT_CLEARING',
        accountType: 'ASSET',
        direction: 'DEBIT',
        amount: payout.netAmountPaise,
        currency: payout.currency,
      },
      {
        accountCode: `LIABILITIES:CREATOR_PAYABLE:${payout.userId}`,
        accountType: 'LIABILITY',
        direction: 'CREDIT',
        amount: payout.grossAmountPaise,
        currency: payout.currency,
        userId: payout.userId,
      },
    ];

    if (payout.payoutFeePaise > 0) {
      entries.push({
        accountCode: 'REVENUE:PAYOUT_FEES',
        accountType: 'REVENUE',
        direction: 'DEBIT',
        amount: payout.payoutFeePaise,
        currency: payout.currency,
      });
    }

    if (payout.tdsPaise > 0) {
      entries.push({
        accountCode: 'LIABILITIES:TDS_PAYABLE',
        accountType: 'LIABILITY',
        direction: 'DEBIT',
        amount: payout.tdsPaise,
        currency: payout.currency,
      });
    }

    await this.ledger.postTransaction(
      {
        type: 'PAYOUT_REVERSED',
        description: `Reversed payout ${payout.id}: ${reason}`,
        entries,
      },
      tx,
    );
  }

  private toInt(raw: unknown, fallback: number): number {
    if (raw === null || raw === undefined) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.floor(n) : fallback;
  }

  private mapPayoutAccount(
    a: PayoutAccount & {
      user?: { email: string; firstName: string | null; lastName: string | null } | null;
    },
  ): PayoutAccountResponse {
    let ifscMasked: string | null = null;
    if (a.encryptedIfscCode) {
      try {
        ifscMasked = this.cryptoSvc.maskIfsc(this.cryptoSvc.decrypt(a.encryptedIfscCode));
      } catch {
        ifscMasked = '****';
      }
    }

    const creatorName = a.user
      ? [a.user.firstName, a.user.lastName].filter(Boolean).join(' ') || null
      : null;

    return {
      id: a.id,
      userId: a.userId,
      accountType: a.accountType,
      accountHolderName: a.accountHolderName,
      maskedAccountNumber: a.maskedAccountNumber ?? null,
      ifscCode: ifscMasked,
      bankName: a.bankName ?? null,
      maskedVpa: a.maskedVpa ?? null,
      maskedPanNumber: a.maskedPanNumber ?? null,
      razorpayContactId: a.razorpayContactId ?? null,
      razorpayFundAccountId: a.razorpayFundAccountId ?? null,
      verificationStatus: a.verificationStatus,
      rejectionReason: a.rejectionReason ?? null,
      isPrimary: a.isPrimary,
      isActive: a.isActive,
      ...(a.user ? { creatorEmail: a.user.email, creatorName } : {}),
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    };
  }

  public mapPayoutRequest(
    r: PayoutRequest & {
      user?: { email: string; firstName: string | null; lastName: string | null } | null;
    },
  ): PayoutRequestResponse {
    const creatorName = r.user
      ? [r.user.firstName, r.user.lastName].filter(Boolean).join(' ') || null
      : null;

    return {
      id: r.id,
      userId: r.userId,
      payoutAccountId: r.payoutAccountId,
      mode: r.mode,
      grossAmountPaise: r.grossAmountPaise,
      payoutFeePaise: r.payoutFeePaise,
      tdsPaise: r.tdsPaise,
      netAmountPaise: r.netAmountPaise,
      currency: r.currency,
      status: r.status,
      requestedAt: r.requestedAt.toISOString(),
      approver1AdminId: r.approver1AdminId ?? null,
      approved1At: r.approved1At ? r.approved1At.toISOString() : null,
      approver2AdminId: r.approver2AdminId ?? null,
      approved2At: r.approved2At ? r.approved2At.toISOString() : null,
      rejectedByAdminId: r.rejectedByAdminId ?? null,
      rejectedAt: r.rejectedAt ? r.rejectedAt.toISOString() : null,
      rejectionReason: r.rejectionReason ?? null,
      idempotencyKey: r.idempotencyKey,
      razorpayPayoutId: r.razorpayPayoutId ?? null,
      utr: r.utr ?? null,
      failureReason: r.failureReason ?? null,
      processedAt: r.processedAt ? r.processedAt.toISOString() : null,
      reversedAt: r.reversedAt ? r.reversedAt.toISOString() : null,
      ...(r.user ? { creatorEmail: r.user.email, creatorName } : {}),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}

export const payoutsService = new PayoutsService();
