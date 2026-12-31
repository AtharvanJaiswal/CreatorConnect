import 'dart:async';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:razorpay_flutter/razorpay_flutter.dart';
import '../models/membership_models.dart';

enum RazorpayOutcomeStatus {
  success,
  failed,
  cancelled,
  unsupportedPlatform,
}

class RazorpayCheckoutResult {
  final RazorpayOutcomeStatus status;
  final String? paymentId;
  final String? orderId;
  final String? signature;
  final int? errorCode;
  final String? errorMessage;

  const RazorpayCheckoutResult({
    required this.status,
    this.paymentId,
    this.orderId,
    this.signature,
    this.errorCode,
    this.errorMessage,
  });
}

abstract class RazorpayCheckoutService {
  Future<RazorpayCheckoutResult> openCheckout({
    required String keyId,
    required BillingMode billingMode,
    required int amountPaise,
    required String currency,
    required String title,
    required String description,
    String? razorpayOrderId,
    String? razorpaySubscriptionId,
    String? razorpayOfferId,
    String? prefillName,
    String? prefillEmail,
    String? prefillPhone,
  });

  void dispose();
}

class PlatformRazorpayCheckoutService implements RazorpayCheckoutService {
  Razorpay? _razorpay;
  Completer<RazorpayCheckoutResult>? _activeCompleter;

  @override
  Future<RazorpayCheckoutResult> openCheckout({
    required String keyId,
    required BillingMode billingMode,
    required int amountPaise,
    required String currency,
    required String title,
    required String description,
    String? razorpayOrderId,
    String? razorpaySubscriptionId,
    String? razorpayOfferId,
    String? prefillName,
    String? prefillEmail,
    String? prefillPhone,
  }) async {
    if (kIsWeb) {
      return const RazorpayCheckoutResult(
        status: RazorpayOutcomeStatus.unsupportedPlatform,
        errorMessage:
            'Razorpay native checkout is available on Android and iOS builds.',
      );
    }

    if (keyId.trim().isEmpty) {
      return const RazorpayCheckoutResult(
        status: RazorpayOutcomeStatus.failed,
        errorMessage:
            'Payment gateway key is not configured for this build.',
      );
    }

    if (_activeCompleter != null && !_activeCompleter!.isCompleted) {
      return const RazorpayCheckoutResult(
        status: RazorpayOutcomeStatus.cancelled,
        errorMessage: 'A checkout sheet is already open.',
      );
    }

    _razorpay?.clear();
    final razorpay = Razorpay();
    _razorpay = razorpay;
    final completer = Completer<RazorpayCheckoutResult>();
    _activeCompleter = completer;

    razorpay.on(Razorpay.EVENT_PAYMENT_SUCCESS, (PaymentSuccessResponse res) {
      if (!completer.isCompleted) {
        completer.complete(
          RazorpayCheckoutResult(
            status: RazorpayOutcomeStatus.success,
            paymentId: res.paymentId,
            orderId: res.orderId,
            signature: res.signature,
          ),
        );
      }
      _cleanup();
    });

    razorpay.on(Razorpay.EVENT_PAYMENT_ERROR, (PaymentFailureResponse res) {
      if (!completer.isCompleted) {
        final cancelled = res.code == Razorpay.PAYMENT_CANCELLED;
        completer.complete(
          RazorpayCheckoutResult(
            status: cancelled
                ? RazorpayOutcomeStatus.cancelled
                : RazorpayOutcomeStatus.failed,
            errorCode: res.code,
            errorMessage:
                res.message?.trim().isNotEmpty == true
                    ? res.message!.trim()
                    : 'Payment could not be completed. No charge was confirmed.',
          ),
        );
      }
      _cleanup();
    });

    razorpay.on(Razorpay.EVENT_EXTERNAL_WALLET, (ExternalWalletResponse _) {
      if (!completer.isCompleted) {
        completer.complete(
          const RazorpayCheckoutResult(
            status: RazorpayOutcomeStatus.success,
          ),
        );
      }
      _cleanup();
    });

    final options = <String, dynamic>{
      'key': keyId.trim(),
      'name': title,
      'description': description,
      'currency': currency.toUpperCase(),
      'theme': {'color': '#161311'},
      'retry': {'enabled': true, 'max_count': 2},
      if (billingMode == BillingMode.recurringMandate &&
          razorpaySubscriptionId != null &&
          razorpaySubscriptionId.isNotEmpty) ...{
        'subscription_id': razorpaySubscriptionId,
        if (razorpayOfferId != null && razorpayOfferId.isNotEmpty)
          'offer_id': razorpayOfferId,
      } else ...{
        'amount': amountPaise,
        if (razorpayOrderId != null && razorpayOrderId.isNotEmpty)
          'order_id': razorpayOrderId,
      },
      'prefill': <String, dynamic>{
        if (prefillName != null && prefillName.trim().isNotEmpty)
          'name': prefillName.trim(),
        if (prefillEmail != null && prefillEmail.trim().isNotEmpty)
          'email': prefillEmail.trim(),
        if (prefillPhone != null && prefillPhone.trim().isNotEmpty)
          'contact': prefillPhone.trim(),
      },
    };

    try {
      razorpay.open(options);
    } catch (e) {
      _cleanup();
      if (!completer.isCompleted) {
        completer.complete(
          RazorpayCheckoutResult(
            status: RazorpayOutcomeStatus.failed,
            errorMessage: 'Unable to open Razorpay checkout: $e',
          ),
        );
      }
    }

    return completer.future;
  }

  void _cleanup() {
    _razorpay?.clear();
    _razorpay = null;
    _activeCompleter = null;
  }

  @override
  void dispose() {
    if (_activeCompleter != null && !_activeCompleter!.isCompleted) {
      _activeCompleter!.complete(
        const RazorpayCheckoutResult(status: RazorpayOutcomeStatus.cancelled),
      );
    }
    _cleanup();
  }
}
