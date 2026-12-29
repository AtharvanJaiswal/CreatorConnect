import 'package:dio/dio.dart';
import '../../domain/entities/creator_collab_entities.dart';
import '../../domain/repositories/creator_collab_repository.dart';
import '../datasources/creator_collab_remote_datasource.dart';

class CreatorCollabRepositoryImpl implements CreatorCollabRepository {
  final CreatorCollabRemoteDataSource _remote;

  CreatorCollabRepositoryImpl({CreatorCollabRemoteDataSource? remote})
      : _remote = remote ?? CreatorCollabRemoteDataSource();

  @override
  Future<CollabPageResult<CollabRequestEntity>> listDiscovery(
    CollabDiscoveryFilter filter, {
    String? cursor,
    int limit = 20,
    CancelToken? cancelToken,
  }) =>
      _remote.listDiscovery(
        filter,
        cursor: cursor,
        limit: limit,
        cancelToken: cancelToken,
      );

  @override
  Future<CollabPageResult<CollabRequestEntity>> listMine({
    CollabRequestStatus? status,
    String? cursor,
    int limit = 20,
  }) =>
      _remote.listMine(status: status, cursor: cursor, limit: limit);

  @override
  Future<CollabRequestEntity> getById(String requestId) =>
      _remote.getById(requestId);

  @override
  Future<CollabRequestEntity> createRequest(
    CreateCollabRequestInput input, {
    String? idempotencyKey,
  }) =>
      _remote.createRequest(input, idempotencyKey: idempotencyKey);

  @override
  Future<CollabRequestEntity> updateRequest(
    String requestId,
    UpdateCollabRequestInput input,
  ) =>
      _remote.updateRequest(requestId, input);

  @override
  Future<CollabRequestEntity> publishRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) =>
      _remote.publishRequest(
        requestId,
        version,
        idempotencyKey: idempotencyKey,
      );

  @override
  Future<CollabRequestEntity> pauseRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) =>
      _remote.pauseRequest(
        requestId,
        version,
        idempotencyKey: idempotencyKey,
      );

  @override
  Future<CollabRequestEntity> closeRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) =>
      _remote.closeRequest(
        requestId,
        version,
        idempotencyKey: idempotencyKey,
      );

  @override
  Future<CollabRequestEntity> cancelRequest(
    String requestId, {
    required int version,
    String? reason,
    String? idempotencyKey,
  }) =>
      _remote.cancelRequest(
        requestId,
        version: version,
        reason: reason,
        idempotencyKey: idempotencyKey,
      );

  @override
  Future<CollabInterestEntity> submitInterest(
    String requestId,
    CreateCollabInterestInput input, {
    String? idempotencyKey,
  }) =>
      _remote.submitInterest(requestId, input, idempotencyKey: idempotencyKey);

  @override
  Future<CollabPageResult<CollabInterestEntity>> listInterestsForRequest(
    String requestId, {
    CollabInterestStatus? status,
    String? roleRequirementId,
    String? cursor,
    int limit = 20,
  }) =>
      _remote.listInterestsForRequest(
        requestId,
        status: status,
        roleRequirementId: roleRequirementId,
        cursor: cursor,
        limit: limit,
      );

  @override
  Future<CollabPageResult<CollabInterestEntity>> listMyInterests({
    CollabInterestStatus? status,
    String? cursor,
    int limit = 20,
  }) =>
      _remote.listMyInterests(status: status, cursor: cursor, limit: limit);

  @override
  Future<CollabInterestEntity> shortlistInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) =>
      _remote.shortlistInterest(
        requestId,
        interestId,
        note: note,
        idempotencyKey: idempotencyKey,
      );

  @override
  Future<CollabSelectInterestResult> selectInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) =>
      _remote.selectInterest(
        requestId,
        interestId,
        note: note,
        idempotencyKey: idempotencyKey,
      );

  @override
  Future<CollabInterestEntity> declineInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) =>
      _remote.declineInterest(
        requestId,
        interestId,
        note: note,
        idempotencyKey: idempotencyKey,
      );

  @override
  Future<CollabInterestEntity> withdrawInterest(
    String interestId, {
    String? idempotencyKey,
  }) =>
      _remote.withdrawInterest(interestId, idempotencyKey: idempotencyKey);
}
