import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTHORIZED_WORKER_ADMIN_EMAIL,
  FIREBASE_PROJECT_ID,
  GOOGLE_SECURE_TOKEN_JWK_URL,
  GoogleJwkCache,
} from '../src/lib/firebaseTokenVerifier.ts';
import { createWorkerHandler } from '../src/worker.ts';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function encodeJsonBase64Url(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return toBase64Url(bytes);
}

interface SigningKeyFixture {
  kid: string;
  privateKey: CryptoKey;
  publicJwk: JsonWebKey & { kid: string; alg: string; use: string };
}

async function createRsaKeyFixture(kid: string): Promise<SigningKeyFixture> {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );

  const exportedPub = (await crypto.subtle.exportKey(
    'jwk',
    pair.publicKey
  )) as JsonWebKey;

  return {
    kid,
    privateKey: pair.privateKey,
    publicJwk: {
      ...exportedPub,
      kid,
      alg: 'RS256',
      use: 'sig',
    },
  };
}

async function signJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKey: CryptoKey
): Promise<string> {
  const headerB64 = encodeJsonBase64Url(header);
  const payloadB64 = encodeJsonBase64Url(payload);
  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const sigBuf = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    signingInput
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${headerB64}.${payloadB64}.${sigB64}`;
}

function makeBaseClaims(nowSec: number): Record<string, unknown> {
  return {
    iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    aud: FIREBASE_PROJECT_ID,
    auth_time: nowSec - 120,
    user_id: 'uid_admin_001',
    sub: 'uid_admin_001',
    iat: nowSec - 60,
    exp: nowSec + 3600,
    email: AUTHORIZED_WORKER_ADMIN_EMAIL,
    email_verified: true,
    firebase: {
      identities: { email: [AUTHORIZED_WORKER_ADMIN_EMAIL] },
      sign_in_provider: 'password',
    },
  };
}

function createMockFetch(
  keys: Array<JsonWebKey & { kid: string }>,
  cacheHeaders: Record<string, string> = {
    'Cache-Control': 'public, max-age=3600, must-revalidate',
    Age: '60',
  }
) {
  let callCount = 0;
  const fetchImpl: typeof fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    assert.equal(url, GOOGLE_SECURE_TOKEN_JWK_URL);
    callCount++;
    return new Response(JSON.stringify({ keys }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...cacheHeaders,
      },
    });
  };
  return {
    fetchImpl,
    getCallCount: () => callCount,
  };
}

test('Worker /api/auth/admin-status verifies valid Firebase ID token and uses actual projectId', async () => {
  assert.equal(FIREBASE_PROJECT_ID, 'poetic-cargo-cdrm3');
  const nowSec = 1_800_000_000;
  const fixture = await createRsaKeyFixture('kid-primary');
  const mock = createMockFetch([fixture.publicJwk]);
  const jwkCache = new GoogleJwkCache();
  const worker = createWorkerHandler({
    nowMs: () => nowSec * 1000,
    fetchImpl: mock.fetchImpl,
    jwkCache,
  });

  const token = await signJwt(
    { alg: 'RS256', kid: 'kid-primary', typ: 'JWT' },
    makeBaseClaims(nowSec),
    fixture.privateKey
  );

  const res = await worker.fetch(
    new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Origin: 'https://mehmoodfarooq.com',
      },
    })
  );

  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(
    res.headers.get('access-control-allow-origin'),
    'https://mehmoodfarooq.com'
  );
  const json = (await res.json()) as Record<string, unknown>;
  assert.equal(json.authorized, true);
  assert.equal(json.email, 'info@trdispatch.us');
  assert.equal(json.emailVerified, true);
  assert.equal(json.uid, 'uid_admin_001');
  assert.equal(json.projectId, FIREBASE_PROJECT_ID);
  assert.equal(mock.getCallCount(), 1);
});

test('Rejects missing and malformed tokens with JSON 401', async () => {
  const nowSec = 1_800_000_000;
  const fixture = await createRsaKeyFixture('kid-primary');
  const mock = createMockFetch([fixture.publicJwk]);
  const worker = createWorkerHandler({
    nowMs: () => nowSec * 1000,
    fetchImpl: mock.fetchImpl,
    jwkCache: new GoogleJwkCache(),
  });

  const badAuthHeaders = [
    null,
    '',
    'Basic dXNlcjpwYXNz',
    'Bearer',
    'Bearer not-a-jwt',
    'Bearer a.b',
    'Bearer a.b.c.d',
    'Bearer a+b.c.d',
  ];

  for (const authHeader of badAuthHeaders) {
    const headers = new Headers();
    if (authHeader !== null) headers.set('Authorization', authHeader);
    const res = await worker.fetch(
      new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
        method: 'GET',
        headers,
      })
    );
    assert.equal(res.status, 401);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.authorized, false);
  }
});

test('Rejects non-RS256 algorithms (none, HS256, RS384) before trusting claims', async () => {
  const nowSec = 1_800_000_000;
  const fixture = await createRsaKeyFixture('kid-primary');
  const mock = createMockFetch([fixture.publicJwk]);
  const worker = createWorkerHandler({
    nowMs: () => nowSec * 1000,
    fetchImpl: mock.fetchImpl,
    jwkCache: new GoogleJwkCache(),
  });

  for (const alg of ['none', 'HS256', 'RS384']) {
    const forgedToken = `${encodeJsonBase64Url({
      alg,
      kid: 'kid-primary',
      typ: 'JWT',
    })}.${encodeJsonBase64Url(makeBaseClaims(nowSec))}.ZmFrZXNpZw`;

    const res = await worker.fetch(
      new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
        headers: { Authorization: `Bearer ${forgedToken}` },
      })
    );
    assert.equal(res.status, 401);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.code, 'unsupported_algorithm');
  }
  assert.equal(mock.getCallCount(), 0);
});

test('Rejects invalid signature and does not trust claims before signature verification', async () => {
  const nowSec = 1_800_000_000;
  const trustedFixture = await createRsaKeyFixture('kid-primary');
  const attackerFixture = await createRsaKeyFixture('kid-primary');
  const mock = createMockFetch([trustedFixture.publicJwk]);
  const worker = createWorkerHandler({
    nowMs: () => nowSec * 1000,
    fetchImpl: mock.fetchImpl,
    jwkCache: new GoogleJwkCache(),
  });

  // 1. Signed with attacker private key claiming valid email
  const wrongKeyToken = await signJwt(
    { alg: 'RS256', kid: 'kid-primary', typ: 'JWT' },
    makeBaseClaims(nowSec),
    attackerFixture.privateKey
  );
  const resWrongKey = await worker.fetch(
    new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
      headers: { Authorization: `Bearer ${wrongKeyToken}` },
    })
  );
  assert.equal(resWrongKey.status, 401);
  assert.equal(
    ((await resWrongKey.json()) as Record<string, unknown>).code,
    'invalid_signature'
  );

  // 2. Valid token with tampered payload (email swapped or sub modified) must fail with invalid_signature, NOT unauthorized_email
  const validSigned = await signJwt(
    { alg: 'RS256', kid: 'kid-primary', typ: 'JWT' },
    {
      ...makeBaseClaims(nowSec),
      email: 'victim@example.com',
    },
    trustedFixture.privateKey
  );
  const [h, , s] = validSigned.split('.');
  const tamperedPayload = encodeJsonBase64Url(makeBaseClaims(nowSec));
  const tamperedToken = `${h}.${tamperedPayload}.${s}`;
  const resTampered = await worker.fetch(
    new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
      headers: { Authorization: `Bearer ${tamperedToken}` },
    })
  );
  assert.equal(resTampered.status, 401);
  assert.equal(
    ((await resTampered.json()) as Record<string, unknown>).code,
    'invalid_signature'
  );

  // 3. Unknown kid
  const unknownKidToken = await signJwt(
    { alg: 'RS256', kid: 'kid-unknown', typ: 'JWT' },
    makeBaseClaims(nowSec),
    trustedFixture.privateKey
  );
  const resUnknownKid = await worker.fetch(
    new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
      headers: { Authorization: `Bearer ${unknownKidToken}` },
    })
  );
  assert.equal(resUnknownKid.status, 401);
  assert.equal(
    ((await resUnknownKid.json()) as Record<string, unknown>).code,
    'unknown_key'
  );
});

test('Rejects wrong email and unverified email with JSON 401', async () => {
  const nowSec = 1_800_000_000;
  const fixture = await createRsaKeyFixture('kid-primary');
  const mock = createMockFetch([fixture.publicJwk]);
  const worker = createWorkerHandler({
    nowMs: () => nowSec * 1000,
    fetchImpl: mock.fetchImpl,
    jwkCache: new GoogleJwkCache(),
  });

  // Wrong email (even if verified)
  const wrongEmailToken = await signJwt(
    { alg: 'RS256', kid: 'kid-primary', typ: 'JWT' },
    {
      ...makeBaseClaims(nowSec),
      email: 'someone@example.com',
      email_verified: true,
    },
    fixture.privateKey
  );
  const resWrongEmail = await worker.fetch(
    new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
      headers: { Authorization: `Bearer ${wrongEmailToken}` },
    })
  );
  assert.equal(resWrongEmail.status, 401);
  assert.equal(
    ((await resWrongEmail.json()) as Record<string, unknown>).code,
    'unauthorized_email'
  );

  // Unverified email (email_verified: false and string 'true')
  for (const unverifiedVal of [false, 'true', undefined]) {
    const claims = makeBaseClaims(nowSec);
    if (unverifiedVal === undefined) {
      delete claims.email_verified;
    } else {
      claims.email_verified = unverifiedVal;
    }
    const unverifiedToken = await signJwt(
      { alg: 'RS256', kid: 'kid-primary', typ: 'JWT' },
      claims,
      fixture.privateKey
    );
    const resUnverified = await worker.fetch(
      new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
        headers: { Authorization: `Bearer ${unverifiedToken}` },
      })
    );
    assert.equal(resUnverified.status, 401);
    assert.equal(
      ((await resUnverified.json()) as Record<string, unknown>).code,
      'email_unverified'
    );
  }
});

test('Rejects expired tokens, wrong audience, wrong issuer, missing sub, and future iat/auth_time', async () => {
  const nowSec = 1_800_000_000;
  const fixture = await createRsaKeyFixture('kid-primary');
  const mock = createMockFetch([fixture.publicJwk]);
  const worker = createWorkerHandler({
    nowMs: () => nowSec * 1000,
    fetchImpl: mock.fetchImpl,
    jwkCache: new GoogleJwkCache(),
  });

  const invalidCases: Array<{
    name: string;
    patch: Record<string, unknown>;
    expectedCode: string;
  }> = [
    {
      name: 'expired token',
      patch: { exp: nowSec - 1 },
      expectedCode: 'token_expired',
    },
    {
      name: 'wrong audience',
      patch: { aud: 'other-firebase-project' },
      expectedCode: 'invalid_audience',
    },
    {
      name: 'wrong issuer',
      patch: { iss: 'https://securetoken.google.com/other-firebase-project' },
      expectedCode: 'invalid_issuer',
    },
    {
      name: 'empty sub',
      patch: { sub: '   ' },
      expectedCode: 'invalid_subject',
    },
    {
      name: 'future iat beyond clock skew',
      patch: { iat: nowSec + 120 },
      expectedCode: 'invalid_timestamps',
    },
    {
      name: 'future auth_time beyond clock skew',
      patch: { auth_time: nowSec + 120 },
      expectedCode: 'invalid_timestamps',
    },
  ];

  for (const tc of invalidCases) {
    const token = await signJwt(
      { alg: 'RS256', kid: 'kid-primary', typ: 'JWT' },
      { ...makeBaseClaims(nowSec), ...tc.patch },
      fixture.privateKey
    );
    const res = await worker.fetch(
      new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    assert.equal(res.status, 401, tc.name);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.code, tc.expectedCode, tc.name);
  }

  // Allows small clock skew (e.g. 30 seconds ahead) on iat and auth_time
  const skewToken = await signJwt(
    { alg: 'RS256', kid: 'kid-primary', typ: 'JWT' },
    {
      ...makeBaseClaims(nowSec),
      iat: nowSec + 30,
      auth_time: nowSec + 30,
    },
    fixture.privateKey
  );
  const skewRes = await worker.fetch(
    new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
      headers: { Authorization: `Bearer ${skewToken}` },
    })
  );
  assert.equal(skewRes.status, 200);
});

test('Respects Google Cache-Control and Age headers for JWK caching', async () => {
  let currentTimeMs = 1_800_000_000 * 1000;
  const fixture = await createRsaKeyFixture('kid-cache');
  const mock = createMockFetch([fixture.publicJwk], {
    'Cache-Control': 'public, max-age=120, must-revalidate',
    Age: '20',
  });
  const jwkCache = new GoogleJwkCache();
  const worker = createWorkerHandler({
    nowMs: () => currentTimeMs,
    fetchImpl: mock.fetchImpl,
    jwkCache,
  });

  const token = await signJwt(
    { alg: 'RS256', kid: 'kid-cache', typ: 'JWT' },
    makeBaseClaims(Math.floor(currentTimeMs / 1000)),
    fixture.privateKey
  );

  // Initial request fetches JWK once
  const r1 = await worker.fetch(
    new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
      headers: { Authorization: `Bearer ${token}` },
    })
  );
  assert.equal(r1.status, 200);
  assert.equal(mock.getCallCount(), 1);

  // Advance 50s (within remaining 100s TTL = 120 - 20): uses cache
  currentTimeMs += 50_000;
  const r2 = await worker.fetch(
    new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
      headers: { Authorization: `Bearer ${token}` },
    })
  );
  assert.equal(r2.status, 200);
  assert.equal(mock.getCallCount(), 1);

  // Advance another 60s (110s total > 100s TTL): cache expired, re-fetches JWK
  currentTimeMs += 60_000;
  const r3 = await worker.fetch(
    new Request('https://mehmoodfarooq.com/api/auth/admin-status', {
      headers: { Authorization: `Bearer ${token}` },
    })
  );
  assert.equal(r3.status, 200);
  assert.equal(mock.getCallCount(), 2);
});
