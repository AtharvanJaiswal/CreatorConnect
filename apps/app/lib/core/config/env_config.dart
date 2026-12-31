import 'package:flutter/foundation.dart'
    show kIsWeb, kReleaseMode, defaultTargetPlatform, TargetPlatform;

enum AppEnvironment { local, dev, staging, prod }

class EnvironmentConfig {
  final AppEnvironment environment;
  final String apiBaseUrl;
  final String realtimeUrl;
  final String supabaseUrl;
  final String supabaseAnonKey;
  final String googleWebClientId;
  final String razorpayKeyId;

  const EnvironmentConfig({
    required this.environment,
    required this.apiBaseUrl,
    required this.realtimeUrl,
    required this.supabaseUrl,
    required this.supabaseAnonKey,
    this.googleWebClientId = defaultGoogleWebClientId,
    this.razorpayKeyId = '',
  });

  static const String defaultProjectRef = 'jlmbsosbmhyafjlqvbgl';
  static const String defaultSupabaseUrl =
      'https://$defaultProjectRef.supabase.co';
  static const String stagingAlbHost =
      'cc-staging-alb-629838080.ap-south-1.elb.amazonaws.com';
  static const String stagingHttpOrigin = 'http://$stagingAlbHost';
  static const String defaultGoogleWebClientId =
      '62584845810-kuqcc20oh1audcaspm0fnheoo8imaa56.apps.googleusercontent.com';

  static AppEnvironment _currentEnv = _resolveDefaultEnvironment();

  static AppEnvironment get currentEnv => _currentEnv;

  static void setEnvironment(AppEnvironment env) {
    _currentEnv = env;
  }

  static AppEnvironment _resolveDefaultEnvironment() {
    const appEnvString = String.fromEnvironment('APP_ENV', defaultValue: '');
    const envString = appEnvString != ''
        ? appEnvString
        : String.fromEnvironment('ENV', defaultValue: '');
    if (envString.isNotEmpty) {
      switch (envString.toLowerCase()) {
        case 'local':
          return AppEnvironment.local;
        case 'staging':
          return AppEnvironment.staging;
        case 'prod':
        case 'production':
          return AppEnvironment.prod;
        case 'dev':
          return AppEnvironment.dev;
      }
    }
    // In release builds without explicit APP_ENV/ENV, default to HTTPS prod so production builds
    // never ship HTTP staging endpoints. Debug/profile/test builds default to live AWS staging.
    return kReleaseMode ? AppEnvironment.prod : AppEnvironment.staging;
  }

  /// Validates required startup environment configuration without logging secrets.
  /// Returns null when valid, or a safe diagnostic message if missing/malformed.
  static String? validateRequired([EnvironmentConfig? overrideConfig]) {
    final cfg = overrideConfig ?? current;
    final apiUri = Uri.tryParse(cfg.apiBaseUrl.trim());
    if (apiUri == null ||
        !apiUri.hasScheme ||
        apiUri.host.trim().isEmpty ||
        (apiUri.scheme != 'http' && apiUri.scheme != 'https')) {
      return 'API_BASE_URL is invalid or missing. Provide a valid backend URL via --dart-define=API_BASE_URL=...';
    }
    if (cfg.environment == AppEnvironment.prod && apiUri.scheme != 'https') {
      return 'Production builds require an HTTPS API_BASE_URL.';
    }
    final supaUri = Uri.tryParse(cfg.supabaseUrl.trim());
    if (supaUri == null ||
        supaUri.scheme != 'https' ||
        supaUri.host.trim().isEmpty) {
      return 'SUPABASE_URL is missing or not HTTPS. Provide --dart-define=SUPABASE_URL=https://<project>.supabase.co';
    }
    if (cfg.supabaseAnonKey.trim().isEmpty) {
      return 'SUPABASE_ANON_KEY is missing. Pass --dart-define=SUPABASE_ANON_KEY=<public_anon_key> to launch authentication.';
    }
    return null;
  }

  static String _activeHost = '';

  static const List<String> _debugLocalHostCandidates = [
    '192.168.1.114',
    '192.168.137.1',
    '192.168.1.116',
    '192.168.1.134',
    '192.168.1.137',
    '192.168.1.119',
    '192.168.1.121',
    '192.168.1.104',
    '192.168.16.134',
    '192.168.1.103',
    '192.168.1.42',
    '192.168.1.108',
    '127.0.0.1',
    '10.0.2.2',
  ];

  /// Single source of truth for local Wi-Fi LAN, Windows Hotspot, USB adb-reverse, and emulator host candidates.
  /// Stripped in release builds (`kReleaseMode`) so personal LAN IPs never ship in release binaries.
  static List<String> get localHostCandidates =>
      kReleaseMode ? const <String>[] : _debugLocalHostCandidates;

  static const String customApiHost = String.fromEnvironment(
    'API_HOST',
    defaultValue: '',
  );

  static const String customApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: '',
  );

  static const String customRealtimeUrl = String.fromEnvironment(
    'REALTIME_URL',
    defaultValue: '',
  );

  static const String customSocketUrl = String.fromEnvironment(
    'SOCKET_URL',
    defaultValue: '',
  );

  static bool get hasExplicitLocalTarget =>
      customApiBaseUrl.trim().isNotEmpty || customApiHost.trim().isNotEmpty;

  static void setActiveHost(String host) {
    _activeHost = host;
  }

  static String get activeHost => _localHost;

  static String get _localHost {
    if (customApiHost.trim().isNotEmpty) return customApiHost.trim();
    if (_activeHost.isNotEmpty) return _activeHost;
    if (kIsWeb) return '127.0.0.1';
    if (!kIsWeb &&
        !kReleaseMode &&
        defaultTargetPlatform == TargetPlatform.android) {
      return '192.168.1.114';
    }
    return '127.0.0.1';
  }

  static String _withApiV1(String rawBase) {
    var base = rawBase.trim();
    while (base.endsWith('/')) {
      base = base.substring(0, base.length - 1);
    }
    return base.endsWith('/api/v1') ? base : '$base/api/v1';
  }

  static String _deriveOrigin(String rawUrl, {required String fallback}) {
    final uri = Uri.tryParse(rawUrl.trim());
    if (uri != null && uri.hasScheme && uri.host.isNotEmpty) {
      return Uri(
        scheme: uri.scheme,
        host: uri.host,
        port: uri.hasPort ? uri.port : null,
      ).toString();
    }
    return fallback;
  }

  static EnvironmentConfig get current {
    const envSupabaseUrl = String.fromEnvironment(
      'SUPABASE_URL',
      defaultValue: defaultSupabaseUrl,
    );
    const envAnonKey = String.fromEnvironment(
      'SUPABASE_ANON_KEY',
      defaultValue: '',
    );
    const envGoogleClientId = String.fromEnvironment(
      'GOOGLE_WEB_CLIENT_ID',
      defaultValue: defaultGoogleWebClientId,
    );
    const envRazorpayKeyId = String.fromEnvironment(
      'RAZORPAY_KEY_ID',
      defaultValue: '',
    );

    final resolvedSupabaseUrl = envSupabaseUrl.trim().isNotEmpty
        ? envSupabaseUrl.trim()
        : defaultSupabaseUrl;
    final resolvedAnonKey = envAnonKey.trim();
    final resolvedGoogleClientId = envGoogleClientId.trim().isNotEmpty
        ? envGoogleClientId.trim()
        : defaultGoogleWebClientId;
    final resolvedRazorpayKeyId = envRazorpayKeyId.trim();

    final customBase = customApiBaseUrl.trim();
    final customRt = customRealtimeUrl.trim().isNotEmpty
        ? customRealtimeUrl.trim()
        : customSocketUrl.trim();

    switch (_currentEnv) {
      case AppEnvironment.local:
        final host = _localHost;
        return EnvironmentConfig(
          environment: AppEnvironment.local,
          apiBaseUrl: customBase.isNotEmpty
              ? _withApiV1(customBase)
              : 'http://$host:3000/api/v1',
          realtimeUrl: customRt.isNotEmpty ? customRt : 'http://$host:3001',
          supabaseUrl: resolvedSupabaseUrl,
          supabaseAnonKey: resolvedAnonKey,
          googleWebClientId: resolvedGoogleClientId,
          razorpayKeyId: resolvedRazorpayKeyId,
        );

      case AppEnvironment.dev:
        return EnvironmentConfig(
          environment: AppEnvironment.dev,
          apiBaseUrl: customBase.isNotEmpty
              ? _withApiV1(customBase)
              : 'https://dev-api.creatorconnect.com/api/v1',
          realtimeUrl: customRt.isNotEmpty
              ? customRt
              : (customBase.isNotEmpty
                    ? _deriveOrigin(
                        customBase,
                        fallback: 'wss://dev-realtime.creatorconnect.com',
                      )
                    : 'wss://dev-realtime.creatorconnect.com'),
          supabaseUrl: resolvedSupabaseUrl,
          supabaseAnonKey: resolvedAnonKey,
          googleWebClientId: resolvedGoogleClientId,
          razorpayKeyId: resolvedRazorpayKeyId,
        );

      case AppEnvironment.staging:
        return EnvironmentConfig(
          environment: AppEnvironment.staging,
          apiBaseUrl: customBase.isNotEmpty
              ? _withApiV1(customBase)
              : '$stagingHttpOrigin/api/v1',
          realtimeUrl: customRt.isNotEmpty
              ? customRt
              : (customBase.isNotEmpty
                    ? _deriveOrigin(customBase, fallback: stagingHttpOrigin)
                    : stagingHttpOrigin),
          supabaseUrl: resolvedSupabaseUrl,
          supabaseAnonKey: resolvedAnonKey,
          googleWebClientId: resolvedGoogleClientId,
          razorpayKeyId: resolvedRazorpayKeyId,
        );

      case AppEnvironment.prod:
        return EnvironmentConfig(
          environment: AppEnvironment.prod,
          apiBaseUrl: customBase.isNotEmpty
              ? _withApiV1(customBase)
              : 'https://api.creatorconnect.com/api/v1',
          realtimeUrl: customRt.isNotEmpty
              ? customRt
              : (customBase.isNotEmpty
                    ? _deriveOrigin(
                        customBase,
                        fallback: 'wss://realtime.creatorconnect.com',
                      )
                    : 'wss://realtime.creatorconnect.com'),
          supabaseUrl: resolvedSupabaseUrl,
          supabaseAnonKey: resolvedAnonKey,
          googleWebClientId: resolvedGoogleClientId,
          razorpayKeyId: resolvedRazorpayKeyId,
        );
    }
  }

  /// Root origin URL (without `/api/v1`) for root health probes such as `/health` and `/ready`.
  static String get rootBaseUrl {
    var base = current.apiBaseUrl.trim();
    while (base.endsWith('/')) {
      base = base.substring(0, base.length - 1);
    }
    if (base.endsWith('/api/v1')) {
      return base.substring(0, base.length - 7);
    }
    return base;
  }

  /// Normalizes any endpoint path cleanly against apiBaseUrl, avoiding
  /// both double-prefixing (e.g. /api/v1/api/v1/...) and missing prefix (e.g. /...)
  static String normalizeApiUrl(String path) {
    var cleanPath = path.trim();
    if (cleanPath.startsWith('http://') || cleanPath.startsWith('https://')) {
      return cleanPath;
    }
    var base = current.apiBaseUrl.trim();
    while (base.endsWith('/')) {
      base = base.substring(0, base.length - 1);
    }
    if (!cleanPath.startsWith('/')) {
      cleanPath = '/$cleanPath';
    }
    final pathOnly = cleanPath.split('?').first;
    // Root infrastructure probes live outside `/api/v1`
    if (pathOnly == '/health' || pathOnly == '/ready') {
      return '$rootBaseUrl$cleanPath';
    }
    if (cleanPath == '/api/v1' || cleanPath.startsWith('/api/v1?')) {
      return '$base${cleanPath.substring(7)}';
    }
    // If base already ends with /api/v1 and path starts with /api/v1/, strip from path
    if (base.endsWith('/api/v1') && cleanPath.startsWith('/api/v1/')) {
      cleanPath = cleanPath.substring(7);
    }
    return '$base$cleanPath';
  }

  /// Returns a clean Uri resolved against apiBaseUrl.
  static Uri normalizeApiUri(String path) {
    return Uri.parse(normalizeApiUrl(path));
  }
}
