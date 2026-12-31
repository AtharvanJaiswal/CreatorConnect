import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../config/env_config.dart';
import '../../../features/discovery/presentation/controllers/module_d_controllers.dart';
import '../../../features/chat/presentation/controllers/chat_controllers.dart';

@immutable
class NetworkConnectivityState {
  final bool isOnline;
  final bool isProbing;
  final DateTime? lastChecked;
  final String? activeHost;

  const NetworkConnectivityState({
    this.isOnline = true,
    this.isProbing = false,
    this.lastChecked,
    this.activeHost,
  });

  NetworkConnectivityState copyWith({
    bool? isOnline,
    bool? isProbing,
    DateTime? lastChecked,
    String? activeHost,
  }) {
    return NetworkConnectivityState(
      isOnline: isOnline ?? this.isOnline,
      isProbing: isProbing ?? this.isProbing,
      lastChecked: lastChecked ?? this.lastChecked,
      activeHost: activeHost ?? this.activeHost,
    );
  }
}

class NetworkConnectivityNotifier
    extends StateNotifier<NetworkConnectivityState> {
  final Ref _ref;
  final bool enablePeriodicMonitoring;
  Timer? _periodicTimer;
  final Dio _probeDio;

  NetworkConnectivityNotifier(
    this._ref, {
    this.enablePeriodicMonitoring = true,
    Dio? dio,
  }) : _probeDio =
           dio ??
           Dio(
             BaseOptions(
               connectTimeout: const Duration(milliseconds: 2500),
               receiveTimeout: const Duration(milliseconds: 2500),
             ),
           ),
       super(const NetworkConnectivityState()) {
    if (enablePeriodicMonitoring) {
      // Check once on startup; avoid hammering /health on every rebuild/interval when online.
      probeConnectivity();
    }
  }

  void _ensureOfflineRecoveryPolling(bool isOnline) {
    if (!enablePeriodicMonitoring) return;
    if (isOnline) {
      _periodicTimer?.cancel();
      _periodicTimer = null;
      return;
    }
    if (_periodicTimer?.isActive == true) return;
    _periodicTimer = Timer.periodic(const Duration(seconds: 25), (_) {
      probeConnectivity();
    });
  }

  Future<bool> retryConnectivity() => probeConnectivity();

  /// Probes the backend /health endpoint to verify end-to-end network & database reachability.
  Future<bool> probeConnectivity() async {
    if (state.isProbing) return state.isOnline;
    state = state.copyWith(isProbing: true);

    bool online = false;
    String? resolvedHost;

    if (kReleaseMode ||
        EnvironmentConfig.hasExplicitLocalTarget ||
        EnvironmentConfig.currentEnv != AppEnvironment.local) {
      final apiUri = Uri.tryParse(EnvironmentConfig.current.apiBaseUrl);
      if (apiUri != null && apiUri.hasScheme && apiUri.host.isNotEmpty) {
        final healthUri = Uri(
          scheme: apiUri.scheme,
          host: apiUri.host,
          port: apiUri.hasPort ? apiUri.port : null,
          path: '/health',
        );
        try {
          final res = await _probeDio.get(healthUri.toString());
          if (res.statusCode == 200) {
            online = true;
            resolvedHost = apiUri.host;
          }
        } catch (_) {
          // Remote API health endpoint unavailable
        }
      }
    } else {
      final candidateHosts = <String>{
        if (EnvironmentConfig.activeHost.isNotEmpty)
          EnvironmentConfig.activeHost,
        ...EnvironmentConfig.localHostCandidates,
      }.where((h) => h.trim().isNotEmpty).toList();

      final reachable = <String>{};
      await Future.wait(
        candidateHosts.map((host) async {
          try {
            final res = await _probeDio.get('http://$host:3000/health');
            if (res.statusCode == 200) {
              reachable.add(host);
            }
          } catch (_) {
            // Probe candidate unavailable
          }
        }),
      );

      for (final host in candidateHosts) {
        if (reachable.contains(host)) {
          online = true;
          resolvedHost = host;
          if (host != EnvironmentConfig.activeHost) {
            EnvironmentConfig.setActiveHost(host);
          }
          break;
        }
      }
    }

    final wasOffline = !state.isOnline;
    state = state.copyWith(
      isOnline: online,
      isProbing: false,
      lastChecked: DateTime.now(),
      activeHost: resolvedHost ?? state.activeHost,
    );
    _ensureOfflineRecoveryPolling(online);

    // Automatic recovery trigger: when connection transitions from offline -> online,
    // automatically refresh stale Riverpod providers without requiring manual app restart.
    if (wasOffline && online) {
      debugPrint(
        'NetworkConnectivityService: Connection restored! Auto-syncing dashboard, discovery, and chat...',
      );
      _triggerAutoRecovery();
    }

    return online;
  }

  void _triggerAutoRecovery() {
    try {
      _ref.read(homeDashboardProvider.notifier).initDashboard();
      _ref.read(discoveryFeedProvider.notifier).fetchFeed();
      _ref.read(conversationsProvider.notifier).loadInbox();
    } catch (e) {
      debugPrint(
        'NetworkConnectivityService: Auto-recovery provider sync notice: $e',
      );
    }
  }

  @override
  void dispose() {
    _periodicTimer?.cancel();
    super.dispose();
  }
}

final networkConnectivityProvider =
    StateNotifierProvider<
      NetworkConnectivityNotifier,
      NetworkConnectivityState
    >((ref) {
      return NetworkConnectivityNotifier(ref);
    });
