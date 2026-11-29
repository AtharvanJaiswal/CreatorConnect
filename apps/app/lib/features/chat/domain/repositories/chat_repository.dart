import '../entities/chat_entities.dart';

abstract class ChatRepository {
  /// Fetches conversations for either the Primary or Requests tab
  Future<List<ConversationItem>> getConversations({
    ChatTab tab = ChatTab.primary,
    String? query,
  });

  /// Creates a new direct conversation or retrieves the existing one between peers
  Future<ConversationItem> createOrGetDirectConversation(String recipientId);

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

  /// Sends a new message in a conversation thread
  Future<ChatMessage> sendMessage(
    String conversationId,
    String text, {
    String? clientMessageId,
    MessageAttachment? attachment,
  });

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

  /// Accepts an unverified / inbound message request (SCR-E02, SCR-E05) and returns conversation ID
  Future<String> acceptRequest(String requestId);

  /// Declines and discards an inbound message request (SCR-E02, SCR-E05)
  Future<void> declineRequest(String requestId, {String? reason});

  /// Retrieves details for a specific message request
  Future<MessageRequestItem> getRequestDetails(String requestId);

  /// Searches eligible recipients while preventing self-targeting
  Future<List<Map<String, dynamic>>> searchRecipients(String query);

  /// Submits an introductory message request (max 500 characters)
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

  /// Dispatches incident report to the Admin moderation queue (DLG-E11)
  Future<void> reportUser({
    required String targetUserId,
    required String reason,
    String? details,
    String? conversationId,
  });

  /// Uploads multimedia or document attachment to storage (SCR-E06, DLG-E08)
  Future<MessageAttachment> uploadAttachment(
    String filePath,
    AttachmentType type, {
    String? originalName,
    int? fileSize,
  });
}
