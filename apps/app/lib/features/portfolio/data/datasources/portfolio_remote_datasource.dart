import 'package:dio/dio.dart';
import '../../../../core/network/api_client.dart';
import '../../domain/entities/portfolio_entities.dart';

class PortfolioRemoteDataSource {
  final Dio _dio;

  PortfolioRemoteDataSource({Dio? dio}) : _dio = dio ?? ApiClient.createDio();

  /// GET /api/v1/portfolio/users/:id
  Future<List<PortfolioItem>> getUserPortfolio(String userId) async {
    final response = await _dio.get('/api/v1/portfolio/users/$userId');
    if (response.statusCode == 200 && response.data is List) {
      final list = (response.data as List)
          .whereType<Map>()
          .map((item) => PortfolioItem.fromJson(Map<String, dynamic>.from(item)))
          .toList();
      list.sort((a, b) => a.displayOrder.compareTo(b.displayOrder));
      return list;
    }
    return [];
  }

  /// GET /api/v1/portfolio/items/:id
  Future<PortfolioItem> getPortfolioItem(String id) async {
    final response = await _dio.get('/api/v1/portfolio/items/$id');
    if (response.statusCode == 200 && response.data is Map) {
      return PortfolioItem.fromJson(Map<String, dynamic>.from(response.data as Map));
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Portfolio item not found',
    );
  }

  /// POST /api/v1/portfolio/items
  Future<PortfolioItem> createPortfolioItem(CreatePortfolioItemDto dto) async {
    final response = await _dio.post(
      '/api/v1/portfolio/items',
      data: dto.toJson(),
    );
    if (response.statusCode == 201 && response.data is Map) {
      return PortfolioItem.fromJson(Map<String, dynamic>.from(response.data as Map));
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to create portfolio item',
    );
  }

  /// PUT /api/v1/portfolio/items/:id
  Future<PortfolioItem> updatePortfolioItem(String id, UpdatePortfolioItemDto dto) async {
    final response = await _dio.put(
      '/api/v1/portfolio/items/$id',
      data: dto.toJson(),
    );
    if (response.statusCode == 200 && response.data is Map) {
      return PortfolioItem.fromJson(Map<String, dynamic>.from(response.data as Map));
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to update portfolio item',
    );
  }

  /// DELETE /api/v1/portfolio/items/:id
  Future<void> deletePortfolioItem(String id) async {
    final response = await _dio.delete('/api/v1/portfolio/items/$id');
    if (response.statusCode != 204 && response.statusCode != 200) {
      throw DioException(
        requestOptions: response.requestOptions,
        response: response,
        error: 'Failed to delete portfolio item',
      );
    }
  }

  /// PUT /api/v1/portfolio/items/reorder
  Future<void> reorderPortfolioItems(List<ReorderItemDto> items) async {
    final response = await _dio.put(
      '/api/v1/portfolio/items/reorder',
      data: {
        'items': items.map((i) => i.toJson()).toList(),
      },
    );
    if (response.statusCode != 204 && response.statusCode != 200) {
      throw DioException(
        requestOptions: response.requestOptions,
        response: response,
        error: 'Failed to reorder portfolio items',
      );
    }
  }

  /// POST /api/v1/portfolio/items/:id/media
  Future<PortfolioMedia> attachMedia(
    String portfolioItemId, {
    required String mediaAssetId,
    int? displayOrder,
    String? caption,
  }) async {
    final response = await _dio.post(
      '/api/v1/portfolio/items/$portfolioItemId/media',
      data: {
        'mediaAssetId': mediaAssetId,
        if (displayOrder != null) 'displayOrder': displayOrder,
        if (caption != null && caption.isNotEmpty) 'caption': caption,
      },
    );
    if (response.statusCode == 201 && response.data is Map) {
      return PortfolioMedia.fromJson(Map<String, dynamic>.from(response.data as Map));
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to attach media to portfolio item',
    );
  }

  /// PUT /api/v1/portfolio/items/:id/media/reorder
  Future<void> reorderMedia(String portfolioItemId, List<ReorderItemDto> items) async {
    final response = await _dio.put(
      '/api/v1/portfolio/items/$portfolioItemId/media/reorder',
      data: {
        'items': items.map((i) => i.toJson()).toList(),
      },
    );
    if (response.statusCode != 204 && response.statusCode != 200) {
      throw DioException(
        requestOptions: response.requestOptions,
        response: response,
        error: 'Failed to reorder attached media',
      );
    }
  }

  /// DELETE /api/v1/portfolio/items/:id/media/:mediaAssetId
  Future<void> detachMedia(String portfolioItemId, String mediaAssetId) async {
    final response = await _dio.delete(
      '/api/v1/portfolio/items/$portfolioItemId/media/$mediaAssetId',
    );
    if (response.statusCode != 204 && response.statusCode != 200) {
      throw DioException(
        requestOptions: response.requestOptions,
        response: response,
        error: 'Failed to detach media from portfolio item',
      );
    }
  }

  /// GET /api/v1/profiles/public/creator/:id
  Future<List<PortfolioItem>> getPublicCreatorPortfolio(String creatorIdOrUserId) async {
    final response = await _dio.get('/api/v1/profiles/public/creator/$creatorIdOrUserId');
    if (response.statusCode == 200 && response.data is Map) {
      final data = response.data as Map;
      final portfolioRaw = data['portfolio'];
      if (portfolioRaw is List) {
        final list = portfolioRaw
            .whereType<Map>()
            .map((item) => PortfolioItem.fromJson(Map<String, dynamic>.from(item)))
            .toList();
        list.sort((a, b) => a.displayOrder.compareTo(b.displayOrder));
        return list;
      }
    }
    return [];
  }
}
