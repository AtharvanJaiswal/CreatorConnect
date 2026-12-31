import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/config/env_config.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../../auth/domain/entities/user_role.dart';
import '../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../profile/data/repositories/profile_repository_impl.dart';
import '../data/membership_repository.dart';
import '../data/payout_repository.dart';
import '../data/razorpay_checkout_service.dart';
import '../models/membership_models.dart';

final membershipDioProvider = Provider<Dio>((ref) {
  return ApiClient.createDio();
});

final membershipRepositoryProvider = Provider<MembershipRepository>((ref) {
  return MembershipRepositoryImpl(ref.watch(membershipDioProvider));
});

final payoutRepositoryProvider = Provider<PayoutRepository>((ref) {
  return PayoutRepositoryImpl(ref.watch(membershipDioProvider));
});

final razorpayCheckoutServiceProvider = Provider<RazorpayCheckoutService>((
  ref,
) {
  final service = PlatformRazorpayCheckoutService();
  ref.onDispose(service.dispose);
  return service;
});

/// Strictly separates Creator vs Brand UX based on the authenticated user's active role.
final membershipRoleProvider = Provider<MembershipRole>((ref) {
  final dashState = ref.watch(homeDashboardProvider);
  final dashRole = dashState.role.trim().toUpperCase();
  if (dashRole == 'BRAND') return MembershipRole.brand;
  if (dashRole == 'CREATOR' ||
      dashRole == 'PROFESSIONAL' ||
      dashRole == 'PODCASTER') {
    return MembershipRole.creator;
  }
  final roles = ProfileRepositoryImpl.instance.authoritativeRoles;
  if (roles.contains(UserRole.brand) && !roles.contains(UserRole.creator)) {
    return MembershipRole.brand;
  }
  return MembershipRole.creator;
});

/// Live role-filtered plans from `GET /api/v1/subscriptions/plans?targetRole=...`.
final plansProvider = FutureProvider<List<SubscriptionPlanModel>>((ref) async {
  final role = ref.watch(membershipRoleProvider);
  final repo = ref.watch(membershipRepositoryProvider);
  return repo.fetchPlans(targetRole: role.apiValue);
});

/// Live active subscription, history & payment invoices, with read-only offline cache fallback.
final mySubscriptionProvider = FutureProvider<MySubscriptionsBundle>((
  ref,
) async {
  final repo = ref.watch(membershipRepositoryProvider);
  try {
    return await repo.fetchMySubscriptions();
  } catch (e) {
    final cached = await repo.getCachedSubscriptions();
    if (cached != null) return cached;
    rethrow;
  }
});

/// Live entitlements matrix from `GET /api/v1/entitlements/me`, with offline cache fallback.
final entitlementsProvider = FutureProvider<MyEntitlementsModel>((ref) async {
  final repo = ref.watch(membershipRepositoryProvider);
  try {
    return await repo.fetchMyEntitlements();
  } catch (e) {
    final cached = await repo.getCachedEntitlements();
    if (cached != null) return cached;
    rethrow;
  }
});

/// Live creator wallet balance & limits from `GET /api/v1/payouts/summary`.
final payoutBalanceProvider = FutureProvider<PayoutWalletSummaryModel>((
  ref,
) async {
  final repo = ref.watch(payoutRepositoryProvider);
  try {
    return await repo.fetchWalletSummary();
  } catch (e) {
    final cached = await repo.getCachedWalletSummary();
    if (cached != null) return cached;
    rethrow;
  }
});

/// Live creator payout accounts from `GET /api/v1/payout-accounts`.
final payoutAccountsProvider = FutureProvider<List<PayoutAccountModel>>((
  ref,
) async {
  return ref.watch(payoutRepositoryProvider).fetchAccounts();
});

/// Live creator payout history from `GET /api/v1/payouts/me`.
final payoutHistoryProvider = FutureProvider<List<PayoutRequestModel>>((
  ref,
) async {
  return ref.watch(payoutRepositoryProvider).fetchPayoutHistory();
});

class PayoutActions {
  final Ref _ref;

  const PayoutActions(this._ref);

  Future<PayoutAccountModel> setDefaultAccount(String accountId) async {
    final updated = await _ref
        .read(payoutRepositoryProvider)
        .setDefaultAccount(accountId);
    _ref.invalidate(payoutAccountsProvider);
    _ref.invalidate(payoutBalanceProvider);
    return updated;
  }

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
    final created = await _ref.read(payoutRepositoryProvider).createAccount(
          accountType: accountType,
          accountHolderName: accountHolderName,
          accountNumber: accountNumber,
          ifscCode: ifscCode,
          bankName: bankName,
          vpa: vpa,
          panNumber: panNumber,
          setAsPrimary: setAsPrimary,
        );
    _ref.invalidate(payoutAccountsProvider);
    _ref.invalidate(payoutBalanceProvider);
    return created;
  }

  Future<void> deleteAccount(String accountId) async {
    await _ref.read(payoutRepositoryProvider).deleteAccount(accountId);
    _ref.invalidate(payoutAccountsProvider);
    _ref.invalidate(payoutBalanceProvider);
  }

  Future<PayoutRequestModel> requestPayout({
    required String payoutAccountId,
    required PayoutMode mode,
    required int amountPaise,
    String? idempotencyKey,
  }) async {
    final created = await _ref.read(payoutRepositoryProvider).requestPayout(
          payoutAccountId: payoutAccountId,
          mode: mode,
          amountPaise: amountPaise,
          idempotencyKey: idempotencyKey,
        );
    _ref.invalidate(payoutBalanceProvider);
    _ref.invalidate(payoutHistoryProvider);
    return created;
  }
}

final payoutActionsProvider = Provider<PayoutActions>((ref) {
  return PayoutActions(ref);
});

/// Live escrow commission + 18% GST quote from `GET /api/v1/payments/quote?amountPaise=...`.
final paymentQuoteProvider = FutureProvider.family<PaymentQuoteModel, int>((
  ref,
  amountPaise,
) async {
  return ref
      .watch(membershipRepositoryProvider)
      .fetchPaymentQuote(amountPaise: amountPaise);
});

/// Available offers list (queries backend; stays empty when no public feed is exposed).
final publicOffersProvider = FutureProvider<List<CouponOfferModel>>((
  ref,
) async {
  return ref.watch(membershipRepositoryProvider).fetchPublicOffers();
});

enum CheckoutPhase {
  idle,
  validatingCoupon,
  initiatingCheckout,
  razorpayOpen,
  pollingWebhook,
  succeeded,
  pendingWebhook,
  failed,
}

@immutable
class CheckoutState {
  final SubscriptionPlanModel? plan;
  final SubscriptionPlanVersionModel? version;
  final BillingCycle billingCycle;
  final BillingMode? preferredBillingMode;
  final String couponCode;
  final CouponPreviewModel? couponPreview;
  final String? couponError;
  final bool useBrandGstin;
  final String brandGstin;
  final CheckoutPhase phase;
  final SubscriptionCheckoutResponseModel? lastCheckout;
  final UserSubscriptionModel? confirmedSubscription;
  final String? paymentId;
  final String? errorMessage;

  const CheckoutState({
    this.plan,
    this.version,
    this.billingCycle = BillingCycle.monthly,
    this.preferredBillingMode,
    this.couponCode = '',
    this.couponPreview,
    this.couponError,
    this.useBrandGstin = false,
    this.brandGstin = '',
    this.phase = CheckoutPhase.idle,
    this.lastCheckout,
    this.confirmedSubscription,
    this.paymentId,
    this.errorMessage,
  });

  bool get isBusy =>
      phase == CheckoutPhase.initiatingCheckout ||
      phase == CheckoutPhase.razorpayOpen ||
      phase == CheckoutPhase.pollingWebhook;

  int get basePricePaise =>
      (couponPreview != null && couponPreview!.valid)
          ? couponPreview!.basePricePaise
          : (version?.pricePaise ?? 0);
  int get discountPaise =>
      (couponPreview != null && couponPreview!.valid)
          ? couponPreview!.discountPaise
          : 0;
  int get discountedPricePaise =>
      (couponPreview != null && couponPreview!.valid)
          ? couponPreview!.discountedPricePaise
          : basePricePaise;
  int? get effectiveGstBps =>
      (couponPreview != null && couponPreview!.valid && couponPreview!.gstBps != null)
          ? couponPreview!.gstBps
          : version?.gstBps;

  int get taxPaise =>
      (couponPreview != null && couponPreview!.valid)
          ? couponPreview!.taxPaise
          : _computeTaxFallbackPaise();
  int get netPayablePaise =>
      (couponPreview != null && couponPreview!.valid)
          ? couponPreview!.finalPayablePaise
          : _computeTotalFallbackPaise();

  int _computeTaxFallbackPaise() {
    final v = version;
    final gstBps = v?.gstBps;
    if (v == null || v.pricePaise <= 0 || gstBps == null || gstBps <= 0) return 0;
    if (v.gstInclusive) {
      return (v.pricePaise * gstBps) ~/ (10000 + gstBps);
    }
    return (v.pricePaise * gstBps) ~/ 10000;
  }

  int _computeTotalFallbackPaise() {
    final v = version;
    if (v == null) return 0;
    if (v.gstInclusive) return v.pricePaise;
    return v.pricePaise + _computeTaxFallbackPaise();
  }

  CheckoutState copyWith({
    SubscriptionPlanModel? plan,
    SubscriptionPlanVersionModel? version,
    BillingCycle? billingCycle,
    BillingMode? preferredBillingMode,
    String? couponCode,
    CouponPreviewModel? couponPreview,
    bool clearCouponPreview = false,
    String? couponError,
    bool clearCouponError = false,
    bool? useBrandGstin,
    String? brandGstin,
    CheckoutPhase? phase,
    SubscriptionCheckoutResponseModel? lastCheckout,
    UserSubscriptionModel? confirmedSubscription,
    String? paymentId,
    String? errorMessage,
    bool clearError = false,
  }) {
    return CheckoutState(
      plan: plan ?? this.plan,
      version: version ?? this.version,
      billingCycle: billingCycle ?? this.billingCycle,
      preferredBillingMode: preferredBillingMode ?? this.preferredBillingMode,
      couponCode: couponCode ?? this.couponCode,
      couponPreview:
          clearCouponPreview ? null : (couponPreview ?? this.couponPreview),
      couponError: clearCouponError ? null : (couponError ?? this.couponError),
      useBrandGstin: useBrandGstin ?? this.useBrandGstin,
      brandGstin: brandGstin ?? this.brandGstin,
      phase: phase ?? this.phase,
      lastCheckout: lastCheckout ?? this.lastCheckout,
      confirmedSubscription:
          confirmedSubscription ?? this.confirmedSubscription,
      paymentId: paymentId ?? this.paymentId,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class CheckoutController extends StateNotifier<CheckoutState> {
  final Ref _ref;
  final Future<void> Function(Duration)? _delayOverride;

  CheckoutController(this._ref, {Future<void> Function(Duration)? delayFn})
    : _delayOverride = delayFn,
      super(const CheckoutState());

  void selectPlan(
    SubscriptionPlanModel plan, {
    BillingCycle? cycle,
  }) {
    final targetCycle = cycle ?? state.billingCycle;
    final ver = plan.versionForCycle(targetCycle);
    final defaultMode = ver?.billingMode == BillingMode.hybrid
        ? BillingMode.prepaidOrder
        : ver?.billingMode;
    state = CheckoutState(
      plan: plan,
      version: ver,
      billingCycle: targetCycle,
      preferredBillingMode: defaultMode,
      useBrandGstin: state.useBrandGstin,
      brandGstin: state.brandGstin,
    );
  }

  void setBillingCycle(BillingCycle cycle) {
    final p = state.plan;
    if (p == null) {
      state = state.copyWith(billingCycle: cycle);
      return;
    }
    final ver = p.versionForCycle(cycle);
    state = state.copyWith(
      billingCycle: cycle,
      version: ver,
      clearCouponPreview: true,
      clearCouponError: true,
      couponCode: '',
    );
  }

  void setPreferredBillingMode(BillingMode mode) {
    state = state.copyWith(preferredBillingMode: mode);
  }

  void setBrandGstin({bool? enabled, String? gstin}) {
    state = state.copyWith(
      useBrandGstin: enabled ?? state.useBrandGstin,
      brandGstin: gstin ?? state.brandGstin,
    );
  }

  void clearCoupon() {
    state = state.copyWith(
      couponCode: '',
      clearCouponPreview: true,
      clearCouponError: true,
    );
  }

  Future<void> applyCoupon(String rawCode) async {
    final version = state.version;
    final clean = rawCode.trim().toUpperCase();
    if (version == null) return;
    if (clean.length < 2) {
      state = state.copyWith(
        couponError: 'Enter a promo code to apply.',
        clearCouponPreview: true,
      );
      return;
    }

    state = state.copyWith(
      couponCode: clean,
      phase: CheckoutPhase.validatingCoupon,
      clearCouponError: true,
    );

    try {
      final preview = await _ref
          .read(membershipRepositoryProvider)
          .previewCoupon(code: clean, planVersionId: version.id);
      if (!preview.valid) {
        state = state.copyWith(
          phase: CheckoutPhase.idle,
          clearCouponPreview: true,
          couponError:
              preview.reason ?? 'Coupon $clean cannot be applied to this plan.',
        );
      } else {
        state = state.copyWith(
          phase: CheckoutPhase.idle,
          couponPreview: preview,
          clearCouponError: true,
        );
      }
    } catch (e) {
      state = state.copyWith(
        phase: CheckoutPhase.idle,
        clearCouponPreview: true,
        couponError: e is AppException ? e.message : e.toString(),
      );
    }
  }

  /// Launches checkout with webhook-first verification (`DLG-80`).
  /// Never unlocks plan locally until confirmed by `/api/v1/subscriptions/me` + `/api/v1/entitlements/me`.
  Future<CheckoutPhase> startPayment({
    VoidCallback? onShowProcessingOverlay,
    VoidCallback? onHideProcessingOverlay,
  }) async {
    final version = state.version;
    if (version == null || state.isBusy) {
      return state.phase;
    }

    state = state.copyWith(
      phase: CheckoutPhase.initiatingCheckout,
      clearError: true,
    );

    try {
      final repo = _ref.read(membershipRepositoryProvider);
      final validCoupon =
          (state.couponPreview != null && state.couponPreview!.valid)
              ? state.couponPreview!.code
              : null;

      final checkoutRes = await repo.createCheckout(
        planVersionId: version.id,
        couponCode: validCoupon,
        preferredBillingMode:
            version.billingMode == BillingMode.hybrid
                ? state.preferredBillingMode?.apiValue
                : null,
      );

      state = state.copyWith(lastCheckout: checkoutRes);

      // Zero-payable (100% coupon / free trial): backend activated immediately in DB
      if (checkoutRes.activatedImmediately ||
          checkoutRes.finalPayablePaise == 0) {
        onShowProcessingOverlay?.call();
        state = state.copyWith(phase: CheckoutPhase.pollingWebhook);
        final confirmed = await _confirmSubscriptionAndEntitlements(
          expectedSubscriptionId: checkoutRes.subscriptionId,
        );
        onHideProcessingOverlay?.call();
        _ref.invalidate(mySubscriptionProvider);
        _ref.invalidate(entitlementsProvider);
        state = state.copyWith(
          phase:
              confirmed != null
                  ? CheckoutPhase.succeeded
                  : CheckoutPhase.pendingWebhook,
          confirmedSubscription: confirmed,
        );
        return state.phase;
      }

      final keyId = (checkoutRes.razorpayKeyId ?? '').trim().isNotEmpty
          ? checkoutRes.razorpayKeyId!.trim()
          : EnvironmentConfig.current.razorpayKeyId;

      String? name;
      String? email;
      String? phone;
      try {
        final user = Supabase.instance.client.auth.currentUser;
        email = user?.email;
        phone = user?.phone;
        name = (user?.userMetadata?['name'] as String?)?.trim();
      } catch (_) {}

      state = state.copyWith(phase: CheckoutPhase.razorpayOpen);
      final rzpResult = await _ref
          .read(razorpayCheckoutServiceProvider)
          .openCheckout(
            keyId: keyId,
            billingMode: checkoutRes.billingMode,
            amountPaise: checkoutRes.finalPayablePaise,
            currency: checkoutRes.currency,
            title: 'CreatorPeep',
            description: state.plan?.name ?? 'CreatorPeep Membership',
            razorpayOrderId: checkoutRes.razorpayOrderId,
            razorpaySubscriptionId: checkoutRes.razorpaySubscriptionId,
            razorpayOfferId: checkoutRes.razorpayOfferId,
            prefillName: name,
            prefillEmail: email,
            prefillPhone: phone,
          );

      if (rzpResult.status == RazorpayOutcomeStatus.cancelled) {
        try {
          await repo.abortCheckout(checkoutRes.subscriptionId);
        } catch (_) {}
        state = state.copyWith(
          phase: CheckoutPhase.failed,
          errorMessage:
              'Payment was cancelled before completion. No feature was unlocked and any reserved coupon was released.',
        );
        return CheckoutPhase.failed;
      }

      if (rzpResult.status == RazorpayOutcomeStatus.failed ||
          rzpResult.status == RazorpayOutcomeStatus.unsupportedPlatform) {
        try {
          await repo.abortCheckout(checkoutRes.subscriptionId);
        } catch (_) {}
        state = state.copyWith(
          phase: CheckoutPhase.failed,
          errorMessage:
              rzpResult.errorMessage ??
              'Payment could not be completed. Nothing was unlocked and any reserved coupon was released.',
        );
        return CheckoutPhase.failed;
      }

      // Payment captured on client -> MUST wait for backend webhook confirmation!
      onShowProcessingOverlay?.call();
      state = state.copyWith(
        phase: CheckoutPhase.pollingWebhook,
        paymentId: rzpResult.paymentId,
      );

      final confirmed = await _confirmSubscriptionAndEntitlements(
        expectedSubscriptionId: checkoutRes.subscriptionId,
      );

      onHideProcessingOverlay?.call();
      _ref.invalidate(mySubscriptionProvider);
      _ref.invalidate(entitlementsProvider);

      if (confirmed != null) {
        state = state.copyWith(
          phase: CheckoutPhase.succeeded,
          confirmedSubscription: confirmed,
        );
      } else {
        state = state.copyWith(
          phase: CheckoutPhase.pendingWebhook,
          errorMessage:
              'Your payment succeeded and we are waiting for bank confirmation. Your plan will unlock automatically as soon as the webhook finishes.',
        );
      }
      return state.phase;
    } catch (e) {
      onHideProcessingOverlay?.call();
      state = state.copyWith(
        phase: CheckoutPhase.failed,
        errorMessage: e is AppException ? e.message : e.toString(),
      );
      return CheckoutPhase.failed;
    }
  }

  /// Exponential backoff polling (`1s -> 2s -> 4s -> 6s -> 8s -> 8s`, ~45s total).
  Future<UserSubscriptionModel?> _confirmSubscriptionAndEntitlements({
    required String expectedSubscriptionId,
  }) async {
    const scheduleSeconds = [1, 2, 4, 6, 8, 8, 8, 8];
    final repo = _ref.read(membershipRepositoryProvider);

    for (var attempt = 0; attempt < scheduleSeconds.length; attempt++) {
      try {
        final bundle = await repo.fetchMySubscriptions();
        final active = bundle.active;
        if (active != null &&
            (active.id == expectedSubscriptionId ||
                active.status.grantsAccess)) {
          await repo.fetchMyEntitlements();
          return active;
        }
      } catch (_) {}

      final delay = Duration(seconds: scheduleSeconds[attempt]);
      await (_delayOverride != null
          ? _delayOverride(delay)
          : Future<void>.delayed(delay));
    }
    return null;
  }

  void resetResult() {
    state = state.copyWith(phase: CheckoutPhase.idle, clearError: true);
  }
}

final checkoutControllerProvider =
    StateNotifierProvider<CheckoutController, CheckoutState>((ref) {
      return CheckoutController(ref);
    });
