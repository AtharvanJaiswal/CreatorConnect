import * as jose from 'jose';
import type { AuthTokenPayload, IAuthenticationProvider } from './types.js';
import { AuthInvalidTokenError, AuthTokenExpiredError } from './errors.js';

export interface JwtVerifierOptions {
  jwksUrl?: string;
  issuer?: string;
  audience?: string;
  clockTolerance?: number; // in seconds
  cacheMaxAge?: number; // in milliseconds
  cooldownDuration?: number; // in milliseconds
  localKeySet?: jose.JWTVerifyGetKey;
}

const ALLOWED_ALGORITHMS = ['ES256', 'RS256'];
const DEFAULT_JWKS_CACHE_MAX_AGE_MS = 10 * 60 * 1000;
const DEFAULT_JWKS_COOLDOWN_MS = 30 * 1000;
const DEFAULT_JWKS_TIMEOUT_MS = 15 * 1000;

function normalizeConfigString(value?: string): string | undefined {
  const trimmed = value
    ?.trim()
    .replace(/^["']|["']$/g, '')
    .trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function normalizeIssuerUrl(value?: string): string | undefined {
  const cleaned = normalizeConfigString(value);
  return cleaned ? cleaned.replace(/\/+$/, '') : undefined;
}

export class JwtVerifier implements IAuthenticationProvider {
  private getKeySet: jose.JWTVerifyGetKey;
  private issuer: string | undefined;
  private audience: string;
  private clockTolerance: number;
  private jwksUrlStr: string | undefined;
  private issuerExplicitlyProvided = false;
  private jwksUrlExplicitlyProvided = false;
  private cacheMaxAge: number;
  private cooldownDuration: number;

  constructor(options: JwtVerifierOptions = {}) {
    if ('issuer' in options) {
      this.issuerExplicitlyProvided = true;
      this.issuer = normalizeIssuerUrl(options.issuer);
    } else {
      this.issuer = normalizeIssuerUrl(process.env.SUPABASE_JWT_ISSUER);
    }

    if ('jwksUrl' in options) {
      this.jwksUrlExplicitlyProvided = true;
    }

    this.audience = options.audience || 'authenticated';
    this.clockTolerance = options.clockTolerance ?? 60;
    this.cacheMaxAge = options.cacheMaxAge ?? DEFAULT_JWKS_CACHE_MAX_AGE_MS;
    this.cooldownDuration = options.cooldownDuration ?? DEFAULT_JWKS_COOLDOWN_MS;

    const explicitOrEnvJwks = this.jwksUrlExplicitlyProvided
      ? normalizeConfigString(options.jwksUrl)
      : normalizeConfigString(process.env.SUPABASE_JWKS_URL);

    this.jwksUrlStr =
      explicitOrEnvJwks || (this.issuer ? `${this.issuer}/.well-known/jwks.json` : undefined);

    this.assertSecurityGuards(this.issuer, this.jwksUrlStr);

    if (options.localKeySet) {
      this.getKeySet = options.localKeySet;
      this.hasCustomKeySet = true;
    } else if (!this.jwksUrlStr) {
      // If neither JWKS URL nor issuer is provided, initialize a noop resolver that fails closed
      this.getKeySet = async () => {
        throw new AuthInvalidTokenError('JWKS key set is not configured.');
      };
    } else {
      this.getKeySet = this.buildRemoteKeySet(this.jwksUrlStr);
    }
  }

  private hasCustomKeySet = false;

  private assertSecurityGuards(issuer?: string, jwksUrl?: string): void {
    const isProduction = process.env.NODE_ENV === 'production';
    if (isProduction) {
      if (!issuer) {
        throw new Error(
          'Production boot guard failure: SUPABASE_JWT_ISSUER is required in production mode.',
        );
      }
      if (
        !issuer.startsWith('https://') ||
        issuer.includes('localhost') ||
        issuer.includes('127.0.0.1')
      ) {
        throw new Error(
          `Production boot guard failure: SUPABASE_JWT_ISSUER must be a valid HTTPS URL and cannot reference localhost. Received: ${issuer}`,
        );
      }
      if (
        jwksUrl &&
        (!jwksUrl.startsWith('https://') ||
          jwksUrl.includes('localhost') ||
          jwksUrl.includes('127.0.0.1'))
      ) {
        throw new Error(
          `Production boot guard failure: SUPABASE_JWKS_URL must be a valid HTTPS URL and cannot reference localhost. Received: ${jwksUrl}`,
        );
      }
    }

    // Non-production guard: Insecure HTTP JWKS requires explicit ALLOW_HTTP_JWKS=true
    if (!isProduction && jwksUrl && jwksUrl.startsWith('http://')) {
      const isAllowed =
        process.env.ALLOW_HTTP_JWKS === 'true' ||
        process.env.NODE_ENV === 'test' ||
        !!process.env.VITEST;
      if (!isAllowed) {
        throw new Error(
          `Non-production guard failure: HTTP JWKS URL requires ALLOW_HTTP_JWKS=true. Received: ${jwksUrl}`,
        );
      }
    }
  }

  private buildRemoteKeySet(jwksUrl: string): jose.JWTVerifyGetKey {
    return jose.createRemoteJWKSet(new URL(jwksUrl), {
      cacheMaxAge: this.cacheMaxAge,
      cooldownDuration: this.cooldownDuration,
      timeoutDuration: DEFAULT_JWKS_TIMEOUT_MS,
    });
  }

  /**
   * Sets a custom key set provider (used for dependency injection / composition root).
   */
  public setKeySet(getKeySet: jose.JWTVerifyGetKey): void {
    this.getKeySet = getKeySet;
    this.hasCustomKeySet = true;
  }

  /**
   * Cryptographically verifies an incoming JWT token against trusted JWKS keys.
   *
   * SECURITY: Issuer validation is MANDATORY. If SUPABASE_JWT_ISSUER is not
   * configured, verification FAILS CLOSED.
   */
  public async verifyToken(token: string): Promise<AuthTokenPayload> {
    if (!token || typeof token !== 'string') {
      throw new AuthInvalidTokenError('Authentication token missing or malformed.');
    }

    const effectiveIssuer = this.issuerExplicitlyProvided
      ? this.issuer
      : normalizeIssuerUrl(process.env.SUPABASE_JWT_ISSUER) || this.issuer;

    // FAIL CLOSED: issuer must always be configured.
    if (!effectiveIssuer) {
      throw new AuthInvalidTokenError(
        'JWT issuer is not configured. Token verification is disabled until issuer is provided.',
      );
    }

    if (!this.hasCustomKeySet && !this.jwksUrlExplicitlyProvided) {
      const envJwksUrl = normalizeConfigString(process.env.SUPABASE_JWKS_URL);
      const effectiveJwksUrl = envJwksUrl || `${effectiveIssuer}/.well-known/jwks.json`;

      if (effectiveJwksUrl && effectiveJwksUrl !== this.jwksUrlStr) {
        this.assertSecurityGuards(effectiveIssuer, effectiveJwksUrl);
        this.jwksUrlStr = effectiveJwksUrl;
        this.getKeySet = this.buildRemoteKeySet(effectiveJwksUrl);
      }
    }

    // Inspect header without verification to validate algorithms and kid presence
    let protectedHeader: jose.ProtectedHeaderParameters;
    try {
      protectedHeader = jose.decodeProtectedHeader(token);
    } catch {
      throw new AuthInvalidTokenError('Token header is not valid base64url JSON.');
    }

    if (!protectedHeader.alg || !ALLOWED_ALGORITHMS.includes(protectedHeader.alg)) {
      throw new AuthInvalidTokenError(
        `Algorithm '${protectedHeader.alg}' is not permitted. Allowed: ${ALLOWED_ALGORITHMS.join(', ')}`,
      );
    }

    if (!protectedHeader.kid) {
      throw new AuthInvalidTokenError(
        'Token is missing mandatory "kid" (Key ID) header parameter.',
      );
    }

    // Ignore jku and x5u parameters — never allow token header to dictate key retrieval endpoint

    try {
      const verifyOptions: jose.JWTVerifyOptions = {
        algorithms: ALLOWED_ALGORITHMS,
        audience: this.audience,
        clockTolerance: this.clockTolerance,
        // Match normalized Supabase issuer while tolerating an optional trailing slash
        issuer: [effectiveIssuer, `${effectiveIssuer}/`],
      };

      const { payload } = await jose.jwtVerify(token, this.getKeySet, verifyOptions);

      if (!payload.sub) {
        throw new AuthInvalidTokenError('Token payload is missing subject claim (sub).');
      }

      const audClaim = Array.isArray(payload.aud) ? payload.aud[0] : payload.aud;

      return {
        ...payload,
        sub: payload.sub,
        email: (payload.email as string) || '',
        exp: payload.exp || 0,
        iss: payload.iss || '',
        aud: (audClaim as string) || '',
      };
    } catch (err: unknown) {
      if (err instanceof AuthInvalidTokenError) {
        throw err;
      }

      if (err && typeof err === 'object' && 'code' in err) {
        const joseError = err as { code: string; message?: string; claim?: string };
        if (joseError.code === 'ERR_JWT_EXPIRED') {
          throw new AuthTokenExpiredError('Authentication token has expired.');
        }
        if (
          joseError.code === 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED' ||
          joseError.code === 'ERR_JWKS_NO_MATCHING_KEY'
        ) {
          throw new AuthInvalidTokenError('Cryptographic signature verification failed.');
        }
        if (joseError.code === 'ERR_JWT_CLAIM_VALIDATION_FAILED') {
          const claimHint = joseError.claim ? ` (${joseError.claim} validation failed)` : '';
          throw new AuthInvalidTokenError(`Token verification failed.${claimHint}`);
        }
        if (joseError.code === 'ERR_JWKS_TIMEOUT') {
          throw new AuthInvalidTokenError(
            'Token verification failed. (JWKS endpoint request timed out)',
          );
        }
      }

      throw new AuthInvalidTokenError('Token verification failed.');
    }
  }
}

export const defaultJwtVerifier = new JwtVerifier();
