import 'dart:async';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import '../../../../core/network/api_client.dart';
import '../../domain/entities/portfolio_entities.dart';

class MediaUploadRemoteDataSource {
  final Dio _apiDio;
  final Dio _rawDio;

  MediaUploadRemoteDataSource({Dio? apiDio, Dio? rawDio})
      : _apiDio = apiDio ?? ApiClient.createDio(),
        _rawDio = rawDio ?? Dio();

  /// Resolves the authenticated CreatorConnect internal user UUID (never Supabase Auth sub).
  Future<String?> fetchAuthenticatedInternalUserId() async {
    final response = await _apiDio.get('/api/v1/users/me');
    if (response.statusCode == 200 && response.data is Map) {
      final data = Map<String, dynamic>.from(response.data as Map);
      return data['id'] as String?;
    }
    return null;
  }

  /// Step 1: POST /api/v1/media/uploads/initiate
  /// Requests a purpose-bound presigned S3 PUT URL and upload session.
  Future<Map<String, dynamic>> initiateUpload({
    required String originalName,
    required String mimeType,
    required int byteSize,
    required MediaType mediaType,
    String purpose = 'PORTFOLIO_IMAGE',
    String? portfolioId,
    String? checksumSha256,
  }) async {
    final response = await _apiDio.post(
      '/api/v1/media/uploads/initiate',
      data: {
        'originalName': originalName,
        'mimeType': mimeType,
        'byteSize': byteSize,
        'mediaType': mediaType.value,
        'purpose': purpose,
        if (portfolioId != null) 'portfolioId': portfolioId,
        if (checksumSha256 != null) 'checksumSha256': checksumSha256,
      },
    );

    if (response.statusCode == 200 && response.data is Map) {
      return Map<String, dynamic>.from(response.data as Map);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to initiate secure S3 upload',
    );
  }

  /// Backward-compatible wrapper delegating to initiateUpload.
  Future<Map<String, dynamic>> requestUploadUrl({
    required String originalName,
    required String mimeType,
    required int byteSize,
    required MediaType mediaType,
    String purpose = 'PORTFOLIO_IMAGE',
    String? portfolioId,
  }) =>
      initiateUpload(
        originalName: originalName,
        mimeType: mimeType,
        byteSize: byteSize,
        mediaType: mediaType,
        purpose: purpose,
        portfolioId: portfolioId,
      );

  /// Step 2: Binary PUT directly to presigned S3 URL
  Future<void> uploadBinaryBytes({
    required String uploadUrl,
    required Uint8List bytes,
    required String mimeType,
    Map<String, String>? requiredHeaders,
    void Function(int sentBytes, int totalBytes)? onProgress,
    CancelToken? cancelToken,
  }) async {
    final headers = <String, dynamic>{
      'content-type': mimeType,
      'content-length': bytes.length.toString(),
      if (requiredHeaders != null)
        for (final entry in requiredHeaders.entries)
          entry.key.toLowerCase(): entry.value,
    }..removeWhere((key, _) => key == 'authorization');

    final response = await _rawDio.put(
      uploadUrl,
      data: Stream.fromIterable([bytes]),
      options: Options(
        headers: headers,
        extra: const {'skip_auth': true},
      ),
      onSendProgress: onProgress,
      cancelToken: cancelToken,
    );

    if (response.statusCode != 200 && response.statusCode != 204) {
      throw DioException(
        requestOptions: response.requestOptions,
        response: response,
        error: 'Direct storage upload failed with status ${response.statusCode}',
      );
    }
  }

  /// Step 3: POST /api/v1/media/uploads/:uploadId/complete
  /// Idempotently verifies object presence/size/type and enqueues scanning & processing.
  Future<MediaAsset> confirmUpload(String uploadId, {String? checksumSha256}) async {
    final response = await _apiDio.post(
      '/api/v1/media/uploads/$uploadId/complete',
      data: {
        if (checksumSha256 != null) 'checksumSha256': checksumSha256,
      },
    );

    if (response.statusCode == 200 && response.data is Map) {
      return MediaAsset.fromJson(Map<String, dynamic>.from(response.data as Map));
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to confirm media upload',
    );
  }

  /// Step 4: GET /api/v1/media/:mediaId
  Future<MediaAsset> getMediaAsset(String assetId) async {
    final response = await _apiDio.get('/api/v1/media/$assetId');
    if (response.statusCode == 200 && response.data is Map) {
      return MediaAsset.fromJson(Map<String, dynamic>.from(response.data as Map));
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to retrieve media asset details',
    );
  }

  /// DELETE /api/v1/media/:mediaId
  Future<void> deleteMediaAsset(String assetId) async {
    final response = await _apiDio.delete('/api/v1/media/$assetId');
    if (response.statusCode != 200 && response.statusCode != 204) {
      throw DioException(
        requestOptions: response.requestOptions,
        response: response,
        error: 'Failed to delete media asset',
      );
    }
  }

  /// Polls media asset until status is ACTIVE or REJECTED_INVALID/DELETED, or cancelled.
  Future<MediaAsset> pollUntilActive(
    String assetId, {
    Duration timeout = const Duration(seconds: 45),
    Duration pollInterval = const Duration(milliseconds: 1200),
    CancelToken? cancelToken,
  }) async {
    final stopwatch = Stopwatch()..start();

    while (stopwatch.elapsed < timeout) {
      if (cancelToken?.isCancelled == true) {
        throw StateError('Upload cancelled by user.');
      }
      final asset = await getMediaAsset(assetId);

      if (asset.status == MediaAssetStatus.active) {
        return asset;
      }
      if (asset.status == MediaAssetStatus.rejectedInvalid) {
        final reason = asset.failureReason?.trim();
        throw StateError(
          (reason != null && reason.isNotEmpty)
              ? reason
              : 'Media processing failed: asset was rejected by server security scanner.',
        );
      }
      if (asset.status == MediaAssetStatus.deleted) {
        throw StateError('Media processing failed: asset was marked deleted.');
      }

      await Future.delayed(pollInterval);
    }

    final finalAsset = await getMediaAsset(assetId);
    if (finalAsset.status != MediaAssetStatus.active) {
      throw TimeoutException('Media processing scan is still in progress. Please check back shortly.');
    }
    return finalAsset;
  }
}
