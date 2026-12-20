import 'dart:typed_data';
import '../entities/chat_entities.dart';

abstract class ChatRepository {
  /// Fetches conversations for either the Primary (`inbox`) or Requests (`requests`) tab
  Future<List<ConversationItem>> getConversations({
    ChatTab tab = ChatTab.primary,
    String? query,
  });

  /// Cursor-paginated conversation list for `bucket=inbox|requests|all`
  Future<PagedChatResult<ConversationItem>> getConversationsPage({
    ChatTab tab = ChatTab.primary,
    String? cursor,
    int limit = 20,
    String? query,
  }) async {
    final items = await getConversations(tab: tab, query: query);
    return PagedChatResult(items: items, nextCursor: null, hasMore: false);
  }

  /// Creates a new direct conversation or retrieves the existing one between peers
  Future<ConversationItem> createOrGetDirectConversation(String recipientId);

  /// Creates or retrieves a direct conversation with optional assignment/application context
  Future<ConversationItem> createOrGetDirectConversationDetailed(
    String recipientId, {
    String? assignmentId,
    String? applicationId,
  }) => createOrGetDirectConversation(recipientId);

  /// Fetches a single conversation item by ID
  Future<ConversationItem?> getConversation(String conversationId);

  /// Retrieves message history for a conversation
  Future<List<ChatMessage>> getMessages(
    String conversationId, {
    String? currentUserId,
    String? peerId,
    String? peerName,
    String? peerAvatar,
  });

  /// Cursor-paginated message history (`direction=prev|next`)
  Future<PagedChatResult<ChatMessage>> getMessagesPage(
    String conversationId, {
    String? cursor,
    int limit = 50,
    String direction = 'prev',
    String? currentUserId,
    String? peerId,
    String? peerName,
    String? peerAvatar,
  }) async {
    final items = await getMessages(
      conversationId,
      currentUserId: currentUserId,
      peerId: peerId,
      peerName: peerName,
      peerAvatar: peerAvatar,
    );
    return PagedChatResult(items: items, nextCursor: null, hasMore: false);
  }

  /// Sends a new message in a conversation thread
  Future<ChatMessage> sendMessage(
    String conversationId,
    String text, {
    String? clientMessageId,
    MessageAttachment? attachment,
  });

  /// Sends a message supporting multiple attachments (`mediaAssetIds`)
  Future<ChatMessage> sendMessageMulti(
    String conversationId,
    String text, {
    String? clientMessageId,
    List<MessageAttachment>? attachments,
  }) => sendMessage(
    conversationId,
    text,
    clientMessageId: clientMessageId,
    attachment: (attachments != null && attachments.isNotEmpty)
        ? attachments.first
        : null,
  );

  /// Edits an existing message within the 15-minute edit window
  Future<ChatMessage> editMessage(
    String conversationId,
    String messageId,
    String content,
  );

  /// Marks a conversation as read by the user up to sequence
  Future<void> markConversationRead(
    String conversationId, {
    required String sequence,
  });

  /// Marks a conversation as delivered up to sequence
  Future<void> markConversationDelivered(
    String conversationId, {
    required String sequence,
  });

  /// Accepts an incoming chat request / conversation (`POST /api/v1/conversations/:id/accept`)
  Future<String> acceptRequest(String requestId);

  /// Declines an incoming chat request (`POST /api/v1/conversations/:id/decline`)
  Future<void> declineRequest(String requestId, {String? reason});

  /// Declines an incoming chat request with optional immediate block
  Future<void> declineRequestWithOptions(
    String requestId, {
    String? reason,
    bool block = false,
  }) => declineRequest(requestId, reason: reason);

  /// Retrieves details for a specific message request
  Future<MessageRequestItem> getRequestDetails(String requestId);

  /// Searches eligible recipients while preventing self-targeting
  Future<List<Map<String, dynamic>>> searchRecipients(String query);

  /// Submits an introductory message request
  Future<MessageRequestItem> createMessageRequest({
    required String recipientId,
    required String initialMessage,
  });

  /// Lists inbound or outbound message requests
  Future<List<MessageRequestItem>> getMessageRequests({
    String direction = 'incoming',
    String status = 'PENDING',
  });

  /// Cancels an outgoing pending message request
  Future<void> cancelMessageRequest(String requestId);

  /// Generates a short-lived download URL for an attachment
  Future<String?> getAttachmentDownloadUrl({
    required String conversationId,
    required String attachmentId,
  });

  /// Deletes a message either locally or for everyone (DLG-E09)
  Future<void> deleteMessage(
    String conversationId,
    String messageId, {
    required bool forEveryone,
  });

  /// Permanently blocks a peer from messaging or viewing profile (DLG-E10)
  Future<void> blockUser(String targetUserId, {String? reason});

  /// Unblocks a user (`DELETE /api/v1/blocks/:id`)
  Future<void> unblockUser(String targetUserId) async {}

  /// Dispatches incident report to the Admin moderation queue (DLG-E11)
  Future<void> reportUser({
    required String targetUserId,
    required String reason,
    String? details,
    String? conversationId,
  });

  /// Dispatches a report targeting either a USER or MESSAGE with optional auto-block
  Future<void> reportIncident({
    required String targetUserId,
    required String reason,
    String? details,
    String? conversationId,
    String targetType = 'USER',
    bool blockUser = false,
  }) => reportUser(
    targetUserId: targetUserId,
    reason: reason,
    details: details,
    conversationId: conversationId,
  );

  /// Fetches bulk presence for up to 50 peer IDs (`GET /api/v1/presence`)
  Future<List<PeerPresence>> getBulkPresence(List<String> userIds) async =>
      const [];

  /// Uploads multimedia or document attachment to storage (SCR-E06, DLG-E08)
  Future<MessageAttachment> uploadAttachment(
    String filePath,
    AttachmentType type, {
    String? originalName,
    int? fileSize,
  });

  /// Uploads multimedia/document attachment reporting scan & compression progress
  Future<MessageAttachment> uploadAttachmentWithProgress(
    String filePath,
    AttachmentType type, {
    String? originalName,
    int? fileSize,
    Uint8List? fileBytes,
    void Function(AttachmentProcessingStage stage, double? progress)?
    onProgress,
  }) => uploadAttachment(
    filePath,
    type,
    originalName: originalName,
    fileSize: fileSize,
  );
}
