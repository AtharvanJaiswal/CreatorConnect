export interface SupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface ApiProxyConfig {
  apiBaseUrl: string;
}

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);
const DEV_FALLBACK_API_ORIGIN = ['http://127.0.0.1', '3000'].join(':');

function isLocalHostname(hostname: string): boolean {
  return LOCAL_HOSTNAMES.has(hostname.toLowerCase());
}

function isStrictHostedRuntime(): boolean {
  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

export function validateSupabaseConfig(): SupabaseConfig {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseUrl.trim()) {
    throw new Error(
      'Supabase Configuration Error: NEXT_PUBLIC_SUPABASE_URL is missing. Please configure your environment variables.',
    );
  }

  if (!supabaseAnonKey || !supabaseAnonKey.trim()) {
    throw new Error(
      'Supabase Configuration Error: NEXT_PUBLIC_SUPABASE_ANON_KEY is missing. Please configure your environment variables.',
    );
  }

  // Prevent service role key from leaking into browser client
  if (supabaseAnonKey.startsWith('service_role') || supabaseAnonKey.includes('service_role')) {
    throw new Error(
      'Security Error: Supabase service_role secret key must NEVER be used in client/browser configuration.',
    );
  }

  // Reject mock fallbacks in non-test environments
  if (
    process.env.NODE_ENV !== 'test' &&
    (supabaseUrl.includes('mock.supabase.co') || supabaseAnonKey === 'mock-anon-key')
  ) {
    throw new Error(
      'Supabase Configuration Error: Silent mock fallbacks are prohibited. A valid Supabase instance URL and publishable anon key must be provided.',
    );
  }

  return {
    supabaseUrl: supabaseUrl.trim(),
    supabaseAnonKey: supabaseAnonKey.trim(),
  };
}

export function validateApiProxyConfig(
  options: { requireNonLocal?: boolean } = {},
): ApiProxyConfig {
  const strict = options.requireNonLocal ?? isStrictHostedRuntime();
  const rawUrl = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || '').trim();

  if (!rawUrl) {
    if (strict) {
      throw new Error(
        'API Configuration Error: API_URL or NEXT_PUBLIC_API_URL must be configured in hosted deployments.',
      );
    }
    return { apiBaseUrl: DEV_FALLBACK_API_ORIGIN };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`API Configuration Error: Invalid backend URL "${rawUrl}".`);
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`API Configuration Error: Unsupported protocol "${parsed.protocol}".`);
  }

  if (strict && isLocalHostname(parsed.hostname)) {
    throw new Error(
      'API Configuration Error: Silent localhost API fallbacks are prohibited in hosted deployments.',
    );
  }

  return {
    apiBaseUrl: rawUrl.replace(/\/+$/, ''),
  };
}

export function getWorkflowApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return '';
  }
  return validateApiProxyConfig().apiBaseUrl;
}

export function validateWebShellEnv(options: { requireNonLocal?: boolean } = {}): {
  supabase: SupabaseConfig;
  api: ApiProxyConfig;
} {
  return {
    supabase: validateSupabaseConfig(),
    api: validateApiProxyConfig(options),
  };
}
