/**
 * Deterministic PII masking utilities for administrative directory views (ADM-05).
 */

/**
 * Masks an email address preserving the leading prefix and full domain:
 * e.g. "priya.sharma@gmail.com" -> "priya.s****@gmail.com"
 */
export function maskEmail(email: string | null | undefined): string {
  if (!email || typeof email !== 'string') return '—';
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return '****';

  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.length === 1) {
    return `${local}****@${domain}`;
  }
  const visibleCount = local.length <= 4 ? 1 : Math.min(7, Math.round(local.length * 0.58));
  return `${local.slice(0, visibleCount)}****@${domain}`;
}

/**
 * Extracts normalized digits from a phone string.
 */
export function extractDigits(phone: string | null | undefined): string {
  if (!phone || typeof phone !== 'string') return '';
  return phone.replace(/\D/g, '');
}

/**
 * Masks a phone number while revealing an optional country prefix and last 4 digits:
 * e.g. "+91 98201 44819" -> "+91 ••••• •4819"
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone || typeof phone !== 'string') return '—';
  const trimmed = phone.trim();
  if (!trimmed) return '—';

  const digits = extractDigits(trimmed);
  if (digits.length < 4) return '•••••';

  const last4 = digits.slice(-4);
  if (trimmed.startsWith('+91') || (digits.length === 12 && digits.startsWith('91'))) {
    return `+91 ••••• •${last4}`;
  }
  if (trimmed.startsWith('+') && digits.length > 10) {
    const ccLen = digits.length - 10;
    const cc = digits.slice(0, ccLen);
    return `+${cc} ••••• •${last4}`;
  }
  return `••••• •${last4}`;
}

/**
 * Escapes and quotes a single CSV cell, mitigating spreadsheet formula injection.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}
