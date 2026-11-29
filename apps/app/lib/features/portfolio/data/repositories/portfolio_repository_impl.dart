import '../../domain/entities/portfolio_entities.dart';
import '../../domain/repositories/portfolio_repository.dart';
import '../datasources/portfolio_remote_datasource.dart';

class PortfolioRepositoryImpl implements PortfolioRepository {
  final PortfolioRemoteDataSource _remoteDataSource;

  PortfolioRepositoryImpl({PortfolioRemoteDataSource? remoteDataSource})
      : _remoteDataSource = remoteDataSource ?? PortfolioRemoteDataSource();

  @override
  Future<List<PortfolioItem>> getUserPortfolio(String userId) {
    return _remoteDataSource.getUserPortfolio(userId);
  }

  @override
  Future<PortfolioItem> getPortfolioItem(String id) {
    return _remoteDataSource.getPortfolioItem(id);
  }

  @override
  Future<PortfolioItem> createPortfolioItem(CreatePortfolioItemDto dto) {
    return _remoteDataSource.createPortfolioItem(dto);
  }

  @override
  Future<PortfolioItem> updatePortfolioItem(String id, UpdatePortfolioItemDto dto) {
    return _remoteDataSource.updatePortfolioItem(id, dto);
  }

  @override
  Future<void> deletePortfolioItem(String id) {
    return _remoteDataSource.deletePortfolioItem(id);
  }

  @override
  Future<void> reorderPortfolioItems(List<ReorderItemDto> items) {
    return _remoteDataSource.reorderPortfolioItems(items);
  }

  @override
  Future<PortfolioMedia> attachMedia(
    String portfolioItemId, {
    required String mediaAssetId,
    int? displayOrder,
    String? caption,
  }) {
    return _remoteDataSource.attachMedia(
      portfolioItemId,
      mediaAssetId: mediaAssetId,
      displayOrder: displayOrder,
      caption: caption,
    );
  }

  @override
  Future<void> reorderMedia(String portfolioItemId, List<ReorderItemDto> items) {
    return _remoteDataSource.reorderMedia(portfolioItemId, items);
  }

  @override
  Future<void> detachMedia(String portfolioItemId, String mediaAssetId) {
    return _remoteDataSource.detachMedia(portfolioItemId, mediaAssetId);
  }

  @override
  Future<List<PortfolioItem>> getPublicCreatorPortfolio(String creatorIdOrUserId) {
    return _remoteDataSource.getPublicCreatorPortfolio(creatorIdOrUserId);
  }
}
