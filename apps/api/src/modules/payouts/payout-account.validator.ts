import type {
  CreatePayoutAccountInput,
  PayoutAccountInputType,
  PayoutAccountType,
} from '@creatorconnect/contracts';
import { BadRequestError } from '../../errors/app-error.js';

export const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
export const IFSC_CODE_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const BANK_ACCOUNT_REGEX = /^\d{9,18}$/;
export const PAN_NUMBER_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export interface NormalizedPayoutAccountInput {
  accountType: PayoutAccountType;
  accountHolderName: string;
  accountNumber: string | null;
  ifscCode: string | null;
  bankName: string | null;
  vpa: string | null;
  panNumber: string | null;
  setAsPrimary: boolean;
}

type DestinationValidationStrategy = (
  input: CreatePayoutAccountInput,
  base: {
    accountHolderName: string;
    panNumber: string | null;
    setAsPrimary: boolean;
  },
) => NormalizedPayoutAccountInput;

export function normalizeOptionalString(raw?: string | null): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function resolveCanonicalAccountType(rawType?: PayoutAccountInputType): PayoutAccountType {
  if (!rawType) {
    throw new BadRequestError('accountType is required (BANK_ACCOUNT or UPI).');
  }
  if (rawType === 'UPI_VPA' || rawType === 'UPI') {
    return 'UPI';
  }
  if (rawType === 'BANK_ACCOUNT') {
    return 'BANK_ACCOUNT';
  }
  throw new BadRequestError(`Unsupported payout accountType: ${String(rawType)}`);
}

const DESTINATION_STRATEGIES: Record<PayoutAccountType, DestinationValidationStrategy> = {
  BANK_ACCOUNT: (input, base) => {
    const accountNumber = normalizeOptionalString(input.accountNumber);
    if (!accountNumber || !BANK_ACCOUNT_REGEX.test(accountNumber)) {
      throw new BadRequestError('Bank accountNumber must contain 9 to 18 digits.');
    }

    const confirmAccountNumber = normalizeOptionalString(input.confirmAccountNumber);
    if (input.confirmAccountNumber !== undefined && confirmAccountNumber !== accountNumber) {
      throw new BadRequestError('Account number and confirm account number must match.');
    }

    const rawIfsc = normalizeOptionalString(input.ifscCode);
    const ifscCode = rawIfsc ? rawIfsc.toUpperCase() : null;
    if (!ifscCode || !IFSC_CODE_REGEX.test(ifscCode)) {
      throw new BadRequestError('Enter a valid 11-character IFSC code (e.g. HDFC0001234).');
    }

    const bankName = normalizeOptionalString(input.bankName);
    if (bankName !== null && (bankName.length < 2 || bankName.length > 120)) {
      throw new BadRequestError('Bank name must be between 2 and 120 characters when provided.');
    }

    return {
      accountType: 'BANK_ACCOUNT',
      accountHolderName: base.accountHolderName,
      accountNumber,
      ifscCode,
      bankName,
      vpa: null,
      panNumber: base.panNumber,
      setAsPrimary: base.setAsPrimary,
    };
  },

  UPI: (input, base) => {
    const rawVpa = normalizeOptionalString(input.vpa);
    const vpa = rawVpa ? rawVpa.toLowerCase() : null;
    if (!vpa || !UPI_VPA_REGEX.test(vpa)) {
      throw new BadRequestError('Enter a valid UPI VPA (e.g. name@okaxis).');
    }

    return {
      accountType: 'UPI',
      accountHolderName: base.accountHolderName,
      accountNumber: null,
      ifscCode: null,
      bankName: null,
      vpa,
      panNumber: base.panNumber,
      setAsPrimary: base.setAsPrimary,
    };
  },
};

export class PayoutAccountValidator {
  public validateAndNormalize(input: CreatePayoutAccountInput): NormalizedPayoutAccountInput {
    const accountType = resolveCanonicalAccountType(input.accountType ?? input.type);
    const accountHolderName = normalizeOptionalString(input.accountHolderName);
    if (!accountHolderName || accountHolderName.length < 2 || accountHolderName.length > 120) {
      throw new BadRequestError('Legal account holder name must be between 2 and 120 characters.');
    }

    const rawPan = normalizeOptionalString(input.panNumber);
    let panNumber: string | null = null;
    if (rawPan !== null) {
      panNumber = rawPan.toUpperCase();
      if (!PAN_NUMBER_REGEX.test(panNumber)) {
        throw new BadRequestError(
          'PAN format must match 5 letters, 4 digits, 1 letter (e.g. ABCDE1234F).',
        );
      }
    }

    const strategy = DESTINATION_STRATEGIES[accountType];
    return strategy(input, {
      accountHolderName,
      panNumber,
      setAsPrimary: Boolean(input.setAsPrimary),
    });
  }
}

export const payoutAccountValidator = new PayoutAccountValidator();
