import 'dart:async';
import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:dio/dio.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../data/datasources/media_upload_remote_datasource.dart';
import '../../data/datasources/portfolio_remote_datasource.dart';
import '../../data/repositories/portfolio_repository_impl.dart';
import '../../domain/entities/portfolio_entities.dart';
import '../../domain/repositories/portfolio_repository.dart';

// -----------------------------------------------------------------------------
// Providers
// -----------------------------------------------------------------------------

final portfolioRemoteDataSourceProvider = Provider<PortfolioRemoteDataSource>((ref) {
  return PortfolioRemoteDataSource();
});

final mediaUploadRemoteDataSourceProvider = Provider<MediaUploadRemoteDataSource>((ref) {
  return MediaUploadRemoteDataSource();
});

final portfolioRepositoryProvider = Provider<PortfolioRepository>((ref) {
  final ds = ref.watch(portfolioRemoteDataSourceProvider);
  return PortfolioRepositoryImpl(remoteDataSource: ds);
});

// -----------------------------------------------------------------------------
// 1. Owner Portfolio Controller (F01)
// -----------------------------------------------------------------------------

@immutable
class OwnerPortfolioState {
  final List<PortfolioItem> items;
  final bool isLoading;
  final String? errorMessage;
  final String activeFilter; // 'ALL', 'DRIVE', 'REELS', 'IMAGES'
  final String currentUserId;

  const OwnerPortfolioState({
    this.items = const [],
    this.isLoading = false,
    this.errorMessage,
    this.activeFilter = 'ALL',
    this.currentUserId = '',
  });

  int get allCount => items.length;
  int get driveCount => items.where((i) => i.isExternalLink).length;
  int get reelsCount => items.where((i) => i.primaryMediaAsset?.isVideo == true).length;
  int get imagesCount => items.where((i) => i.primaryMediaAsset?.isImage == true).length;

  List<PortfolioItem> get filteredItems {
    switch (activeFilter.toUpperCase()) {
      case 'DRIVE':
        return items.where((i) => i.isExternalLink).toList();
      case 'REELS':
        return items.where((i) => i.primaryMediaAsset?.isVideo == true).toList();
      case 'IMAGES':
        return items.where((i) => i.primaryMediaAsset?.isImage == true).toList();
      case 'ALL':
      default:
        return items;
    }
  }

  PortfolioItem? get heroItem {
    if (items.isEmpty) return null;
    return items.first;
  }

  List<PortfolioItem> get gridItems {
    if (items.length <= 1) return const [];
    return items.sublist(1);
  }

  OwnerPortfolioState copyWith({
    List<PortfolioItem>? items,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
    String? activeFilter,
    String? currentUserId,
  }) {
    return OwnerPortfolioState(
      items: items ?? this.items,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      activeFilter: activeFilter ?? this.activeFilter,
      currentUserId: currentUserId ?? this.currentUserId,
    );
  }
}

class OwnerPortfolioNotifier extends StateNotifier<OwnerPortfolioState> {
  final PortfolioRepository _repo;

  OwnerPortfolioNotifier(this._repo) : super(const OwnerPortfolioState()) {
    loadPortfolio();
  }

  Future<void> loadPortfolio({bool forceRefresh = false}) async {
    state = state.copyWith(isLoading: true, clearError: true);

    String userId = state.currentUserId;
    if (userId.isEmpty || forceRefresh) {
      try {
        userId = await AuthLocalDataSource().getCurrentUserId() ?? '';
      } catch (_) {}
      if (userId.isEmpty) {
        try {
          // Resolve CreatorConnect internal UUID via /api/v1/users/me instead of Supabase sub
          userId = await MediaUploadRemoteDataSource().fetchAuthenticatedInternalUserId() ?? '';
        } catch (_) {}
      }
    }

    if (userId.isEmpty) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Unable to identify current authenticated user.',
      );
      return;
    }

    try {
      final items = await _repo.getUserPortfolio(userId);
      state = state.copyWith(
        items: items,
        isLoading: false,
        currentUserId: userId,
        clearError: true,
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Failed to load portfolio items: ${e.toString().split('\n').first}',
      );
    }
  }

  void setFilter(String filter) {
    state = state.copyWith(activeFilter: filter);
  }

  Future<PortfolioItem> createItem(CreatePortfolioItemDto dto) async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final created = await _repo.createPortfolioItem(dto);
      final updatedList = [created, ...state.items];
      updatedList.sort((a, b) => a.displayOrder.compareTo(b.displayOrder));
      state = state.copyWith(
        items: updatedList,
        isLoading: false,
      );
      // Background full reload for parity
      loadPortfolio();
      return created;
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Failed to create portfolio item: ${e.toString().split('\n').first}',
      );
      rethrow;
    }
  }

  Future<void> deleteItem(String id) async {
    try {
      await _repo.deletePortfolioItem(id);
      final updatedList = state.items.where((i) => i.id != id).toList();
      state = state.copyWith(items: updatedList);
    } catch (e) {
      state = state.copyWith(
        errorMessage: 'Failed to delete portfolio item: ${e.toString().split('\n').first}',
      );
      rethrow;
    }
  }

  Future<void> reorderItems(List<PortfolioItem> newOrder) async {
    final original = state.items;
    state = state.copyWith(items: newOrder);

    final payload = <ReorderItemDto>[];
    for (int i = 0; i < newOrder.length; i++) {
      payload.add(ReorderItemDto(id: newOrder[i].id, displayOrder: i));
    }

    try {
      await _repo.reorderPortfolioItems(payload);
    } catch (e) {
      state = state.copyWith(
        items: original,
        errorMessage: 'Failed to save new item ordering on server.',
      );
    }
  }
}

final ownerPortfolioProvider =
    StateNotifierProvider<OwnerPortfolioNotifier, OwnerPortfolioState>((ref) {
  final repo = ref.watch(portfolioRepositoryProvider);
  return OwnerPortfolioNotifier(repo);
});

// -----------------------------------------------------------------------------
// 2. Portfolio Item Detail Controller (F06 & F07)
// -----------------------------------------------------------------------------

@immutable
class PortfolioDetailState {
  final PortfolioItem? item;
  final bool isLoading;
  final String? errorMessage;
  final bool isSaving;

  const PortfolioDetailState({
    this.item,
    this.isLoading = false,
    this.errorMessage,
    this.isSaving = false,
  });

  PortfolioDetailState copyWith({
    PortfolioItem? item,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
    bool? isSaving,
  }) {
    return PortfolioDetailState(
      item: item ?? this.item,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      isSaving: isSaving ?? this.isSaving,
    );
  }
}

class PortfolioDetailNotifier extends StateNotifier<PortfolioDetailState> {
  final PortfolioRepository _repo;
  final String itemId;

  PortfolioDetailNotifier(this._repo, this.itemId, {PortfolioItem? initialItem})
      : super(PortfolioDetailState(item: initialItem)) {
    if (itemId.isNotEmpty) {
      loadDetail();
    }
  }

  Future<void> loadDetail() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final fetched = await _repo.getPortfolioItem(itemId);
      state = state.copyWith(item: fetched, isLoading: false);
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Failed to load project details: ${e.toString().split('\n').first}',
      );
    }
  }

  Future<PortfolioItem> updateItem(UpdatePortfolioItemDto dto) async {
    state = state.copyWith(isSaving: true, clearError: true);
    try {
      final updated = await _repo.updatePortfolioItem(itemId, dto);
      state = state.copyWith(item: updated, isSaving: false);
      return updated;
    } catch (e) {
      state = state.copyWith(
        isSaving: false,
        errorMessage: 'Failed to update project: ${e.toString().split('\n').first}',
      );
      rethrow;
    }
  }

  Future<PortfolioMedia> attachMedia({
    required String mediaAssetId,
    int? displayOrder,
    String? caption,
  }) async {
    state = state.copyWith(isSaving: true, clearError: true);
    try {
      final pm = await _repo.attachMedia(
        itemId,
        mediaAssetId: mediaAssetId,
        displayOrder: displayOrder,
        caption: caption,
      );
      await loadDetail();
      return pm;
    } catch (e) {
      state = state.copyWith(
        isSaving: false,
        errorMessage: 'Failed to attach media: ${e.toString().split('\n').first}',
      );
      rethrow;
    }
  }

  Future<void> detachMedia(String mediaAssetId) async {
    state = state.copyWith(isSaving: true, clearError: true);
    try {
      await _repo.detachMedia(itemId, mediaAssetId);
      await loadDetail();
    } catch (e) {
      state = state.copyWith(
        isSaving: false,
        errorMessage: 'Failed to detach media: ${e.toString().split('\n').first}',
      );
      rethrow;
    }
  }

  Future<void> reorderMedia(List<ReorderItemDto> items) async {
    try {
      await _repo.reorderMedia(itemId, items);
      await loadDetail();
    } catch (e) {
      state = state.copyWith(
        errorMessage: 'Failed to reorder media on server.',
      );
    }
  }
}

final portfolioDetailProvider = StateNotifierProvider.family<
    PortfolioDetailNotifier, PortfolioDetailState, String>((ref, id) {
  final repo = ref.watch(portfolioRepositoryProvider);
  return PortfolioDetailNotifier(repo, id);
});

// -----------------------------------------------------------------------------
// 3. Public Creator Portfolio Controller (F08)
// -----------------------------------------------------------------------------

@immutable
class PublicPortfolioState {
  final List<PortfolioItem> items;
  final bool isLoading;
  final String? errorMessage;
  final String activeFilter; // 'ALL', 'DRIVE', 'REELS', 'IMAGES'

  const PublicPortfolioState({
    this.items = const [],
    this.isLoading = false,
    this.errorMessage,
    this.activeFilter = 'ALL',
  });

  int get allCount => items.length;
  int get driveCount => items.where((i) => i.isExternalLink).length;
  int get reelsCount => items.where((i) => i.primaryMediaAsset?.isVideo == true).length;
  int get imagesCount => items.where((i) => i.primaryMediaAsset?.isImage == true).length;

  List<PortfolioItem> get filteredItems {
    switch (activeFilter.toUpperCase()) {
      case 'DRIVE':
        return items.where((i) => i.isExternalLink).toList();
      case 'REELS':
        return items.where((i) => i.primaryMediaAsset?.isVideo == true).toList();
      case 'IMAGES':
        return items.where((i) => i.primaryMediaAsset?.isImage == true).toList();
      case 'ALL':
      default:
        return items;
    }
  }

  PublicPortfolioState copyWith({
    List<PortfolioItem>? items,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
    String? activeFilter,
  }) {
    return PublicPortfolioState(
      items: items ?? this.items,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      activeFilter: activeFilter ?? this.activeFilter,
    );
  }
}

class PublicPortfolioNotifier extends StateNotifier<PublicPortfolioState> {
  final PortfolioRepository _repo;
  final String creatorIdOrUserId;

  PublicPortfolioNotifier(this._repo, this.creatorIdOrUserId)
      : super(const PublicPortfolioState()) {
    if (creatorIdOrUserId.isNotEmpty) {
      loadPublicShowcase();
    }
  }

  Future<void> loadPublicShowcase() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final items = await _repo.getPublicCreatorPortfolio(creatorIdOrUserId);
      state = state.copyWith(items: items, isLoading: false);
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Failed to load public portfolio: ${e.toString().split('\n').first}',
      );
    }
  }

  void setFilter(String filter) {
    state = state.copyWith(activeFilter: filter);
  }
}

final publicPortfolioProvider = StateNotifierProvider.family<
    PublicPortfolioNotifier, PublicPortfolioState, String>((ref, creatorId) {
  final repo = ref.watch(portfolioRepositoryProvider);
  return PublicPortfolioNotifier(repo, creatorId);
});

// -----------------------------------------------------------------------------
// 4. Direct Media Upload Controller (F04 & F05)
// -----------------------------------------------------------------------------

enum UploadStep {
  idle,
  requestingUrl,
  uploadingBytes,
  confirming,
  pollingScan,
  activeSuccess,
  failed,
  cancelled,
}

@immutable
class DirectUploadState {
  final UploadStep step;
  final double progress; // 0.0 to 1.0
  final int sentBytes;
  final int totalBytes;
  final String? errorMessage;
  final String? fileName;
  final MediaAsset? activeAsset;

  const DirectUploadState({
    this.step = UploadStep.idle,
    this.progress = 0.0,
    this.sentBytes = 0,
    this.totalBytes = 0,
    this.errorMessage,
    this.fileName,
    this.activeAsset,
  });

  bool get isProcessing =>
      step == UploadStep.requestingUrl ||
      step == UploadStep.uploadingBytes ||
      step == UploadStep.confirming ||
      step == UploadStep.pollingScan;

  bool get isSuccess => step == UploadStep.activeSuccess;
  bool get isFailed => step == UploadStep.failed;

  String get stepDescription {
    switch (step) {
      case UploadStep.idle:
        return 'Ready to upload';
      case UploadStep.requestingUrl:
        return 'Requesting secure storage token…';
      case UploadStep.uploadingBytes:
        final pct = (progress * 100).toInt();
        return 'Uploading binary data ($pct%)…';
      case UploadStep.confirming:
        return 'Finalizing upload confirmation…';
      case UploadStep.pollingScan:
        return 'Security scan & processing in progress…';
      case UploadStep.activeSuccess:
        return 'Media is active and ready!';
      case UploadStep.failed:
        return errorMessage ?? 'Upload failed';
      case UploadStep.cancelled:
        return 'Upload was cancelled';
    }
  }

  DirectUploadState copyWith({
    UploadStep? step,
    double? progress,
    int? sentBytes,
    int? totalBytes,
    String? errorMessage,
    bool clearError = false,
    String? fileName,
    MediaAsset? activeAsset,
  }) {
    return DirectUploadState(
      step: step ?? this.step,
      progress: progress ?? this.progress,
      sentBytes: sentBytes ?? this.sentBytes,
      totalBytes: totalBytes ?? this.totalBytes,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      fileName: fileName ?? this.fileName,
      activeAsset: activeAsset ?? this.activeAsset,
    );
  }
}

class DirectUploadNotifier extends StateNotifier<DirectUploadState> {
  final MediaUploadRemoteDataSource _mediaDs;
  CancelToken? _cancelToken;

  DirectUploadNotifier(this._mediaDs) : super(const DirectUploadState());

  void cancelUpload() {
    _cancelToken?.cancel('Cancelled by user');
    state = state.copyWith(step: UploadStep.cancelled, progress: 0.0, errorMessage: 'Upload cancelled.');
  }

  void reset() {
    _cancelToken = null;
    state = const DirectUploadState();
  }

  /// Full upload workflow:
  /// 1. POST /api/v1/media/uploads/initiate (purpose-bound)
  /// 2. Direct PUT to presigned S3 URL with progress & cancel token
  /// 3. POST /api/v1/media/uploads/:uploadId/complete
  /// 4. Poll until server reports ACTIVE
  Future<MediaAsset> uploadAndProcessMedia({
    required String originalName,
    required String mimeType,
    required Uint8List bytes,
    required MediaType mediaType,
    String purpose = 'PORTFOLIO_IMAGE',
    String? portfolioId,
  }) async {
    _cancelToken = CancelToken();
    state = DirectUploadState(
      step: UploadStep.requestingUrl,
      fileName: originalName,
      totalBytes: bytes.length,
    );

    try {
      // 1. Initiate upload session
      final presignedData = await _mediaDs.initiateUpload(
        originalName: originalName,
        mimeType: mimeType,
        byteSize: bytes.length,
        mediaType: mediaType,
        purpose: purpose,
        portfolioId: portfolioId,
      );

      final uploadId = (presignedData['uploadId'] ?? presignedData['assetId']) as String;
      final assetId = presignedData['assetId'] as String;
      final uploadUrl = presignedData['uploadUrl'] as String;
      final rawHeaders = presignedData['requiredHeaders'];
      final requiredHeaders = rawHeaders is Map
          ? rawHeaders.map((k, v) => MapEntry(k.toString(), v.toString()))
          : null;

      // 2. Binary Upload
      state = state.copyWith(
        step: UploadStep.uploadingBytes,
        progress: 0.05,
      );

      await _mediaDs.uploadBinaryBytes(
        uploadUrl: uploadUrl,
        bytes: bytes,
        mimeType: mimeType,
        requiredHeaders: requiredHeaders,
        cancelToken: _cancelToken,
        onProgress: (sent, total) {
          final computedTotal = total > 0 ? total : bytes.length;
          final pct = computedTotal > 0 ? (sent / computedTotal) : 0.0;
          state = state.copyWith(
            sentBytes: sent,
            totalBytes: computedTotal,
            progress: pct.clamp(0.05, 0.95),
          );
        },
      );

      state = state.copyWith(
        step: UploadStep.confirming,
        progress: 0.98,
      );

      // 3. Complete upload
      await _mediaDs.confirmUpload(uploadId);

      state = state.copyWith(
        step: UploadStep.pollingScan,
        progress: 1.0,
      );

      // 4. Poll until ACTIVE
      final activeAsset = await _mediaDs.pollUntilActive(
        assetId,
        cancelToken: _cancelToken,
      );

      state = state.copyWith(
        step: UploadStep.activeSuccess,
        activeAsset: activeAsset,
      );

      return activeAsset;
    } catch (e) {
      if (_cancelToken?.isCancelled == true) {
        state = state.copyWith(
          step: UploadStep.cancelled,
          progress: 0.0,
          errorMessage: 'Upload cancelled.',
        );
        rethrow;
      }
      state = state.copyWith(
        step: UploadStep.failed,
        errorMessage: e.toString().replaceFirst('Exception: ', ''),
      );
      rethrow;
    }
  }
}

final directUploadProvider =
    StateNotifierProvider<DirectUploadNotifier, DirectUploadState>((ref) {
  final ds = ref.watch(mediaUploadRemoteDataSourceProvider);
  return DirectUploadNotifier(ds);
});

