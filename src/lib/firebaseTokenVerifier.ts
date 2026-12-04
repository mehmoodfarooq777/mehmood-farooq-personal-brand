import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_SECURE_TOKEN_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const AUTHORIZED_WORKER_ADMIN_EMAIL = 'info@trdispatch.us';
export const DEFAULT_CLOCK_SKEW_SECONDS = 60;
const KEY_MISS_REFRESH_COOLDOWN_MS = 10_000;
const MAX_TOKEN_LENGTH = 16_384;

export interface GoogleJwk {
  kty: string;
  kid?: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
}

interface JwkResponseBody {
  keys?: unknown;
}

export interface FirebaseVerifiedAdminClaims {
  uid: string;
  email: string;
  emailVerified: true;
  authTime: number;
  issuedAt: number;
  expiresAt: number;
  projectId: string;
}

export type VerifyTokenResult =
  | {
      valid: true;
      claims: FirebaseVerifiedAdminClaims;
    }
  | {
      valid: false;
      status: 401;
      code:
        | 'missing_token'
        | 'malformed_token'
        | 'unsupported_algorithm'
        | 'unknown_key'
        | 'invalid_signature'
        | 'invalid_audience'
        | 'invalid_issuer'
        | 'invalid_subject'
        | 'token_expired'
        | 'invalid_timestamps'
        | 'email_unverified'
        | 'unauthorized_email'
        | 'key_fetch_failed';
      message: string;
    };

export interface TokenVerifierOptions {
  projectId?: string;
  authorizedEmail?: string;
  clockSkewSeconds?: number;
  nowMs?: () => number;
  fetchImpl?: typeof fetch;
  jwkCache?: GoogleJwkCache;
}

interface CachedJwkSet {
  keysByKid: Map<string, { jwk: GoogleJwk; cryptoKey?: CryptoKey }>;
  expiresAtMs: number;
  fetchedAtMs: number;
}

export class GoogleJwkCache {
  private cache: CachedJwkSet | null = null;

  clear() {
    this.cache = null;
  }

  getStats() {
    if (!this.cache) return { cached: false, keyCount: 0, expiresAtMs: 0 };
    return {
      cached: true,
      keyCount: this.cache.keysByKid.size,
      expiresAtMs: this.cache.expiresAtMs,
    };
  }

  async getVerificationKey(
    kid: string,
    fetchImpl: typeof fetch,
    nowMs: number
  ): Promise<{ cryptoKey: CryptoKey | null; fetchError?: string }> {
    const isFresh = Boolean(this.cache && nowMs < this.cache.expiresAtMs);

    if (isFresh && this.cache) {
      const entry = this.cache.keysByKid.get(kid);
      if (entry) {
        return { cryptoKey: await this.ensureImported(entry) };
      }
      // Key rotation fallback: refresh at most once per cooldown window if kid is unknown
      if (nowMs - this.cache.fetchedAtMs < KEY_MISS_REFRESH_COOLDOWN_MS) {
        return { cryptoKey: null };
      }
    }

    const refreshResult = await this.refreshFromGoogle(fetchImpl, nowMs);
    if (!refreshResult.ok) {
      return { cryptoKey: null, fetchError: refreshResult.error };
    }

    const refreshedEntry = this.cache?.keysByKid.get(kid);
    if (!refreshedEntry) {
      return { cryptoKey: null };
    }
    return { cryptoKey: await this.ensureImported(refreshedEntry) };
  }

  private async ensureImported(entry: {
    jwk: GoogleJwk;
    cryptoKey?: CryptoKey;
  }): Promise<CryptoKey | null> {
    if (entry.cryptoKey) return entry.cryptoKey;
    try {
      const key = await crypto.subtle.importKey(
        'jwk',
        {
          kty: 'RSA',
          n: entry.jwk.n,
          e: entry.jwk.e,
          alg: 'RS256',
          ext: true,
        },
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      entry.cryptoKey = key;
      return key;
    } catch {
      return null;
    }
  }

  private async refreshFromGoogle(
    fetchImpl: typeof fetch,
    nowMs: number
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    let response: Response;
    try {
      response = await fetchImpl(GOOGLE_SECURE_TOKEN_JWK_URL, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Failed to fetch Google JWK keys: ${err.message}`
            : 'Failed to fetch Google JWK keys',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        error: `Google JWK endpoint returned HTTP ${response.status}`,
      };
    }

    let body: JwkResponseBody;
    try {
      body = (await response.json()) as JwkResponseBody;
    } catch {
      return { ok: false, error: 'Google JWK response was not valid JSON' };
    }

    if (!Array.isArray(body?.keys)) {
      return { ok: false, error: 'Google JWK response missing keys array' };
    }

    const keysByKid = new Map<string, { jwk: GoogleJwk; cryptoKey?: CryptoKey }>();
    for (const candidate of body.keys) {
      if (!isValidRsaSigJwk(candidate)) continue;
      keysByKid.set(candidate.kid, { jwk: candidate });
    }

    if (keysByKid.size === 0) {
      return { ok: false, error: 'Google JWK response contained no usable RS256 keys' };
    }

    const ttlMs = parseJwkCacheTtlMs(response.headers, nowMs);
    this.cache = {
      keysByKid,
      fetchedAtMs: nowMs,
      expiresAtMs: ttlMs > 0 ? nowMs + ttlMs : nowMs,
    };
    return { ok: true };
  }
}

export const sharedJwkCache = new GoogleJwkCache();

export function parseJwkCacheTtlMs(headers: Headers, nowMs: number): number {
  const cacheControl = headers.get('cache-control') || '';
  const lowerCc = cacheControl.toLowerCase();

  if (lowerCc.includes('no-store') || lowerCc.includes('no-cache')) {
    return 0;
  }

  const maxAgeMatch =
    lowerCc.match(/(?:^|[,\s])s-maxage\s*=\s*(\d+)/) ||
    lowerCc.match(/(?:^|[,\s])max-age\s*=\s*(\d+)/);

  if (maxAgeMatch) {
    const maxAgeSec = Number.parseInt(maxAgeMatch[1], 10);
    if (!Number.isFinite(maxAgeSec) || maxAgeSec <= 0) {
      return 0;
    }
    const ageHeader = headers.get('age');
    const ageSec = ageHeader ? Number.parseInt(ageHeader, 10) : 0;
    const validAgeSec = Number.isFinite(ageSec) && ageSec > 0 ? ageSec : 0;
    const remainingSec = Math.max(0, maxAgeSec - validAgeSec);
    return remainingSec * 1000;
  }

  const expiresHeader = headers.get('expires');
  if (expiresHeader) {
    const expiresMs = Date.parse(expiresHeader);
    if (Number.isFinite(expiresMs)) {
      return Math.max(0, expiresMs - nowMs);
    }
  }

  // Fallback short TTL if no cache directives are supplied
  return 60_000;
}

function isValidRsaSigJwk(
  val: unknown
): val is GoogleJwk & { kid: string; n: string; e: string } {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) {
    return false;
  }
  const jwk = val as GoogleJwk;
  return (
    jwk.kty === 'RSA' &&
    typeof jwk.kid === 'string' &&
    jwk.kid.length > 0 &&
    typeof jwk.n === 'string' &&
    jwk.n.length > 0 &&
    typeof jwk.e === 'string' &&
    jwk.e.length > 0 &&
    (jwk.alg === undefined || jwk.alg === 'RS256') &&
    (jwk.use === undefined || jwk.use === 'sig')
  );
}

const BASE64URL_SEGMENT_REGEX = /^[A-Za-z0-9_-]+$/;
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
const asciiEncoder = new TextEncoder();

function decodeBase64UrlBytes(segment: string): Uint8Array | null {
  if (!segment || !BASE64URL_SEGMENT_REGEX.test(segment)) {
    return null;
  }
  const mod = segment.length % 4;
  if (mod === 1) {
    return null;
  }
  const padded =
    segment.replace(/-/g, '+').replace(/_/g, '/') +
    (mod === 2 ? '==' : mod === 3 ? '=' : '');

  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function decodeBase64UrlJsonObject(
  segment: string
): Record<string, unknown> | null {
  const bytes = decodeBase64UrlBytes(segment);
  if (!bytes) return null;
  try {
    const text = utf8Decoder.decode(bytes);
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const trimmed = authHeader.trim();
  const match = trimmed.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) return null;
  const token = match[1];
  if (!token || token.length > MAX_TOKEN_LENGTH) {
    return null;
  }
  return token;
}

export async function verifyFirebaseAdminToken(
  token: string | null | undefined,
  options: TokenVerifierOptions = {}
): Promise<VerifyTokenResult> {
  const projectId = (options.projectId ?? FIREBASE_PROJECT_ID).trim();
  const authorizedEmail =
    options.authorizedEmail ?? AUTHORIZED_WORKER_ADMIN_EMAIL;
  const clockSkewSeconds =
    options.clockSkewSeconds ?? DEFAULT_CLOCK_SKEW_SECONDS;
  const nowMs = (options.nowMs ?? Date.now)();
  const nowSeconds = Math.floor(nowMs / 1000);
  const fetchImpl = options.fetchImpl ?? fetch;
  const jwkCache = options.jwkCache ?? sharedJwkCache;

  if (!projectId) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_audience',
      message: 'Firebase project configuration is missing.',
    };
  }

  if (!token || typeof token !== 'string') {
    return {
      valid: false,
      status: 401,
      code: 'missing_token',
      message: 'Missing bearer token.',
    };
  }

  if (token.length > MAX_TOKEN_LENGTH) {
    return {
      valid: false,
      status: 401,
      code: 'malformed_token',
      message: 'Malformed bearer token.',
    };
  }

  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return {
      valid: false,
      status: 401,
      code: 'malformed_token',
      message: 'Malformed JWT structure.',
    };
  }

  const [headerB64, payloadB64, signatureB64] = parts;

  // 1. Validate JWT header BEFORE inspecting payload claims
  const header = decodeBase64UrlJsonObject(headerB64);
  if (!header) {
    return {
      valid: false,
      status: 401,
      code: 'malformed_token',
      message: 'Malformed JWT header.',
    };
  }

  if (header.alg !== 'RS256') {
    return {
      valid: false,
      status: 401,
      code: 'unsupported_algorithm',
      message: 'Unsupported JWT signing algorithm; only RS256 is accepted.',
    };
  }

  if (header.typ !== undefined && header.typ !== 'JWT') {
    return {
      valid: false,
      status: 401,
      code: 'malformed_token',
      message: 'Invalid JWT token type.',
    };
  }

  if (header.crit !== undefined) {
    return {
      valid: false,
      status: 401,
      code: 'malformed_token',
      message: 'Unsupported critical JWT header extension.',
    };
  }

  const kid = header.kid;
  if (typeof kid !== 'string' || kid.trim().length === 0 || kid.length > 256) {
    return {
      valid: false,
      status: 401,
      code: 'malformed_token',
      message: 'JWT header missing valid kid.',
    };
  }

  const signatureBytes = decodeBase64UrlBytes(signatureB64);
  if (!signatureBytes || signatureBytes.byteLength === 0) {
    return {
      valid: false,
      status: 401,
      code: 'malformed_token',
      message: 'Malformed JWT signature.',
    };
  }

  // Validate payload encoding format without reading or trusting any claims yet
  if (!BASE64URL_SEGMENT_REGEX.test(payloadB64)) {
    return {
      valid: false,
      status: 401,
      code: 'malformed_token',
      message: 'Malformed JWT payload encoding.',
    };
  }

  // 2. Fetch Google public JWK matching `kid` and verify cryptographic RS256 signature FIRST
  const { cryptoKey, fetchError } = await jwkCache.getVerificationKey(
    kid,
    fetchImpl,
    nowMs
  );

  if (fetchError) {
    return {
      valid: false,
      status: 401,
      code: 'key_fetch_failed',
      message: 'Unable to verify signing keys with Google Secure Token service.',
    };
  }

  if (!cryptoKey) {
    return {
      valid: false,
      status: 401,
      code: 'unknown_key',
      message: 'Token signed with an unrecognized or rotated key.',
    };
  }

  const signingInput = asciiEncoder.encode(`${headerB64}.${payloadB64}`);
  let signatureValid = false;
  try {
    signatureValid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      signatureBytes as BufferSource,
      signingInput
    );
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_signature',
      message: 'Invalid Firebase ID token signature.',
    };
  }

  // 3. Signature is now cryptographically verified — decode & validate claims
  const payload = decodeBase64UrlJsonObject(payloadB64);
  if (!payload) {
    return {
      valid: false,
      status: 401,
      code: 'malformed_token',
      message: 'Malformed JWT payload.',
    };
  }

  if (payload.aud !== projectId) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_audience',
      message: 'Token audience does not match Firebase project.',
    };
  }

  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload.iss !== expectedIssuer) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_issuer',
      message: 'Token issuer does not match Firebase Secure Token issuer.',
    };
  }

  if (
    typeof payload.sub !== 'string' ||
    payload.sub.trim().length === 0 ||
    payload.sub.length > 128
  ) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_subject',
      message: 'Token missing valid subject.',
    };
  }

  const exp = payload.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp) || exp <= 0) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_timestamps',
      message: 'Token missing valid expiration timestamp.',
    };
  }
  if (exp <= nowSeconds) {
    return {
      valid: false,
      status: 401,
      code: 'token_expired',
      message: 'Firebase ID token has expired.',
    };
  }

  const iat = payload.iat;
  if (
    typeof iat !== 'number' ||
    !Number.isFinite(iat) ||
    iat <= 0 ||
    iat > nowSeconds + clockSkewSeconds ||
    iat > exp
  ) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_timestamps',
      message: 'Token issued-at timestamp is invalid or in the future.',
    };
  }

  const authTime = payload.auth_time;
  if (
    typeof authTime !== 'number' ||
    !Number.isFinite(authTime) ||
    authTime <= 0 ||
    authTime > nowSeconds + clockSkewSeconds ||
    authTime > exp
  ) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_timestamps',
      message: 'Token authentication timestamp is invalid or in the future.',
    };
  }

  if (payload.email_verified !== true) {
    return {
      valid: false,
      status: 401,
      code: 'email_unverified',
      message: 'Administrator email address is not verified.',
    };
  }

  if (typeof payload.email !== 'string' || payload.email !== authorizedEmail) {
    return {
      valid: false,
      status: 401,
      code: 'unauthorized_email',
      message: 'Authenticated account is not authorized for admin access.',
    };
  }

  return {
    valid: true,
    claims: {
      uid: payload.sub,
      email: payload.email,
      emailVerified: true,
      authTime,
      issuedAt: iat,
      expiresAt: exp,
      projectId,
    },
  };
}

export async function verifyFirebaseAdminRequest(
  request: Request,
  options: TokenVerifierOptions = {}
): Promise<VerifyTokenResult> {
  const token = extractBearerToken(request.headers.get('authorization'));
  if (!token) {
    return {
      valid: false,
      status: 401,
      code: 'missing_token',
      message: 'Missing or invalid Authorization Bearer header.',
    };
  }
  return verifyFirebaseAdminToken(token, options);
}
