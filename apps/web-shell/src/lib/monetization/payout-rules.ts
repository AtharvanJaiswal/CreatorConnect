import type { PayoutAccountType, PayoutMode } from '@creatorconnect/contracts';

export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
export const BANK_ACCOUNT_NUMBER_REGEX = /^[0-9]{6,32}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export const DEFAULT_DUAL_APPROVAL_THRESHOLD_PAISE = 2_500_000; // ₹25,000
export const UPI_MAX_PAISE = 10_000_000; // ₹1,00,000
export const IMPS_MAX_PAISE = 50_000_000; // ₹5,00,000
export const RTGS_MIN_PAISE = 20_000_000; // ₹2,00,000
export const NEFT_RECOMMENDED_MIN_PAISE = 5_000_000; // ₹50,000

export function isValidIfscCode(raw: string): boolean {
  return IFSC_REGEX.test(raw.trim().toUpperCase());
}

export function isValidUpiVpa(raw: string): boolean {
  return UPI_VPA_REGEX.test(raw.trim());
}

export function isValidBankAccountNumber(raw: string): boolean {
  return BANK_ACCOUNT_NUMBER_REGEX.test(raw.trim());
}

export function isValidPanNumber(raw: string): boolean {
  return PAN_REGEX.test(raw.trim().toUpperCase());
}

/**
 * Pure transfer-mode recommendation matching exact thresholds:
 * >= ₹2,00,000 -> RTGS
 * > ₹1,00,000  -> IMPS (up to ₹5L)
 * >= ₹50,000   -> NEFT
 * otherwise    -> UPI (up to ₹1L)
 */
export function selectTransferModeByAmount(grossAmountPaise: number): PayoutMode {
  const gross = Math.max(0, Math.trunc(grossAmountPaise));
  if (gross >= RTGS_MIN_PAISE) return 'RTGS';
  if (gross > UPI_MAX_PAISE) return 'IMPS';
  if (gross >= NEFT_RECOMMENDED_MIN_PAISE) return 'NEFT';
  return 'UPI';
}

/**
 * Constrains recommended transfer mode to a selected destination account type
 * so BANK_ACCOUNT uses IMPS/NEFT/RTGS and UPI uses UPI.
 */
export function resolveTransferModeForAccount(
  grossAmountPaise: number,
  accountType: PayoutAccountType,
): { mode: PayoutMode; error: string | null } {
  const gross = Math.max(0, Math.trunc(grossAmountPaise));
  const preferred = selectTransferModeByAmount(gross);

  if (accountType === 'UPI') {
    if (gross > UPI_MAX_PAISE) {
      return {
        mode: 'UPI',
        error:
          'UPI transfers support up to ₹1,00,000. Select a verified Bank Account for higher amounts.',
      };
    }
    return { mode: 'UPI', error: null };
  }

  // BANK_ACCOUNT cannot dispatch via UPI mode; fall back to IMPS below ₹50k
  const bankMode: PayoutMode = preferred === 'UPI' ? 'IMPS' : preferred;
  if (bankMode === 'IMPS' && gross > IMPS_MAX_PAISE) {
    return {
      mode: 'RTGS',
      error: null,
    };
  }
  return { mode: bankMode, error: null };
}

export interface PayoutNetInput {
  grossAmountPaise: number;
  tdsBps?: number | undefined;
  flatFeePaise?: number | undefined;
  dualApprovalThresholdPaise?: number | undefined;
}

export interface PayoutNetBreakdown {
  grossAmountPaise: number;
  tdsPaise: number;
  flatFeePaise: number;
  netPayablePaise: number;
  requiresDualApproval: boolean;
}

export function calculatePayoutNetBreakdown(input: PayoutNetInput): PayoutNetBreakdown {
  const grossAmountPaise = Math.max(0, Math.trunc(input.grossAmountPaise));
  const tdsBps = Math.max(0, Math.trunc(input.tdsBps ?? 0));
  const flatFeePaise = Math.max(0, Math.trunc(input.flatFeePaise ?? 0));
  const threshold = Math.max(
    0,
    Math.trunc(input.dualApprovalThresholdPaise ?? DEFAULT_DUAL_APPROVAL_THRESHOLD_PAISE),
  );

  const tdsPaise = Math.floor((grossAmountPaise * tdsBps) / 10000);
  const netPayablePaise = Math.max(0, grossAmountPaise - tdsPaise - flatFeePaise);
  const requiresDualApproval = grossAmountPaise >= threshold;

  return {
    grossAmountPaise,
    tdsPaise,
    flatFeePaise,
    netPayablePaise,
    requiresDualApproval,
  };
}

export function formatTransferModeBadge(mode: PayoutMode): string {
  switch (mode) {
    case 'RTGS':
      return 'RTGS ≥ ₹2L';
    case 'IMPS':
      return 'IMPS ≤ ₹5L';
    case 'NEFT':
      return 'NEFT';
    case 'UPI':
      return 'UPI ≤ ₹1L';
  }
}
