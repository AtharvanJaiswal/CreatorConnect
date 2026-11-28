import '../entities/portfolio_entities.dart';

abstract class PortfolioRepository {
  /// Fetches visible portfolio items for a specific user ID
  Future<List<PortfolioItem>> getUserPortfolio(String userId);

  /// Fetches a single portfolio item by ID
  Future<PortfolioItem> getPortfolioItem(String id);

  /// Creates a new portfolio item
  Future<PortfolioItem> createPortfolioItem(CreatePortfolioItemDto dto);

  /// Updates an owned portfolio item
  Future<PortfolioItem> updatePortfolioItem(String id, UpdatePortfolioItemDto dto);

  /// Deletes an owned portfolio item (soft delete)
  Future<void> deletePortfolioItem(String id);

  /// Reorders portfolio items for the authenticated user
  Future<void> reorderPortfolioItems(List<ReorderItemDto> items);

  /// Attaches an ACTIVE, owned media asset to a portfolio item
  Future<PortfolioMedia> attachMedia(
    String portfolioItemId, {
    required String mediaAssetId,
    int? displayOrder,
    String? caption,
  });

  /// Reorders media assets attached to a portfolio item
  Future<void> reorderMedia(String portfolioItemId, List<ReorderItemDto> items);

  /// Detaches a media asset from a portfolio item
  Future<void> detachMedia(String portfolioItemId, String mediaAssetId);

  /// Fetches the public creator profile with portfolio
  Future<List<PortfolioItem>> getPublicCreatorPortfolio(String creatorIdOrUserId);
}
