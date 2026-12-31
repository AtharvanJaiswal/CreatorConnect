import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../../portfolio/data/datasources/media_upload_remote_datasource.dart';
import '../data/datasources/profile_remote_datasource.dart';
import '../domain/repositories/profile_repository.dart';
import '../domain/services/banner_image_preprocessor.dart';
import '../presentation/bottom_sheets/photo_source_sheet.dart';
import '../presentation/screens/banner_crop_screen.dart';

/// Orchestrates banner picking, interactive aspect-ratio cropping (`16:9` / `3:1` / `2:1`),
/// 3-step presigned S3 upload (`PROFILE_BANNER`), confirmation, polling, and binding/removal.
class ProfileBannerService {
  ProfileBannerService._();

  static Future<String?> pickCropAndUpload({
    required BuildContext context,
    required PhotoSourceAction sourceAction,
    required ProfileRepository repository,
    void Function(double progress, String status)? onProgress,
    CancelToken? cancelToken,
  }) async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(
      source: sourceAction == PhotoSourceAction.camera
          ? ImageSource.camera
          : ImageSource.gallery,
      maxWidth: 2560,
      maxHeight: 2560,
      imageQuality: 95,
    );
    if (picked == null || !context.mounted) return null;

    final Uint8List rawBytes = await picked.readAsBytes();
    if (!context.mounted) return null;

    final prepared = await BannerCropScreen.open(
      context,
      rawBytes: rawBytes,
      initialPreset: BannerAspectPreset.ratio4x1,
    );
    if (prepared == null) return null;

    onProgress?.call(0.12, 'Preparing banner upload...');
    final profileDs = ProfileRemoteDataSource();
    final mediaDs = MediaUploadRemoteDataSource();

    final initData = await profileDs.initiateBannerUpload(
      originalName: prepared.uploadFilename,
      mimeType: prepared.mimeType,
      byteSize: prepared.bytes.length,
    );

    final assetId = (initData['assetId'] ?? initData['uploadId']) as String;
    final uploadUrl = initData['uploadUrl'] as String;
    final rawHeaders = initData['requiredHeaders'];
    final requiredHeaders = rawHeaders is Map
        ? rawHeaders.map((k, v) => MapEntry(k.toString(), v.toString()))
        : null;

    onProgress?.call(0.25, 'Uploading banner...');
    await mediaDs.uploadBinaryBytes(
      uploadUrl: uploadUrl,
      bytes: prepared.bytes,
      mimeType: prepared.mimeType,
      requiredHeaders: requiredHeaders,
      cancelToken: cancelToken,
      onProgress: (sent, total) {
        if (total > 0) {
          onProgress?.call(0.25 + (sent / total) * 0.45, 'Uploading banner...');
        }
      },
    );

    onProgress?.call(0.76, 'Scanning & optimizing banner...');
    await profileDs.confirmBannerUpload(assetId);
    final activeAsset = await mediaDs.pollUntilActive(
      assetId,
      cancelToken: cancelToken,
    );

    onProgress?.call(0.92, 'Saving banner to profile...');
    final updatedUser = await profileDs.bindBannerMedia(activeAsset.id);
    final newBannerUrl =
        (updatedUser?['bannerUrl'] as String?) ??
        activeAsset.previewUrl ??
        activeAsset.url ??
        '';
    await repository.syncUploadedBanner(bannerUrl: newBannerUrl);
    onProgress?.call(1.0, 'Banner updated.');
    return newBannerUrl;
  }

  static Future<void> removeBanner({
    required ProfileRepository repository,
  }) async {
    await ProfileRemoteDataSource().removeBanner();
    await repository.clearUploadedBanner();
  }
}
