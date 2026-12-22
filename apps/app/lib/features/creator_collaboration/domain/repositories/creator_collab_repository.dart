import 'package:dio/dio.dart';
import '../entities/creator_collab_entities.dart';

abstract interface class CreatorCollabRepository {
  Future<CollabPageResult<CollabRequestEntity>> listDiscovery(
    CollabDiscoveryFilter filter, {
    String? cursor,
    int limit = 20,
    CancelToken? cancelToken,
  });

  Future<CollabPageResult<CollabRequestEntity>> listMine({
    CollabRequestStatus? status,
    String? cursor,
    int limit = 20,
  });

  Future<CollabRequestEntity> getById(String requestId);

  Future<CollabRequestEntity> createRequest(
    CreateCollabRequestInput input, {
    String? idempotencyKey,
  });

  Future<CollabRequestEntity> updateRequest(
    String requestId,
    UpdateCollabRequestInput input,
  );

  Future<CollabRequestEntity> publishRequest(String requestId, int version);

  Future<CollabRequestEntity> pauseRequest(String requestId, int version);

  Future<CollabRequestEntity> closeRequest(String requestId, int version);

  Future<CollabRequestEntity> cancelRequest(
    String requestId, {
    required int version,
    String? reason,
  });

  Future<CollabInterestEntity> submitInterest(
    String requestId,
    CreateCollabInterestInput input, {
    String? idempotencyKey,
  });

  Future<CollabPageResult<CollabInterestEntity>> listInterestsForRequest(
    String requestId, {
    CollabInterestStatus? status,
    String? roleRequirementId,
    String? cursor,
    int limit = 20,
  });

  Future<CollabPageResult<CollabInterestEntity>> listMyInterests({
    CollabInterestStatus? status,
    String? cursor,
    int limit = 20,
  });

  Future<CollabInterestEntity> shortlistInterest(
    String requestId,
    String interestId, {
    String? note,
  });

  Future<CollabSelectInterestResult> selectInterest(
    String requestId,
    String interestId, {
    String? note,
  });

  Future<CollabInterestEntity> declineInterest(
    String requestId,
    String interestId, {
    String? note,
  });

  Future<CollabInterestEntity> withdrawInterest(String interestId);
}
