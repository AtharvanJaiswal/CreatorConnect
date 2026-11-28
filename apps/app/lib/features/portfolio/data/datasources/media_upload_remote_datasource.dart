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

  /// Step 1: POST /api/v1/media/upload-url
  /// Requests presigned S3/R2 PUT URL
  Future<Map<String, dynamic>> requestUploadUrl({
    required String originalName,
    required String mimeType,
    required int byteSize,
    required MediaType mediaType,
  }) async {
    final response = await _apiDio.post(
      '/api/v1/media/upload-url',
      data: {
        'originalName': originalName,
        'mimeType': mimeType,
        'byteSize': byteSize,
        'mediaType': mediaType.value,
      },
    );

    if (response.statusCode == 200 && response.data is Map) {
      return Map<String, dynamic>.from(response.data as Map);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to obtain upload URL',
    );
  }

  /// Step 2: Binary PUT directly to presigned uploadUrl
  /// Uploads raw file bytes with progress tracking
  Future<void> uploadBinaryBytes({
    required String uploadUrl,
    required Uint8List bytes,
    required String mimeType,
    void Function(int sentBytes, int totalBytes)? onProgress,
    CancelToken? cancelToken,
  }) async {
    final response = await _rawDio.put(
      uploadUrl,
      data: Stream.fromIterable([bytes]),
      options: Options(
        headers: {
          'Content-Type': mimeType,
          'Content-Length': bytes.length.toString(),
        },
      ),
      onSendProgress: onProgress,
      cancelToken: cancelToken,
    );

    if (response.statusCode != 200 && response.statusCode != 204) {
      throw DioException(
        requestOptions: response.requestOptions,
        response: response,
        error: 'Binary upload to storage failed with status ${response.statusCode}',
      );
    }
  }

  /// Step 3: POST /api/v1/media/upload-confirm
  /// Confirms upload completion, triggers validation and scanning
  Future<MediaAsset> confirmUpload(String assetId) async {
    final response = await _apiDio.post(
      '/api/v1/media/upload-confirm',
      data: {
        'assetId': assetId,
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

  /// Step 4: GET /api/v1/media/:id
  /// Retrieves current media asset status and URLs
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

  /// Polls media asset until status is ACTIVE or REJECTED_INVALID, or timeout.
  Future<MediaAsset> pollUntilActive(
    String assetId, {
    Duration timeout = const Duration(seconds: 45),
    Duration pollInterval = const Duration(milliseconds: 1500),
  }) async {
    final stopwatch = Stopwatch()..start();

    while (stopwatch.elapsed < timeout) {
      final asset = await getMediaAsset(assetId);

      if (asset.status == MediaAssetStatus.active) {
        return asset;
      }
      if (asset.status == MediaAssetStatus.rejectedInvalid) {
        throw StateError('Media processing failed: asset was rejected by server security scanner.');
      }
      if (asset.status == MediaAssetStatus.deleted) {
        throw StateError('Media processing failed: asset was marked deleted.');
      }

      await Future.delayed(pollInterval);
    }

    // Return latest asset state even if still PENDING_SCAN when timed out
    final finalAsset = await getMediaAsset(assetId);
    if (finalAsset.status != MediaAssetStatus.active) {
      throw TimeoutException('Media processing scan is still in progress. Please check back shortly.');
    }
    return finalAsset;
  }
}
