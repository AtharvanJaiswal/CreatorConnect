import 'dart:convert';
import 'dart:math';
import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../core/errors/app_error_handler.dart';
import '../models/membership_models.dart';

abstract class PayoutRepository {
  Future<List<PayoutAccountModel>> fetchAccounts();
  Future<PayoutAccountModel> createAccount({
    required PayoutAccountType accountType,
    required String accountHolderName,
    String? accountNumber,
    String? ifscCode,
    String? bankName,
    String? vpa,
    String? panNumber,
    bool setAsPrimary = false,
  });
  Future<void> deleteAccount(String id);
  Future<PayoutAccountModel> setDefaultAccount(String id);
  Future<PayoutWalletSummaryModel> fetchWalletSummary();
  Future<PayoutRequestModel> requestPayout({
    required String payoutAccountId,
    required PayoutMode mode,
    required int amountPaise,
    String? idempotencyKey,
  });
  Future<List<PayoutRequestModel>> fetchPayoutHistory();
  Future<PayoutWalletSummaryModel?> getCachedWalletSummary();
}

class PayoutRepositoryImpl implements PayoutRepository {
  static const String _walletCacheKey = 'module_l_wallet_summary_cache_v1';
  final Dio _dio;

  PayoutRepositoryImpl(this._dio);

  @override
  Future<List<PayoutAccountModel>> fetchAccounts() async {
    try {
      final response = await _dio.get('/api/v1/payout-accounts');
      final list = response.data is List
          ? response.data as List<dynamic>
          : const [];
      return list
          .whereType<Map<String, dynamic>>()
          .map(PayoutAccountModel.fromJson)
          .where((a) => a.isActive)
          .toList();
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<PayoutAccountModel> createAccount({
    required PayoutAccountType accountType,
    required String accountHolderName,
    String? accountNumber,
    String? ifscCode,
    String? bankName,
    String? vpa,
    String? panNumber,
    bool setAsPrimary = false,
  }) async {
    try {
      final payload = <String, dynamic>{
        'accountType': accountType.apiValue,
        'accountHolderName': accountHolderName.trim(),
        'setAsPrimary': setAsPrimary,
        if (accountType == PayoutAccountType.bankAccount) ...{
          if (accountNumber != null && accountNumber.trim().isNotEmpty)
            'accountNumber': accountNumber.trim(),
          if (ifscCode != null && ifscCode.trim().isNotEmpty)
            'ifscCode': ifscCode.trim().toUpperCase(),
          if (bankName != null && bankName.trim().isNotEmpty)
            'bankName': bankName.trim(),
        } else ...{
          if (vpa != null && vpa.trim().isNotEmpty) 'vpa': vpa.trim(),
        },
        if (panNumber != null && panNumber.trim().isNotEmpty)
          'panNumber': panNumber.trim().toUpperCase(),
      };
      final response = await _dio.post(
        '/api/v1/payout-accounts',
        data: payload,
      );
      return PayoutAccountModel.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<void> deleteAccount(String id) async {
    try {
      await _dio.delete('/api/v1/payout-accounts/$id');
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<PayoutAccountModel> setDefaultAccount(String id) async {
    try {
      final response = await _dio.patch('/api/v1/payout-accounts/$id/default');
      return PayoutAccountModel.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<PayoutWalletSummaryModel> fetchWalletSummary() async {
    try {
      final response = await _dio.get('/api/v1/payouts/summary');
      final map = Map<String, dynamic>.from(response.data as Map);
      await _writeWalletCache(map);
      return PayoutWalletSummaryModel.fromJson(map);
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<PayoutRequestModel> requestPayout({
    required String payoutAccountId,
    required PayoutMode mode,
    required int amountPaise,
    String? idempotencyKey,
  }) async {
    final key = idempotencyKey ?? _generateIdempotencyKey();
    try {
      final response = await _dio.post(
        '/api/v1/payouts/request',
        data: {
          'payoutAccountId': payoutAccountId,
          'mode': mode.apiValue,
          'amountPaise': amountPaise,
          'idempotencyKey': key,
        },
      );
      return PayoutRequestModel.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<List<PayoutRequestModel>> fetchPayoutHistory() async {
    try {
      final response = await _dio.get('/api/v1/payouts/me');
      final list = response.data is List
          ? response.data as List<dynamic>
          : const [];
      return list
          .whereType<Map<String, dynamic>>()
          .map(PayoutRequestModel.fromJson)
          .toList();
    } catch (e) {
      throw AppErrorHandler.parse(e);
    }
  }

  @override
  Future<PayoutWalletSummaryModel?> getCachedWalletSummary() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_walletCacheKey);
      if (raw == null || raw.isEmpty) return null;
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        return PayoutWalletSummaryModel.fromJson(decoded, isOfflineCache: true);
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  Future<void> _writeWalletCache(Map<String, dynamic> map) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_walletCacheKey, jsonEncode(map));
    } catch (_) {}
  }

  static String createIdempotencyKey() {
    final rng = Random.secure();
    final suffix = List.generate(
      12,
      (_) => rng.nextInt(36).toRadixString(36),
    ).join();
    return 'wd-${DateTime.now().microsecondsSinceEpoch}-$suffix';
  }

  String _generateIdempotencyKey() => createIdempotencyKey();
}
