import 'package:flutter/foundation.dart';

/// Supported media types matching backend contract
enum MediaType {
  image('IMAGE'),
  video('VIDEO'),
  audio('AUDIO'),
  document('DOCUMENT');

  final String value;
  const MediaType(this.value);

  static MediaType fromString(String val) {
    return MediaType.values.firstWhere(
      (e) => e.value.toUpperCase() == val.toUpperCase(),
      orElse: () => MediaType.image,
    );
  }
}

/// Media asset processing status matching backend contract
enum MediaAssetStatus {
  quarantined('QUARANTINED'),
  pendingScan('PENDING_SCAN'),
  active('ACTIVE'),
  rejectedInvalid('REJECTED_INVALID'),
  deleted('DELETED');

  final String value;
  const MediaAssetStatus(this.value);

  static MediaAssetStatus fromString(String val) {
    return MediaAssetStatus.values.firstWhere(
      (e) => e.value.toUpperCase() == val.toUpperCase(),
      orElse: () => MediaAssetStatus.quarantined,
    );
  }
}

/// Visibility matching backend ProfileVisibility contract
enum ItemVisibility {
  public('PUBLIC'),
  unlisted('UNLISTED'),
  private('PRIVATE');

  final String value;
  const ItemVisibility(this.value);

  static ItemVisibility fromString(String val) {
    return ItemVisibility.values.firstWhere(
      (e) => e.value.toUpperCase() == val.toUpperCase(),
      orElse: () => ItemVisibility.public,
    );
  }
}

/// Representation of a stored binary media asset (media_assets table)
@immutable
class MediaAsset {
  final String id;
  final String userId;
  final String storageKey;
  final String? thumbnailKey;
  final String? previewKey;
  final String originalName;
  final String mimeType;
  final int byteSize;
  final MediaType mediaType;
  final MediaAssetStatus status;
  final int? width;
  final int? height;
  final int? durationSec;
  final String? url;
  final String? thumbnailUrl;
  final String? previewUrl;
  final String? failureReason;
  final DateTime createdAt;
  final DateTime updatedAt;

  const MediaAsset({
    required this.id,
    required this.userId,
    required this.storageKey,
    this.thumbnailKey,
    this.previewKey,
    required this.originalName,
    required this.mimeType,
    required this.byteSize,
    required this.mediaType,
    required this.status,
    this.width,
    this.height,
    this.durationSec,
    this.url,
    this.thumbnailUrl,
    this.previewUrl,
    this.failureReason,
    required this.createdAt,
    required this.updatedAt,
  });

  bool get isActive => status == MediaAssetStatus.active;
  bool get isVideo => mediaType == MediaType.video;
  bool get isImage => mediaType == MediaType.image;
  bool get isAudio => mediaType == MediaType.audio;
  bool get isDocument => mediaType == MediaType.document;

  String? get bestThumbnailUrl => thumbnailUrl ?? previewUrl ?? (isImage ? url : null);

  factory MediaAsset.fromJson(Map<String, dynamic> json) {
    return MediaAsset(
      id: json['id'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      storageKey: json['storageKey'] as String? ?? '',
      thumbnailKey: json['thumbnailKey'] as String?,
      previewKey: json['previewKey'] as String?,
      originalName: json['originalName'] as String? ?? 'Media file',
      mimeType: json['mimeType'] as String? ?? 'application/octet-stream',
      byteSize: (json['byteSize'] as num?)?.toInt() ?? 0,
      mediaType: MediaType.fromString(json['mediaType'] as String? ?? 'IMAGE'),
      status: MediaAssetStatus.fromString(json['status'] as String? ?? 'QUARANTINED'),
      width: (json['width'] as num?)?.toInt(),
      height: (json['height'] as num?)?.toInt(),
      durationSec: (json['durationSec'] as num?)?.toInt(),
      url: json['url'] as String?,
      thumbnailUrl: json['thumbnailUrl'] as String?,
      previewUrl: json['previewUrl'] as String?,
      failureReason: json['failureReason'] as String?,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
      updatedAt: json['updatedAt'] != null
          ? DateTime.tryParse(json['updatedAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'userId': userId,
        'storageKey': storageKey,
        'thumbnailKey': thumbnailKey,
        'previewKey': previewKey,
        'originalName': originalName,
        'mimeType': mimeType,
        'byteSize': byteSize,
        'mediaType': mediaType.value,
        'status': status.value,
        'width': width,
        'height': height,
        'durationSec': durationSec,
        'url': url,
        'thumbnailUrl': thumbnailUrl,
        'previewUrl': previewUrl,
        'createdAt': createdAt.toIso8601String(),
        'updatedAt': updatedAt.toIso8601String(),
      };
}

/// Representation of a media attachment to a portfolio item (portfolio_media table)
@immutable
class PortfolioMedia {
  final String id;
  final String mediaAssetId;
  final int displayOrder;
  final String? caption;
  final MediaAsset? mediaAsset;
  final DateTime createdAt;

  const PortfolioMedia({
    required this.id,
    required this.mediaAssetId,
    required this.displayOrder,
    this.caption,
    this.mediaAsset,
    required this.createdAt,
  });

  factory PortfolioMedia.fromJson(Map<String, dynamic> json) {
    MediaAsset? asset;
    if (json['mediaAsset'] is Map<String, dynamic>) {
      asset = MediaAsset.fromJson(json['mediaAsset'] as Map<String, dynamic>);
    } else if (json['mediaAsset'] is Map) {
      asset = MediaAsset.fromJson(Map<String, dynamic>.from(json['mediaAsset'] as Map));
    }

    return PortfolioMedia(
      id: json['id'] as String? ?? '',
      mediaAssetId: json['mediaAssetId'] as String? ?? asset?.id ?? '',
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
      caption: json['caption'] as String?,
      mediaAsset: asset,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'mediaAssetId': mediaAssetId,
        'displayOrder': displayOrder,
        'caption': caption,
        'mediaAsset': mediaAsset?.toJson(),
        'createdAt': createdAt.toIso8601String(),
      };
}

/// Authoritative Portfolio Item entity matching PortfolioItemResponseSchema
@immutable
class PortfolioItem {
  final String id;
  final String userId;
  final String title;
  final String? description;
  final String? externalUrl;
  final int displayOrder;
  final ItemVisibility visibility;
  final List<String> tags;
  final List<PortfolioMedia> media;
  final DateTime createdAt;
  final DateTime updatedAt;

  const PortfolioItem({
    required this.id,
    required this.userId,
    required this.title,
    this.description,
    this.externalUrl,
    required this.displayOrder,
    required this.visibility,
    this.tags = const [],
    this.media = const [],
    required this.createdAt,
    required this.updatedAt,
  });

  bool get isExternalLink => externalUrl != null && externalUrl!.trim().isNotEmpty;

  bool get isGoogleDrive {
    if (!isExternalLink) return false;
    final url = externalUrl!.toLowerCase();
    return url.contains('drive.google.com') || url.contains('docs.google.com');
  }

  bool get isDropbox {
    if (!isExternalLink) return false;
    return externalUrl!.toLowerCase().contains('dropbox.com');
  }

  bool get isOneDrive {
    if (!isExternalLink) return false;
    final url = externalUrl!.toLowerCase();
    return url.contains('onedrive.live.com') || url.contains('1drv.ms') || url.contains('sharepoint.com');
  }

  String get cloudProviderName {
    if (isGoogleDrive) return 'Google Drive';
    if (isDropbox) return 'Dropbox';
    if (isOneDrive) return 'OneDrive';
    if (isExternalLink) return 'Web Link';
    return '';
  }

  /// Primary media asset thumbnail or null
  String? get primaryThumbnailUrl {
    if (media.isNotEmpty) {
      for (final pm in media) {
        final t = pm.mediaAsset?.bestThumbnailUrl;
        if (t != null && t.isNotEmpty) return t;
      }
    }
    return null;
  }

  /// Primary media asset
  MediaAsset? get primaryMediaAsset {
    if (media.isNotEmpty) {
      return media.first.mediaAsset;
    }
    return null;
  }

  /// Media badge label (e.g. 'Drive', 'Reel', 'Photo', 'Audio', 'Document')
  String get mediaBadgeLabel {
    if (isGoogleDrive) return '📁 Drive';
    if (isDropbox) return '📁 Dropbox';
    if (isOneDrive) return '📁 OneDrive';
    if (isExternalLink) return '🔗 Link';

    final asset = primaryMediaAsset;
    if (asset != null) {
      switch (asset.mediaType) {
        case MediaType.video:
          return '🎞 Reel';
        case MediaType.image:
          return '📸 Photo';
        case MediaType.audio:
          return '🎙 Audio';
        case MediaType.document:
          return '📄 Document';
      }
    }
    return '📁 Project';
  }

  /// Media type label for subtitle (e.g. "Video · Public", "Drive · Public")
  String get subtitleSummary {
    final typeStr = isExternalLink ? cloudProviderName : (primaryMediaAsset?.mediaType.value ?? 'Project');
    final visStr = visibility.value.toLowerCase();
    final capVis = visStr[0].toUpperCase() + visStr.substring(1);
    return '$typeStr · $capVis';
  }

  PortfolioItem copyWith({
    String? id,
    String? userId,
    String? title,
    String? description,
    String? externalUrl,
    int? displayOrder,
    ItemVisibility? visibility,
    List<String>? tags,
    List<PortfolioMedia>? media,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return PortfolioItem(
      id: id ?? this.id,
      userId: userId ?? this.userId,
      title: title ?? this.title,
      description: description ?? this.description,
      externalUrl: externalUrl ?? this.externalUrl,
      displayOrder: displayOrder ?? this.displayOrder,
      visibility: visibility ?? this.visibility,
      tags: tags ?? this.tags,
      media: media ?? this.media,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }

  factory PortfolioItem.fromJson(Map<String, dynamic> json) {
    List<PortfolioMedia> parsedMedia = [];
    if (json['media'] is List) {
      parsedMedia = (json['media'] as List)
          .whereType<Map>()
          .map((m) => PortfolioMedia.fromJson(Map<String, dynamic>.from(m)))
          .toList();
      parsedMedia.sort((a, b) => a.displayOrder.compareTo(b.displayOrder));
    }

    final rawTags = json['tags'];
    List<String> parsedTags = [];
    if (rawTags is List) {
      parsedTags = rawTags.map((t) => t.toString()).toList();
    }

    return PortfolioItem(
      id: json['id'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      title: json['title'] as String? ?? 'Untitled Project',
      description: json['description'] as String?,
      externalUrl: json['externalUrl'] as String?,
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
      visibility: ItemVisibility.fromString(json['visibility'] as String? ?? 'PUBLIC'),
      tags: parsedTags,
      media: parsedMedia,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
      updatedAt: json['updatedAt'] != null
          ? DateTime.tryParse(json['updatedAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'userId': userId,
        'title': title,
        'description': description,
        'externalUrl': externalUrl,
        'displayOrder': displayOrder,
        'visibility': visibility.value,
        'tags': tags,
        'media': media.map((m) => m.toJson()).toList(),
        'createdAt': createdAt.toIso8601String(),
        'updatedAt': updatedAt.toIso8601String(),
      };
}

/// DTO for creating a portfolio item
class CreatePortfolioItemDto {
  final String title;
  final String? description;
  final String? externalUrl;
  final int? displayOrder;
  final ItemVisibility? visibility;
  final List<String>? tags;

  const CreatePortfolioItemDto({
    required this.title,
    this.description,
    this.externalUrl,
    this.displayOrder,
    this.visibility,
    this.tags,
  });

  Map<String, dynamic> toJson() => {
        'title': title,
        if (description != null && description!.isNotEmpty) 'description': description,
        if (externalUrl != null && externalUrl!.isNotEmpty) 'externalUrl': externalUrl,
        if (displayOrder != null) 'displayOrder': displayOrder,
        if (visibility != null) 'visibility': visibility!.value,
        if (tags != null && tags!.isNotEmpty) 'tags': tags,
      };
}

/// DTO for updating a portfolio item
class UpdatePortfolioItemDto {
  final String? title;
  final String? description;
  final String? externalUrl;
  final int? displayOrder;
  final ItemVisibility? visibility;
  final List<String>? tags;

  const UpdatePortfolioItemDto({
    this.title,
    this.description,
    this.externalUrl,
    this.displayOrder,
    this.visibility,
    this.tags,
  });

  Map<String, dynamic> toJson() => {
        if (title != null) 'title': title,
        if (description != null) 'description': description,
        if (externalUrl != null) 'externalUrl': externalUrl,
        if (displayOrder != null) 'displayOrder': displayOrder,
        if (visibility != null) 'visibility': visibility!.value,
        if (tags != null) 'tags': tags,
      };
}

/// Reorder DTO for items or media
class ReorderItemDto {
  final String id;
  final int displayOrder;

  const ReorderItemDto({required this.id, required this.displayOrder});

  Map<String, dynamic> toJson() => {
        'id': id,
        'displayOrder': displayOrder,
      };
}
