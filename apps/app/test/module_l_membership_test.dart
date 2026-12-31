import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:creatorconnect/core/network/api_client.dart';
import 'package:creatorconnect/features/escrow/presentation/widgets/project_escrow_quote_widget.dart';
import 'package:creatorconnect/features/membership/data/membership_repository.dart';
import 'package:creatorconnect/features/membership/data/payout_repository.dart';
import 'package:creatorconnect/features/membership/data/razorpay_checkout_service.dart';
import 'package:creatorconnect/features/membership/models/membership_models.dart';
import 'package:creatorconnect/features/membership/screens/creator/payout_accounts_screen.dart';
import 'package:creatorconnect/features/membership/providers/membership_providers.dart';
import 'package:creatorconnect/features/membership/screens/brand/brand_billing_profile_screen.dart';
import 'package:creatorconnect/features/membership/screens/brand/brand_plans_screen.dart';
import 'package:creatorconnect/features/membership/screens/creator/creator_plans_screen.dart';
import 'package:creatorconnect/features/membership/screens/creator/creator_wallet_screen.dart';
import 'package:creatorconnect/features/membership/screens/creator/withdraw_funds_screen.dart';
import 'package:creatorconnect/features/membership/screens/shared/checkout_screen.dart';
import 'package:creatorconnect/features/membership/widgets/module_l_dialogs.dart';

class _FakeDioAdapter implements HttpClientAdapter {
  final ResponseBody Function(RequestOptions options) handler;

  _FakeDioAdapter(this.handler);

  static ResponseBody jsonResponse(dynamic data, {int statusCode = 200}) {
    final bytes = utf8.encode(jsonEncode(data));
    return ResponseBody.fromBytes(
      Uint8List.fromList(bytes),
      statusCode,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    return handler(options);
  }
}

class _FakeRazorpayService implements RazorpayCheckoutService {
  int openCount = 0;
  int? lastAmountPaise;
  String? lastOrderId;
  String? lastSubscriptionId;
  String? lastOfferId;
  BillingMode? lastBillingMode;
  RazorpayCheckoutResult nextResult = const RazorpayCheckoutResult(
    status: RazorpayOutcomeStatus.success,
    paymentId: 'pay_test_123',
    orderId: 'order_test_123',
  );

  @override
  void dispose() {}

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
    openCount += 1;
    lastAmountPaise = amountPaise;
    lastOrderId = razorpayOrderId;
    lastSubscriptionId = razorpaySubscriptionId;
    lastOfferId = razorpayOfferId;
    lastBillingMode = billingMode;
    return nextResult;
  }
}

Dio _createFakeDio(_FakeDioAdapter adapter) {
  final dio = Dio(BaseOptions(baseUrl: 'https://api.test.local'));
  dio.httpClientAdapter = adapter;
  return dio;
}

SubscriptionPlanModel _sampleCreatorPlan() => SubscriptionPlanModel.fromJson({
  'id': 'plan-creator-pro',
  'code': 'creator_pro',
  'name': 'Creator Pro',
  'description': 'Pro tools for active creators',
  'targetRole': 'CREATOR',
  'status': 'ACTIVE',
  'displayOrder': 1,
  'badgeText': 'Most Popular',
  'isPopular': true,
  'versions': [
    {
      'id': 'ver-creator-pro-m',
      'planId': 'plan-creator-pro',
      'version': 1,
      'billingCycle': 'MONTHLY',
      'durationDays': 30,
      'pricePaise': 49900,
      'currency': 'INR',
      'billingMode': 'PREPAID_ORDER',
      'trialDays': 7,
      'gracePeriodDays': 3,
      'razorpayPlanId': null,
      'gstInclusive': false,
      'gstBps': 1800,
      'isActiveForNewSignups': true,
      'entitlements': [
        {
          'featureKey': 'creator.daily_pitch_limit',
          'targetRole': 'CREATOR',
          'value': '30',
        },
        {
          'featureKey': 'community.max_joined_hubs',
          'targetRole': 'BOTH',
          'value': '2',
        },
      ],
    },
  ],
});

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('Module L: Membership, Coupons, Interceptor, Role Routing & Payouts', () {
    testWidgets(
      'L02 Checkout renders live coupon preview + GST math and switches to Activate for ₹0 on 100% coupon',
      (tester) async {
        final plan = _sampleCreatorPlan();
        final adapter = _FakeDioAdapter((options) {
          if (options.path == '/api/v1/coupons/preview') {
            final code = (options.data as Map)['code'] as String;
            if (code == 'FREE100') {
              return _FakeDioAdapter.jsonResponse({
                'valid': true,
                'code': 'FREE100',
                'discountType': 'PERCENT',
                'basePricePaise': 49900,
                'discountPaise': 49900,
                'bonusTrialDays': 0,
                'taxPaise': 0,
                'finalPayablePaise': 0,
                'currency': 'INR',
                'razorpayOfferId': null,
              });
            }
            return _FakeDioAdapter.jsonResponse({
              'valid': true,
              'code': code,
              'discountType': 'FLAT_PAISA',
              'basePricePaise': 49900,
              'discountPaise': 10000,
              'bonusTrialDays': 0,
              'taxPaise': 7182,
              'finalPayablePaise': 47082,
              'currency': 'INR',
              'razorpayOfferId': null,
            });
          }
          if (options.path == '/api/v1/coupons') {
            return _FakeDioAdapter.jsonResponse([], statusCode: 404);
          }
          return _FakeDioAdapter.jsonResponse({});
        });

        final dio = _createFakeDio(adapter);
        final fakeRazorpay = _FakeRazorpayService();
        final container = ProviderContainer(
          overrides: [
            membershipRoleProvider.overrideWithValue(MembershipRole.creator),
            membershipRepositoryProvider.overrideWithValue(
              MembershipRepositoryImpl(dio),
            ),
            razorpayCheckoutServiceProvider.overrideWithValue(fakeRazorpay),
          ],
        );
        addTearDown(container.dispose);

        container.read(checkoutControllerProvider.notifier).selectPlan(plan);

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: const MaterialApp(home: CheckoutScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('₹499.00'), findsOneWidget);
        expect(find.text('₹89.82'), findsOneWidget);
        expect(find.text('₹588.82'), findsOneWidget);

        await tester.enterText(find.byType(TextField).first, 'CREATOR100');
        await tester.tap(find.text('Apply'));
        await tester.pumpAndSettle();

        expect(find.text('₹470.82'), findsOneWidget);
        expect(find.textContaining('Pay ₹470.82'), findsOneWidget);

        await tester.enterText(find.byType(TextField).first, 'FREE100');
        await tester.tap(find.text('Apply'));
        await tester.pumpAndSettle();

        expect(find.text('Activate for ₹0'), findsOneWidget);
        expect(fakeRazorpay.openCount, 0);
      },
    );

    test(
      'Webhook-first confirmation polls /subscriptions/me until backend activates subscription',
      () async {
        final plan = _sampleCreatorPlan();
        var meCalls = 0;
        final adapter = _FakeDioAdapter((options) {
          if (options.path == '/api/v1/subscriptions/checkout') {
            return _FakeDioAdapter.jsonResponse({
              'activatedImmediately': false,
              'subscriptionId': 'sub-new-1',
              'status': 'PAST_DUE',
              'billingMode': 'PREPAID_ORDER',
              'provider': 'RAZORPAY',
              'razorpayOrderId': 'order_rzp_1',
              'razorpaySubscriptionId': null,
              'razorpayKeyId': 'rzp_test_key',
              'razorpayOfferId': null,
              'grossAmountPaise': 49900,
              'discountPaise': 0,
              'taxPaise': 8982,
              'finalPayablePaise': 58882,
              'currency': 'INR',
            }, statusCode: 201);
          }
          if (options.path == '/api/v1/subscriptions/me') {
            meCalls += 1;
            return _FakeDioAdapter.jsonResponse({
              'active': meCalls >= 2
                  ? {
                      'id': 'sub-new-1',
                      'userId': 'u-1',
                      'planVersionId': 'ver-creator-pro-m',
                      'planCode': 'creator_pro',
                      'planName': 'Creator Pro',
                      'status': 'ACTIVE',
                      'provider': 'RAZORPAY',
                      'providerSubscriptionId': null,
                      'trialStartsAt': null,
                      'trialEndsAt': null,
                      'currentPeriodStart': '2026-12-27T00:00:00.000Z',
                      'currentPeriodEnd': '2027-01-26T00:00:00.000Z',
                      'graceEndsAt': null,
                      'cancelAtPeriodEnd': false,
                      'cancelledAt': null,
                      'cancelReason': null,
                      'autoRenew': false,
                      'createdAt': '2026-12-27T00:00:00.000Z',
                      'updatedAt': '2026-12-27T00:00:00.000Z',
                    }
                  : null,
              'history': [],
              'payments': [],
            });
          }
          if (options.path == '/api/v1/entitlements/me') {
            return _FakeDioAdapter.jsonResponse({
              'userId': 'u-1',
              'subscription': null,
              'features': {},
              'resolvedAt': '2026-12-27T00:00:00.000Z',
            });
          }
          return _FakeDioAdapter.jsonResponse({});
        });

        final dio = _createFakeDio(adapter);
        final fakeRazorpay = _FakeRazorpayService();
        final container = ProviderContainer(
          overrides: [
            membershipRoleProvider.overrideWithValue(MembershipRole.creator),
            membershipRepositoryProvider.overrideWithValue(
              MembershipRepositoryImpl(dio),
            ),
            razorpayCheckoutServiceProvider.overrideWithValue(fakeRazorpay),
            checkoutControllerProvider.overrideWith(
              (ref) => CheckoutController(
                ref,
                delayFn: (_) async {},
              ),
            ),
          ],
        );
        addTearDown(container.dispose);

        final ctrl = container.read(checkoutControllerProvider.notifier);
        ctrl.selectPlan(plan);
        final phase = await ctrl.startPayment();

        expect(fakeRazorpay.openCount, 1);
        expect(meCalls, 2);
        expect(phase, CheckoutPhase.succeeded);
        expect(
          container.read(checkoutControllerProvider).confirmedSubscription?.id,
          'sub-new-1',
        );
      },
    );

    testWidgets(
      'FeatureLockedInterceptor catches HTTP 403 FEATURE_LOCKED / QUOTA_EXCEEDED and opens DLG-87 sheet',
      (tester) async {
        final adapter = _FakeDioAdapter((options) {
          return _FakeDioAdapter.jsonResponse({
            'code': 'QUOTA_EXCEEDED',
            'featureKey': 'creator.daily_pitch_limit',
            'usedCount': 5,
            'limitValue': 5,
            'resetAt': 'Jan 1, 2027',
            'upgradePrompt':
                'You used all 5 daily pitches. Upgrade to Creator Pro for 30/day.',
          }, statusCode: 403);
        });
        final dio = _createFakeDio(adapter);
        FeatureLockedPayload? captured;
        dio.interceptors.add(
          FeatureLockedInterceptor(onFeatureLocked: (p) => captured = p),
        );

        await tester.pumpWidget(
          MaterialApp(
            home: Builder(
              builder: (context) => Scaffold(
                body: Center(
                  child: ElevatedButton(
                    onPressed: () async {
                      try {
                        await dio.post('/api/v1/applications');
                      } on DioException {
                        if (captured != null && context.mounted) {
                          await FeatureLockedSheet.show(
                            context,
                            payload: captured!,
                            onUpgradeTap: () {},
                          );
                        }
                      }
                    },
                    child: const Text('Submit Pitch'),
                  ),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Submit Pitch'));
        await tester.pumpAndSettle();

        expect(captured, isNotNull);
        expect(captured!.code, 'QUOTA_EXCEEDED');
        expect(find.text('DLG-87 · Upgrade Required'), findsOneWidget);
        expect(find.text('5 / 5'), findsOneWidget);
        expect(find.text('Resets: Jan 1, 2027'), findsOneWidget);
        expect(find.text('Upgrade Plan'), findsOneWidget);
      },
    );

    testWidgets(
      'Role routing separates CREATOR vs BRAND plans, wallet, and billing screens',
      (tester) async {
        final adapter = _FakeDioAdapter((options) {
          if (options.path == '/api/v1/subscriptions/plans') {
            final role = options.queryParameters['targetRole'];
            if (role == 'BRAND') {
              return _FakeDioAdapter.jsonResponse([_sampleBrandPlanJson()]);
            }
            return _FakeDioAdapter.jsonResponse([_sampleCreatorPlanJson()]);
          }
          if (options.path == '/api/v1/subscriptions/me') {
            return _FakeDioAdapter.jsonResponse({
              'active': null,
              'history': [],
              'payments': [],
            });
          }
          if (options.path == '/api/v1/entitlements/me') {
            return _FakeDioAdapter.jsonResponse({
              'userId': 'u-1',
              'subscription': null,
              'features': {},
              'resolvedAt': '2026-12-27T00:00:00.000Z',
            });
          }
          return _FakeDioAdapter.jsonResponse({});
        });
        final repo = MembershipRepositoryImpl(_createFakeDio(adapter));

        // 1. CREATOR role sees CreatorPlansScreen and blocks BrandBillingProfileScreen
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              membershipRoleProvider.overrideWithValue(MembershipRole.creator),
              membershipRepositoryProvider.overrideWithValue(repo),
            ],
            child: const MaterialApp(home: CreatorPlansScreen()),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Creator Pro'), findsOneWidget);
        expect(find.text('Brand Growth'), findsNothing);

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              membershipRoleProvider.overrideWithValue(MembershipRole.creator),
              membershipRepositoryProvider.overrideWithValue(repo),
            ],
            child: const MaterialApp(home: BrandBillingProfileScreen()),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Brand Workspace Only'), findsOneWidget);

        // 2. BRAND role sees BrandPlansScreen and blocks CreatorWalletScreen
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              membershipRoleProvider.overrideWithValue(MembershipRole.brand),
              membershipRepositoryProvider.overrideWithValue(repo),
            ],
            child: const MaterialApp(home: BrandPlansScreen()),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Brand Growth'), findsOneWidget);
        expect(find.text('Creator Pro'), findsNothing);

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              membershipRoleProvider.overrideWithValue(MembershipRole.brand),
              membershipRepositoryProvider.overrideWithValue(repo),
            ],
            child: const MaterialApp(home: CreatorWalletScreen()),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Creator Workspace Only'), findsOneWidget);
      },
    );

    testWidgets(
      'WithdrawFundsScreen enforces min payout validation and shows dual-approval banner above threshold',
      (tester) async {
        final adapter = _FakeDioAdapter((options) {
          if (options.path == '/api/v1/payouts/summary') {
            return _FakeDioAdapter.jsonResponse({
              'userId': 'u-creator-1',
              'currency': 'INR',
              'totalReleasedEarnedPaise': 5000000,
              'inCoolingPeriodPaise': 0,
              'pendingOrProcessingPayoutsPaise': 0,
              'settledPayoutsPaise': 0,
              'withdrawablePaise': 4500000,
              'minPayoutPaise': 50000,
              'maxSinglePayoutPaise': 20000000,
              'escrowHoldDays': 3,
              'dualApprovalThresholdPaise': 2500000,
              'tdsBps': 100,
            });
          }
          if (options.path == '/api/v1/payout-accounts') {
            return _FakeDioAdapter.jsonResponse([
              {
                'id': 'acct-1',
                'userId': 'u-creator-1',
                'accountType': 'BANK_ACCOUNT',
                'accountHolderName': 'Aarav Creator',
                'maskedAccountNumber': '••••4321',
                'ifscCode': 'HDFC0001234',
                'bankName': 'HDFC Bank',
                'maskedVpa': null,
                'maskedPanNumber': 'ABC••••34F',
                'razorpayContactId': 'cont_1',
                'razorpayFundAccountId': 'fa_1',
                'verificationStatus': 'VERIFIED',
                'rejectionReason': null,
                'isPrimary': true,
                'isActive': true,
                'createdAt': '2026-12-20T00:00:00.000Z',
                'updatedAt': '2026-12-20T00:00:00.000Z',
              },
            ]);
          }
          return _FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              membershipRoleProvider.overrideWithValue(MembershipRole.creator),
              payoutRepositoryProvider.overrideWithValue(
                PayoutRepositoryImpl(_createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: WithdrawFundsScreen()),
          ),
        );
        await tester.pumpAndSettle();

        // Enter ₹200 (below ₹500 minimum)
        await tester.enterText(find.byType(TextField), '200');
        await tester.pump();
        expect(find.text('Minimum withdrawal is ₹500.'), findsOneWidget);

        // Enter ₹28,000 (>= ₹25,000 dual-approval threshold)
        await tester.enterText(find.byType(TextField), '28000');
        await tester.pump();
        expect(
          find.textContaining('Dual-Approval Required: Withdrawals >= ₹25,000'),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'ProjectEscrowQuoteWidget displays live Commission %, 18% GST, Brand Total, and Creator Net',
      (tester) async {
        final adapter = _FakeDioAdapter((options) {
          if (options.path == '/api/v1/payments/quote') {
            return _FakeDioAdapter.jsonResponse({
              'projectAmountPaise': 1000000,
              'currency': 'INR',
              'commissionBps': 1000,
              'commissionPayerMode': 'CREATOR_DEDUCTED',
              'gstOnCommissionBps': 1800,
              'platformFeePaise': 100000,
              'gstOnFeePaise': 18000,
              'totalFeeWithGstPaise': 118000,
              'creatorCommissionSharePaise': 118000,
              'brandCommissionSharePaise': 0,
              'brandTotalPayablePaise': 1000000,
              'creatorNetReceivablePaise': 882000,
              'appliedDiscountBps': 200,
            });
          }
          return _FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              membershipRepositoryProvider.overrideWithValue(
                MembershipRepositoryImpl(_createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(
              home: Scaffold(
                body: SingleChildScrollView(
                  child: ProjectEscrowQuoteWidget(
                    amountPaise: 1000000,
                    currency: 'INR',
                    showBrandView: true,
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.textContaining('Platform Commission (10%)'), findsOneWidget);
        expect(find.textContaining('GST on Fee (18%)'), findsOneWidget);
        expect(find.text('₹1,000'), findsOneWidget);
        expect(find.text('₹180'), findsOneWidget);
        expect(find.text('₹8,820'), findsOneWidget);
      },
    );

    test(
      'PayoutRepository.setDefaultAccount calls PATCH /api/v1/payout-accounts/:id/default and status labels match spec',
      () async {
        String? capturedMethod;
        String? capturedPath;
        final adapter = _FakeDioAdapter((options) {
          capturedMethod = options.method;
          capturedPath = options.path;
          return _FakeDioAdapter.jsonResponse({
            'id': 'acct-2',
            'userId': 'u-creator-1',
            'accountType': 'UPI',
            'accountHolderName': 'Aarav Creator',
            'maskedVpa': 'aarav@upi',
            'verificationStatus': 'PENDING',
            'isPrimary': true,
            'isActive': true,
            'createdAt': '2026-12-20T00:00:00.000Z',
          });
        });

        final repo = PayoutRepositoryImpl(_createFakeDio(adapter));
        final updated = await repo.setDefaultAccount('acct-2');

        expect(capturedMethod, 'PATCH');
        expect(capturedPath, '/api/v1/payout-accounts/acct-2/default');
        expect(updated.id, 'acct-2');
        expect(updated.isPrimary, isTrue);
        expect(
          updated.verificationStatus.label,
          'Awaiting admin verification',
        );

        expect(PayoutStatus.pendingReview.displayLabel, 'Awaiting Approval');
        expect(PayoutStatus.approvedStage1.displayLabel, 'Approved (1/2)');
        expect(PayoutStatus.approvedStage2.displayLabel, 'Processing');
        expect(PayoutStatus.queued.displayLabel, 'Processing');
        expect(PayoutStatus.processing.displayLabel, 'Processing');
        expect(PayoutStatus.processed.displayLabel, 'Paid');
        expect(PayoutStatus.failed.displayLabel, 'Failed / Reversed');
        expect(PayoutStatus.reversed.displayLabel, 'Failed / Reversed');
        expect(PayoutStatus.cancelled.displayLabel, 'Cancelled');
      },
    );

    test(
      'validatePayoutRailAmount enforces UPI, IMPS, RTGS, NEFT and dynamic summary limits',
      () {
        final bankAccount = PayoutAccountModel(
          id: 'acct-bank',
          userId: 'u-1',
          accountType: PayoutAccountType.bankAccount,
          accountHolderName: 'Aarav',
          maskedAccountNumber: '••••4321',
          ifscCode: 'HDFC0001234',
          verificationStatus: PayoutVerificationStatus.verified,
          isPrimary: true,
          isActive: true,
          createdAt: DateTime(2026, 12, 20),
        );
        final upiAccount = PayoutAccountModel(
          id: 'acct-upi',
          userId: 'u-1',
          accountType: PayoutAccountType.upi,
          accountHolderName: 'Aarav',
          maskedVpa: 'aarav@upi',
          verificationStatus: PayoutVerificationStatus.verified,
          isPrimary: false,
          isActive: true,
          createdAt: DateTime(2026, 12, 20),
        );
        const summary = PayoutWalletSummaryModel(
          userId: 'u-1',
          totalReleasedEarnedPaise: 60000000,
          inCoolingPeriodPaise: 0,
          pendingOrProcessingPayoutsPaise: 0,
          settledPayoutsPaise: 0,
          withdrawablePaise: 55000000, // ₹5,50,000
          minPayoutPaise: 50000, // ₹500
          maxSinglePayoutPaise: 60000000, // ₹6,00,000
          escrowHoldDays: 0,
        );

        // UPI max ₹1,00,000
        expect(
          validatePayoutRailAmount(
            account: upiAccount,
            mode: PayoutMode.upi,
            amountPaise: 10000000,
            summary: summary,
          ),
          isNull,
        );
        expect(
          validatePayoutRailAmount(
            account: upiAccount,
            mode: PayoutMode.upi,
            amountPaise: 10000100,
            summary: summary,
          ),
          isNotNull,
        );

        // IMPS max ₹5,00,000
        expect(
          validatePayoutRailAmount(
            account: bankAccount,
            mode: PayoutMode.imps,
            amountPaise: 50000000,
            summary: summary,
          ),
          isNull,
        );
        expect(
          validatePayoutRailAmount(
            account: bankAccount,
            mode: PayoutMode.imps,
            amountPaise: 50000100,
            summary: summary,
          ),
          isNotNull,
        );

        // RTGS min ₹2,00,000
        expect(
          validatePayoutRailAmount(
            account: bankAccount,
            mode: PayoutMode.rtgs,
            amountPaise: 19999900,
            summary: summary,
          ),
          isNotNull,
        );
        expect(
          validatePayoutRailAmount(
            account: bankAccount,
            mode: PayoutMode.rtgs,
            amountPaise: 20000000,
            summary: summary,
          ),
          isNull,
        );

        // NEFT allowed for any valid range
        expect(
          validatePayoutRailAmount(
            account: bankAccount,
            mode: PayoutMode.neft,
            amountPaise: 55000000,
            summary: summary,
          ),
          isNull,
        );

        // Exceeds withdrawable
        expect(
          validatePayoutRailAmount(
            account: bankAccount,
            mode: PayoutMode.neft,
            amountPaise: 56000000,
            summary: summary,
          ),
          isNotNull,
        );
      },
    );

    testWidgets(
      'PayoutAccountsScreen renders pending label and triggers Set Primary action',
      (tester) async {
        var isAcct2Primary = false;
        var setDefaultCalled = false;
        final adapter = _FakeDioAdapter((options) {
          if (options.method == 'GET' &&
              options.path == '/api/v1/payout-accounts') {
            return _FakeDioAdapter.jsonResponse([
              {
                'id': 'acct-1',
                'userId': 'u-creator-1',
                'accountType': 'BANK_ACCOUNT',
                'accountHolderName': 'Aarav Creator',
                'maskedAccountNumber': '••••4321',
                'ifscCode': 'HDFC0001234',
                'bankName': 'HDFC Bank',
                'verificationStatus': 'VERIFIED',
                'isPrimary': !isAcct2Primary,
                'isActive': true,
                'createdAt': '2026-12-20T00:00:00.000Z',
              },
              {
                'id': 'acct-2',
                'userId': 'u-creator-1',
                'accountType': 'UPI',
                'accountHolderName': 'Aarav Creator',
                'maskedVpa': 'aarav@upi',
                'verificationStatus': 'PENDING',
                'isPrimary': isAcct2Primary,
                'isActive': true,
                'createdAt': '2026-12-21T00:00:00.000Z',
              },
            ]);
          }
          if (options.method == 'PATCH' &&
              options.path == '/api/v1/payout-accounts/acct-2/default') {
            setDefaultCalled = true;
            isAcct2Primary = true;
            return _FakeDioAdapter.jsonResponse({
              'id': 'acct-2',
              'userId': 'u-creator-1',
              'accountType': 'UPI',
              'accountHolderName': 'Aarav Creator',
              'maskedVpa': 'aarav@upi',
              'verificationStatus': 'PENDING',
              'isPrimary': true,
              'isActive': true,
              'createdAt': '2026-12-21T00:00:00.000Z',
            });
          }
          return _FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              membershipRoleProvider.overrideWithValue(MembershipRole.creator),
              payoutRepositoryProvider.overrideWithValue(
                PayoutRepositoryImpl(_createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: PayoutAccountsScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Awaiting admin verification'), findsOneWidget);
        expect(find.text('Set Primary'), findsOneWidget);

        await tester.tap(find.text('Set Primary'));
        await tester.pumpAndSettle();

        expect(setDefaultCalled, isTrue);
      },
    );

    testWidgets(
      'CreatorWalletScreen displays mapped status pills, No hold when escrowHoldDays=0, and UTR',
      (tester) async {
        final adapter = _FakeDioAdapter((options) {
          if (options.path == '/api/v1/payouts/summary') {
            return _FakeDioAdapter.jsonResponse({
              'userId': 'u-creator-1',
              'currency': 'INR',
              'totalReleasedEarnedPaise': 3000000,
              'inCoolingPeriodPaise': 500000,
              'pendingOrProcessingPayoutsPaise': 400000,
              'settledPayoutsPaise': 1000000,
              'withdrawablePaise': 1100000,
              'minPayoutPaise': 50000,
              'maxSinglePayoutPaise': 20000000,
              'escrowHoldDays': 0,
            });
          }
          if (options.path == '/api/v1/payout-accounts') {
            return _FakeDioAdapter.jsonResponse([]);
          }
          if (options.path == '/api/v1/payouts/me') {
            return _FakeDioAdapter.jsonResponse([
              {
                'id': 'po-1',
                'userId': 'u-creator-1',
                'payoutAccountId': 'acct-1',
                'mode': 'IMPS',
                'grossAmountPaise': 1000000,
                'payoutFeePaise': 0,
                'tdsPaise': 10000,
                'netPaidPaise': 990000,
                'status': 'PROCESSED',
                'requestedAt': '2026-12-20T00:00:00.000Z',
                'utr': 'UTR123456789',
              },
              {
                'id': 'po-2',
                'userId': 'u-creator-1',
                'payoutAccountId': 'acct-1',
                'mode': 'NEFT',
                'grossAmountPaise': 400000,
                'payoutFeePaise': 0,
                'tdsPaise': 4000,
                'netPaidPaise': 396000,
                'status': 'PENDING_REVIEW',
                'requestedAt': '2026-12-21T00:00:00.000Z',
              },
            ]);
          }
          return _FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              membershipRoleProvider.overrideWithValue(MembershipRole.creator),
              payoutRepositoryProvider.overrideWithValue(
                PayoutRepositoryImpl(_createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: CreatorWalletScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.textContaining('No hold'), findsOneWidget);
        expect(find.text('Paid'), findsOneWidget);
        expect(find.textContaining('UTR123456789'), findsOneWidget);
        await tester.scrollUntilVisible(
          find.text('Awaiting Approval'),
          120,
          scrollable: find.byType(Scrollable).first,
        );
        expect(find.text('Awaiting Approval'), findsOneWidget);
      },
    );

    testWidgets(
      'WithdrawFundsScreen reuses Idempotency-Key across retry and shows approval confirmation card',
      (tester) async {
        final seenKeys = <String>[];
        var attempt = 0;
        final adapter = _FakeDioAdapter((options) {
          if (options.path == '/api/v1/payouts/summary') {
            return _FakeDioAdapter.jsonResponse({
              'userId': 'u-creator-1',
              'currency': 'INR',
              'totalReleasedEarnedPaise': 5000000,
              'inCoolingPeriodPaise': 0,
              'pendingOrProcessingPayoutsPaise': 0,
              'settledPayoutsPaise': 0,
              'withdrawablePaise': 4500000,
              'minPayoutPaise': 50000,
              'maxSinglePayoutPaise': 20000000,
              'escrowHoldDays': 3,
              'dualApprovalThresholdPaise': 2500000,
              'tdsBps': 100,
            });
          }
          if (options.path == '/api/v1/payout-accounts') {
            return _FakeDioAdapter.jsonResponse([
              {
                'id': 'acct-1',
                'userId': 'u-creator-1',
                'accountType': 'BANK_ACCOUNT',
                'accountHolderName': 'Aarav Creator',
                'maskedAccountNumber': '••••4321',
                'ifscCode': 'HDFC0001234',
                'bankName': 'HDFC Bank',
                'verificationStatus': 'VERIFIED',
                'isPrimary': true,
                'isActive': true,
                'createdAt': '2026-12-20T00:00:00.000Z',
              },
            ]);
          }
          if (options.method == 'POST' &&
              options.path == '/api/v1/payouts/request') {
            attempt++;
            final body = options.data is Map
                ? Map<String, dynamic>.from(options.data as Map)
                : const <String, dynamic>{};
            final key = body['idempotencyKey']?.toString() ?? '';
            seenKeys.add(key);
            if (attempt == 1) {
              throw DioException(
                requestOptions: options,
                type: DioExceptionType.connectionTimeout,
              );
            }
            return _FakeDioAdapter.jsonResponse({
              'id': 'po-new-1',
              'userId': 'u-creator-1',
              'payoutAccountId': 'acct-1',
              'mode': 'IMPS',
              'grossAmountPaise': 200000,
              'payoutFeePaise': 0,
              'tdsPaise': 2000,
              'netPaidPaise': 198000,
              'status': 'PENDING_REVIEW',
              'requestedAt': '2026-12-28T00:00:00.000Z',
            });
          }
          return _FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              membershipRoleProvider.overrideWithValue(MembershipRole.creator),
              payoutRepositoryProvider.overrideWithValue(
                PayoutRepositoryImpl(_createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: WithdrawFundsScreen()),
          ),
        );
        await tester.pumpAndSettle();

        await tester.enterText(find.byType(TextField), '2000');
        await tester.pump();

        final submitFinder = find.text('Request Withdrawal');
        await tester.scrollUntilVisible(
          submitFinder,
          120,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.tap(submitFinder);
        await tester.pumpAndSettle();

        // Retry same amount after transient failure -> same Idempotency-Key
        await tester.scrollUntilVisible(
          submitFinder,
          120,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.tap(submitFinder);
        await tester.pumpAndSettle();

        expect(seenKeys.length, 2);
        expect(seenKeys[0], isNotEmpty);
        expect(seenKeys[1], seenKeys[0]);
        expect(find.text('Submitted for admin approval'), findsOneWidget);
        expect(find.text('Start New Withdrawal'), findsOneWidget);
      },
    );

    testWidgets(
      'CheckoutScreen displays dynamic GST % from server plan gstBps',
      (tester) async {
        final customPlan = SubscriptionPlanModel.fromJson({
          'id': 'plan-custom-gst',
          'code': 'creator_custom',
          'name': 'Creator Custom GST',
          'targetRole': 'CREATOR',
          'status': 'ACTIVE',
          'displayOrder': 1,
          'versions': [
            {
              'id': 'ver-custom-m',
              'planId': 'plan-custom-gst',
              'version': 1,
              'billingCycle': 'MONTHLY',
              'durationDays': 30,
              'pricePaise': 100000,
              'currency': 'INR',
              'billingMode': 'PREPAID_ORDER',
              'trialDays': 0,
              'gracePeriodDays': 3,
              'gstInclusive': false,
              'gstBps': 500,
              'isActiveForNewSignups': true,
            },
          ],
        });

        final adapter = _FakeDioAdapter((options) {
          if (options.path == '/api/v1/coupons') {
            return _FakeDioAdapter.jsonResponse([]);
          }
          return _FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            membershipRoleProvider.overrideWithValue(MembershipRole.creator),
            membershipRepositoryProvider.overrideWithValue(
              MembershipRepositoryImpl(_createFakeDio(adapter)),
            ),
            razorpayCheckoutServiceProvider.overrideWithValue(
              _FakeRazorpayService(),
            ),
          ],
        );
        addTearDown(container.dispose);

        container.read(checkoutControllerProvider.notifier).selectPlan(customPlan);

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: const MaterialApp(home: CheckoutScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('GST (5%)'), findsOneWidget);
        expect(find.text('₹50.00'), findsOneWidget);
        expect(find.text('₹1,050.00'), findsOneWidget);
      },
    );

    test(
      'CheckoutController aborts unpaid checkout on Razorpay cancel',
      () async {
        var abortCalled = false;
        final customPlan = SubscriptionPlanModel.fromJson({
          'id': 'plan-custom-gst',
          'code': 'creator_custom',
          'name': 'Creator Custom GST',
          'targetRole': 'CREATOR',
          'status': 'ACTIVE',
          'displayOrder': 1,
          'versions': [
            {
              'id': 'ver-custom-m',
              'planId': 'plan-custom-gst',
              'version': 1,
              'billingCycle': 'MONTHLY',
              'durationDays': 30,
              'pricePaise': 100000,
              'currency': 'INR',
              'billingMode': 'PREPAID_ORDER',
              'trialDays': 0,
              'gracePeriodDays': 3,
              'gstInclusive': false,
              'gstBps': 500,
              'isActiveForNewSignups': true,
            },
          ],
        });

        final adapter = _FakeDioAdapter((options) {
          if (options.method == 'POST' &&
              options.path == '/api/v1/subscriptions/checkout') {
            return _FakeDioAdapter.jsonResponse({
              'activatedImmediately': false,
              'subscriptionId': 'sub-abort-1',
              'status': 'PAUSED',
              'billingMode': 'PREPAID_ORDER',
              'provider': 'MOCK',
              'razorpayOrderId': 'order_mock_abort',
              'razorpaySubscriptionId': null,
              'razorpayKeyId': 'rzp_test_1',
              'razorpayOfferId': null,
              'grossAmountPaise': 100000,
              'discountPaise': 0,
              'taxPaise': 5000,
              'finalPayablePaise': 105000,
              'currency': 'INR',
            });
          }
          if (options.method == 'POST' &&
              options.path == '/api/v1/subscriptions/sub-abort-1/abort') {
            abortCalled = true;
            return _FakeDioAdapter.jsonResponse({'id': 'sub-abort-1'});
          }
          return _FakeDioAdapter.jsonResponse({});
        });

        final fakeRzp = _FakeRazorpayService()
          ..nextResult = const RazorpayCheckoutResult(
            status: RazorpayOutcomeStatus.cancelled,
          );
        final container = ProviderContainer(
          overrides: [
            membershipRoleProvider.overrideWithValue(MembershipRole.creator),
            membershipRepositoryProvider.overrideWithValue(
              MembershipRepositoryImpl(_createFakeDio(adapter)),
            ),
            razorpayCheckoutServiceProvider.overrideWithValue(fakeRzp),
          ],
        );
        addTearDown(container.dispose);

        container.read(checkoutControllerProvider.notifier).selectPlan(customPlan);
        final phase = await container
            .read(checkoutControllerProvider.notifier)
            .startPayment();

        expect(phase, CheckoutPhase.failed);
        expect(abortCalled, isTrue);
      },
    );

    testWidgets(
      'Coupon apply -> Remaining Amount -> Pay ₹944.00 sends discounted amountPaise & orderId to Razorpay and clears cleanly',
      (tester) async {
        final thousandPlan = SubscriptionPlanModel.fromJson({
          'id': 'plan-1000',
          'code': 'creator_pro_1000',
          'name': 'Creator Pro',
          'description': 'Monthly pro access',
          'targetRole': 'CREATOR',
          'status': 'ACTIVE',
          'displayOrder': 1,
          'versions': [
            {
              'id': 'ver-1000-m',
              'planId': 'plan-1000',
              'version': 1,
              'billingCycle': 'MONTHLY',
              'durationDays': 30,
              'pricePaise': 100000,
              'currency': 'INR',
              'billingMode': 'RECURRING_MANDATE',
              'trialDays': 0,
              'gracePeriodDays': 3,
              'razorpayPlanId': 'plan_rzp_full',
              'gstInclusive': false,
              'gstBps': 1800,
              'isActiveForNewSignups': true,
              'entitlements': [],
            },
          ],
        });

        String? capturedCheckoutCoupon;
        final adapter = _FakeDioAdapter((options) {
          if (options.path == '/api/v1/coupons') {
            return _FakeDioAdapter.jsonResponse([]);
          }
          if (options.path == '/api/v1/coupons/preview') {
            return _FakeDioAdapter.jsonResponse({
              'valid': true,
              'code': 'SAVE20',
              'appliedCouponCode': 'SAVE20',
              'discountType': 'PERCENT',
              'discountLabel': '20% OFF',
              'basePricePaise': 100000,
              'discountPaise': 20000,
              'discountedPricePaise': 80000,
              'bonusTrialDays': 0,
              'taxPaise': 14400,
              'gstBps': 1800,
              'finalPayablePaise': 94400,
              'currency': 'INR',
              'razorpayOfferId': null,
            });
          }
          if (options.path == '/api/v1/subscriptions/checkout') {
            final body = Map<String, dynamic>.from(options.data as Map);
            capturedCheckoutCoupon = body['couponCode'] as String?;
            return _FakeDioAdapter.jsonResponse({
              'activatedImmediately': false,
              'subscriptionId': 'sub-944',
              'status': 'PAUSED',
              'billingMode': 'PREPAID_ORDER',
              'provider': 'RAZORPAY',
              'razorpayOrderId': 'order_discounted_944',
              'razorpaySubscriptionId': null,
              'razorpayKeyId': 'rzp_test_123',
              'razorpayOfferId': null,
              'grossAmountPaise': 100000,
              'discountPaise': 20000,
              'taxPaise': 14400,
              'finalPayablePaise': 94400,
              'currency': 'INR',
            }, statusCode: 201);
          }
          if (options.path == '/api/v1/subscriptions/me') {
            return _FakeDioAdapter.jsonResponse({
              'active': {
                'id': 'sub-944',
                'userId': 'u-1',
                'planVersionId': 'ver-1000-m',
                'planCode': 'creator_pro_1000',
                'planName': 'Creator Pro',
                'status': 'ACTIVE',
                'provider': 'RAZORPAY',
                'providerSubscriptionId': null,
                'trialStartsAt': null,
                'trialEndsAt': null,
                'currentPeriodStart': '2026-12-31T00:00:00.000Z',
                'currentPeriodEnd': '2027-01-30T00:00:00.000Z',
                'graceEndsAt': null,
                'cancelAtPeriodEnd': false,
                'cancelledAt': null,
                'cancelReason': null,
                'autoRenew': false,
              },
              'history': [],
              'payments': [],
            });
          }
          if (options.path == '/api/v1/entitlements/me') {
            return _FakeDioAdapter.jsonResponse({
              'userId': 'u-1',
              'subscription': null,
              'features': {},
              'resolvedAt': '2026-12-31T00:00:00.000Z',
            });
          }
          return _FakeDioAdapter.jsonResponse({});
        });

        final fakeRzp = _FakeRazorpayService();
        final container = ProviderContainer(
          overrides: [
            membershipRoleProvider.overrideWithValue(MembershipRole.creator),
            membershipRepositoryProvider.overrideWithValue(
              MembershipRepositoryImpl(_createFakeDio(adapter)),
            ),
            razorpayCheckoutServiceProvider.overrideWithValue(fakeRzp),
            checkoutControllerProvider.overrideWith(
              (ref) => CheckoutController(ref, delayFn: (_) async {}),
            ),
          ],
        );
        addTearDown(container.dispose);

        container.read(checkoutControllerProvider.notifier).selectPlan(thousandPlan);

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: const MaterialApp(home: CheckoutScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Pay ₹1,180.00'), findsOneWidget);

        await tester.enterText(find.byType(TextField).first, 'save20');
        await tester.tap(find.text('Apply'));
        await tester.pumpAndSettle();

        expect(find.text('₹1,000.00'), findsOneWidget);
        expect(find.text('-₹200.00'), findsOneWidget);
        expect(find.text('Remaining Amount'), findsOneWidget);
        expect(find.text('₹800.00'), findsOneWidget);
        expect(find.text('₹144.00'), findsOneWidget);
        expect(find.text('You Pay'), findsOneWidget);
        expect(find.text('Pay ₹944.00'), findsOneWidget);

        // Clearing coupon restores original price
        await tester.tap(find.byIcon(Icons.close_rounded).first);
        await tester.pumpAndSettle();
        expect(find.text('Pay ₹1,180.00'), findsOneWidget);
        expect(find.text('Remaining Amount'), findsNothing);

        // Re-apply and launch Razorpay payment
        await tester.enterText(find.byType(TextField).first, 'SAVE20');
        await tester.tap(find.text('Apply'));
        await tester.pumpAndSettle();
        expect(find.text('Pay ₹944.00'), findsOneWidget);

        final phase = await tester.runAsync(
          () => container
              .read(checkoutControllerProvider.notifier)
              .startPayment(),
        );
        await tester.pump();

        expect(capturedCheckoutCoupon, 'SAVE20');
        expect(fakeRzp.openCount, 1);
        expect(fakeRzp.lastBillingMode, BillingMode.prepaidOrder);
        expect(fakeRzp.lastAmountPaise, 94400);
        expect(fakeRzp.lastOrderId, 'order_discounted_944');
        expect(fakeRzp.lastOfferId, isNull);
        expect(phase, CheckoutPhase.succeeded);
      },
    );
  });
}

Map<String, dynamic> _sampleCreatorPlanJson() => {
  'id': 'plan-creator-pro',
  'code': 'creator_pro',
  'name': 'Creator Pro',
  'description': 'Pro tools for active creators',
  'targetRole': 'CREATOR',
  'status': 'ACTIVE',
  'displayOrder': 1,
  'badgeText': 'Most Popular',
  'isPopular': true,
  'versions': [
    {
      'id': 'ver-creator-pro-m',
      'planId': 'plan-creator-pro',
      'version': 1,
      'billingCycle': 'MONTHLY',
      'durationDays': 30,
      'pricePaise': 49900,
      'currency': 'INR',
      'billingMode': 'PREPAID_ORDER',
      'trialDays': 7,
      'gracePeriodDays': 3,
      'razorpayPlanId': null,
      'gstInclusive': false,
      'gstBps': 1800,
      'isActiveForNewSignups': true,
      'entitlements': [],
    },
  ],
};

Map<String, dynamic> _sampleBrandPlanJson() => {
  'id': 'plan-brand-growth',
  'code': 'brand_growth',
  'name': 'Brand Growth',
  'description': 'Scale hiring briefs & team seats',
  'targetRole': 'BRAND',
  'status': 'ACTIVE',
  'displayOrder': 1,
  'badgeText': 'Most Popular',
  'isPopular': true,
  'versions': [
    {
      'id': 'ver-brand-growth-m',
      'planId': 'plan-brand-growth',
      'version': 1,
      'billingCycle': 'MONTHLY',
      'durationDays': 30,
      'pricePaise': 199900,
      'currency': 'INR',
      'billingMode': 'RECURRING_MANDATE',
      'trialDays': 0,
      'gracePeriodDays': 3,
      'razorpayPlanId': 'plan_rzp_brand_1',
      'gstInclusive': false,
      'isActiveForNewSignups': true,
      'entitlements': [],
    },
  ],
};
