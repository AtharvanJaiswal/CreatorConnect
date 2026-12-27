import {
  AuthError,
  AuthInvalidTokenError,
  AuthTokenExpiredError,
  AuthInsufficientRoleError,
} from '@creatorconnect/auth';

export { AuthError, AuthInvalidTokenError, AuthTokenExpiredError, AuthInsufficientRoleError };

/**
 * Base Application Error adhering to RFC 7807 problem details fields.
 */
export class AppError extends AuthError {
  constructor(statusCode: number, code: string, title: string, detail: string) {
    super(statusCode, code, title, detail);
  }
}

export class UserSuspendedError extends AppError {
  constructor(detail = 'Account is suspended. Access denied.') {
    super(403, 'USER_SUSPENDED', 'Account Suspended', detail);
  }
}

export class UserDeactivatedError extends AppError {
  constructor(detail = 'Account is deactivated. Access denied.') {
    super(403, 'USER_DEACTIVATED', 'Account Deactivated', detail);
  }
}

export class IdentityNotSyncedError extends AppError {
  constructor(
    detail = 'Identity exists in authentication provider but has not been synchronized.',
  ) {
    super(401, 'IDENTITY_NOT_SYNCED', 'Identity Not Provisioned', detail);
  }
}

export class IdentityEmailConflictError extends AppError {
  constructor(
    detail = 'An account with this email address already exists under another identity.',
  ) {
    super(409, 'IDENTITY_EMAIL_CONFLICT', 'Identity Email Conflict', detail);
  }
}

export class RoleEscalationAttemptError extends AppError {
  constructor(detail = 'Requested role cannot be self-assigned.') {
    super(400, 'ROLE_ESCALATION_ATTEMPT', 'Unauthorized Role Assignment', detail);
  }
}

export class LastAdminLockoutError extends AppError {
  constructor(
    detail = 'Operation rejected: At least one active administrator must remain on the platform.',
  ) {
    super(400, 'LAST_ADMIN_LOCKOUT_PREVENTED', 'Last Admin Lockout Prevented', detail);
  }
}

export class LastSuperAdminLockoutError extends AppError {
  constructor(
    detail = 'Operation rejected: At least one active Super Administrator must remain on the platform.',
  ) {
    super(400, 'LAST_SUPER_ADMIN_LOCKOUT_PREVENTED', 'Last Super Admin Lockout Prevented', detail);
  }
}

export class AdminRoleNotFoundError extends AppError {
  constructor(detail = 'Administrative role not found.') {
    super(404, 'ADMIN_ROLE_NOT_FOUND', 'Role Not Found', detail);
  }
}

export class SystemRoleImmutableError extends AppError {
  constructor(detail = 'System administrative roles cannot be renamed or deleted.') {
    super(400, 'SYSTEM_ROLE_IMMUTABLE', 'System Role Immutable', detail);
  }
}

// ==============================================================================
// Phase 3B.8 Account Lifecycle & Privacy Governance Domain Errors
// ==============================================================================

export class InvalidLifecycleTransitionError extends AppError {
  constructor(detail = 'Requested account lifecycle transition is not permitted.') {
    super(400, 'INVALID_LIFECYCLE_TRANSITION', 'Invalid Lifecycle Transition', detail);
  }
}

export class LegalHoldActiveError extends AppError {
  constructor(
    detail = 'Account is subject to an active legal or compliance hold. Erasure is blocked.',
  ) {
    super(409, 'LEGAL_HOLD_ACTIVE', 'Legal Hold Active', detail);
  }
}

export class LegalHoldNotFoundError extends AppError {
  constructor(detail = 'The specified legal hold was not found.') {
    super(404, 'LEGAL_HOLD_NOT_FOUND', 'Legal Hold Not Found', detail);
  }
}

export class PrivacyRequestNotFoundError extends AppError {
  constructor(detail = 'No active privacy or erasure request was found for this account.') {
    super(404, 'PRIVACY_REQUEST_NOT_FOUND', 'Privacy Request Not Found', detail);
  }
}

export class PrivacyRequestInvalidStateError extends AppError {
  constructor(detail = 'The privacy request is not in an eligible state for this operation.') {
    super(409, 'PRIVACY_REQUEST_INVALID_STATE', 'Invalid Privacy Request State', detail);
  }
}

export class PrivacyConfirmationCodeInvalidError extends AppError {
  constructor(detail = 'The confirmation code provided is invalid or has expired.') {
    super(400, 'PRIVACY_CONFIRMATION_CODE_INVALID', 'Invalid Confirmation Code', detail);
  }
}

export class PrivacyReceiptInvalidError extends AppError {
  constructor(detail = 'The compliance certificate token could not be verified.') {
    super(400, 'PRIVACY_RECEIPT_INVALID', 'Invalid Privacy Receipt Token', detail);
  }
}

export class AccountAlreadyDeletedError extends AppError {
  constructor(detail = 'This account has already completed erasure and cannot be modified.') {
    super(410, 'ACCOUNT_ALREADY_DELETED', 'Account Already Deleted', detail);
  }
}

// ==============================================================================
// Phase 4 Domain Errors
// ==============================================================================

export class NotFoundError extends AppError {
  constructor(detail = 'The requested resource was not found.') {
    super(404, 'NOT_FOUND', 'Resource Not Found', detail);
  }
}

export class BadRequestError extends AppError {
  constructor(detail = 'The request payload or parameters are invalid.') {
    super(400, 'BAD_REQUEST', 'Bad Request', detail);
  }
}

export class InvalidAuditCursorError extends AppError {
  constructor(detail = 'The audit pagination cursor is invalid, malformed, or expired.') {
    super(400, 'INVALID_AUDIT_CURSOR', 'Invalid Audit Cursor', detail);
  }
}

export class ForbiddenError extends AppError {
  constructor(detail = 'You are not authorized to perform this operation.') {
    super(403, 'FORBIDDEN', 'Access Forbidden', detail);
  }
}

export class ConflictOfInterestError extends AppError {
  constructor(
    detail = 'Anti-conflict-of-interest policy prevents approving self-initiated requests.',
  ) {
    super(403, 'CONFLICT_OF_INTEREST', 'Conflict Of Interest Violation', detail);
  }
}

export class ConflictError extends AppError {
  constructor(detail = 'The operation conflicted with existing resource state.') {
    super(409, 'CONFLICT', 'Resource Conflict', detail);
  }
}

export class OptimisticLockConflictError extends AppError {
  constructor(
    detail = 'The resource has been modified by another process. Please reload and retry.',
  ) {
    super(409, 'OPTIMISTIC_LOCK_CONFLICT', 'Optimistic Concurrency Conflict', detail);
  }
}

export class AssignmentDeadlineExpiredError extends AppError {
  constructor(detail = 'The assignment deadline has passed. New applications are not accepted.') {
    super(400, 'ASSIGNMENT_DEADLINE_EXPIRED', 'Deadline Expired', detail);
  }
}

export class InactiveTaxonomyError extends AppError {
  constructor(detail = 'The selected taxonomy category or skill is inactive.') {
    super(400, 'INACTIVE_TAXONOMY_ENTRY', 'Inactive Taxonomy', detail);
  }
}

export class UploadSizeMismatchError extends AppError {
  constructor(detail = 'Uploaded byte size does not match server-recorded asset size.') {
    super(400, 'UPLOAD_SIZE_MISMATCH', 'Upload Size Mismatch', detail);
  }
}

export class InvalidMediaStateError extends AppError {
  constructor(detail = 'Media asset is not in an acceptable state for this operation.') {
    super(400, 'INVALID_MEDIA_STATE', 'Invalid Media State', detail);
  }
}

export class UploadSessionExpiredError extends AppError {
  constructor(detail = 'The presigned upload session has expired. Please initiate a new upload.') {
    super(410, 'UPLOAD_SESSION_EXPIRED', 'Upload Session Expired', detail);
  }
}

export class MediaInUseError extends AppError {
  constructor(
    detail = 'Media asset is still attached to an active resource and cannot be deleted.',
  ) {
    super(409, 'MEDIA_IN_USE', 'Media Asset In Use', detail);
  }
}

export class UploadQuotaExceededError extends AppError {
  constructor(
    detail = 'Active or daily media upload quota exceeded. Complete or cancel pending uploads.',
  ) {
    super(429, 'UPLOAD_QUOTA_EXCEEDED', 'Upload Quota Exceeded', detail);
  }
}

export class MediaStorageUnavailableError extends AppError {
  constructor(detail = 'Object storage service is temporarily unavailable.') {
    super(503, 'MEDIA_STORAGE_UNAVAILABLE', 'Media Storage Unavailable', detail);
  }
}

export class RateLimitExceededError extends AppError {
  public readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number, detail = 'Too many requests. Please try again later.') {
    super(429, 'RATE_LIMIT_EXCEEDED', 'Rate Limit Exceeded', detail);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class RateLimiterDegradedError extends AppError {
  constructor(
    detail = 'Security-sensitive operation unavailable due to rate limiter infrastructure outage.',
  ) {
    super(503, 'RATE_LIMIT_UNAVAILABLE', 'Service Unavailable', detail);
  }
}

// ==============================================================================
// Phase 5 Messaging & Moderation Domain Errors
// ==============================================================================
// Phase 5 Messaging Errors (Re-exported from @creatorconnect/database)
// ==============================================================================

export {
  MessagingError,
  ConversationNotFoundError,
  NotConversationParticipantError,
  DuplicateClientMessageIdError,
  UserBlockedError,
  AttachmentNotFoundError,
  AttachmentNotActiveError,
  AttachmentLimitExceededError,
  SelfMessagingNotAllowedError,
  SelfBlockNotAllowedError,
  InvalidMessageCursorError,
  UserNotFoundError,
  MessageRequestNotFoundError,
  DuplicateMessageRequestError,
  MessageRequestCooldownActiveError,
  MessageRequestInvalidStateError,
  SelfMessageRequestNotAllowedError,
  MessageRequestLimitExceededError,
  InvalidMessageRequestInputError,
  MessageRequestRequiredError,
  ChatRequestPendingError,
  ChatRequestDeclinedError,
  InvalidConversationTransitionError,
} from '@creatorconnect/database';

export class SelfReportNotAllowedError extends AppError {
  constructor(detail = 'You cannot submit an abuse report against yourself.') {
    super(400, 'SELF_REPORT_NOT_ALLOWED', 'Self Report Not Allowed', detail);
  }
}

export class MessageNotFoundError extends AppError {
  constructor(detail = 'The requested message was not found.') {
    super(404, 'MESSAGE_NOT_FOUND', 'Message Not Found', detail);
  }
}

export class MessageNotEditableError extends AppError {
  constructor(detail = 'Message cannot be edited (edit window expired or message deleted).') {
    super(400, 'MESSAGE_NOT_EDITABLE', 'Message Not Editable', detail);
  }
}

export class MessageDeletedError extends AppError {
  constructor(detail = 'The message has been deleted.') {
    super(410, 'MESSAGE_DELETED', 'Message Deleted', detail);
  }
}

export {
  NotificationError,
  NotificationNotFoundError,
  InvalidNotificationCursorError,
  NotificationAccessDeniedError,
  InvalidNotificationPreferenceError,
} from '@creatorconnect/database';

// ==============================================================================
// Phase 6 Payments & Financial Ledger Domain Errors
// ==============================================================================

export class UnbalancedLedgerEntryError extends AppError {
  constructor(detail = 'Ledger transaction is unbalanced: total debits must equal total credits.') {
    super(400, 'UNBALANCED_LEDGER_TRANSACTION', 'Unbalanced Ledger Transaction', detail);
  }
}

export class InvalidLedgerAmountError extends AppError {
  constructor(detail = 'Ledger amounts must be positive integer minor units.') {
    super(400, 'INVALID_LEDGER_AMOUNT', 'Invalid Ledger Amount', detail);
  }
}

export class IdempotencyConflictError extends AppError {
  constructor(detail = 'Idempotency key reused with a different request payload.') {
    super(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency Conflict', detail);
  }
}

export class WebhookSignatureVerificationError extends AppError {
  constructor(detail = 'Webhook signature verification failed.') {
    super(400, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Webhook Signature', detail);
  }
}

export class PaymentIntentStateError extends AppError {
  constructor(detail = 'Payment intent is not in an acceptable state for this operation.') {
    super(400, 'INVALID_PAYMENT_INTENT_STATE', 'Invalid Payment Intent State', detail);
  }
}

export class PaymentProviderError extends AppError {
  constructor(detail = 'Payment provider communication or processing error.') {
    super(502, 'PAYMENT_PROVIDER_ERROR', 'Payment Provider Error', detail);
  }
}

// ==============================================================================
// Phase 6 Increment 3: Disputes, Cancellations & Financial Recovery Errors
// ==============================================================================

export class DisputeNotFoundError extends AppError {
  constructor(detail = 'Dispute not found.') {
    super(404, 'DISPUTE_NOT_FOUND', 'Dispute Not Found', detail);
  }
}

export class DisputeStateError extends AppError {
  constructor(detail = 'Operation rejected: Dispute is not in a valid state for this action.') {
    super(400, 'INVALID_DISPUTE_STATE', 'Invalid Dispute State', detail);
  }
}

export class SelfDisputeResolutionNotAllowedError extends AppError {
  constructor(
    detail = 'Administrators who are participants in a project cannot arbitrate or resolve their own dispute.',
  ) {
    super(403, 'SELF_DISPUTE_RESOLUTION_NOT_ALLOWED', 'Self Dispute Resolution Prohibited', detail);
  }
}

export class NotDisputeParticipantError extends AppError {
  constructor(detail = 'You are not an authorized participant in this dispute.') {
    super(403, 'NOT_DISPUTE_PARTICIPANT', 'Not Dispute Participant', detail);
  }
}

export class ProjectNotDisputableError extends AppError {
  constructor(detail = 'Project is not eligible for disputes in its current status.') {
    super(400, 'PROJECT_NOT_DISPUTABLE', 'Project Not Disputable', detail);
  }
}

export class DisputeAlreadyOpenError extends AppError {
  constructor(detail = 'An active dispute is already open for this project.') {
    super(409, 'DISPUTE_ALREADY_OPEN', 'Dispute Already Open', detail);
  }
}

export class CancellationNotFoundError extends AppError {
  constructor(detail = 'Cancellation request not found.') {
    super(404, 'CANCELLATION_NOT_FOUND', 'Cancellation Not Found', detail);
  }
}

export class CancellationStateError extends AppError {
  constructor(detail = 'Cancellation request is not in a valid state for this operation.') {
    super(400, 'INVALID_CANCELLATION_STATE', 'Invalid Cancellation State', detail);
  }
}

export class ProjectCancellationConflictError extends AppError {
  constructor(
    detail = 'A pending cancellation request or active dispute already exists for this project.',
  ) {
    super(409, 'PROJECT_CANCELLATION_CONFLICT', 'Cancellation Conflict', detail);
  }
}

export class RefundNotFoundError extends AppError {
  constructor(detail = 'Refund record not found.') {
    super(404, 'REFUND_NOT_FOUND', 'Refund Not Found', detail);
  }
}

export class RefundExceedsCapturableAmountError extends AppError {
  constructor(
    detail = 'Requested refund amount exceeds total refundable amount or remaining escrow balance.',
  ) {
    super(400, 'REFUND_EXCEEDS_CAPTURABLE_AMOUNT', 'Refund Exceeds Capturable Amount', detail);
  }
}

export class RefundStateError extends AppError {
  constructor(detail = 'Payment intent is not eligible for refunds in its current status.') {
    super(400, 'INVALID_REFUND_STATE', 'Invalid Refund State', detail);
  }
}

export class FinancialReconciliationRequiredError extends AppError {
  constructor(
    detail = 'Financial state requires manual reconciliation due to conflicting provider records.',
  ) {
    super(409, 'FINANCIAL_RECONCILIATION_REQUIRED', 'Financial Reconciliation Required', detail);
  }
}

export class ProjectNotReviewableError extends AppError {
  constructor(
    detail = 'Project is not eligible for reviews. Only completed projects without unresolved disputes can be reviewed.',
  ) {
    super(400, 'PROJECT_NOT_REVIEWABLE', 'Project Not Reviewable', detail);
  }
}

export class ReviewAlreadyExistsError extends AppError {
  constructor(detail = 'You have already submitted a review for this project.') {
    super(409, 'REVIEW_ALREADY_EXISTS', 'Review Already Exists', detail);
  }
}

export class ReviewNotFoundError extends AppError {
  constructor(detail = 'Review not found.') {
    super(404, 'REVIEW_NOT_FOUND', 'Review Not Found', detail);
  }
}

export class ReviewEditWindowExpiredError extends AppError {
  constructor(detail = 'Review can only be edited within 48 hours of initial publication.') {
    super(400, 'REVIEW_EDIT_WINDOW_EXPIRED', 'Review Edit Window Expired', detail);
  }
}

export class ReviewAlreadyModeratedError extends AppError {
  constructor(detail = 'Moderated or removed reviews cannot be edited.') {
    super(400, 'REVIEW_ALREADY_MODERATED', 'Review Already Moderated', detail);
  }
}

export class ReviewReportAlreadyExistsError extends AppError {
  constructor(detail = 'You have already reported this review.') {
    super(409, 'REVIEW_REPORT_ALREADY_EXISTS', 'Review Report Already Exists', detail);
  }
}

export class SelfReviewNotAllowedError extends AppError {
  constructor(detail = 'Users cannot submit reviews for themselves.') {
    super(400, 'SELF_REVIEW_NOT_ALLOWED', 'Self Review Not Allowed', detail);
  }
}

export class SelfModerationNotAllowedError extends AppError {
  constructor(
    detail = 'Administrators cannot moderate reviews in which they are a participant (conflict of interest).',
  ) {
    super(403, 'SELF_MODERATION_NOT_ALLOWED', 'Self Moderation Not Allowed', detail);
  }
}

export class NotProjectParticipantError extends AppError {
  constructor(
    detail = 'Only project participants (client or talent) are authorized to perform this operation.',
  ) {
    super(403, 'NOT_PROJECT_PARTICIPANT', 'Not Project Participant', detail);
  }
}

export class DeliverableStateError extends AppError {
  constructor(detail = 'Deliverable is not in a valid state for this operation.') {
    super(400, 'DELIVERABLE_STATE_ERROR', 'Invalid Deliverable State', detail);
  }
}

export class AttachmentScanPendingError extends AppError {
  constructor(
    detail = 'Deliverable attachment is still pending security and malware scanning. Please wait until verification completes.',
  ) {
    super(400, 'ATTACHMENT_SCAN_PENDING', 'Attachment Scan Pending', detail);
  }
}

export class AttachmentRejectedError extends AppError {
  constructor(
    detail = 'Deliverable attachment was rejected by security scanning and cannot be submitted.',
  ) {
    super(400, 'ATTACHMENT_REJECTED', 'Attachment Security Scan Failed', detail);
  }
}

export class MilestoneNotEditableError extends AppError {
  constructor(detail = 'Milestone cannot be edited after work or submissions have commenced.') {
    super(400, 'MILESTONE_NOT_EDITABLE', 'Milestone Not Editable', detail);
  }
}

export class DeliverableNotFoundError extends AppError {
  constructor(detail = 'Deliverable not found.') {
    super(404, 'DELIVERABLE_NOT_FOUND', 'Deliverable Not Found', detail);
  }
}

export class ProjectNotFoundError extends AppError {
  constructor(detail = 'Project not found.') {
    super(404, 'PROJECT_NOT_FOUND', 'Project Not Found', detail);
  }
}

// ==============================================================================
// Phase 11 Domain Errors: Saved Creators, Shortlists & Hiring Invitations
// ==============================================================================

export class ShortlistNotFoundError extends AppError {
  constructor(detail = 'Shortlist not found.') {
    super(404, 'SHORTLIST_NOT_FOUND', 'Shortlist Not Found', detail);
  }
}

export class ShortlistAlreadyExistsError extends AppError {
  constructor(detail = 'A shortlist with this name already exists for your account.') {
    super(409, 'SHORTLIST_ALREADY_EXISTS', 'Shortlist Name Conflict', detail);
  }
}

export class ShortlistMemberAlreadyExistsError extends AppError {
  constructor(detail = 'Creator is already a member of this shortlist.') {
    super(409, 'SHORTLIST_MEMBER_ALREADY_EXISTS', 'Shortlist Member Already Exists', detail);
  }
}

export class ShortlistMemberNotFoundError extends AppError {
  constructor(detail = 'Creator is not a member of this shortlist.') {
    super(404, 'SHORTLIST_MEMBER_NOT_FOUND', 'Shortlist Member Not Found', detail);
  }
}

export class InvitationNotFoundError extends AppError {
  constructor(detail = 'Invitation not found.') {
    super(404, 'INVITATION_NOT_FOUND', 'Invitation Not Found', detail);
  }
}

export class InvitationStateError extends AppError {
  constructor(detail = 'Invitation cannot be transitioned from its current state.') {
    super(400, 'INVITATION_STATE_ERROR', 'Invalid Invitation State', detail);
  }
}

export class InvitationExpiredError extends AppError {
  constructor(detail = 'Invitation has expired and can no longer be accepted or modified.') {
    super(400, 'INVITATION_EXPIRED', 'Invitation Expired', detail);
  }
}

export class CreatorNotEligibleError extends AppError {
  constructor(detail = 'Creator is not eligible for this invitation.') {
    super(400, 'CREATOR_NOT_ELIGIBLE', 'Creator Not Eligible', detail);
  }
}

export class DuplicateActiveInvitationError extends AppError {
  constructor(
    detail = 'An active pending invitation already exists for this creator on this project.',
  ) {
    super(409, 'DUPLICATE_ACTIVE_INVITATION', 'Active Invitation Exists', detail);
  }
}

// ==============================================================================
// Phase 3A: Community Errors
// ==============================================================================

export class CommunityPostNotFoundError extends AppError {
  constructor(detail = 'Community post not found.') {
    super(404, 'COMMUNITY_POST_NOT_FOUND', 'Community Post Not Found', detail);
  }
}

export class CommunityPostForbiddenError extends AppError {
  constructor(detail = 'You do not have permission to modify or delete this community post.') {
    super(403, 'COMMUNITY_POST_FORBIDDEN', 'Community Post Forbidden', detail);
  }
}

export class CommunityEventNotFoundError extends AppError {
  constructor(detail = 'Community event not found.') {
    super(404, 'COMMUNITY_EVENT_NOT_FOUND', 'Community Event Not Found', detail);
  }
}

export class CommunityEventCapacityExceededError extends AppError {
  constructor(detail = 'This event has reached maximum RSVP capacity.') {
    super(409, 'EVENT_CAPACITY_FULL', 'Event Capacity Full', detail);
  }
}

export class CommunityModerationUnauthorizedError extends AppError {
  constructor(detail = 'You must be an administrator or moderator to perform this action.') {
    super(403, 'COMMUNITY_MODERATION_UNAUTHORIZED', 'Moderation Unauthorized', detail);
  }
}

export class CommunityNotFoundError extends AppError {
  constructor(detail = 'Community not found.') {
    super(404, 'COMMUNITY_NOT_FOUND', 'Community Not Found', detail);
  }
}

export class CommunitySlugConflictError extends AppError {
  constructor(detail = 'A community with this slug already exists.') {
    super(409, 'COMMUNITY_SLUG_CONFLICT', 'Community Slug Conflict', detail);
  }
}

export class CommunityArchivedError extends AppError {
  constructor(detail = 'This community is archived or not accepting this action.') {
    super(409, 'COMMUNITY_ARCHIVED', 'Community Unavailable', detail);
  }
}

export class CommunityMembershipRequiredError extends AppError {
  constructor(detail = 'Active community membership is required for this action.') {
    super(403, 'COMMUNITY_MEMBERSHIP_REQUIRED', 'Community Membership Required', detail);
  }
}

export class CommunityMemberBannedError extends AppError {
  constructor(detail = 'You are banned from participating in this community.') {
    super(403, 'COMMUNITY_MEMBER_BANNED', 'Community Member Banned', detail);
  }
}

export class CommunityInvalidTransitionError extends AppError {
  constructor(detail = 'Requested community or membership state transition is not permitted.') {
    super(409, 'COMMUNITY_INVALID_TRANSITION', 'Invalid Community Transition', detail);
  }
}

export class CommunityCommentNotFoundError extends AppError {
  constructor(detail = 'Community comment not found.') {
    super(404, 'COMMUNITY_COMMENT_NOT_FOUND', 'Community Comment Not Found', detail);
  }
}

export class CommunityCommentForbiddenError extends AppError {
  constructor(detail = 'You do not have permission to modify or delete this comment.') {
    super(403, 'COMMUNITY_COMMENT_FORBIDDEN', 'Community Comment Forbidden', detail);
  }
}

export class CommunityEventForbiddenError extends AppError {
  constructor(detail = 'You do not have permission to modify or cancel this event.') {
    super(403, 'COMMUNITY_EVENT_FORBIDDEN', 'Community Event Forbidden', detail);
  }
}

export class CommunityEventCancelledError extends AppError {
  constructor(detail = 'This community event has been cancelled or completed.') {
    super(409, 'COMMUNITY_EVENT_CANCELLED', 'Community Event Closed', detail);
  }
}

export class InvalidCommunityCursorError extends AppError {
  constructor(detail = 'The provided pagination cursor is malformed or invalid.') {
    super(400, 'VALIDATION_ERROR', 'Invalid Pagination Cursor', detail);
  }
}

export class InvalidCommunityLinkError extends AppError {
  constructor(detail = 'The linked assignment or event is invalid for this community post.') {
    super(400, 'INVALID_COMMUNITY_LINK', 'Invalid Linked Resource', detail);
  }
}

// ==============================================================================
// Phase 3B: Support Ticketing Errors
// ==============================================================================

export class SupportTicketNotFoundError extends AppError {
  constructor(detail = 'Support ticket not found.') {
    super(404, 'SUPPORT_TICKET_NOT_FOUND', 'Support Ticket Not Found', detail);
  }
}

export class SupportTicketForbiddenError extends AppError {
  constructor(detail = 'You do not have permission to access or modify this support ticket.') {
    super(403, 'SUPPORT_TICKET_FORBIDDEN', 'Support Ticket Forbidden', detail);
  }
}

export class SupportTicketClosedError extends AppError {
  constructor(detail = 'This support ticket has been closed and cannot receive further replies.') {
    super(400, 'SUPPORT_TICKET_CLOSED', 'Support Ticket Closed', detail);
  }
}

export class SupportTicketInvalidTransitionError extends AppError {
  constructor(detail = 'The requested support ticket status transition is invalid.') {
    super(400, 'SUPPORT_TICKET_INVALID_TRANSITION', 'Invalid Ticket Status Transition', detail);
  }
}

export class SupportTicketConflictError extends AppError {
  constructor(
    detail = 'Support ticket has been modified by another actor. Please refresh and retry.',
  ) {
    super(409, 'SUPPORT_TICKET_CONFLICT', 'Support Ticket Version Conflict', detail);
  }
}

export class SupportStaffUnauthorizedError extends AppError {
  constructor(detail = 'Access restricted: Support staff authorization required.') {
    super(403, 'SUPPORT_STAFF_UNAUTHORIZED', 'Staff Authorization Required', detail);
  }
}

// ==============================================================================
// Creator Collaboration Requests Domain Errors
// ==============================================================================

export class CollabRequestNotFoundError extends AppError {
  constructor(detail = 'Creator collaboration request was not found.') {
    super(404, 'COLLAB_REQUEST_NOT_FOUND', 'Collaboration Request Not Found', detail);
  }
}

export class CollabRequestClosedError extends AppError {
  constructor(detail = 'This collaboration request is closed or paused to new interests.') {
    super(409, 'COLLAB_REQUEST_CLOSED', 'Collaboration Request Closed', detail);
  }
}

export class CollabRequestExpiredError extends AppError {
  constructor(detail = 'This collaboration request has passed its response deadline.') {
    super(410, 'COLLAB_REQUEST_EXPIRED', 'Collaboration Request Expired', detail);
  }
}

export class CollabSelfResponseForbiddenError extends AppError {
  constructor(
    detail = 'You cannot submit an interest response to your own collaboration request.',
  ) {
    super(403, 'COLLAB_SELF_RESPONSE_FORBIDDEN', 'Self-Response Forbidden', detail);
  }
}

export class CollabInterestAlreadyExistsError extends AppError {
  constructor(detail = 'You have already submitted an interest for this collaboration request.') {
    super(409, 'COLLAB_INTEREST_ALREADY_EXISTS', 'Interest Already Exists', detail);
  }
}

export class CollabInterestNotFoundError extends AppError {
  constructor(detail = 'Collaboration interest response was not found.') {
    super(404, 'COLLAB_INTEREST_NOT_FOUND', 'Collaboration Interest Not Found', detail);
  }
}

export class CollabCapacityFilledError extends AppError {
  constructor(detail = 'All required slots for this collaboration role have already been filled.') {
    super(409, 'COLLAB_CAPACITY_FILLED', 'Role Capacity Filled', detail);
  }
}

export class CollabVersionConflictError extends AppError {
  constructor(
    detail = 'Collaboration request was updated by another actor. Refresh and retry with the latest version.',
  ) {
    super(409, 'COLLAB_VERSION_CONFLICT', 'Collaboration Version Conflict', detail);
  }
}

export class CollabMediaNotAuthorizedError extends AppError {
  constructor(detail = 'One or more media assets are not owned by the caller or not ACTIVE.') {
    super(403, 'COLLAB_MEDIA_NOT_AUTHORIZED', 'Media Asset Not Authorized', detail);
  }
}

export class CollabInvalidTransitionError extends AppError {
  constructor(detail = 'Requested collaboration state transition is not permitted.') {
    super(409, 'COLLAB_INVALID_TRANSITION', 'Invalid State Transition', detail);
  }
}

// ==============================================================================
// Monetization, Entitlements, Subscriptions & Payouts Domain Errors
// ==============================================================================

export class EntitlementBlockedError extends AppError {
  public readonly extra: Record<string, unknown>;

  constructor(params: {
    featureKey: string;
    currentUsage?: number;
    limit?: number | boolean | string;
    upgradePrompt?: string;
    detail?: string;
  }) {
    super(
      403,
      'ENTITLEMENT_REQUIRED',
      'Upgrade Required',
      params.detail ||
        params.upgradePrompt ||
        `Feature '${params.featureKey}' requires an upgraded plan or higher quota.`,
    );
    this.extra = {
      featureKey: params.featureKey,
      ...(params.currentUsage !== undefined ? { currentUsage: params.currentUsage } : {}),
      ...(params.limit !== undefined ? { limit: params.limit } : {}),
      upgradePrompt:
        params.upgradePrompt ||
        'Upgrade your CreatorConnect plan to unlock higher limits and pro tools.',
    };
  }
}

export class CouponInvalidError extends AppError {
  constructor(detail = 'Promo code is invalid, expired, or not applicable to this plan.') {
    super(400, 'COUPON_INVALID', 'Invalid Promo Code', detail);
  }
}

export class CouponExhaustedError extends AppError {
  constructor(detail = 'Promo code redemption limit has been reached.') {
    super(409, 'COUPON_EXHAUSTED', 'Promo Code Exhausted', detail);
  }
}

export class PayoutInsufficientBalanceError extends AppError {
  constructor(detail = 'Requested payout amount exceeds withdrawable creator balance.') {
    super(400, 'PAYOUT_INSUFFICIENT_BALANCE', 'Insufficient Withdrawable Balance', detail);
  }
}

export class PayoutDualApprovalConflictError extends AppError {
  constructor(
    detail = 'Dual approval violation: Stage 2 approver must be a different administrator from Stage 1 approver.',
  ) {
    super(403, 'PAYOUT_DUAL_APPROVAL_CONFLICT', 'Dual Approval Violation', detail);
  }
}

export class PayoutModeLimitExceededError extends AppError {
  constructor(
    detail = 'Requested payout amount violates the limits for the selected transfer mode.',
  ) {
    super(400, 'PAYOUT_MODE_LIMIT_EXCEEDED', 'Payout Mode Limit Exceeded', detail);
  }
}

export class CommunityLimitReachedError extends AppError {
  constructor(maxHubs = 2) {
    super(
      409,
      'COMMUNITY_MEMBERSHIP_LIMIT_REACHED',
      'Community Membership Limit Reached',
      `You can hold active memberships in at most ${maxHubs} communities at a time. Leave a community first to join another.`,
    );
  }
}

export class CommunityDmBlockedError extends AppError {
  constructor(detail = 'Direct messaging is restricted for this community member.') {
    super(403, 'COMMUNITY_DM_BLOCKED', 'Direct Messaging Blocked', detail);
  }
}
