import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../core/errors/app_error_handler.dart';
import '../models/membership_models.dart';

abstract class MembershipRepository {
  Future<List<SubscriptionPlanModel>> fetchPlans({String? targetRole});
  Future<CouponPreviewModel> previewCoupon({
    required String code,
    required String planVersionId,
  });
  Future<SubscriptionCheckoutResponseModel> createCheckout({
    required String planVersionId,
    String? couponCode,
    String? preferredBillingMode,
  });
  Future<MySubscriptionsBundle> fetchMySubscriptions();
  Future<UserSubscriptionModel> cancelSubscription({
    required String subscriptionId,
    bool immediate = false,
    String? reason,
  });
  Future<void> abortCheckout(String subscriptionId);
  Future<MyEntitlementsModel> fetchMyEntitlements();
  Future<PaymentQuoteModel> fetchPaymentQuote({
    required int amountPaise,
    int? customCommissionBps,
  });
  Future<List<CouponOfferModel>> fetchPublicOffers();
  Future<Map<String, dynamic>> createEscrowRefund({
    required String paymentIntentId,
    required int amountPaise,
    required String reason,
  });
  Future<MySubscriptionsBundle?> getCachedSubscriptions();
  Future<MyEntitlementsModel?> getCachedEntitlements();
}

class MembershipRepositoryImpl implements MembershipRepository {
  static const String _subCacheKey = 'module_l_subscriptions_cache_v1';
  static const String _entCacheKey = 'module_l_entitlements_cache_v1';

  final Dio _dio;

  MembershipRepositoryImpl(this._dio);

  @override
  Future<List<SubscriptionPlanModel>> fetchPlans({String? targetRole}) async {
    try {
      final response = await _dio.get(
        '/api/v1/subscriptions/plans',
        queryParameters: {
          if (targetRole != null && targetRole.trim().isNotEmpty)
            'targetRole': targetRole.trim().toUpperCase(),
        },
      );
      final list = response.data is List
          ? response.data as List<dynamic>
          : const [];
      return list
          .whereType<Map<String, dynamic>>()
          .map(SubscriptionPlanModel.fromJson)
          .where((p) => p.status.toUpperCase() == 'ACTIVE')
          .toList()
        ..sort((a, b) => a.displayOrder.compareTo(b.displayOrder));
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<CouponPreviewModel> previewCoupon({
    required String code,
    required String planVersionId,
  }) async {
    try {
      final response = await _dio.post(
        '/api/v1/coupons/preview',
        data: {'code': code.trim().toUpperCase(), 'planVersionId': planVersionId},
      );
      return CouponPreviewModel.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<SubscriptionCheckoutResponseModel> createCheckout({
    required String planVersionId,
    String? couponCode,
    String? preferredBillingMode,
  }) async {
    try {
      final body = <String, dynamic>{
        'planVersionId': planVersionId,
        if (couponCode != null && couponCode.trim().isNotEmpty)
          'couponCode': couponCode.trim().toUpperCase(),
        if (preferredBillingMode != null && preferredBillingMode.isNotEmpty)
          'preferredBillingMode': preferredBillingMode,
      };
      final response = await _dio.post(
        '/api/v1/subscriptions/checkout',
        data: body,
      );
      return SubscriptionCheckoutResponseModel.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<MySubscriptionsBundle> fetchMySubscriptions() async {
    try {
      final response = await _dio.get('/api/v1/subscriptions/me');
      final map = Map<String, dynamic>.from(response.data as Map);
      await _writeCache(_subCacheKey, map);
      return MySubscriptionsBundle.fromJson(map);
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<UserSubscriptionModel> cancelSubscription({
    required String subscriptionId,
    bool immediate = false,
    String? reason,
  }) async {
    try {
      final response = await _dio.post(
        '/api/v1/subscriptions/$subscriptionId/cancel',
        data: {
          'immediate': immediate,
          if (reason != null && reason.trim().length >= 3)
            'reason': reason.trim(),
        },
      );
      return UserSubscriptionModel.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<void> abortCheckout(String subscriptionId) async {
    try {
      await _dio.post('/api/v1/subscriptions/$subscriptionId/abort');
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<MyEntitlementsModel> fetchMyEntitlements() async {
    try {
      final response = await _dio.get('/api/v1/entitlements/me');
      final map = Map<String, dynamic>.from(response.data as Map);
      await _writeCache(_entCacheKey, map);
      return MyEntitlementsModel.fromJson(map);
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<PaymentQuoteModel> fetchPaymentQuote({
    required int amountPaise,
    int? customCommissionBps,
  }) async {
    try {
      final response = await _dio.get(
        '/api/v1/payments/quote',
        queryParameters: {
          'amountPaise': amountPaise,
          if (customCommissionBps != null)
            'customCommissionBps': customCommissionBps,
        },
      );
      return PaymentQuoteModel.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<List<CouponOfferModel>> fetchPublicOffers() async {
    try {
      final response = await _dio.get('/api/v1/coupons');
      if (response.data is List) {
        return (response.data as List<dynamic>)
            .whereType<Map<String, dynamic>>()
            .map(CouponOfferModel.fromJson)
            .where((c) => c.isActive)
            .toList();
      }
      return const [];
    } on DioException catch (e) {
      if (e.response?.statusCode == 404 || e.response?.statusCode == 403) {
        return const [];
      }
      return const [];
    } catch (_) {
      return const [];
    }
  }

  @override
  Future<Map<String, dynamic>> createEscrowRefund({
    required String paymentIntentId,
    required int amountPaise,
    required String reason,
  }) async {
    try {
      final response = await _dio.post(
        '/api/v1/payments/intents/$paymentIntentId/refunds',
        data: {'amount': amountPaise, 'reason': reason.trim()},
      );
      return Map<String, dynamic>.from(response.data as Map);
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<MySubscriptionsBundle?> getCachedSubscriptions() async {
    final map = await _readCache(_subCacheKey);
    if (map == null) return null;
    return MySubscriptionsBundle.fromJson(map, isOfflineCache: true);
  }

  @override
  Future<MyEntitlementsModel?> getCachedEntitlements() async {
    final map = await _readCache(_entCacheKey);
    if (map == null) return null;
    return MyEntitlementsModel.fromJson(map, isOfflineCache: true);
  }

  Future<void> _writeCache(String key, Map<String, dynamic> map) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(key, jsonEncode(map));
    } catch (_) {}
  }

  Future<Map<String, dynamic>?> _readCache(String key) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(key);
      if (raw == null || raw.isEmpty) return null;
      final decoded = jsonDecode(raw);
      return decoded is Map<String, dynamic> ? decoded : null;
    } catch (_) {
      return null;
    }
  }
}
