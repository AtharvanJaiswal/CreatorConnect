import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { sanitizeRedirectPath } from '../../../../lib/auth-validation';
import { validateSupabaseConfig } from '../../../../lib/env';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const oauthError = searchParams.get('error_description') || searchParams.get('error');
  const nextPath = sanitizeRedirectPath(searchParams.get('next'), '/dashboard');

  if (oauthError) {
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(oauthError)}`, origin));
  }

  if (!code) {
    return NextResponse.redirect(new URL('/login?error=missing_auth_code', origin));
  }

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
    if (error) {
      return NextResponse.redirect(new URL('/login?error=auth_callback_failed', origin));
    }

    return NextResponse.redirect(new URL(nextPath, origin));
  } catch {
    return NextResponse.redirect(new URL('/login?error=auth_callback_failed', origin));
  }
}
