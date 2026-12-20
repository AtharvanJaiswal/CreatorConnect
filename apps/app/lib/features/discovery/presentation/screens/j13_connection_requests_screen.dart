import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../chat/data/datasources/chat_remote_datasource.dart';
import '../../../chat/domain/entities/chat_entities.dart';

/// J13: Message Requests (Received / Sent)
class J13ConnectionRequestsScreen extends StatefulWidget {
  const J13ConnectionRequestsScreen({super.key});

  @override
  State<J13ConnectionRequestsScreen> createState() =>
      _J13ConnectionRequestsScreenState();
}

class _J13ConnectionRequestsScreenState
    extends State<J13ConnectionRequestsScreen> {
  final ChatRemoteDataSource _remoteDataSource = ChatRemoteDataSource();

  int _activeTab = 0; // 0 = Received, 1 = Sent
  List<MessageRequestItem> _receivedRequests = [];
  List<MessageRequestItem> _sentRequests = [];
  final Set<String> _inFlightIds = <String>{};
  bool _isLoading = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadAllRequests();
  }

  String? _currentUserId() {
    try {
      return Supabase.instance.client.auth.currentUser?.id;
    } catch (_) {
      return null;
    }
  }

  String _formatTimestamp(DateTime? dt) {
    if (dt == null) return 'Recent';
    final diff = DateTime.now().difference(dt);
    if (diff.inMinutes < 1) return 'Just now';
    if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
    if (diff.inHours < 24) return '${diff.inHours}h ago';
    if (diff.inDays < 7) return '${diff.inDays}d ago';
    return '${dt.day}/${dt.month}/${dt.year}';
  }

  Future<void> _loadAllRequests() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final selfId = _currentUserId();
      final received = await _remoteDataSource.getMessageRequests(
        direction: 'incoming',
        status: 'PENDING',
      );
      final sent = await _remoteDataSource.getMessageRequests(
        direction: 'outgoing',
      );

      final filteredSent = selfId == null
          ? sent
          : sent.where((r) => r.senderId != selfId).toList();
      final filteredReceived = selfId == null
          ? received
          : received.where((r) => r.senderId != selfId).toList();

      if (mounted) {
        setState(() {
          _receivedRequests = filteredReceived;
          _sentRequests = filteredSent;
          _isLoading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isLoading = false;
          _errorMessage = 'Failed to load requests. Pull down to retry.';
        });
      }
    }
  }

  Future<void> _handleAccept(MessageRequestItem request) async {
    if (_inFlightIds.contains(request.id)) return;
    setState(() => _inFlightIds.add(request.id));
    try {
      final convId = await _remoteDataSource.acceptRequest(request.id);
      if (mounted) {
        setState(() {
          _receivedRequests.removeWhere((r) => r.id == request.id);
          _inFlightIds.remove(request.id);
        });
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Request accepted! Chat is now unlocked.'),
            backgroundColor: AppColors.success,
            behavior: SnackBarBehavior.floating,
          ),
        );
        Navigator.pushNamed(context, '/chat', arguments: convId);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _inFlightIds.remove(request.id));
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Failed to accept request: $e'),
            backgroundColor: AppColors.error,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    }
  }

  Future<void> _handleDecline(MessageRequestItem request) async {
    if (_inFlightIds.contains(request.id)) return;
    setState(() => _inFlightIds.add(request.id));
    try {
      await _remoteDataSource.declineRequest(request.id);
      if (mounted) {
        setState(() {
          _receivedRequests.removeWhere((r) => r.id == request.id);
          _inFlightIds.remove(request.id);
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
        setState(() => _inFlightIds.remove(request.id));
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Failed to decline request: $e'),
            backgroundColor: AppColors.error,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    }
  }

  Future<void> _handleCancel(MessageRequestItem request) async {
    if (_inFlightIds.contains(request.id)) return;
    setState(() => _inFlightIds.add(request.id));
    try {
      await _remoteDataSource.cancelMessageRequest(request.id);
      if (mounted) {
        setState(() {
          _sentRequests.removeWhere((r) => r.id == request.id);
          _inFlightIds.remove(request.id);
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
        setState(() => _inFlightIds.remove(request.id));
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Failed to cancel request: $e'),
            backgroundColor: AppColors.error,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final animDuration = MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : const Duration(milliseconds: 200);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.backgroundPrimary,
        elevation: 0,
        centerTitle: true,
        title: Text.rich(
          TextSpan(
            style: AppTypography.headingLarge().copyWith(
              fontSize: 21,
              fontWeight: FontWeight.w900,
              color: AppColors.textPrimary,
            ),
            children: [
              const TextSpan(text: 'Message '),
              TextSpan(
                text: 'requests',
                style: AppTypography.editorialWord(
                  fontSize: 23,
                  color: AppColors.accentGold,
                ),
              ),
            ],
          ),
        ),
      ),
      body: SafeArea(
        top: false,
        child: Column(
          children: [
            // Segmented Received / Sent Pill Switch matching HTML Page 3
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
              child: Container(
                height: 44,
                padding: const EdgeInsets.all(3.5),
                decoration: BoxDecoration(
                  color: AppColors.backgroundSecondary,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: AppColors.border, width: 1.2),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: InkWell(
                        onTap: () => setState(() => _activeTab = 0),
                        borderRadius: BorderRadius.circular(999),
                        child: AnimatedContainer(
                          duration: animDuration,
                          decoration: BoxDecoration(
                            color: _activeTab == 0
                                ? AppColors.textPrimary
                                : Colors.transparent,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          alignment: Alignment.center,
                          child: Text(
                            'Received (${_receivedRequests.length})',
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w800,
                              color: _activeTab == 0
                                  ? Colors.white
                                  : AppColors.textSecondary,
                            ),
                          ),
                        ),
                      ),
                    ),
                    Expanded(
                      child: InkWell(
                        onTap: () => setState(() => _activeTab = 1),
                        borderRadius: BorderRadius.circular(999),
                        child: AnimatedContainer(
                          duration: animDuration,
                          decoration: BoxDecoration(
                            color: _activeTab == 1
                                ? AppColors.textPrimary
                                : Colors.transparent,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          alignment: Alignment.center,
                          child: Text(
                            'Sent (${_sentRequests.length})',
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w800,
                              color: _activeTab == 1
                                  ? Colors.white
                                  : AppColors.textSecondary,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // Honest Gap Notice
            Container(
              width: double.infinity,
              decoration: BoxDecoration(
                color: AppColors.warningBg,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFEED096), width: 1.2),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
              margin: const EdgeInsets.fromLTRB(16, 2, 16, 10),
              child: const Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('ℹ️ ', style: TextStyle(fontSize: 13)),
                  Expanded(
                    child: Text(
                      'Message requests only — backed by first-contact messaging API rather than a separate collaboration-request table.',
                      style: TextStyle(
                        fontSize: 11,
                        color: Color(0xFF6E5118),
                        height: 1.4,
                      ),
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
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              _errorMessage!,
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                color: AppColors.textSecondary,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            const SizedBox(height: 12),
                            ElevatedButton(
                              onPressed: _loadAllRequests,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: AppColors.textPrimary,
                                minimumSize: const Size(120, 44),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(999),
                                ),
                              ),
                              child: const Text(
                                'Retry',
                                style: TextStyle(fontWeight: FontWeight.w800),
                              ),
                            ),
                          ],
                        ),
                      ),
                    )
                  : (_activeTab == 0 ? _buildReceivedList() : _buildSentList()),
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
            SizedBox(height: 90),
            Center(
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: 24),
                child: Column(
                  children: [
                    Text('📬', style: TextStyle(fontSize: 38)),
                    SizedBox(height: 8),
                    Text(
                      'No received requests',
                      style: TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 15,
                      ),
                    ),
                    SizedBox(height: 4),
                    Text(
                      'New collaboration introductions will appear here.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 12.5,
                      ),
                    ),
                  ],
                ),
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
          final senderRole = req.senderRole ?? 'Creator';
          final location = req.location ?? 'India';
          final busy = _inFlightIds.contains(req.id);

          return Container(
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [AppColors.tintLavender, AppColors.surface],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                stops: [0.0, 0.7],
              ),
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: const Color(0xFFD7C7FA), width: 1.4),
            ),
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    CreatorAvatarImage(
                      imageUrl: req.senderAvatar,
                      name: senderName,
                      size: 40,
                      borderRadius: 999,
                      backgroundColor: AppColors.secondary,
                      singleInitial: true,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            senderName,
                            style: const TextStyle(
                              fontWeight: FontWeight.w900,
                              fontSize: 14,
                            ),
                          ),
                          Text(
                            '$senderRole · $location · ${_formatTimestamp(req.createdAt)}',
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(11),
                  decoration: BoxDecoration(
                    color: AppColors.surface.withValues(alpha: 0.9),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.divider),
                  ),
                  child: Text(
                    req.initialMessage,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.textSecondary,
                      height: 1.42,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    alignment: WrapAlignment.spaceBetween,
                    children: [
                      OutlinedButton(
                        onPressed: busy ? null : () => _handleDecline(req),
                        style: OutlinedButton.styleFrom(
                          backgroundColor: AppColors.surface,
                          side: const BorderSide(
                            color: AppColors.error,
                            width: 1.3,
                          ),
                          foregroundColor: AppColors.error,
                          minimumSize: const Size(110, 44),
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        child: const Text(
                          'Decline',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 12,
                          ),
                        ),
                      ),
                      ElevatedButton(
                        onPressed: busy ? null : () => _handleAccept(req),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          minimumSize: const Size(150, 44),
                          padding: const EdgeInsets.symmetric(horizontal: 18),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        child: busy
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: AppColors.textPrimary,
                                ),
                              )
                            : const Text(
                                'Accept & Reply',
                                style: TextStyle(
                                  fontWeight: FontWeight.w900,
                                  fontSize: 12,
                                ),
                              ),
                      ),
                    ],
                  ),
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
            SizedBox(height: 90),
            Center(
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: 24),
                child: Column(
                  children: [
                    Text('📤', style: TextStyle(fontSize: 38)),
                    SizedBox(height: 8),
                    Text(
                      'No sent requests',
                      style: TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 15,
                      ),
                    ),
                    SizedBox(height: 4),
                    Text(
                      'Introductions you send to creators will show here.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 12.5,
                      ),
                    ),
                  ],
                ),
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
          final recipientRole = req.senderRole ?? 'Creator';
          final busy = _inFlightIds.contains(req.id);

          return Container(
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [AppColors.tintSun, AppColors.surface],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                stops: [0.0, 0.7],
              ),
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: const Color(0xFFF3CF55), width: 1.4),
            ),
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    CreatorAvatarImage(
                      imageUrl: req.senderAvatar,
                      name: recipientName,
                      size: 38,
                      borderRadius: 999,
                      backgroundColor: AppColors.primary,
                      singleInitial: true,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            recipientName,
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 13.5,
                            ),
                          ),
                          Text(
                            '$recipientRole · ${_formatTimestamp(req.createdAt)}',
                            style: const TextStyle(
                              fontSize: 11,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: req.status == 'PENDING'
                            ? AppColors.warningBg
                            : req.status == 'ACCEPTED'
                            ? AppColors.successBg
                            : AppColors.errorBg,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: req.status == 'PENDING'
                              ? const Color(0xFFF0D29C)
                              : req.status == 'ACCEPTED'
                              ? AppColors.success.withValues(alpha: 0.35)
                              : AppColors.error.withValues(alpha: 0.35),
                        ),
                      ),
                      child: Text(
                        req.status,
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: req.status == 'PENDING'
                              ? AppColors.warning
                              : req.status == 'ACCEPTED'
                              ? AppColors.success
                              : AppColors.error,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 9),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(11),
                  decoration: BoxDecoration(
                    color: AppColors.surface.withValues(alpha: 0.9),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.divider),
                  ),
                  child: Text(
                    req.initialMessage,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.textSecondary,
                      height: 1.42,
                    ),
                  ),
                ),
                if (req.status == 'PENDING') ...[
                  const SizedBox(height: 10),
                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(
                      onPressed: busy ? null : () => _handleCancel(req),
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.textSecondary,
                        minimumSize: const Size(0, 44),
                        padding: const EdgeInsets.symmetric(horizontal: 14),
                      ),
                      child: const Text(
                        'Cancel Request',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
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
