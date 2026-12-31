import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/user_avatar.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../domain/entities/chat_entities.dart';
import '../bottom_sheets/dlg_send_message_request_sheet.dart';
import '../controllers/chat_controllers.dart';
import '../widgets/conversation_tile_widget.dart';
import 'e04_chat_thread_screen.dart';

/// SCR-E01, SCR-E02, SCR-E03: Conversations List Inbox Screen
/// Primary messages inbox, quarantined message requests, and zero-state screen.
class E01ConversationsListScreen extends ConsumerStatefulWidget {
  const E01ConversationsListScreen({super.key});

  @override
  ConsumerState<E01ConversationsListScreen> createState() =>
      _E01ConversationsListScreenState();
}

class _E01ConversationsListScreenState
    extends ConsumerState<E01ConversationsListScreen> {
  final _searchCtrl = TextEditingController();
  final _searchFocusNode = FocusNode();
  bool _isSearchOpen = false;
  bool _isOpeningRecipient = false;
  Timer? _searchDebounce;
  String _requestsSubTab = 'incoming'; // 'incoming' | 'sent'

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchFocusNode.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _closeSearch() {
    _searchDebounce?.cancel();
    _searchFocusNode.unfocus();
    _searchCtrl.clear();
    ref.read(conversationsProvider.notifier).setSearchQuery(null);
    setState(() => _isSearchOpen = false);
  }

  Future<void> _showNewMessageFlow(BuildContext context) async {
    if (_isOpeningRecipient) return;
    final selectedRecipient = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetCtx) => _NewMessageRecipientPickerSheet(
        onSearch: (query) =>
            ref.read(conversationsProvider.notifier).searchRecipients(query),
      ),
    );

    if (selectedRecipient == null || !context.mounted) return;

    final recipientId = selectedRecipient['id']?.toString() ?? '';
    if (recipientId.isEmpty) return;
    final name = selectedRecipient['displayName']?.toString() ??
        (selectedRecipient['firstName'] != null
            ? '${selectedRecipient['firstName']} ${selectedRecipient['lastName'] ?? ''}'.trim()
            : selectedRecipient['name']?.toString() ?? 'Collaborator');
    final role = selectedRecipient['role']?.toString() ??
        selectedRecipient['preferredRole']?.toString() ??
        'Creator';
    final avatar = selectedRecipient['avatarUrl']?.toString();
    final isVerified = selectedRecipient['isVerified'] == true;

    _isOpeningRecipient = true;
    try {
      final repo = ref.read(chatRepositoryProvider);
      final conv = await repo.createOrGetDirectConversation(recipientId);
      if (!context.mounted) return;

      if (conv.isDeclined) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('This user declined your previous chat request.'),
            backgroundColor: AppColors.error,
          ),
        );
        return;
      }

      if (conv.isPendingRequest && conv.requestMessageCount == 0) {
        final sent = await DlgSendMessageRequestSheet.show(
          context,
          recipientId: recipientId,
          recipientName: name,
          recipientRole: role,
          recipientAvatar: avatar,
          isVerified: isVerified,
        );
        if (sent == true && mounted) {
          ref.read(conversationsProvider.notifier).loadInbox();
        }
        return;
      }

      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => E04ChatThreadScreen(
            conversationId: conv.id,
            initialPeer: conv,
          ),
        ),
      ).then((_) {
        if (mounted) ref.read(conversationsProvider.notifier).loadInbox();
      });
    } catch (e) {
      if (!context.mounted) return;
      final msg = e.toString().toLowerCase();
      if (msg.contains('blocked') || msg.contains('declined')) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.toString().split('\n').first),
            backgroundColor: AppColors.error,
          ),
        );
      } else {
        final sent = await DlgSendMessageRequestSheet.show(
          context,
          recipientId: recipientId,
          recipientName: name,
          recipientRole: role,
          recipientAvatar: avatar,
          isVerified: isVerified,
        );
        if (sent == true && mounted) {
          ref.read(conversationsProvider.notifier).loadInbox();
        }
      }
    } finally {
      _isOpeningRecipient = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(conversationsProvider);
    final notifier = ref.read(conversationsProvider.notifier);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: _isSearchOpen ? _buildSearchAppBar() : _buildNormalAppBar(),
      body: SafeArea(
        child: Column(
          children: [
            // Tabs Container: Primary vs Requests (SCR-E01 & SCR-E02)
            Container(
              color: Colors.white,
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
              child: Row(
                children: [
                  _buildPillTab(
                    title: 'Primary',
                    badgeCount: state.primaryUnreadCount,
                    isSelected: state.activeTab == ChatTab.primary,
                    onTap: () => notifier.setTab(ChatTab.primary),
                  ),
                  const SizedBox(width: 10),
                  _buildPillTab(
                    title: 'Requests',
                    badgeCount: state.requestConversations.length,
                    isSelected: state.activeTab == ChatTab.requests,
                    onTap: () => notifier.setTab(ChatTab.requests),
                  ),
                ],
              ),
            ),

            // Explanatory Banner & Sub-Tabs for Requests Quarantine (SCR-E02)
            if (state.activeTab == ChatTab.requests) ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 10,
                ),
                decoration: const BoxDecoration(
                  color: AppColors.surfaceWarm,
                  border: Border(
                    bottom: BorderSide(color: AppColors.border, width: 1),
                  ),
                ),
                child: const Row(
                  children: [
                    Icon(
                      Icons.info_outline_rounded,
                      size: 16,
                      color: AppColors.textSecondary,
                    ),
                    SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Message Requests: People you aren\'t connected with. They won\'t know you\'ve read their message until you accept.',
                        style: TextStyle(
                          fontSize: 11.5,
                          color: AppColors.textSecondary,
                          height: 1.3,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              Container(
                color: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                child: Row(
                  children: [
                    _buildSubTabChip(
                      label: 'Received (${state.requestConversations.where((c) => !c.isInitiatedBy(state.currentUserId)).length})',
                      isSelected: _requestsSubTab == 'incoming',
                      onTap: () => setState(() => _requestsSubTab = 'incoming'),
                    ),
                    const SizedBox(width: 8),
                    _buildSubTabChip(
                      label: 'Sent (${state.outgoingRequests.length + state.requestConversations.where((c) => c.isInitiatedBy(state.currentUserId)).length})',
                      isSelected: _requestsSubTab == 'sent',
                      onTap: () => setState(() => _requestsSubTab = 'sent'),
                    ),
                  ],
                ),
              ),
            ],

            // Content List / Empty State / Search Result State / Error State
            Expanded(
              child: state.isLoading
                  ? const Center(
                      child: CircularProgressIndicator(
                        color: AppColors.textPrimary,
                      ),
                    )
                  : state.errorMessage != null && state.activeItems.isEmpty
                      ? _buildErrorState(context, state.errorMessage!, notifier)
                      : state.searchQuery != null &&
                              state.searchQuery!.isNotEmpty &&
                              state.activeItems.isEmpty
                          ? _buildEmptySearchState(context, state.searchQuery!)
                          : state.activeTab == ChatTab.requests &&
                                  _requestsSubTab == 'sent'
                              ? _buildSentRequestsList(context, state, notifier)
                              : (state.activeTab == ChatTab.requests
                                      ? state.requestConversations
                                          .where((c) => !c.isInitiatedBy(state.currentUserId))
                                          .toList()
                                      : state.activeItems).isEmpty
                                  ? _buildEmptyState(context, state.activeTab)
                                  : NotificationListener<ScrollNotification>(
                                      onNotification: (scrollInfo) {
                                        if (scrollInfo.metrics.pixels >=
                                            scrollInfo.metrics.maxScrollExtent - 160) {
                                          notifier.loadMore();
                                        }
                                        return false;
                                      },
                                      child: RefreshIndicator(
                                        color: AppColors.textPrimary,
                                        onRefresh: () => notifier.loadInbox(),
                                        child: Builder(
                                          builder: (context) {
                                            final items = state.activeTab == ChatTab.requests
                                                ? state.requestConversations
                                                    .where((c) => !c.isInitiatedBy(state.currentUserId))
                                                    .toList()
                                                : state.activeItems;
                                            return ListView.builder(
                                              padding: const EdgeInsets.all(16),
                                              itemCount: items.length + (state.isLoadingMore ? 1 : 0),
                                              itemBuilder: (context, index) {
                                                if (index >= items.length) {
                                                  return const Padding(
                                                    padding: EdgeInsets.symmetric(vertical: 16),
                                                    child: Center(
                                                      child: SizedBox(
                                                        width: 22,
                                                        height: 22,
                                                        child: CircularProgressIndicator(
                                                          strokeWidth: 2,
                                                          color: AppColors.textPrimary,
                                                        ),
                                                      ),
                                                    ),
                                                  );
                                                }
                                                final item = items[index];
                                                return StaggeredEntrance(
                                                  index: index,
                                                  child: ConversationTileWidget(
                                                    conversation: item,
                                                    currentUserId: state.currentUserId,
                                                    onTap: () {
                                                      final isReqLegacy = item.isRequest &&
                                                          !item.isAccepted &&
                                                          item.requestStatus == ConversationRequestStatus.none;
                                                      Navigator.push(
                                                        context,
                                                        MaterialPageRoute(
                                                          builder: (_) => E04ChatThreadScreen(
                                                            conversationId: isReqLegacy ? null : item.id,
                                                            requestId: isReqLegacy ? item.id : null,
                                                            initialPeer: item,
                                                          ),
                                                        ),
                                                      ).then((_) {
                                                        notifier.loadInbox();
                                                      });
                                                    },
                                                    onAcceptRequest: () async {
                                                      final newConvId = await notifier.acceptRequest(item.id);
                                                      if (context.mounted) {
                                                        ScaffoldMessenger.of(context).showSnackBar(
                                                          SnackBar(
                                                            content: Text(
                                                              'Chat request from ${item.peerName} accepted! Moved to Primary.',
                                                            ),
                                                            backgroundColor: AppColors.success,
                                                          ),
                                                        );
                                                        if (newConvId.isNotEmpty) {
                                                          Navigator.push(
                                                            context,
                                                            MaterialPageRoute(
                                                              builder: (_) => E04ChatThreadScreen(
                                                                conversationId: newConvId,
                                                                initialPeer: item.copyWith(
                                                                  requestStatus: ConversationRequestStatus.accepted,
                                                                  isRequest: false,
                                                                  isAccepted: true,
                                                                ),
                                                              ),
                                                            ),
                                                          );
                                                        }
                                                      }
                                                    },
                                                    onDeclineRequest: () async {
                                                      await notifier.declineRequest(item.id);
                                                      if (context.mounted) {
                                                        ScaffoldMessenger.of(context).showSnackBar(
                                                          SnackBar(
                                                            content: Text(
                                                              'Request from ${item.peerName} declined.',
                                                            ),
                                                          ),
                                                        );
                                                      }
                                                    },
                                                  ),
                                                );
                                              },
                                            );
                                          },
                                        ),
                                      ),
                                    ),
            ),
          ],
        ),
      ),
    );
  }

  PreferredSizeWidget _buildNormalAppBar() {
    return AppBar(
      backgroundColor: Colors.white,
      elevation: 0,
      leading: IconButton(
        icon: const Icon(
          Icons.arrow_back_rounded,
          color: AppColors.textPrimary,
        ),
        onPressed: () {
          if (Navigator.canPop(context)) {
            Navigator.pop(context);
          } else {
            Navigator.pushReplacementNamed(context, '/home');
          }
        },
      ),
      title: Text(
        'Messages',
        style: AppTypography.headingMedium(color: AppColors.textPrimary),
      ),
      actions: [
        // Search button (Module E reference Page 1)
        GestureDetector(
          key: const Key('header-search-btn'),
          onTap: () {
            setState(() => _isSearchOpen = true);
            WidgetsBinding.instance.addPostFrameCallback((_) {
              _searchFocusNode.requestFocus();
            });
          },
          child: Container(
            width: 38,
            height: 38,
            decoration: const BoxDecoration(
              color: Color(0xFFF3EFE6),
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.search_rounded,
              size: 20,
              color: AppColors.textPrimary,
            ),
          ),
        ),
        const SizedBox(width: 8),

        // Plus / New Message button (Module E reference Page 1)
        GestureDetector(
          key: const Key('header-plus-btn'),
          onTap: () => _showNewMessageFlow(context),
          child: Container(
            width: 38,
            height: 38,
            decoration: const BoxDecoration(
              color: AppColors.primary,
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.add_rounded,
              size: 22,
              color: AppColors.textPrimary,
            ),
          ),
        ),
        const SizedBox(width: 16),
      ],
    );
  }

  PreferredSizeWidget _buildSearchAppBar() {
    return AppBar(
      backgroundColor: Colors.white,
      elevation: 0,
      leading: IconButton(
        icon: const Icon(Icons.arrow_back_rounded, color: AppColors.textPrimary),
        onPressed: _closeSearch,
      ),
      titleSpacing: 0,
      title: Container(
        height: 40,
        decoration: BoxDecoration(
          color: AppColors.backgroundSecondary,
          borderRadius: BorderRadius.circular(20),
        ),
        padding: const EdgeInsets.symmetric(horizontal: 12),
        child: Row(
          children: [
            const Icon(Icons.search_rounded, size: 20, color: AppColors.textMuted),
            const SizedBox(width: 8),
            Expanded(
              child: TextField(
                key: const Key('inbox-search-field'),
                controller: _searchCtrl,
                focusNode: _searchFocusNode,
                textInputAction: TextInputAction.search,
                onSubmitted: (_) => _searchFocusNode.unfocus(),
                style: const TextStyle(fontSize: 14, color: AppColors.textPrimary),
                decoration: const InputDecoration(
                  hintText: 'Search by name or role...',
                  hintStyle: TextStyle(fontSize: 13, color: AppColors.textMuted),
                  border: InputBorder.none,
                  isDense: true,
                  contentPadding: EdgeInsets.zero,
                ),
                onChanged: (val) {
                  _searchDebounce?.cancel();
                  _searchDebounce = Timer(const Duration(milliseconds: 300), () {
                    if (mounted) {
                      ref.read(conversationsProvider.notifier).setSearchQuery(
                            val.trim().isNotEmpty ? val : null,
                          );
                    }
                  });
                },
              ),
            ),
            if (_searchCtrl.text.isNotEmpty)
              GestureDetector(
                key: const Key('inbox-search-clear-btn'),
                onTap: () {
                  _searchCtrl.clear();
                  ref.read(conversationsProvider.notifier).setSearchQuery(null);
                  setState(() {});
                },
                child: const Icon(
                  Icons.close_rounded,
                  size: 18,
                  color: AppColors.textMuted,
                ),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(
          key: const Key('inbox-search-cancel-btn'),
          onPressed: _closeSearch,
          child: const Text(
            'Cancel',
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
        ),
        const SizedBox(width: 8),
      ],
    );
  }

  Widget _buildPillTab({
    required String title,
    required bool isSelected,
    required VoidCallback onTap,
    int badgeCount = 0,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOutCubic,
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
        decoration: BoxDecoration(
          color: isSelected ? const Color(0xFF1F1D1A) : const Color(0xFFF3EFE6),
          borderRadius: BorderRadius.circular(24),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              title,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w800,
                color: isSelected ? Colors.white : AppColors.textSecondary,
              ),
            ),
            if (badgeCount > 0) ...[
              const SizedBox(width: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1.5),
                decoration: BoxDecoration(
                  color: isSelected ? AppColors.primary : const Color(0xFFE5DFC9),
                  shape: BoxShape.circle,
                ),
                child: Text(
                  '$badgeCount',
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w900,
                    color: isSelected ? AppColors.textPrimary : AppColors.textSecondary,
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildSubTabChip({
    required String label,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.textPrimary : AppColors.backgroundSecondary,
          borderRadius: BorderRadius.circular(999),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            color: isSelected ? Colors.white : AppColors.textSecondary,
          ),
        ),
      ),
    );
  }

  Widget _buildEmptySearchState(BuildContext context, String query) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.all(20),
              decoration: const BoxDecoration(
                color: Color(0xFFF3EFE6),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.search_off_rounded,
                size: 44,
                color: AppColors.textMuted,
              ),
            ),
            const SizedBox(height: 18),
            const Text(
              'No conversations found',
              style: TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 16,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'No matches for "$query". Try searching by another name or role.',
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 13,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 20),
            OutlinedButton(
              onPressed: _closeSearch,
              style: OutlinedButton.styleFrom(
                side: const BorderSide(color: AppColors.border),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
              child: const Text(
                'Clear Search',
                style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.textPrimary),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSentRequestsList(
    BuildContext context,
    ConversationsState state,
    ConversationsNotifier notifier,
  ) {
    if (state.outgoingRequests.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                padding: const EdgeInsets.all(20),
                decoration: const BoxDecoration(
                  color: AppColors.backgroundSecondary,
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.outbox_rounded,
                  size: 48,
                  color: AppColors.textMuted,
                ),
              ),
              const SizedBox(height: 18),
              const Text(
                'No sent requests',
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 17,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'Introductory message requests you send to other users will appear here until accepted.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 13,
                  color: AppColors.textSecondary,
                  height: 1.4,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return RefreshIndicator(
      color: AppColors.textPrimary,
      onRefresh: () => notifier.loadInbox(),
      child: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: state.outgoingRequests.length,
        separatorBuilder: (_, __) => const SizedBox(height: 12),
        itemBuilder: (context, index) {
          final req = state.outgoingRequests[index];
          return GestureDetector(
            onTap: () => _showSentRequestDetailsSheet(context, req, notifier),
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.border, width: 1),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      UserAvatar(
                        imageUrl: req.senderAvatar,
                        name: req.senderName,
                        radius: 20,
                        backgroundColor: AppColors.backgroundSecondary,
                        textStyle: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w900,
                          color: AppColors.textPrimary,
                        ),
                        border: Border.all(color: AppColors.border, width: 1),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Flexible(
                                  child: Text(
                                    req.senderName,
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 14,
                                      color: AppColors.textPrimary,
                                    ),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                                const SizedBox(width: 6),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: AppColors.surfaceWarm,
                                    borderRadius: BorderRadius.circular(6),
                                  ),
                                  child: Text(
                                    req.senderRole ?? 'CREATOR',
                                    style: const TextStyle(
                                      fontSize: 9.5,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 2),
                            const Text(
                              'Status: Awaiting recipient approval',
                              style: TextStyle(fontSize: 11, color: AppColors.textMuted, fontWeight: FontWeight.w600),
                            ),
                          ],
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppColors.primary.withOpacity(0.2),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: const Text(
                          'PENDING',
                          style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.textPrimary),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.backgroundSecondary,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      req.initialMessage,
                      style: const TextStyle(fontSize: 12.5, color: AppColors.textPrimary, height: 1.35),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton.icon(
                      onPressed: () async {
                        await notifier.cancelRequest(req.id);
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('Message request cancelled.')),
                          );
                        }
                      },
                      icon: const Icon(Icons.cancel_outlined, size: 16, color: AppColors.error),
                      label: const Text(
                        'Cancel Request',
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.error),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  void _showSentRequestDetailsSheet(
    BuildContext context,
    MessageRequestItem req,
    ConversationsNotifier notifier,
  ) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetContext) => Container(
        padding: const EdgeInsets.all(20),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                margin: const EdgeInsets.only(bottom: 16),
                decoration: BoxDecoration(
                  color: AppColors.border,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
            Row(
              children: [
                UserAvatar(
                  imageUrl: req.senderAvatar,
                  name: req.senderName,
                  radius: 22,
                  backgroundColor: AppColors.backgroundSecondary,
                  textStyle: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w900,
                    color: AppColors.textPrimary,
                  ),
                  border: Border.all(color: AppColors.border, width: 1),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        req.senderName,
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: AppColors.textPrimary),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Sent Request • Status: ${req.status}',
                        style: const TextStyle(fontSize: 12, color: AppColors.textSecondary, fontWeight: FontWeight.w600),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            const Text(
              'Introductory Message',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.textMuted),
            ),
            const SizedBox(height: 6),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.backgroundSecondary,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                req.initialMessage,
                style: const TextStyle(fontSize: 13.5, color: AppColors.textPrimary, height: 1.4),
              ),
            ),
            const SizedBox(height: 20),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () async {
                  Navigator.pop(sheetContext);
                  await notifier.cancelRequest(req.id);
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Message request cancelled.')),
                    );
                  }
                },
                icon: const Icon(Icons.cancel_outlined, color: AppColors.error),
                label: const Text('Cancel Request', style: TextStyle(color: AppColors.error, fontWeight: FontWeight.w700)),
                style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  side: const BorderSide(color: AppColors.error),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
              ),
            ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }

  /// SCR-E03: Messages Empty State
  Widget _buildEmptyState(BuildContext context, ChatTab tab) {
    if (tab == ChatTab.requests) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                padding: const EdgeInsets.all(20),
                decoration: const BoxDecoration(
                  color: AppColors.backgroundSecondary,
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.mark_email_read_rounded,
                  size: 48,
                  color: AppColors.textMuted,
                ),
              ),
              const SizedBox(height: 18),
              const Text(
                'No message requests',
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 17,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'Direct inquiries from unverified contacts or creators will appear here for review.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 13,
                  color: AppColors.textSecondary,
                  height: 1.4,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: AppColors.primary.withOpacity(0.18),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.chat_bubble_outline_rounded,
                size: 48,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 20),
            Text(
              'No conversations yet',
              style: AppTypography.headingMedium(color: AppColors.textPrimary),
            ),
            const SizedBox(height: 8),
            Text(
              'Connect with brands, apply to briefs, or message collaborators to kick off projects.',
              textAlign: TextAlign.center,
              style: AppTypography.bodyMedium(color: AppColors.textSecondary),
            ),
            const SizedBox(height: 24),
            ElevatedButton(
              onPressed: () {
                Navigator.pushNamed(context, '/discover');
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.textPrimary,
                padding: const EdgeInsets.symmetric(
                  horizontal: 24,
                  vertical: 14,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                elevation: 0,
              ),
              child: const Text(
                'Explore Collaborators →',
                style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14.5),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildErrorState(
    BuildContext context,
    String message,
    ConversationsNotifier notifier,
  ) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: AppColors.error.withOpacity(0.12),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.cloud_off_rounded,
                size: 48,
                color: AppColors.error,
              ),
            ),
            const SizedBox(height: 18),
            const Text(
              'Messaging Server Connection Error',
              style: TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 16,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              message,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 12.5,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 20),
            ElevatedButton.icon(
              onPressed: () => notifier.loadInbox(),
              icon: const Icon(Icons.refresh_rounded, size: 18),
              label: const Text(
                'Retry Connection',
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.textPrimary,
                padding: const EdgeInsets.symmetric(
                  horizontal: 24,
                  vertical: 12,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(999),
                ),
                elevation: 0,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Modal sheet for discovering & picking a recipient to start a message request
class _NewMessageRecipientPickerSheet extends StatefulWidget {
  final Future<List<Map<String, dynamic>>> Function(String query) onSearch;

  const _NewMessageRecipientPickerSheet({
    required this.onSearch,
  });

  @override
  State<_NewMessageRecipientPickerSheet> createState() =>
      _NewMessageRecipientPickerSheetState();
}

class _NewMessageRecipientPickerSheetState
    extends State<_NewMessageRecipientPickerSheet> {
  final _pickerCtrl = TextEditingController();
  final _pickerFocusNode = FocusNode();
  List<Map<String, dynamic>> _results = [];
  bool _isLoading = false;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _pickerFocusNode.requestFocus();
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _pickerFocusNode.dispose();
    _pickerCtrl.dispose();
    super.dispose();
  }

  void _onChanged(String query) {
    _debounce?.cancel();
    final trimmed = query.trim();
    if (trimmed.isEmpty) {
      setState(() {
        _results = [];
        _isLoading = false;
      });
      return;
    }

    _debounce = Timer(const Duration(milliseconds: 300), () async {
      setState(() => _isLoading = true);
      try {
        final list = await widget.onSearch(trimmed);
        final currentUserId =
            await AuthLocalDataSource().getAuthoritativeBackendUserId() ??
            await AuthLocalDataSource().getCurrentUserId() ??
            '';
        final filtered = list.where((r) {
          final id = r['id']?.toString();
          final role = r['role']?.toString().toUpperCase() ?? '';
          if (id != null && id == currentUserId) return false;
          if (role == 'ADMIN' || role == 'SUPER_ADMIN') return false;
          return true;
        }).toList();
        if (mounted) {
          setState(() {
            _results = filtered;
            _isLoading = false;
          });
        }
      } catch (_) {
        if (mounted) setState(() => _isLoading = false);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      height: MediaQuery.of(context).size.height * 0.75,
      padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Center(
            child: Container(
              width: 38,
              height: 4,
              margin: const EdgeInsets.only(bottom: 14),
              decoration: BoxDecoration(
                color: AppColors.border,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),
          Row(
            children: [
              const Text(
                'New Message Request',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  color: AppColors.textPrimary,
                ),
              ),
              const Spacer(),
              IconButton(
                icon: const Icon(Icons.close_rounded, color: AppColors.textMuted),
                onPressed: () => Navigator.pop(context),
              ),
            ],
          ),
          const SizedBox(height: 4),
          const Text(
            'Find a creator, brand, or collaborator to send an introductory request.',
            style: TextStyle(fontSize: 12.5, color: AppColors.textSecondary),
          ),
          const SizedBox(height: 14),

          // Search input
          Container(
            height: 44,
            decoration: BoxDecoration(
              color: AppColors.backgroundSecondary,
              borderRadius: BorderRadius.circular(14),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(
              children: [
                const Icon(Icons.search_rounded, size: 20, color: AppColors.textMuted),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    key: const Key('recipient-picker-field'),
                    controller: _pickerCtrl,
                    focusNode: _pickerFocusNode,
                    style: const TextStyle(fontSize: 14, color: AppColors.textPrimary),
                    decoration: const InputDecoration(
                      hintText: 'Search by name or role...',
                      hintStyle: TextStyle(fontSize: 13, color: AppColors.textMuted),
                      border: InputBorder.none,
                      isDense: true,
                      contentPadding: EdgeInsets.zero,
                    ),
                    onChanged: _onChanged,
                  ),
                ),
                if (_pickerCtrl.text.isNotEmpty)
                  GestureDetector(
                    onTap: () {
                      _pickerCtrl.clear();
                      _onChanged('');
                    },
                    child: const Icon(Icons.close_rounded, size: 18, color: AppColors.textMuted),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 16),

          // Results / Loading / Empty
          Expanded(
            child: _isLoading
                ? const Center(
                    child: CircularProgressIndicator(color: AppColors.textPrimary),
                  )
                : _pickerCtrl.text.trim().isEmpty
                    ? Center(
                        child: Text(
                          'Type a name or role to discover collaborators',
                          style: TextStyle(fontSize: 13, color: AppColors.textMuted),
                        ),
                      )
                    : _results.isEmpty
                        ? Center(
                            child: Text(
                              'No matching collaborators found for "${_pickerCtrl.text.trim()}"',
                              textAlign: TextAlign.center,
                              style: TextStyle(fontSize: 13, color: AppColors.textMuted),
                            ),
                          )
                        : ListView.separated(
                            itemCount: _results.length,
                            separatorBuilder: (_, __) => const Divider(height: 1, color: AppColors.borderLight),
                            itemBuilder: (context, index) {
                              final item = _results[index];
                              final name = item['displayName']?.toString() ??
                                  (item['firstName'] != null
                                      ? '${item['firstName']} ${item['lastName'] ?? ''}'.trim()
                                      : item['name']?.toString() ?? 'User');
                              final role = item['role']?.toString() ??
                                  item['preferredRole']?.toString() ??
                                  'CREATOR';
                              final avatarUrl = item['avatarUrl']?.toString();
                              final isVerified = item['isVerified'] == true;

                              return ListTile(
                                contentPadding: const EdgeInsets.symmetric(vertical: 4),
                                leading: UserAvatar(
                                  imageUrl: avatarUrl,
                                  name: name,
                                  radius: 20,
                                  backgroundColor: AppColors.backgroundSecondary,
                                  textStyle: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w900,
                                    color: AppColors.textPrimary,
                                  ),
                                  border: Border.all(color: AppColors.border, width: 1),
                                ),
                                title: Row(
                                  children: [
                                    Flexible(
                                      child: Text(
                                        name,
                                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                    if (isVerified) ...[
                                      const SizedBox(width: 4),
                                      const Icon(Icons.verified_rounded, size: 14, color: AppColors.primaryDark),
                                    ],
                                  ],
                                ),
                                subtitle: Text(
                                  role,
                                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.textSecondary),
                                ),
                                trailing: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                  decoration: BoxDecoration(
                                    color: AppColors.primary,
                                    borderRadius: BorderRadius.circular(16),
                                  ),
                                  child: const Text(
                                    'Request',
                                    style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w900, color: AppColors.textPrimary),
                                  ),
                                ),
                                onTap: () => Navigator.pop(context, item),
                              );
                            },
                          ),
          ),
        ],
      ),
    );
  }
}
