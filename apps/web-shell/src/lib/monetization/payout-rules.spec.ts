import { describe, expect, it } from 'vitest';
import {
  calculatePayoutNetBreakdown,
  isValidBankAccountNumber,
  isValidIfscCode,
  isValidPanNumber,
  isValidUpiVpa,
  resolveTransferModeForAccount,
  selectTransferModeByAmount,
} from './payout-rules';

describe('Module L payout-rules (validation, modes, TDS & dual-approval)', () => {
  it('validates Indian IFSC, UPI VPA, bank account numbers, and PAN cleanly', () => {
    expect(isValidIfscCode('HDFC0001234')).toBe(true);
    expect(isValidIfscCode('hdfc0001234')).toBe(true);
    expect(isValidIfscCode('INVALID')).toBe(false);
    expect(isValidIfscCode('HDFC1001234')).toBe(false); // 5th char must be 0

    expect(isValidUpiVpa('aarav.mehta@okaxis')).toBe(true);
    expect(isValidUpiVpa('invalid-vpa')).toBe(false);

    expect(isValidBankAccountNumber('123456789')).toBe(true);
    expect(isValidBankAccountNumber('12345678901234')).toBe(true);
    expect(isValidBankAccountNumber('123456789012345678')).toBe(true);
    expect(isValidBankAccountNumber('123456')).toBe(false);
    expect(isValidBankAccountNumber('12345678')).toBe(false);
    expect(isValidBankAccountNumber('12345678901234567890')).toBe(false);

    expect(isValidPanNumber('ABCDE1234F')).toBe(true);
    expect(isValidPanNumber('12345ABCDE')).toBe(false);
  });

  it('auto-selects transfer mode across UPI, NEFT, IMPS, and RTGS thresholds', () => {
    expect(selectTransferModeByAmount(100_000)).toBe('UPI'); // ₹1,000
    expect(selectTransferModeByAmount(5_000_000)).toBe('NEFT'); // ₹50,000
    expect(selectTransferModeByAmount(10_000_100)).toBe('IMPS'); // ₹1,00,001
    expect(selectTransferModeByAmount(20_000_000)).toBe('RTGS'); // ₹2,00,000

    expect(resolveTransferModeForAccount(15_000_000, 'UPI').error).toMatch(/1,00,000/);
    expect(resolveTransferModeForAccount(100_000, 'BANK_ACCOUNT')).toEqual({
      mode: 'IMPS',
      error: null,
    });
  });

  it('calculates TDS, net payable, and dual-approval threshold flags using integer math', () => {
    const belowThreshold = calculatePayoutNetBreakdown({
      grossAmountPaise: 1_000_000, // ₹10,000
      tdsBps: 100, // 1%
      flatFeePaise: 0,
      dualApprovalThresholdPaise: 2_500_000,
    });
    expect(belowThreshold.tdsPaise).toBe(10_000);
    expect(belowThreshold.netPayablePaise).toBe(990_000);
    expect(belowThreshold.requiresDualApproval).toBe(false);

    const aboveThreshold = calculatePayoutNetBreakdown({
      grossAmountPaise: 2_800_000, // ₹28,000
      tdsBps: 100,
      flatFeePaise: 500,
      dualApprovalThresholdPaise: 2_500_000,
    });
    expect(aboveThreshold.tdsPaise).toBe(28_000);
    expect(aboveThreshold.netPayablePaise).toBe(2_771_500);
    expect(aboveThreshold.requiresDualApproval).toBe(true);
  });
});
