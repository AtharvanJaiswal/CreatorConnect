import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../chat/data/datasources/chat_remote_datasource.dart';
import '../../../chat/domain/entities/chat_entities.dart';

/// J13: Connection Requests (Received / Sent Message Requests)
class J13ConnectionRequestsScreen extends StatefulWidget {
  const J13ConnectionRequestsScreen({super.key});

  @override
  State<J13ConnectionRequestsScreen> createState() => _J13ConnectionRequestsScreenState();
}

class _J13ConnectionRequestsScreenState extends State<J13ConnectionRequestsScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  final ChatRemoteDataSource _remoteDataSource = ChatRemoteDataSource();

  List<MessageRequestItem> _receivedRequests = [];
  List<MessageRequestItem> _sentRequests = [];
  bool _isLoading = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _loadAllRequests();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadAllRequests() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final received = await _remoteDataSource.getMessageRequests(
        direction: 'incoming',
        status: 'PENDING',
      );
      final sent = await _remoteDataSource.getMessageRequests(
        direction: 'outgoing',
      );

      if (mounted) {
        setState(() {
          _receivedRequests = received;
          _sentRequests = sent;
          _isLoading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isLoading = false;
          _errorMessage = 'Failed to load requests. Please pull to refresh.';
        });
      }
    }
  }

  Future<void> _handleAccept(MessageRequestItem request) async {
    try {
      final convId = await _remoteDataSource.acceptRequest(request.id);
      if (mounted) {
        setState(() {
          _receivedRequests.removeWhere((r) => r.id == request.id);
        });
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Request accepted! Chat is now unlocked.'),
            backgroundColor: AppColors.success,
            behavior: SnackBarBehavior.floating,
          ),
        );
        Navigator.pushNamed(context, '/conversations/thread', arguments: convId);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Failed to accept request: $e'),
            backgroundColor: AppColors.error,
          ),
        );
      }
    }
  }

  Future<void> _handleDecline(MessageRequestItem request) async {
    try {
      await _remoteDataSource.declineRequest(request.id);
      if (mounted) {
        setState(() {
          _receivedRequests.removeWhere((r) => r.id == request.id);
        });
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Request declined.'),
            backgroundColor: AppColors.textPrimary,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Failed to decline request: $e'),
            backgroundColor: AppColors.error,
          ),
        );
      }
    }
  }

  Future<void> _handleCancel(MessageRequestItem request) async {
    try {
      await _remoteDataSource.cancelMessageRequest(request.id);
      if (mounted) {
        setState(() {
          _sentRequests.removeWhere((r) => r.id == request.id);
        });
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Request cancelled.'),
            backgroundColor: AppColors.textPrimary,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Failed to cancel request: $e'),
            backgroundColor: AppColors.error,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        title: Text(
          'Requests',
          style: AppTypography.headingLarge().copyWith(fontSize: 16),
        ),
        bottom: TabBar(
          controller: _tabController,
          labelColor: AppColors.textPrimary,
          unselectedLabelColor: AppColors.textMuted,
          labelStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
          indicatorColor: AppColors.textPrimary,
          indicatorWeight: 2.5,
          tabs: [
            Tab(text: 'Received (${_receivedRequests.length})'),
            Tab(text: 'Sent (${_sentRequests.length})'),
          ],
        ),
      ),
      body: SafeArea(
        child: Column(
          children: [
            // Amber Gap Notice Box
            Container(
              width: double.infinity,
              decoration: BoxDecoration(
                color: const Color(0xFFFFF9E6),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFFFE082), width: 1.2),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              margin: const EdgeInsets.fromLTRB(16, 12, 16, 8),
              child: const Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('ℹ️ ', style: TextStyle(fontSize: 13)),
                  Expanded(
                    child: Text(
                      'Message requests only — a persistent collaboration-request lifecycle (accept/decline/status) was not confirmed in the backend. This screen shows first-contact message requests as returned by the messaging API.',
                      style: TextStyle(fontSize: 10.5, color: Color(0xFF6B4E00), height: 1.4),
                    ),
                  ),
                ],
              ),
            ),

            Expanded(
              child: _isLoading
                  ? const Center(
                      child: CircularProgressIndicator(color: AppColors.primary),
                    )
                  : _errorMessage != null
                      ? Center(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(_errorMessage!, style: const TextStyle(color: AppColors.textMuted)),
                              const SizedBox(height: 10),
                              ElevatedButton(
                                onPressed: _loadAllRequests,
                                style: ElevatedButton.styleFrom(backgroundColor: AppColors.primary),
                                child: const Text('Retry', style: TextStyle(color: AppColors.textPrimary)),
                              ),
                            ],
                          ),
                        )
                      : TabBarView(
                          controller: _tabController,
                          children: [
                            _buildReceivedList(),
                            _buildSentList(),
                          ],
                        ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildReceivedList() {
    if (_receivedRequests.isEmpty) {
      return RefreshIndicator(
        onRefresh: _loadAllRequests,
        child: ListView(
          children: const [
            SizedBox(height: 100),
            Center(
              child: Column(
                children: [
                  Text('📬', style: TextStyle(fontSize: 36)),
                  SizedBox(height: 8),
                  Text('No received requests', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                  SizedBox(height: 4),
                  Text('New collaboration introductions will appear here.', style: TextStyle(color: AppColors.textMuted, fontSize: 11)),
                ],
              ),
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadAllRequests,
      child: ListView.builder(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        itemCount: _receivedRequests.length,
        itemBuilder: (context, index) {
          final req = _receivedRequests[index];
          final senderName = req.senderName;
          final senderAvatar = req.senderAvatar;
          final senderRole = req.senderRole ?? 'Creator';
          final location = req.location ?? 'India';

          return Container(
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.border, width: 1.5),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.03),
                  blurRadius: 8,
                  offset: const Offset(0, 3),
                ),
              ],
            ),
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    CircleAvatar(
                      radius: 20,
                      backgroundColor: AppColors.primary,
                      backgroundImage: senderAvatar != null && senderAvatar.isNotEmpty
                          ? NetworkImage(senderAvatar)
                          : null,
                      child: senderAvatar == null || senderAvatar.isEmpty
                          ? Text(
                              senderName.isNotEmpty ? senderName[0].toUpperCase() : '?',
                              style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.textPrimary),
                            )
                          : null,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(senderName, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13)),
                          Text(
                            '$senderRole · $location',
                            style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.backgroundPrimary,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    req.initialMessage,
                    style: const TextStyle(fontSize: 11.5, color: AppColors.textSecondary, height: 1.4),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      flex: 1,
                      child: OutlinedButton(
                        onPressed: () => _handleDecline(req),
                        style: OutlinedButton.styleFrom(
                          side: const BorderSide(color: AppColors.error, width: 1.2),
                          foregroundColor: AppColors.error,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                          padding: const EdgeInsets.symmetric(vertical: 9),
                        ),
                        child: const Text('Decline', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 11)),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      flex: 2,
                      child: ElevatedButton(
                        onPressed: () => _handleAccept(req),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                          padding: const EdgeInsets.symmetric(vertical: 9),
                        ),
                        child: const Text('Accept & Reply', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 11)),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _buildSentList() {
    if (_sentRequests.isEmpty) {
      return RefreshIndicator(
        onRefresh: _loadAllRequests,
        child: ListView(
          children: const [
            SizedBox(height: 100),
            Center(
              child: Column(
                children: [
                  Text('📤', style: TextStyle(fontSize: 36)),
                  SizedBox(height: 8),
                  Text('No sent requests', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                  SizedBox(height: 4),
                  Text('Introductions you send to creators will show here.', style: TextStyle(color: AppColors.textMuted, fontSize: 11)),
                ],
              ),
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadAllRequests,
      child: ListView.builder(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        itemCount: _sentRequests.length,
        itemBuilder: (context, index) {
          final req = _sentRequests[index];
          final recipientName = req.senderName;
          final recipientAvatar = req.senderAvatar;
          final recipientRole = req.senderRole ?? 'Creator';

          return Container(
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.border, width: 1.5),
            ),
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    CircleAvatar(
                      radius: 18,
                      backgroundColor: AppColors.primary,
                      backgroundImage: recipientAvatar != null && recipientAvatar.isNotEmpty
                          ? NetworkImage(recipientAvatar)
                          : null,
                      child: recipientAvatar == null || recipientAvatar.isEmpty
                          ? Text(
                              recipientName.isNotEmpty ? recipientName[0].toUpperCase() : '?',
                              style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.textPrimary),
                            )
                          : null,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(recipientName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                          Text(recipientRole, style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted)),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: req.status == 'PENDING'
                            ? const Color(0xFFFFF9E6)
                            : req.status == 'ACCEPTED'
                                ? const Color(0xFFE8F8F0)
                                : const Color(0xFFFFEBE8),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: req.status == 'PENDING'
                              ? const Color(0xFFFFD54F)
                              : req.status == 'ACCEPTED'
                                  ? const Color(0xFF52C41A)
                                  : const Color(0xFFFFA39E),
                        ),
                      ),
                      child: Text(
                        req.status,
                        style: TextStyle(
                          fontSize: 9,
                          fontWeight: FontWeight.w800,
                          color: req.status == 'PENDING'
                              ? const Color(0xFF8A6700)
                              : req.status == 'ACCEPTED'
                                  ? const Color(0xFF237804)
                                  : const Color(0xFFCF1322),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.backgroundPrimary,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    req.initialMessage,
                    style: const TextStyle(fontSize: 11.5, color: AppColors.textSecondary, height: 1.4),
                  ),
                ),
                if (req.status == 'PENDING') ...[
                  const SizedBox(height: 10),
                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(
                      onPressed: () => _handleCancel(req),
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.textMuted,
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      ),
                      child: const Text('Cancel Request', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                    ),
                  ),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}
