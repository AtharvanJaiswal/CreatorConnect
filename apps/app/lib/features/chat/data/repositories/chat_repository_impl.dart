import '../../domain/entities/chat_entities.dart';
import '../../domain/repositories/chat_repository.dart';
import '../datasources/chat_remote_datasource.dart';

class ChatRepositoryImpl implements ChatRepository {
  final ChatRemoteDataSource _remoteDataSource;

  ChatRepositoryImpl({ChatRemoteDataSource? remoteDataSource})
      : _remoteDataSource = remoteDataSource ?? ChatRemoteDataSource();

  @override
  Future<List<ConversationItem>> getConversations({
    ChatTab tab = ChatTab.primary,
    String? query,
  }) async {
    return _remoteDataSource.getConversations(tab: tab, query: query);
  }

  @override
  Future<ConversationItem> createOrGetDirectConversation(String recipientId) async {
    return _remoteDataSource.createOrGetDirectConversation(recipientId);
  }

  @override
  Future<ConversationItem?> getConversation(String conversationId) async {
    return _remoteDataSource.getConversation(conversationId);
  }

  @override
  Future<List<ChatMessage>> getMessages(
    String conversationId, {
    String? currentUserId,
    String? peerId,
    String? peerName,
    String? peerAvatar,
  }) async {
    return _remoteDataSource.getMessages(
      conversationId,
      currentUserId: currentUserId,
      peerId: peerId,
      peerName: peerName,
      peerAvatar: peerAvatar,
    );
  }

  @override
  Future<ChatMessage> sendMessage(
    String conversationId,
    String text, {
    String? clientMessageId,
    MessageAttachment? attachment,
  }) async {
    return _remoteDataSource.sendMessage(
      conversationId,
      text,
      clientMessageId: clientMessageId,
      attachment: attachment,
    );
  }

  @override
  Future<ChatMessage> editMessage(
    String conversationId,
    String messageId,
    String content,
  ) async {
    return _remoteDataSource.editMessage(conversationId, messageId, content);
  }

  @override
  Future<void> markConversationRead(String conversationId, {required String sequence}) async {
    return _remoteDataSource.markConversationRead(conversationId, sequence: sequence);
  }

  @override
  Future<void> markConversationDelivered(String conversationId, {required String sequence}) async {
    return _remoteDataSource.markConversationDelivered(conversationId, sequence: sequence);
  }

  @override
  Future<String> acceptRequest(String requestId) async {
    return _remoteDataSource.acceptRequest(requestId);
  }

  @override
  Future<void> declineRequest(String requestId, {String? reason}) async {
    return _remoteDataSource.declineRequest(requestId, reason: reason);
  }

  @override
  Future<MessageRequestItem> getRequestDetails(String requestId) async {
    return _remoteDataSource.getRequestDetails(requestId);
  }

  @override
  Future<List<Map<String, dynamic>>> searchRecipients(String query) async {
    return _remoteDataSource.searchRecipients(query);
  }

  @override
  Future<MessageRequestItem> createMessageRequest({
    required String recipientId,
    required String initialMessage,
  }) async {
    return _remoteDataSource.createMessageRequest(
      recipientId: recipientId,
      initialMessage: initialMessage,
    );
  }

  @override
  Future<List<MessageRequestItem>> getMessageRequests({
    String direction = 'incoming',
    String status = 'PENDING',
  }) async {
    return _remoteDataSource.getMessageRequests(
      direction: direction,
      status: status,
    );
  }

  @override
  Future<void> cancelMessageRequest(String requestId) async {
    return _remoteDataSource.cancelMessageRequest(requestId);
  }

  @override
  Future<String?> getAttachmentDownloadUrl({
    required String conversationId,
    required String attachmentId,
  }) async {
    return _remoteDataSource.getAttachmentDownloadUrl(
      conversationId: conversationId,
      attachmentId: attachmentId,
    );
  }

  @override
  Future<void> deleteMessage(
    String conversationId,
    String messageId, {
    required bool forEveryone,
  }) async {
    return _remoteDataSource.deleteMessage(
      conversationId,
      messageId,
      forEveryone: forEveryone,
    );
  }

  @override
  Future<void> blockUser(String targetUserId, {String? reason}) async {
    return _remoteDataSource.blockUser(targetUserId, reason: reason);
  }

  @override
  Future<void> reportUser({
    required String targetUserId,
    required String reason,
    String? details,
    String? conversationId,
  }) async {
    return _remoteDataSource.reportUser(
      targetUserId: targetUserId,
      reason: reason,
      details: details,
      conversationId: conversationId,
    );
  }

  @override
  Future<MessageAttachment> uploadAttachment(
    String filePath,
    AttachmentType type, {
    String? originalName,
    int? fileSize,
  }) async {
    return _remoteDataSource.uploadAttachment(
      filePath,
      type,
      originalName: originalName,
      fileSize: fileSize,
    );
  }
}
