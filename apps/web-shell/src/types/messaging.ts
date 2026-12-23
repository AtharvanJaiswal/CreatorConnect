export type MessageType = 'TEXT' | 'IMAGE' | 'PDF' | 'AUDIO' | 'MILESTONE_CARD';

export type MessageDeliveryState = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export type ConversationFilter = 'all' | 'unread' | 'briefs';

export type MuteDuration = '8h' | '1w' | 'forever';

export type SafeChatFlagReason = 'PHONE' | 'EMAIL' | 'UPI' | 'EXTERNAL_LINK';

export type MessagingDialogId =
  | 'DLG-56'
  | 'DLG-57'
  | 'DLG-58'
  | 'DLG-59'
  | 'DLG-60'
  | 'DLG-61'
  | 'DLG-62'
  | 'DLG-63'
  | 'DLG-64'
  | 'DLG-65'
  | 'DLG-66'
  | 'DLG-29'
  | 'DLG-95'
  | 'DLG-98';

export interface SafeChatScanResult {
  blocked: boolean;
  reason: SafeChatFlagReason | null;
  match: string | null;
}

export interface DailyRequestQuotaState {
  used: number;
  limit: number;
  remaining: number;
  isExhausted: boolean;
  resetAtIso: string;
}

export interface ChatFileValidation {
  valid: boolean;
  reason: 'SIZE' | 'MIME' | null;
  error: string | null;
}

export interface OptimisticAckPayload {
  clientTempId: string;
  serverId: string;
  sequence?: string | undefined;
  createdAt?: string | undefined;
}

export interface MessageDayGroup<T> {
  dayKey: string;
  label: string;
  messages: T[];
}

export interface SupportTicketDraft {
  category:
    | 'ESCROW_RECONCILIATION'
    | 'PAYMENT_DISPUTE'
    | 'CONTRACT_VALIDATION'
    | 'ACCOUNT_ACCESS'
    | 'TRUST_SAFETY'
    | 'OTHER';
  subject: string;
  description: string;
}
