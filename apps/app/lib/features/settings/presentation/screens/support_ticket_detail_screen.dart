import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_theme.dart';
import '../../domain/entities/settings_entities.dart';
import '../controllers/settings_controllers.dart';
import '../widgets/settings_components.dart';

class SupportTicketDetailScreen extends ConsumerStatefulWidget {
  final String ticketIdOrNumber;

  const SupportTicketDetailScreen({
    super.key,
    required this.ticketIdOrNumber,
  });

  @override
  ConsumerState<SupportTicketDetailScreen> createState() =>
      _SupportTicketDetailScreenState();
}

class _SupportTicketDetailScreenState
    extends ConsumerState<SupportTicketDetailScreen> {
  final TextEditingController _replyController = TextEditingController();
  final ScrollController _scrollController = ScrollController();

  @override
  void dispose() {
    _replyController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _copyTicketNumber(String ticketNumber) async {
    await Clipboard.setData(ClipboardData(text: ticketNumber));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Copied $ticketNumber to clipboard'),
        duration: const Duration(seconds: 2),
      ),
    );
  }

  Future<void> _handleSend() async {
    final text = _replyController.text.trim();
    if (text.isEmpty) return;

    final notifier = ref.read(
      supportTicketDetailControllerProvider(widget.ticketIdOrNumber).notifier,
    );
    final ok = await notifier.sendReply(text);
    if (ok && mounted) {
      _replyController.clear();
      FocusScope.of(context).unfocus();
      if (_scrollController.hasClients) {
        await _scrollController.animateTo(
          _scrollController.position.maxScrollExtent + 120,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(
      supportTicketDetailControllerProvider(widget.ticketIdOrNumber),
    );
    final ticket = state.ticket;
    final isClosed = ticket?.status.toUpperCase() == 'CLOSED';

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded, color: AppColors.textPrimary),
          onPressed: () => Navigator.of(context).pop(),
        ),
        title: Text(
          ticket?.ticketNumber ?? 'Track Support Ticket',
          style: const TextStyle(
            color: AppColors.textPrimary,
            fontWeight: FontWeight.w900,
            fontSize: 18,
          ),
        ),
        actions: [
          IconButton(
            tooltip: 'Refresh thread',
            icon: const Icon(Icons.refresh_rounded, color: AppColors.textPrimary),
            onPressed: () => ref
                .read(
                  supportTicketDetailControllerProvider(
                    widget.ticketIdOrNumber,
                  ).notifier,
                )
                .load(),
          ),
        ],
      ),
      body: state.isLoading && ticket == null
          ? const Center(child: CircularProgressIndicator())
          : state.error != null && ticket == null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.support_agent_outlined,
                          size: 42,
                          color: AppColors.textMuted,
                        ),
                        const SizedBox(height: 12),
                        Text(
                          state.error!,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 13.5,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 14),
                        ElevatedButton(
                          onPressed: () => ref
                              .read(
                                supportTicketDetailControllerProvider(
                                  widget.ticketIdOrNumber,
                                ).notifier,
                              )
                              .load(),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.primary,
                            foregroundColor: AppColors.textPrimary,
                          ),
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  ),
                )
              : Column(
                  children: [
                    Expanded(
                      child: RefreshIndicator(
                        onRefresh: () => ref
                            .read(
                              supportTicketDetailControllerProvider(
                                widget.ticketIdOrNumber,
                              ).notifier,
                            )
                            .load(),
                        child: ListView(
                          controller: _scrollController,
                          padding: const EdgeInsets.fromLTRB(16, 8, 16, 20),
                          children: [
                            if (ticket != null) _buildHeaderCard(ticket),
                            const SizedBox(height: 18),
                            const Text(
                              'CONVERSATION THREAD',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w800,
                                color: AppColors.textSecondary,
                                letterSpacing: 0.6,
                              ),
                            ),
                            const SizedBox(height: 10),
                            if (state.messages.isEmpty)
                              const SettingsGroupCard(
                                children: [
                                  Text(
                                    'No follow-up messages yet. Send a reply below if you want to add context.',
                                    style: TextStyle(
                                      fontSize: 13,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ],
                              )
                            else
                              for (final msg in state.messages) ...[
                                _buildMessageBubble(msg),
                                const SizedBox(height: 10),
                              ],
                          ],
                        ),
                      ),
                    ),
                    _buildComposer(state, isClosed),
                  ],
                ),
    );
  }

  Widget _buildHeaderCard(SupportTicketModel ticket) {
    final badgeStyle = supportStatusColors(ticket.status);
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadii.card),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              InkWell(
                onTap: () => _copyTicketNumber(ticket.ticketNumber),
                borderRadius: BorderRadius.circular(999),
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.backgroundSecondary,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        ticket.ticketNumber,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(width: 6),
                      const Icon(
                        Icons.copy_rounded,
                        size: 13,
                        color: AppColors.textSecondary,
                      ),
                    ],
                  ),
                ),
              ),
              const Spacer(),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: badgeStyle.bg,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  supportStatusLabel(ticket.status),
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: badgeStyle.fg,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            ticket.subject,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              _metaChip(ticket.category.label),
              _metaChip('Priority: ${ticket.priority}'),
              _metaChip('Opened ${_formatDateTime(ticket.createdAt)}'),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            ticket.description,
            style: const TextStyle(
              fontSize: 13.5,
              color: AppColors.textSecondary,
              height: 1.45,
            ),
          ),
          if (ticket.resolutionSummary != null &&
              ticket.resolutionSummary!.trim().isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.success.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppColors.success.withValues(alpha: 0.3),
                ),
              ),
              child: Text(
                'Resolution: ${ticket.resolutionSummary}',
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _metaChip(String label) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.backgroundPrimary,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: const TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: AppColors.textSecondary,
        ),
      ),
    );
  }

  Widget _buildMessageBubble(SupportTicketMessageModel msg) {
    final isCustomer = msg.authorRole == 'CUSTOMER';
    final isSystem = msg.authorRole == 'SYSTEM';
    final headerLabel = isSystem
        ? 'System Update'
        : isCustomer
            ? (msg.authorName ?? 'You')
            : '${msg.authorName ?? 'Support Team'} (Staff)';

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: isCustomer
            ? AppColors.surface
            : isSystem
                ? AppColors.backgroundSecondary
                : AppColors.primary.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isCustomer
              ? AppColors.border
              : isSystem
                  ? AppColors.border
                  : AppColors.primary.withValues(alpha: 0.45),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  headerLabel,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
              Text(
                _formatDateTime(msg.createdAt),
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textMuted,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            msg.body,
            style: const TextStyle(
              fontSize: 13.5,
              color: AppColors.textPrimary,
              height: 1.4,
            ),
          ),
          if (msg.attachmentName != null && msg.attachmentName!.isNotEmpty) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: AppColors.backgroundPrimary,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: AppColors.border),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.attach_file_rounded,
                    size: 14,
                    color: AppColors.textSecondary,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    msg.attachmentSize != null
                        ? '${msg.attachmentName} (${msg.attachmentSize})'
                        : msg.attachmentName!,
                    style: const TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildComposer(SupportTicketDetailState state, bool isClosed) {
    return SafeArea(
      top: false,
      child: Container(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
        decoration: const BoxDecoration(
          color: AppColors.surface,
          border: Border(top: BorderSide(color: AppColors.border)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (state.sendError != null) ...[
              Text(
                state.sendError!,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: AppColors.error,
                ),
              ),
              const SizedBox(height: 8),
            ],
            if (isClosed)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 6),
                child: Text(
                  'This ticket is closed. Submit a new ticket if you need further help.',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textSecondary,
                  ),
                ),
              )
            else
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _replyController,
                      maxLines: 3,
                      minLines: 1,
                      decoration: InputDecoration(
                        hintText: 'Write a follow-up reply…',
                        hintStyle: const TextStyle(
                          fontSize: 13.5,
                          color: AppColors.textMuted,
                        ),
                        filled: true,
                        fillColor: AppColors.backgroundPrimary,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(AppRadii.input),
                          borderSide: const BorderSide(color: AppColors.border),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(AppRadii.input),
                          borderSide: const BorderSide(color: AppColors.border),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  ElevatedButton(
                    onPressed: state.isSending ? null : _handleSend,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: AppColors.textPrimary,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(AppRadii.button),
                      ),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 12,
                      ),
                    ),
                    child: state.isSending
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.send_rounded, size: 18),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

({Color bg, Color fg}) supportStatusColors(String status) {
  switch (status.toUpperCase()) {
    case 'RESOLVED':
      return (
        bg: AppColors.success.withValues(alpha: 0.14),
        fg: AppColors.success,
      );
    case 'CLOSED':
      return (bg: AppColors.backgroundSecondary, fg: AppColors.textSecondary);
    case 'WAITING_FOR_CUSTOMER':
      return (
        bg: AppColors.warning.withValues(alpha: 0.16),
        fg: AppColors.warning,
      );
    case 'IN_PROGRESS':
      return (
        bg: Colors.blue.withValues(alpha: 0.12),
        fg: Colors.blue.shade800,
      );
    case 'OPEN':
    default:
      return (
        bg: AppColors.primary.withValues(alpha: 0.25),
        fg: AppColors.textPrimary,
      );
  }
}

String supportStatusLabel(String status) {
  switch (status.toUpperCase()) {
    case 'IN_PROGRESS':
      return 'IN PROGRESS';
    case 'WAITING_FOR_CUSTOMER':
      return 'WAITING ON YOU';
    default:
      return status.toUpperCase();
  }
}

String _formatDateTime(DateTime dt) {
  final local = dt.toLocal();
  final d = local.day.toString().padLeft(2, '0');
  final m = local.month.toString().padLeft(2, '0');
  final y = local.year.toString();
  final hh = local.hour.toString().padLeft(2, '0');
  final mm = local.minute.toString().padLeft(2, '0');
  return '$d/$m/$y $hh:$mm';
}
