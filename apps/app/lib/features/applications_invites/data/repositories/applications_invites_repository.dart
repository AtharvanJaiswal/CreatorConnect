import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/network/api_client.dart';
import '../../../module_g/data/datasources/module_g_remote_datasource.dart';
import '../../../module_g/domain/entities/module_g_entities.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../domain/entities/application_entities.dart';
import '../../domain/entities/invitation_entities.dart';

final applicationsInvitesRepositoryProvider =
    Provider<ApplicationsInvitesRepository>((ref) {
  final moduleG = ref.watch(moduleGRemoteDataSourceProvider);
  return RemoteApplicationsInvitesRepository(moduleG: moduleG);
});

abstract class ApplicationsInvitesRepository {
  bool get supportsProjectContext => true;
  Future<MonthlyQuotaInfo> getMonthlyQuota();
  Future<bool> checkAlreadyApplied(String assignmentId);
  Future<ApplicationModel> submitApplication({
    required String assignmentId,
    required String assignmentTitle,
    required String brandName,
    required String location,
    required int assignmentBudget,
    required String coverLetter,
    required int proposedRate,
    required int estimatedDays,
    List<PortfolioAttachment> attachments = const [],
  });
  Future<List<ApplicationModel>> getMyApplications();
  Future<ApplicationModel?> getApplicationDetail(String id);
  Future<bool> withdrawApplication(String id);

  Future<InvitationModel> sendDirectInvite({
    required String recipientId,
    required String recipientName,
    required String recipientRole,
    String? recipientAvatarUrl,
    String? projectId,
    required String projectTitle,
    required InviteType inviteType,
    required int budgetOffered,
    required String message,
    List<String> deliverables = const [],
    int expiresInDays = 7,
  });
  Future<List<InvitationModel>> getReceivedInvites();
  Future<List<InvitationModel>> getSentInvites();
  Future<InvitationModel?> getInviteDetail(String id);
  Future<bool> acceptInvite(String id);
  Future<bool> declineInvite(String id, String? reason);
  Future<bool> cancelInvite(String id);
}

/// Real REST-backed implementation for Applications & Hiring Invitations.
class RemoteApplicationsInvitesRepository
    implements ApplicationsInvitesRepository {
  final Dio _dio;
  final ModuleGRemoteDataSource _moduleG;

  RemoteApplicationsInvitesRepository({
    Dio? dio,
    ModuleGRemoteDataSource? moduleG,
  })  : _dio = dio ?? ApiClient.createDio(),
        _moduleG = moduleG ?? ModuleGRemoteDataSource();

  @override
  bool get supportsProjectContext => true;

  @override
  Future<MonthlyQuotaInfo> getMonthlyQuota() async {
    return MonthlyQuotaInfo(
      remaining: 99,
      total: 99,
      resetDate: DateTime.now().add(const Duration(days: 30)),
      isPro: true,
    );
  }

  @override
  Future<bool> checkAlreadyApplied(String assignmentId) async {
    final mine = await _moduleG.getMyApplications(hydrateAssignments: false);
    return mine.any(
      (a) =>
          a.assignmentId == assignmentId &&
          a.status != ModuleGApplicationStatus.withdrawn,
    );
  }

  @override
  Future<ApplicationModel> submitApplication({
    required String assignmentId,
    required String assignmentTitle,
    required String brandName,
    required String location,
    required int assignmentBudget,
    required String coverLetter,
    required int proposedRate,
    required int estimatedDays,
    List<PortfolioAttachment> attachments = const [],
  }) async {
    final created = await _moduleG.applyToAssignment(
      assignmentId,
      coverLetter: coverLetter,
      proposedRateMinor: ModuleGMoney.rupeesToMinorUnits(proposedRate),
      durationDays: estimatedDays,
    );
    return _mapApplication(created);
  }

  @override
  Future<List<ApplicationModel>> getMyApplications() async {
    final list = await _moduleG.getMyApplications(hydrateAssignments: true);
    return list.map(_mapApplication).toList();
  }

  @override
  Future<ApplicationModel?> getApplicationDetail(String id) async {
    try {
      var app = await _moduleG.getApplicationById(id);
      if (app.status == ModuleGApplicationStatus.accepted &&
          app.projectId == null) {
        try {
          final projects = await _moduleG.listProjects(role: 'talent');
          for (final p in projects) {
            if (p.applicationId == app.id) {
              app = app.copyWith(projectId: p.id);
              break;
            }
          }
        } catch (_) {}
      }
      return _mapApplication(app);
    } on DioException catch (e) {
      if (e.response?.statusCode == 404 || e.response?.statusCode == 403) {
        return null;
      }
      rethrow;
    }
  }

  @override
  Future<bool> withdrawApplication(String id) async {
    await _moduleG.withdrawApplication(id);
    return true;
  }

  @override
  Future<InvitationModel> sendDirectInvite({
    required String recipientId,
    required String recipientName,
    required String recipientRole,
    String? recipientAvatarUrl,
    String? projectId,
    required String projectTitle,
    required InviteType inviteType,
    required int budgetOffered,
    required String message,
    List<String> deliverables = const [],
    int expiresInDays = 7,
  }) async {
    if (projectId == null || projectId.trim().isEmpty) {
      throw StateError(
        'Select an existing project to send a hiring invitation under the current backend.',
      );
    }
    final res = await _dio.post(
      '/api/v1/invitations',
      data: {
        'projectId': projectId.trim(),
        'creatorId': recipientId.trim(),
        if (message.trim().isNotEmpty) 'message': message.trim(),
        'expiresInDays': expiresInDays,
      },
    );
    return _mapInvitation(
      Map<String, dynamic>.from(res.data as Map),
      fallbackProjectTitle: projectTitle,
      fallbackRecipientName: recipientName,
      fallbackBudgetRupees: budgetOffered,
    );
  }

  @override
  Future<List<InvitationModel>> getReceivedInvites() async {
    final res = await _dio.get('/api/v1/invitations/received');
    final raw = res.data is List ? res.data as List : const [];
    final mapped = <InvitationModel>[];
    for (final item in raw.whereType<Map>()) {
      mapped.add(await _hydrateInvitation(Map<String, dynamic>.from(item)));
    }
    return mapped;
  }

  @override
  Future<List<InvitationModel>> getSentInvites() async {
    final res = await _dio.get('/api/v1/invitations/sent');
    final raw = res.data is List ? res.data as List : const [];
    final mapped = <InvitationModel>[];
    for (final item in raw.whereType<Map>()) {
      mapped.add(await _hydrateInvitation(Map<String, dynamic>.from(item)));
    }
    return mapped;
  }

  @override
  Future<InvitationModel?> getInviteDetail(String id) async {
    try {
      final res = await _dio.get('/api/v1/invitations/$id');
      if (res.data is Map) {
        return _hydrateInvitation(Map<String, dynamic>.from(res.data as Map));
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<bool> acceptInvite(String id) async {
    await _dio.post('/api/v1/invitations/$id/accept');
    return true;
  }

  @override
  Future<bool> declineInvite(String id, String? reason) async {
    await _dio.post(
      '/api/v1/invitations/$id/decline',
      data: {
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      },
    );
    return true;
  }

  @override
  Future<bool> cancelInvite(String id) async {
    await _dio.post('/api/v1/invitations/$id/withdraw');
    return true;
  }

  ApplicationModel _mapApplication(ModuleGApplicationEntity app) {
    final timeline = app.history
        .map(
          (h) => StatusTimelineEvent(
            title: 'Moved to ${h.toStatus.label}',
            subtitle: h.reason ?? 'Status updated',
            timestamp: ModuleGDates.formatDateTime(h.createdAt),
            isDone: true,
          ),
        )
        .toList();

    return ApplicationModel(
      id: app.id,
      assignmentId: app.assignmentId,
      assignmentTitle: app.assignment?.title ?? 'Brand Brief',
      brandName: app.assignment?.brand?.companyName ?? 'Brand Partner',
      brandAvatarUrl: app.assignment?.brand?.avatarUrl,
      location: app.assignment?.locationLabel ?? 'Remote',
      assignmentBudget: app.assignment != null
          ? ModuleGMoney.minorUnitsToRupeesInt(app.assignment!.budgetMaxMinor)
          : 0,
      applicantId: app.applicantId,
      coverLetter: app.coverLetter,
      proposedRate: ModuleGMoney.minorUnitsToRupeesInt(app.proposedRateMinor),
      currency: app.currency,
      estimatedDays: app.durationDays ?? 7,
      status: ApplicationStatus.fromString(app.status.apiValue),
      projectId: app.projectId,
      timeline: timeline,
      createdAt: app.createdAt,
      updatedAt: app.updatedAt,
    );
  }

  Future<InvitationModel> _hydrateInvitation(Map<String, dynamic> json) async {
    final projectId = (json['projectId'] ?? '').toString();
    ModuleGProjectEntity? project;
    if (json['project'] == null && projectId.isNotEmpty) {
      try {
        project = await _moduleG.getProjectById(projectId);
      } catch (_) {}
    }

    final inviterId = (json['inviterId'] ?? '').toString();
    final inviteeId = (json['inviteeId'] ?? '').toString();
    String? senderName;
    String? senderAvatar;
    String? recipientName;
    String? recipientAvatar;

    if (inviterId.isNotEmpty) {
      final brand = await _moduleG.getPublicBrandSummary(inviterId);
      if (brand != null) {
        senderName = brand.companyName;
        senderAvatar = brand.avatarUrl;
      }
    }
    if (inviteeId.isNotEmpty) {
      final creator = await _moduleG.getPublicCreatorSummary(inviteeId);
      if (creator != null) {
        recipientName = creator.displayName;
        recipientAvatar = creator.avatarUrl;
      }
    }

    return _mapInvitation(
      json,
      fallbackProjectTitle: project?.title,
      fallbackBudgetRupees: project != null
          ? ModuleGMoney.minorUnitsToRupeesInt(project.totalAmountMinor)
          : null,
      fallbackDeliverables: project?.deliverables.map((d) => d.title).toList(),
      fallbackSenderName: senderName,
      fallbackSenderAvatar: senderAvatar,
      fallbackRecipientName: recipientName,
      fallbackRecipientAvatar: recipientAvatar,
    );
  }

  InvitationModel _mapInvitation(
    Map<String, dynamic> json, {
    String? fallbackProjectTitle,
    int? fallbackBudgetRupees,
    List<String>? fallbackDeliverables,
    String? fallbackSenderName,
    String? fallbackSenderAvatar,
    String? fallbackRecipientName,
    String? fallbackRecipientAvatar,
  }) {
    final projectMap = json['project'] is Map
        ? Map<String, dynamic>.from(json['project'] as Map)
        : null;
    final budgetMinor = (projectMap?['totalAmount'] as num?)?.toInt();
    final budgetRupees = budgetMinor != null
        ? ModuleGMoney.minorUnitsToRupeesInt(budgetMinor)
        : (fallbackBudgetRupees ?? 0);
    final rawDelivs = projectMap?['deliverables'] as List<dynamic>? ?? const [];
    final deliverables = rawDelivs.isNotEmpty
        ? rawDelivs
            .whereType<Map>()
            .map((e) => (e['title'] ?? '').toString())
            .where((t) => t.isNotEmpty)
            .toList()
        : (fallbackDeliverables ?? const <String>[]);

    return InvitationModel(
      id: (json['id'] ?? '').toString(),
      projectId: (json['projectId'] ?? '').toString(),
      projectTitle:
          (projectMap?['title'] ?? fallbackProjectTitle ?? 'Hiring Project')
              .toString(),
      senderId: (json['inviterId'] ?? '').toString(),
      senderName: fallbackSenderName ?? 'Brand Partner',
      senderAvatarUrl: fallbackSenderAvatar,
      senderRole: 'Brand',
      recipientId: (json['inviteeId'] ?? '').toString(),
      recipientName: fallbackRecipientName ?? 'Creator',
      recipientAvatarUrl: fallbackRecipientAvatar,
      recipientRole: 'Creator',
      inviteType: InviteType.paidHire,
      message: (json['message'] ?? '').toString(),
      budgetOffered: budgetRupees,
      currency: (projectMap?['currency'] ?? 'INR').toString().toUpperCase(),
      deliverables: deliverables,
      status: InvitationStatus.fromString(json['status'] as String?),
      expiresAt: DateTime.tryParse((json['expiresAt'] ?? '').toString()) ??
          DateTime.now().add(const Duration(days: 7)),
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}
