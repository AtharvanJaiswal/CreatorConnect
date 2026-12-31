import 'dart:async';
import 'package:dio/dio.dart';
import '../../../../core/network/api_client.dart';
import '../../domain/entities/module_g_entities.dart';

/// Single authoritative Module G API client mapped strictly to verified backend endpoints.
/// Zero fake data, zero invented routes, minor-unit integer currency handling.
class ModuleGRemoteDataSource {
  final Dio _dio;

  // Session-scoped hydration caches to avoid redundant N+1 requests.
  String? _sessionOwnerUserId;
  final Map<String, AssignmentBrandSummary> _brandCache = {};
  final Map<String, ApplicantProfileSummary> _creatorCache = {};
  final Map<String, String> _categoryNameCache = {};

  ModuleGRemoteDataSource({Dio? dio}) : _dio = dio ?? ApiClient.createDio();

  void clearCaches() {
    _sessionOwnerUserId = null;
    _brandCache.clear();
    _creatorCache.clear();
    _categoryNameCache.clear();
  }

  // ===========================================================================
  // 1. Authenticated User & Role Context
  // ===========================================================================

  Future<UserRoleContext> getCurrentUserRoleContext({
    String? preferredActiveRole,
  }) async {
    final userRes = await _dio.get('/api/v1/users/me');
    final userMap = userRes.data is Map
        ? Map<String, dynamic>.from(userRes.data as Map)
        : <String, dynamic>{};

    final userId = (userMap['id'] ?? '').toString();
    if (userId.isNotEmpty &&
        _sessionOwnerUserId != null &&
        _sessionOwnerUserId != userId) {
      clearCaches();
    }
    if (userId.isNotEmpty) {
      _sessionOwnerUserId = userId;
    }
    final rolesRaw = userMap['roles'] as List<dynamic>? ?? const [];
    final roles = rolesRaw.map((e) => e.toString().toUpperCase()).toList();

    Map<String, dynamic> profilesMap = {};
    try {
      final profRes = await _dio.get('/api/v1/profiles/me');
      if (profRes.data is Map) {
        profilesMap = Map<String, dynamic>.from(profRes.data as Map);
      }
    } catch (_) {}

    final brandMap = profilesMap['brand'] is Map
        ? Map<String, dynamic>.from(profilesMap['brand'] as Map)
        : null;
    final hasCreator = profilesMap['creator'] is Map;
    final hasPro = profilesMap['professional'] is Map;
    final hasPod = profilesMap['podcaster'] is Map;

    final resolvedActive = (preferredActiveRole != null &&
            preferredActiveRole.trim().isNotEmpty)
        ? preferredActiveRole.trim().toUpperCase()
        : (roles.contains('BRAND') && brandMap != null
            ? 'BRAND'
            : (roles.isNotEmpty ? roles.first : 'CREATOR'));

    return UserRoleContext(
      userId: userId,
      roles: roles,
      activeRole: resolvedActive,
      brandProfileId: brandMap?['id']?.toString(),
      brandName: brandMap?['companyName']?.toString(),
      brandAvatarUrl: userMap['avatarUrl']?.toString(),
      isBrandVerified: brandMap?['isVerified'] == true,
      hasCreatorProfile: hasCreator,
      hasProfessionalProfile: hasPro,
      hasPodcasterProfile: hasPod,
    );
  }

  // ===========================================================================
  // 2. Taxonomy (Categories & Skills)
  // ===========================================================================

  Future<List<TaxonomyCategory>> getCategories() async {
    final res = await _dio.get('/api/v1/discovery/categories');
    final list = res.data is List ? res.data as List : const [];
    final cats = list
        .whereType<Map>()
        .map((e) => TaxonomyCategory.fromJson(Map<String, dynamic>.from(e)))
        .toList();
    for (final c in cats) {
      if (c.id.isNotEmpty && c.name.isNotEmpty) {
        _categoryNameCache[c.id] = c.name;
      }
    }
    return cats;
  }

  Future<List<TaxonomySkill>> getSkills() async {
    final res = await _dio.get('/api/v1/discovery/skills');
    final list = res.data is List ? res.data as List : const [];
    return list
        .whereType<Map>()
        .map((e) => TaxonomySkill.fromJson(Map<String, dynamic>.from(e)))
        .toList();
  }

  // ===========================================================================
  // 3. Discovery & Assignments (G01, G02, G03, G04, G05, G06, G07)
  // ===========================================================================

  /// GET /api/v1/discovery/assignments with cursor pagination & FTS/trigram search.
  Future<AssignmentSearchResult> searchDiscoveryAssignments(
    AssignmentSearchFilter filter, {
    String? cursor,
    int limit = 20,
    CancelToken? cancelToken,
    bool hydrateBrands = true,
  }) async {
    final res = await _dio.get(
      '/api/v1/discovery/assignments',
      queryParameters: filter.toQueryParameters(cursor: cursor, limit: limit),
      cancelToken: cancelToken,
    );
    final data = res.data is Map
        ? Map<String, dynamic>.from(res.data as Map)
        : <String, dynamic>{};
    final rawItems = data['items'] as List<dynamic>? ?? const [];
    var items = rawItems
        .whereType<Map>()
        .map((e) => AssignmentEntity.fromJson(Map<String, dynamic>.from(e)))
        .toList();

    if (hydrateBrands && items.isNotEmpty) {
      items = await _hydrateAssignmentsMetadata(items);
    }

    return AssignmentSearchResult(
      items: items,
      nextCursor: data['nextCursor'] as String?,
      hasMore: data['hasMore'] == true,
    );
  }

  /// GET /api/v1/assignments/mine (brand owner's own briefs across all statuses).
  Future<List<AssignmentEntity>> getMyBrandAssignments({
    bool hydrateCounts = true,
  }) async {
    final res = await _dio.get('/api/v1/assignments/mine');
    final raw = res.data is List ? res.data as List : const [];
    var items = raw
        .whereType<Map>()
        .map((e) => AssignmentEntity.fromJson(Map<String, dynamic>.from(e)))
        .toList();
    items = await _hydrateAssignmentsMetadata(items);

    if (hydrateCounts && items.isNotEmpty) {
      // Hydrate applicant counts from owner-authorized /api/v1/home/dashboard?role=BRAND
      // or fallback per-assignment for non-draft items when needed.
      try {
        final dashRes = await _dio.get(
          '/api/v1/home/dashboard',
          queryParameters: const {'role': 'BRAND'},
        );
        if (dashRes.data is Map) {
          final pipeline =
              (dashRes.data as Map)['campaignPipeline'] as List<dynamic>? ??
                  const [];
          final countsById = <String, int>{};
          for (final row in pipeline) {
            if (row is Map && row['id'] != null && row['appliedCount'] is num) {
              countsById[row['id'].toString()] =
                  (row['appliedCount'] as num).toInt();
            }
          }
          items = items.map((a) {
            final c = countsById[a.id];
            return c != null ? a.copyWith(applicantsCount: c) : a;
          }).toList();
        }
      } catch (_) {}
    }

    return items;
  }

  /// GET /api/v1/assignments/:id
  Future<AssignmentEntity> getAssignmentById(
    String id, {
    bool hydrateBrand = true,
  }) async {
    final res = await _dio.get('/api/v1/assignments/$id');
    final entity = AssignmentEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
    if (!hydrateBrand) return entity;
    final hydrated = await _hydrateAssignmentsMetadata([entity]);
    return hydrated.first;
  }

  /// POST /api/v1/assignments (BRAND role + BrandProfile required; creates PUBLISHED).
  Future<AssignmentEntity> createAssignment({
    required String title,
    required String description,
    String? categoryId,
    required ModuleGBudgetType budgetType,
    required int budgetMinMinor,
    required int budgetMaxMinor,
    String currency = 'INR',
    required DateTime deadline,
    required bool isRemote,
    String? location,
    List<AssignmentRequirementEntity> requirements = const [],
    String? idempotencyKey,
  }) async {
    final payload = <String, dynamic>{
      'title': title.trim(),
      'description': description.trim(),
      if (categoryId != null && categoryId.isNotEmpty) 'categoryId': categoryId,
      'budgetType': budgetType.apiValue,
      'budgetMin': budgetMinMinor,
      'budgetMax': budgetMaxMinor,
      'currency': currency.toUpperCase(),
      'deadline': deadline.toUtc().toIso8601String(),
      'isRemote': isRemote,
      if (location != null && location.trim().isNotEmpty)
        'location': location.trim(),
      if (requirements.isNotEmpty)
        'requirements': requirements.map((r) => r.toCreateJson()).toList(),
    };
    final res = await _dio.post(
      '/api/v1/assignments',
      data: payload,
      options: idempotencyKey != null && idempotencyKey.isNotEmpty
          ? Options(headers: {'Idempotency-Key': idempotencyKey})
          : null,
    );
    final created = AssignmentEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
    final hydrated = await _hydrateAssignmentsMetadata([created]);
    return hydrated.first;
  }

  /// PUT /api/v1/assignments/:id with optimistic version check (409 on mismatch).
  Future<AssignmentEntity> updateAssignment(
    String id, {
    required int version,
    String? title,
    String? description,
    String? categoryId,
    ModuleGBudgetType? budgetType,
    int? budgetMinMinor,
    int? budgetMaxMinor,
    DateTime? deadline,
    bool? isRemote,
    String? location,
  }) async {
    final payload = <String, dynamic>{
      'version': version,
      if (title != null) 'title': title.trim(),
      if (description != null) 'description': description.trim(),
      if (categoryId != null) 'categoryId': categoryId,
      if (budgetType != null) 'budgetType': budgetType.apiValue,
      if (budgetMinMinor != null) 'budgetMin': budgetMinMinor,
      if (budgetMaxMinor != null) 'budgetMax': budgetMaxMinor,
      if (deadline != null) 'deadline': deadline.toUtc().toIso8601String(),
      if (isRemote != null) 'isRemote': isRemote,
      if (location != null)
        'location': location.trim().isEmpty ? null : location.trim(),
    };
    final res = await _dio.put('/api/v1/assignments/$id', data: payload);
    final updated = AssignmentEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
    final hydrated = await _hydrateAssignmentsMetadata([updated]);
    return hydrated.first;
  }

  /// POST /api/v1/assignments/:id/publish (for existing DRAFT assignments only).
  Future<AssignmentEntity> publishAssignment(
    String id, {
    required int version,
  }) async {
    final res = await _dio.post(
      '/api/v1/assignments/$id/publish',
      data: {'version': version},
    );
    return AssignmentEntity.fromJson(Map<String, dynamic>.from(res.data as Map));
  }

  /// POST /api/v1/assignments/:id/close
  Future<AssignmentEntity> closeAssignment(
    String id, {
    required int version,
  }) async {
    final res = await _dio.post(
      '/api/v1/assignments/$id/close',
      data: {'version': version},
    );
    return AssignmentEntity.fromJson(Map<String, dynamic>.from(res.data as Map));
  }

  /// DELETE /api/v1/assignments/:id (soft-deletes an owned assignment).
  Future<void> deleteAssignment(String id) async {
    await _dio.delete('/api/v1/assignments/$id');
  }

  // ===========================================================================
  // 4. Applications (G03-B, G04-B, G08, G09)
  // ===========================================================================

  /// POST /api/v1/assignments/:id/apply
  Future<ModuleGApplicationEntity> applyToAssignment(
    String assignmentId, {
    required String coverLetter,
    required int proposedRateMinor,
    String currency = 'INR',
    int? durationDays,
  }) async {
    final res = await _dio.post(
      '/api/v1/assignments/$assignmentId/apply',
      data: {
        'coverLetter': coverLetter.trim(),
        'proposedRate': proposedRateMinor,
        'currency': currency.toUpperCase(),
        if (durationDays != null && durationDays >= 1)
          'durationDays': durationDays,
      },
    );
    return ModuleGApplicationEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  /// GET /api/v1/applications/mine
  Future<List<ModuleGApplicationEntity>> getMyApplications({
    bool hydrateAssignments = true,
  }) async {
    final res = await _dio.get('/api/v1/applications/mine');
    final list = res.data is List ? res.data as List : const [];
    var apps = list
        .whereType<Map>()
        .map((e) => ModuleGApplicationEntity.fromJson(Map<String, dynamic>.from(e)))
        .toList();

    if (hydrateAssignments && apps.isNotEmpty) {
      final uniqueAsgIds = apps.map((a) => a.assignmentId).toSet().toList();
      final asgMap = <String, AssignmentEntity>{};
      await Future.wait(
        uniqueAsgIds.map((asgId) async {
          try {
            asgMap[asgId] = await getAssignmentById(asgId);
          } catch (_) {}
        }),
      );

      // Check real projects to attach accurate projectId for ACCEPTED apps.
      final projectByAppId = <String, String>{};
      try {
        final projects = await listProjects(role: 'talent');
        for (final p in projects) {
          projectByAppId[p.applicationId] = p.id;
        }
      } catch (_) {}

      apps = apps
          .map(
            (app) => app.copyWith(
              assignment: asgMap[app.assignmentId],
              projectId: projectByAppId[app.id],
            ),
          )
          .toList();
    }

    return apps;
  }

  /// GET /api/v1/assignments/:id/applications (brand owner only)
  Future<List<ModuleGApplicationEntity>> getAssignmentApplicants(
    String assignmentId, {
    bool hydrateCreators = true,
  }) async {
    final res = await _dio.get('/api/v1/assignments/$assignmentId/applications');
    final list = res.data is List ? res.data as List : const [];
    var apps = list
        .whereType<Map>()
        .map((e) => ModuleGApplicationEntity.fromJson(Map<String, dynamic>.from(e)))
        .toList();

    if (hydrateCreators && apps.isNotEmpty) {
      final uniqueUserIds = apps.map((a) => a.applicantId).toSet().toList();
      await Future.wait(uniqueUserIds.map(getPublicCreatorSummary));
      apps = apps
          .map(
            (a) => a.copyWith(applicantProfile: _creatorCache[a.applicantId]),
          )
          .toList();
    }

    return apps;
  }

  /// GET /api/v1/applications/:id
  Future<ModuleGApplicationEntity> getApplicationById(String id) async {
    final res = await _dio.get('/api/v1/applications/$id');
    final app = ModuleGApplicationEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
    AssignmentEntity? asg;
    try {
      asg = await getAssignmentById(app.assignmentId);
    } catch (_) {}
    final creator = await getPublicCreatorSummary(app.applicantId);
    return app.copyWith(assignment: asg, applicantProfile: creator);
  }

  /// PATCH /api/v1/applications/:id/status
  Future<ModuleGApplicationEntity> updateApplicationStatus(
    String applicationId, {
    required String status, // UNDER_REVIEW | SHORTLISTED | REJECTED
    String? reason,
  }) async {
    final res = await _dio.patch(
      '/api/v1/applications/$applicationId/status',
      data: {
        'status': status,
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      },
    );
    return ModuleGApplicationEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  /// POST /api/v1/applications/:id/withdraw
  Future<ModuleGApplicationEntity> withdrawApplication(
    String applicationId,
  ) async {
    final res = await _dio.post('/api/v1/applications/$applicationId/withdraw');
    return ModuleGApplicationEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  /// POST /api/v1/assignments/:id/accept
  /// Requires application to be SHORTLISTED -> ACCEPTED with optimistic versions.
  Future<ModuleGApplicationEntity> acceptApplication({
    required String assignmentId,
    required String applicationId,
    required int expectedAssignmentVersion,
    required int expectedApplicationVersion,
  }) async {
    final res = await _dio.post(
      '/api/v1/assignments/$assignmentId/accept',
      data: {
        'applicationId': applicationId,
        'expectedVersion': expectedAssignmentVersion,
        'expectedApplicationVersion': expectedApplicationVersion,
      },
    );
    return ModuleGApplicationEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  // ===========================================================================
  // 5. Projects, Milestones & Deliverables (G10, G11, G12)
  // ===========================================================================

  Future<List<ModuleGProjectEntity>> listProjects({
    String? role, // 'client' | 'talent'
    String? status,
  }) async {
    final res = await _dio.get(
      '/api/v1/projects',
      queryParameters: {
        if (role != null) 'role': role,
        if (status != null) 'status': status,
      },
    );
    final list = res.data is List ? res.data as List : const [];
    return list
        .whereType<Map>()
        .map((e) => ModuleGProjectEntity.fromJson(Map<String, dynamic>.from(e)))
        .toList();
  }

  Future<ModuleGProjectEntity> createProject({
    required String assignmentId,
    required String applicationId,
    required String title,
    String? description,
    required int totalAmountMinor,
    String currency = 'INR',
    List<Map<String, dynamic>>? deliverables,
  }) async {
    final res = await _dio.post(
      '/api/v1/projects',
      data: {
        'assignmentId': assignmentId,
        'applicationId': applicationId,
        'title': title.trim(),
        if (description != null && description.trim().isNotEmpty)
          'description': description.trim(),
        'totalAmount': totalAmountMinor,
        'currency': currency.toUpperCase(),
        if (deliverables != null && deliverables.isNotEmpty)
          'deliverables': deliverables,
      },
    );
    return ModuleGProjectEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<ModuleGProjectEntity> getProjectById(String projectId) async {
    final res = await _dio.get('/api/v1/projects/$projectId');
    return ModuleGProjectEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<ProjectDeliverableEntity> createMilestone(
    String projectId, {
    required String title,
    String? description,
    required int amountMinor,
    DateTime? dueDate,
  }) async {
    final res = await _dio.post(
      '/api/v1/projects/$projectId/milestones',
      data: {
        'title': title.trim(),
        if (description != null && description.trim().isNotEmpty)
          'description': description.trim(),
        'amount': amountMinor,
        if (dueDate != null) 'dueDate': dueDate.toUtc().toIso8601String(),
      },
    );
    return ProjectDeliverableEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<ProjectDeliverableEntity> updateMilestone(
    String projectId,
    String deliverableId, {
    String? title,
    String? description,
    int? amountMinor,
    DateTime? dueDate,
  }) async {
    final res = await _dio.patch(
      '/api/v1/projects/$projectId/milestones/$deliverableId',
      data: {
        if (title != null) 'title': title.trim(),
        if (description != null) 'description': description.trim(),
        if (amountMinor != null) 'amount': amountMinor,
        if (dueDate != null) 'dueDate': dueDate.toUtc().toIso8601String(),
      },
    );
    return ProjectDeliverableEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<ProjectDeliverableEntity> submitDeliverable(
    String projectId,
    String deliverableId, {
    String? submittedAssetId,
    String? submissionNotes,
    String? idempotencyKey,
  }) async {
    final res = await _dio.post(
      '/api/v1/projects/$projectId/deliverables/$deliverableId/submit',
      data: {
        if (submittedAssetId != null && submittedAssetId.isNotEmpty)
          'submittedAssetId': submittedAssetId,
        if (submissionNotes != null && submissionNotes.trim().isNotEmpty)
          'submissionNotes': submissionNotes.trim(),
        if (idempotencyKey != null && idempotencyKey.isNotEmpty)
          'idempotencyKey': idempotencyKey,
      },
    );
    return ProjectDeliverableEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<ProjectDeliverableEntity> reviewDeliverable(
    String projectId,
    String deliverableId, {
    required String action, // 'APPROVE' | 'REQUEST_REVISION'
    String? notes,
    String? idempotencyKey,
  }) async {
    final res = await _dio.post(
      '/api/v1/projects/$projectId/deliverables/$deliverableId/review',
      data: {
        'action': action,
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
        if (idempotencyKey != null && idempotencyKey.isNotEmpty)
          'idempotencyKey': idempotencyKey,
      },
    );
    return ProjectDeliverableEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<List<DeliverableSubmissionEntity>> getDeliverableSubmissions(
    String projectId,
    String deliverableId,
  ) async {
    final res = await _dio.get(
      '/api/v1/projects/$projectId/deliverables/$deliverableId/submissions',
    );
    final list = res.data is List ? res.data as List : const [];
    return list
        .whereType<Map>()
        .map(
          (e) => DeliverableSubmissionEntity.fromJson(
            Map<String, dynamic>.from(e),
          ),
        )
        .toList();
  }

  Future<DeliverableAttachmentEntity> getDeliverableAttachment(
    String projectId,
    String deliverableId,
    String assetId,
  ) async {
    final res = await _dio.get(
      '/api/v1/projects/$projectId/deliverables/$deliverableId/attachments/$assetId',
    );
    return DeliverableAttachmentEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  // ===========================================================================
  // 6. Escrow & Payments (read/fund/release separated from approval)
  // ===========================================================================

  Future<EscrowBalanceEntity> getProjectEscrowBalance(String projectId) async {
    final res = await _dio.get('/api/v1/payments/projects/$projectId/escrow');
    return EscrowBalanceEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<Map<String, dynamic>> createPaymentIntent({
    required String projectId,
    String? deliverableId,
    required int amountMinor,
    String currency = 'INR',
    String provider = 'SANDBOX_MOCK',
    String? idempotencyKey,
  }) async {
    final res = await _dio.post(
      '/api/v1/payments/intents',
      data: {
        'projectId': projectId,
        if (deliverableId != null) 'deliverableId': deliverableId,
        'amount': amountMinor,
        'currency': currency.toUpperCase(),
        'provider': provider,
        if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
      },
    );
    return Map<String, dynamic>.from(res.data as Map);
  }

  Future<Map<String, dynamic>> confirmPaymentIntent(
    String intentId, {
    required String providerPaymentId,
    String? providerSignature,
  }) async {
    final res = await _dio.post(
      '/api/v1/payments/intents/$intentId/confirm',
      data: {
        'providerPaymentId': providerPaymentId,
        if (providerSignature != null) 'providerSignature': providerSignature,
      },
    );
    return Map<String, dynamic>.from(res.data as Map);
  }

  Future<({int releasedAmountMinor, String currency})> releaseProjectEscrow(
    String projectId,
  ) async {
    final res = await _dio.post(
      '/api/v1/payments/projects/$projectId/escrow/release',
    );
    final data = Map<String, dynamic>.from(res.data as Map);
    return (
      releasedAmountMinor: (data['releasedAmount'] as num?)?.toInt() ?? 0,
      currency: (data['currency'] as String? ?? 'INR').toUpperCase(),
    );
  }

  // ===========================================================================
  // 7. Cancellations & Disputes (G10, G14, G15)
  // ===========================================================================

  Future<List<ProjectCancellationEntity>> listProjectCancellations(
    String projectId,
  ) async {
    final res = await _dio.get('/api/v1/projects/$projectId/cancellations');
    final list = res.data is List ? res.data as List : const [];
    return list
        .whereType<Map>()
        .map(
          (e) => ProjectCancellationEntity.fromJson(
            Map<String, dynamic>.from(e),
          ),
        )
        .toList();
  }

  Future<ProjectCancellationEntity> requestProjectCancellation(
    String projectId, {
    required String reason,
  }) async {
    final res = await _dio.post(
      '/api/v1/projects/$projectId/cancellations',
      data: {'reason': reason.trim()},
    );
    return ProjectCancellationEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<ProjectCancellationEntity> decideProjectCancellation(
    String projectId,
    String cancellationId, {
    required String action, // APPROVE | REJECT
    String? decisionReason,
  }) async {
    final res = await _dio.post(
      '/api/v1/projects/$projectId/cancellations/$cancellationId/decide',
      data: {
        'action': action,
        if (decisionReason != null && decisionReason.trim().isNotEmpty)
          'decisionReason': decisionReason.trim(),
      },
    );
    return ProjectCancellationEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<ProjectCancellationEntity> withdrawProjectCancellation(
    String projectId,
    String cancellationId,
  ) async {
    final res = await _dio.post(
      '/api/v1/projects/$projectId/cancellations/$cancellationId/withdraw',
    );
    return ProjectCancellationEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<ModuleGDisputeEntity> openDispute({
    required String projectId,
    String? deliverableId,
    required ModuleGDisputeReason reason,
    required String description,
    List<String> evidenceMediaAssetIds = const [],
  }) async {
    final res = await _dio.post(
      '/api/v1/disputes',
      data: {
        'projectId': projectId,
        if (deliverableId != null) 'deliverableId': deliverableId,
        'reason': reason.apiValue,
        'description': description.trim(),
        if (evidenceMediaAssetIds.isNotEmpty)
          'evidenceMediaAssetIds': evidenceMediaAssetIds,
      },
    );
    return ModuleGDisputeEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<List<ModuleGDisputeEntity>> listDisputes({
    String? projectId,
    String? status,
  }) async {
    final res = await _dio.get(
      '/api/v1/disputes',
      queryParameters: {
        if (projectId != null) 'projectId': projectId,
        if (status != null) 'status': status,
      },
    );
    final list = res.data is List ? res.data as List : const [];
    return list
        .whereType<Map>()
        .map((e) => ModuleGDisputeEntity.fromJson(Map<String, dynamic>.from(e)))
        .toList();
  }

  Future<ModuleGDisputeEntity> getDisputeById(String disputeId) async {
    final res = await _dio.get('/api/v1/disputes/$disputeId');
    return ModuleGDisputeEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  Future<DisputeEvidenceEntity> addDisputeEvidence(
    String disputeId, {
    String? mediaAssetId,
    required String title,
    String? description,
  }) async {
    final res = await _dio.post(
      '/api/v1/disputes/$disputeId/evidence',
      data: {
        if (mediaAssetId != null) 'mediaAssetId': mediaAssetId,
        'title': title.trim(),
        if (description != null && description.trim().isNotEmpty)
          'description': description.trim(),
      },
    );
    return DisputeEvidenceEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  // ===========================================================================
  // 8. Reviews (G13)
  // ===========================================================================

  Future<List<ProjectReviewEntity>> getProjectReviews(String projectId) async {
    final res = await _dio.get('/api/v1/projects/$projectId/reviews');
    final list = res.data is List ? res.data as List : const [];
    return list
        .whereType<Map>()
        .map((e) => ProjectReviewEntity.fromJson(Map<String, dynamic>.from(e)))
        .toList();
  }

  Future<ProjectReviewEntity> createProjectReview(
    String projectId, {
    required int rating,
    int? communicationRating,
    int? qualityRating,
    int? adherenceRating,
    required String feedback,
  }) async {
    final res = await _dio.post(
      '/api/v1/projects/$projectId/reviews',
      data: {
        'rating': rating,
        if (communicationRating != null)
          'communicationRating': communicationRating,
        if (qualityRating != null) 'qualityRating': qualityRating,
        if (adherenceRating != null) 'adherenceRating': adherenceRating,
        'feedback': feedback.trim(),
      },
    );
    return ProjectReviewEntity.fromJson(
      Map<String, dynamic>.from(res.data as Map),
    );
  }

  // ===========================================================================
  // 9. Public Profile & Reputation Hydration Helpers
  // ===========================================================================

  Future<AssignmentBrandSummary?> getPublicBrandSummary(String brandId) async {
    if (brandId.isEmpty) return null;
    if (_brandCache.containsKey(brandId)) return _brandCache[brandId];

    try {
      final res = await _dio.get('/api/v1/profiles/public/brand/$brandId');
      if (res.data is Map) {
        final d = Map<String, dynamic>.from(res.data as Map);
        final summary = AssignmentBrandSummary(
          brandId: (d['id'] ?? brandId).toString(),
          companyName: d['companyName']?.toString(),
          avatarUrl: d['avatarUrl']?.toString(),
          industry: d['industry']?.toString(),
          isVerified: d['isVerified'] == true,
        );
        _brandCache[brandId] = summary;
        return summary;
      }
    } catch (_) {}
    return null;
  }

  Future<ApplicantProfileSummary?> getPublicCreatorSummary(
    String userId,
  ) async {
    if (userId.isEmpty) return null;
    if (_creatorCache.containsKey(userId)) return _creatorCache[userId];

    String displayName = '';
    String? avatarUrl;
    String? city;
    String? tagline;
    bool isVerified = false;
    List<String> categories = const [];
    List<String> skills = const [];
    List<Map<String, dynamic>> portfolioItems = const [];
    double? avgRating;
    int totalReviews = 0;

    try {
      final res = await _dio.get('/api/v1/profiles/public/creator/$userId');
      if (res.data is Map) {
        final d = Map<String, dynamic>.from(res.data as Map);
        displayName = (d['displayName'] ?? '').toString();
        avatarUrl = d['avatarUrl']?.toString();
        city = d['locationCity']?.toString();
        tagline = d['tagline']?.toString();
        isVerified = d['isVerified'] == true;
        final catsRaw = d['categories'] as List<dynamic>? ?? const [];
        categories = catsRaw
            .whereType<Map>()
            .map((e) => (e['name'] ?? '').toString())
            .where((e) => e.isNotEmpty)
            .toList();
        final skillsRaw = d['skills'] as List<dynamic>? ?? const [];
        skills = skillsRaw
            .whereType<Map>()
            .map((e) => (e['name'] ?? '').toString())
            .where((e) => e.isNotEmpty)
            .toList();
        final portRaw = d['portfolioItems'] as List<dynamic>? ?? const [];
        portfolioItems = portRaw
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      }
    } catch (_) {
      // Fallback to /api/v1/profile/:id if user has only PRO/PODCASTER profile
      try {
        final res = await _dio.get('/api/v1/profile/$userId');
        if (res.data is Map) {
          final d = Map<String, dynamic>.from(res.data as Map);
          displayName = (d['name'] ?? '').toString();
          avatarUrl = d['avatarUrl']?.toString();
          city = d['city']?.toString();
          isVerified = d['isVerified'] == true;
        }
      } catch (_) {}
    }

    try {
      final repRes = await _dio.get('/api/v1/users/$userId/reputation');
      if (repRes.data is Map) {
        final r = Map<String, dynamic>.from(repRes.data as Map);
        avgRating = (r['averageRating'] as num?)?.toDouble();
        totalReviews = (r['totalReviews'] as num?)?.toInt() ?? 0;
      }
    } catch (_) {}

    if (displayName.isEmpty) {
      displayName = 'Creator';
    }

    final summary = ApplicantProfileSummary(
      userId: userId,
      displayName: displayName,
      avatarUrl: avatarUrl,
      city: city,
      tagline: tagline,
      isVerified: isVerified,
      averageRating: avgRating,
      totalReviews: totalReviews,
      categories: categories,
      skills: skills,
      portfolioItems: portfolioItems,
    );
    _creatorCache[userId] = summary;
    return summary;
  }

  Future<List<AssignmentEntity>> _hydrateAssignmentsMetadata(
    List<AssignmentEntity> items,
  ) async {
    if (items.isEmpty) return items;

    if (_categoryNameCache.isEmpty &&
        items.any((a) => a.categoryId != null && a.categoryId!.isNotEmpty)) {
      try {
        await getCategories();
      } catch (_) {}
    }

    final brandIdsToFetch = items
        .map((a) => a.brandId)
        .where((id) => id.isNotEmpty && !_brandCache.containsKey(id))
        .toSet()
        .toList();

    if (brandIdsToFetch.isNotEmpty) {
      await Future.wait(brandIdsToFetch.map(getPublicBrandSummary));
    }

    return items.map((a) {
      final brandSummary = _brandCache[a.brandId];
      final catName =
          a.categoryId != null ? _categoryNameCache[a.categoryId!] : null;
      return a.copyWith(
        brand: brandSummary,
        categoryName: catName,
      );
    }).toList();
  }
}
