import 'package:dio/dio.dart';
import '../../../../core/network/api_client.dart';
import '../../domain/entities/campaign_entities.dart';

class CampaignRemoteDataSource {
  final Dio _dio;

  CampaignRemoteDataSource({Dio? dio}) : _dio = dio ?? ApiClient.createDio();

  // ---------------------------------------------------------------------------
  // 1. Briefs / Assignments (E01, E07)
  // ---------------------------------------------------------------------------

  Future<List<CampaignBrief>> getAssignments({
    String? status,
    String? category,
    String? query,
    bool forBrand = false,
  }) async {
    final response = await _dio.get(
      '/api/v1/assignments',
      queryParameters: {
        if (status != null) 'status': status,
        if (category != null) 'category': category,
        if (query != null && query.isNotEmpty) 'q': query,
        if (forBrand) 'brandOnly': 'true',
      },
    );

    if (response.statusCode == 200 && response.data != null) {
      final data = response.data;
      final list = (data is List ? data : (data is Map && data['items'] is List ? data['items'] : [])) as List<dynamic>;
      return list.map((e) => CampaignBrief.fromJson(e as Map<String, dynamic>)).toList();
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to fetch assignments from backend',
    );
  }

  Future<CampaignBrief?> getAssignmentDetail(String id) async {
    final response = await _dio.get('/api/v1/assignments/$id');
    if (response.statusCode == 200 && response.data != null) {
      return CampaignBrief.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to fetch assignment detail: $id',
    );
  }

  Future<CampaignBrief> createAssignment(CampaignBrief brief, {bool publishImmediately = false}) async {
    final minMinor = brief.budgetMin * 100;
    final maxMinor = (brief.budgetMax > brief.budgetMin ? brief.budgetMax : brief.budgetMin) * 100;
    final parsedDeadline = DateTime.tryParse(brief.deadline) ??
        DateTime.now().add(const Duration(days: 7));
    final response = await _dio.post(
      '/api/v1/assignments',
      data: {
        'title': brief.title,
        'description': brief.description,
        if (brief.categoryId != null && brief.categoryId!.trim().isNotEmpty)
          'categoryId': brief.categoryId!.trim(),
        'budgetType': brief.budgetType.key,
        'budgetMin': minMinor,
        'budgetMax': maxMinor,
        'currency': 'INR',
        'deadline': parsedDeadline.toUtc().toIso8601String(),
        'isRemote': brief.location.trim().isEmpty ||
            brief.location.toLowerCase().contains('remote'),
        if (brief.location.trim().isNotEmpty) 'location': brief.location.trim(),
        if (brief.deliverableTypes.isNotEmpty)
          'requirements': brief.deliverableTypes
              .map((t) => {'title': t, 'isMandatory': true})
              .toList(),
      },
    );
    if (response.statusCode == 200 || response.statusCode == 201) {
      return CampaignBrief.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to create assignment on backend',
    );
  }

  Future<bool> publishAssignment(String id, {int version = 1}) async {
    final response = await _dio.post(
      '/api/v1/assignments/$id/publish',
      data: {'version': version},
    );
    return response.statusCode == 200;
  }

  Future<bool> acceptApplication(
    String briefId,
    String applicationId, {
    int expectedVersion = 1,
    int expectedApplicationVersion = 1,
    int? finalRate,
    List<MilestoneItem> milestones = const [],
  }) async {
    final response = await _dio.post(
      '/api/v1/assignments/$briefId/accept',
      data: {
        'applicationId': applicationId,
        'expectedVersion': expectedVersion,
        'expectedApplicationVersion': expectedApplicationVersion,
      },
    );
    return response.statusCode == 200;
  }

  // ---------------------------------------------------------------------------
  // 2. Applications / Proposals (E06, E08, E10, E11)
  // ---------------------------------------------------------------------------

  Future<List<ApplicationItem>> getBriefApplicants(String briefId, {String? status}) async {
    final response = await _dio.get(
      '/api/v1/assignments/$briefId/applications',
      queryParameters: {if (status != null) 'status': status},
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data;
      final list = (data is List ? data : (data is Map && data['items'] is List ? data['items'] : [])) as List<dynamic>;
      return list.map((e) => ApplicationItem.fromJson(e as Map<String, dynamic>)).toList();
    }
    return [];
  }

  Future<List<ApplicationItem>> getMyApplications({String? status}) async {
    final response = await _dio.get(
      '/api/v1/applications/me',
      queryParameters: {if (status != null) 'status': status},
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data;
      final list = (data is List ? data : (data is Map && data['items'] is List ? data['items'] : [])) as List<dynamic>;
      return list.map((e) => ApplicationItem.fromJson(e as Map<String, dynamic>)).toList();
    }
    return [];
  }

  Future<ApplicationItem?> getApplicationDetail(String id) async {
    final response = await _dio.get('/api/v1/applications/$id');
    if (response.statusCode == 200 && response.data != null) {
      return ApplicationItem.fromJson(response.data as Map<String, dynamic>);
    }
    return null;
  }

  Future<bool> submitApplication({
    required String briefId,
    required int proposedRate,
    required String coverLetter,
    required int estimatedDays,
    List<String> portfolioLinks = const [],
  }) async {
    final response = await _dio.post(
      '/api/v1/assignments/$briefId/apply',
      data: {
        'proposedRate': proposedRate * 100,
        'currency': 'INR',
        'coverLetter': coverLetter,
        'durationDays': estimatedDays,
      },
    );
    return response.statusCode == 200 || response.statusCode == 201;
  }

  Future<bool> updateApplicantStatus(
    String applicationId,
    ApplicationStatus status, {
    String? rejectionReason,
  }) async {
    final response = await _dio.patch(
      '/api/v1/applications/$applicationId/status',
      data: {
        'status': status.key,
        if (rejectionReason != null && rejectionReason.trim().isNotEmpty)
          'reason': rejectionReason.trim(),
      },
    );
    return response.statusCode == 200;
  }

  Future<bool> withdrawApplication(String applicationId) async {
    final response = await _dio.post('/api/v1/applications/$applicationId/withdraw');
    return response.statusCode == 200;
  }
}

