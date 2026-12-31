import { Type, type Static } from '@sinclair/typebox';
import { CurrencyCodeSchema, IsoDateTimeSchema, UuidSchema } from '@creatorconnect/validation';

export const PayoutAccountTypeSchema = Type.Union([
  Type.Literal('BANK_ACCOUNT'),
  Type.Literal('UPI'),
]);
export type PayoutAccountType = Static<typeof PayoutAccountTypeSchema>;

export const PayoutAccountInputTypeSchema = Type.Union([
  Type.Literal('BANK_ACCOUNT'),
  Type.Literal('UPI'),
  Type.Literal('UPI_VPA'),
]);
export type PayoutAccountInputType = Static<typeof PayoutAccountInputTypeSchema>;

export const PayoutVerificationStatusSchema = Type.Union([
  Type.Literal('PENDING'),
  Type.Literal('VERIFIED'),
  Type.Literal('REJECTED'),
]);
export type PayoutVerificationStatus = Static<typeof PayoutVerificationStatusSchema>;

export const PayoutModeSchema = Type.Union([
  Type.Literal('UPI'),
  Type.Literal('IMPS'),
  Type.Literal('RTGS'),
  Type.Literal('NEFT'),
]);
export type PayoutMode = Static<typeof PayoutModeSchema>;

export const PayoutStatusSchema = Type.Union([
  Type.Literal('PENDING_REVIEW'),
  Type.Literal('APPROVED_STAGE_1'),
  Type.Literal('APPROVED_STAGE_2'),
  Type.Literal('QUEUED'),
  Type.Literal('PROCESSING'),
  Type.Literal('PROCESSED'),
  Type.Literal('FAILED'),
  Type.Literal('REVERSED'),
  Type.Literal('CANCELLED'),
]);
export type PayoutStatus = Static<typeof PayoutStatusSchema>;

export const CreatePayoutAccountInputSchema = Type.Object({
  accountType: Type.Optional(PayoutAccountInputTypeSchema),
  type: Type.Optional(PayoutAccountInputTypeSchema),
  accountHolderName: Type.String({ minLength: 2, maxLength: 120 }),
  accountNumber: Type.Optional(Type.Union([Type.String({ maxLength: 32 }), Type.Null()])),
  confirmAccountNumber: Type.Optional(Type.Union([Type.String({ maxLength: 32 }), Type.Null()])),
  ifscCode: Type.Optional(Type.Union([Type.String({ maxLength: 16 }), Type.Null()])),
  bankName: Type.Optional(Type.Union([Type.String({ maxLength: 120 }), Type.Null()])),
  vpa: Type.Optional(Type.Union([Type.String({ maxLength: 260 }), Type.Null()])),
  panNumber: Type.Optional(Type.Union([Type.String({ maxLength: 16 }), Type.Null()])),
  setAsPrimary: Type.Optional(Type.Boolean()),
});
export type CreatePayoutAccountInput = Static<typeof CreatePayoutAccountInputSchema>;

export const PayoutAccountResponseSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  accountType: PayoutAccountTypeSchema,
  accountHolderName: Type.String(),
  maskedAccountNumber: Type.Union([Type.String(), Type.Null()]),
  ifscCode: Type.Union([Type.String(), Type.Null()]),
  bankName: Type.Union([Type.String(), Type.Null()]),
  maskedVpa: Type.Union([Type.String(), Type.Null()]),
  maskedPanNumber: Type.Union([Type.String(), Type.Null()]),
  razorpayContactId: Type.Union([Type.String(), Type.Null()]),
  razorpayFundAccountId: Type.Union([Type.String(), Type.Null()]),
  verificationStatus: PayoutVerificationStatusSchema,
  rejectionReason: Type.Union([Type.String(), Type.Null()]),
  isPrimary: Type.Boolean(),
  isActive: Type.Boolean(),
  creatorEmail: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  creatorName: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PayoutAccountResponse = Static<typeof PayoutAccountResponseSchema>;

export const AdminVerifyPayoutAccountInputSchema = Type.Object({
  decision: Type.Union([Type.Literal('VERIFIED'), Type.Literal('REJECTED')]),
  rejectionReason: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
});
export type AdminVerifyPayoutAccountInput = Static<typeof AdminVerifyPayoutAccountInputSchema>;

export const PayoutWalletSummaryResponseSchema = Type.Object({
  userId: UuidSchema,
  currency: CurrencyCodeSchema,
  totalReleasedEarnedPaise: Type.Integer(),
  inCoolingPeriodPaise: Type.Integer(),
  pendingOrProcessingPayoutsPaise: Type.Integer(),
  settledPayoutsPaise: Type.Integer(),
  withdrawablePaise: Type.Integer(),
  minPayoutPaise: Type.Integer(),
  maxSinglePayoutPaise: Type.Integer(),
  escrowHoldDays: Type.Integer(),
});
export type PayoutWalletSummaryResponse = Static<typeof PayoutWalletSummaryResponseSchema>;

export const CreatePayoutRequestInputSchema = Type.Object({
  payoutAccountId: UuidSchema,
  mode: PayoutModeSchema,
  amountPaise: Type.Integer({ minimum: 100 }),
  idempotencyKey: Type.Optional(Type.String({ minLength: 8, maxLength: 128 })),
});
export type CreatePayoutRequestInput = Static<typeof CreatePayoutRequestInputSchema>;

export const PayoutRequestResponseSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  payoutAccountId: UuidSchema,
  mode: PayoutModeSchema,
  grossAmountPaise: Type.Integer(),
  payoutFeePaise: Type.Integer(),
  tdsPaise: Type.Integer(),
  netAmountPaise: Type.Integer(),
  currency: CurrencyCodeSchema,
  status: PayoutStatusSchema,
  requestedAt: IsoDateTimeSchema,
  approver1AdminId: Type.Union([UuidSchema, Type.Null()]),
  approved1At: Type.Union([IsoDateTimeSchema, Type.Null()]),
  approver2AdminId: Type.Union([UuidSchema, Type.Null()]),
  approved2At: Type.Union([IsoDateTimeSchema, Type.Null()]),
  rejectedByAdminId: Type.Union([UuidSchema, Type.Null()]),
  rejectedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  rejectionReason: Type.Union([Type.String(), Type.Null()]),
  idempotencyKey: Type.String(),
  razorpayPayoutId: Type.Union([Type.String(), Type.Null()]),
  utr: Type.Union([Type.String(), Type.Null()]),
  failureReason: Type.Union([Type.String(), Type.Null()]),
  processedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  reversedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  creatorEmail: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  creatorName: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PayoutRequestResponse = Static<typeof PayoutRequestResponseSchema>;

export const AdminRejectPayoutInputSchema = Type.Object({
  reason: Type.String({ minLength: 1, maxLength: 500 }),
});
export type AdminRejectPayoutInput = Static<typeof AdminRejectPayoutInputSchema>;

export const AdminPayoutSummaryResponseSchema = Type.Object({
  pendingReviewCount: Type.Integer(),
  pendingReviewPaise: Type.Integer(),
  awaitingStage2Count: Type.Integer(),
  awaitingStage2Paise: Type.Integer(),
  inFlightCount: Type.Integer(),
  inFlightPaise: Type.Integer(),
  processedCount: Type.Integer(),
  processedPaise: Type.Integer(),
  failedOrReversedCount: Type.Integer(),
  pendingApprovedTotalPaise: Type.Integer(),
  razorpayBalancePaise: Type.Union([Type.Integer(), Type.Null()]),
  lowBalanceWarning: Type.Boolean(),
  isMockGateway: Type.Boolean(),
  accountNumberMasked: Type.Union([Type.String(), Type.Null()]),
});
export type AdminPayoutSummaryResponse = Static<typeof AdminPayoutSummaryResponseSchema>;
