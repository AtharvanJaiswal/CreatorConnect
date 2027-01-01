import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { sanitizeInternalRedirectPath } from '../../../../lib/auth-redirect';
import { validateSupabaseConfig } from '../../../../lib/env';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const oauthError = searchParams.get('error_description') || searchParams.get('error');
  const rawNext = searchParams.get('next');
  // Forward safely through root '/' so AuthProvider/CreateTogetherLanding resolves role-aware Home (/home or /brand/home)
  const sanitizedNext = rawNext ? sanitizeInternalRedirectPath(rawNext, '/') : '/';
  const safeNextPath =
    sanitizedNext === '/home' || sanitizedNext === '/brand/home' ? sanitizedNext : '/';

  if (oauthError) {
    return NextResponse.redirect(
      new URL(`/auth/google?error=${encodeURIComponent(oauthError)}`, origin),
    );
  }

  if (code) {
    try {
      const { supabaseUrl, supabaseAnonKey } = validateSupabaseConfig();
      const cookieStore = await cookies();

      const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          },
        },
      });

      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(new URL(safeNextPath, origin));
      }
      console.error('OAuth exchange failed:', error.message);
    } catch (err) {
      console.error(
        'OAuth callback error:',
        err instanceof Error ? err.message : 'Unexpected callback failure',
      );
    }
  }

  return NextResponse.redirect(new URL('/auth/google?error=exchange_failed', origin));
}
