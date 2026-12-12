import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  appendImageVersion,
  isNonVersionableImageUrl,
  isSameAssetUrl,
  stripImageVersion,
} from '../src/lib/imageVersioning.ts';
import {
  DEFAULT_LIVE_CONTENT,
  OBSOLETE_PORTRAIT_MARKER,
  SITE_CONFIG,
} from '../src/data/siteConfig.ts';
import {
  PORTRAIT_CACHE_KEY,
  readCachedPortraitPrefs,
  writeCachedPortraitPrefs,
} from '../src/lib/portraitCache.ts';
import {
  extractFirestoreTimestampMs,
  shouldAcceptSiteConfigSnapshot,
} from '../src/lib/siteConfigSnapshot.ts';
import { createWorkerHandler, type WorkerEnv } from '../src/worker.ts';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('imageVersioning handles Firebase Storage URLs, local paths, and non-versionable data/blob URLs', () => {
  assert.equal(isNonVersionableImageUrl('data:image/webp;base64,abc'), true);
  assert.equal(isNonVersionableImageUrl('blob:https://example.com/123'), true);
  assert.equal(isNonVersionableImageUrl('https://firebasestorage.googleapis.com/v0/b/app/o/hero.webp?alt=media&token=abc'), false);

  // Leaves data: and blob: URLs untouched
  assert.equal(
    appendImageVersion('data:image/webp;base64,abc', 12345),
    'data:image/webp;base64,abc'
  );
  assert.equal(
    appendImageVersion('blob:https://example.com/123', 12345),
    'blob:https://example.com/123'
  );

  // Preserves Firebase alt=media and token parameters while updating version
  const storageUrl =
    'https://firebasestorage.googleapis.com/v0/b/poetic-cargo-cdrm3.firebasestorage.app/o/media%2Fhero-portrait.webp?alt=media&token=tok-123';
  const v1 = appendImageVersion(storageUrl, 1001);
  const v2 = appendImageVersion(v1, 2002);

  assert.match(v1, /\balt=media\b/);
  assert.match(v1, /\btoken=tok-123\b/);
  assert.match(v1, /\bv=1001\b/);
  assert.match(v2, /\bv=2002\b/);
  assert.doesNotMatch(v2, /\bv=1001\b/);
  assert.equal(stripImageVersion(v2), storageUrl);
  assert.equal(isSameAssetUrl(v1, v2), true);

  // Handles local relative paths
  const rel = appendImageVersion('/images/portrait.jpg', 99);
  assert.equal(rel, '/images/portrait.jpg?v=99');
  assert.equal(isSameAssetUrl(rel, '/images/portrait.jpg'), true);
});

test('shouldAcceptSiteConfigSnapshot blocks stale cache and out-of-order timestamps while allowing offline grace fallback', () => {
  // Rejects initial cached snapshot before server sync finishes within grace window
  assert.equal(
    shouldAcceptSiteConfigSnapshot({
      fromCache: true,
      hasServerSync: false,
      incomingUpdatedAtMs: 1000,
      currentUpdatedAtMs: null,
      graceWindowExpired: false,
    }),
    false
  );

  // Allows cached fallback ONLY if offline grace window has expired before any server sync
  assert.equal(
    shouldAcceptSiteConfigSnapshot({
      fromCache: true,
      hasServerSync: false,
      incomingUpdatedAtMs: 1000,
      currentUpdatedAtMs: null,
      graceWindowExpired: true,
    }),
    true
  );

  // Rejects cached emission once authoritative server data has synced
  assert.equal(
    shouldAcceptSiteConfigSnapshot({
      fromCache: true,
      hasServerSync: true,
      incomingUpdatedAtMs: 2000,
      currentUpdatedAtMs: 1500,
      graceWindowExpired: true,
    }),
    false
  );

  // Rejects older server/listener snapshot
  assert.equal(
    shouldAcceptSiteConfigSnapshot({
      fromCache: false,
      hasServerSync: true,
      incomingUpdatedAtMs: 1400,
      currentUpdatedAtMs: 1500,
      graceWindowExpired: true,
    }),
    false
  );

  // Accepts newer authoritative server snapshot
  assert.equal(
    shouldAcceptSiteConfigSnapshot({
      fromCache: false,
      hasServerSync: true,
      incomingUpdatedAtMs: 1600,
      currentUpdatedAtMs: 1500,
      graceWindowExpired: true,
    }),
    true
  );

  assert.equal(extractFirestoreTimestampMs({ seconds: 1700, nanoseconds: 500_000_000 }), 1_700_500);
  assert.equal(extractFirestoreTimestampMs({ toMillis: () => 42000 }), 42000);
  assert.equal(extractFirestoreTimestampMs(null), null);
});

test('worker.ts serves must-revalidate for HTML routes, immutable for /assets/*, and no-store for /admin/*', async () => {
  const mockEnv: WorkerEnv = {
    ASSETS: {
      async fetch(input) {
        const reqUrl = typeof input === 'string' ? input : input.url;
        const { pathname } = new URL(reqUrl);
        if (pathname === '/assets/app-abc123.js') {
          return new Response('console.log("ok")', {
            status: 200,
            headers: { 'Content-Type': 'application/javascript' },
          });
        }
        if (pathname === '/' || pathname === '/index.html') {
          return new Response('<!doctype html><html></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        return new Response('Not found', { status: 404 });
      },
    },
  };

  const handler = createWorkerHandler();

  const homeRes = await handler.fetch(new Request('https://www.mehmoodfarooq.com/'), mockEnv);
  assert.equal(homeRes.status, 200);
  assert.equal(homeRes.headers.get('cache-control'), 'public, max-age=0, must-revalidate');

  const aboutRes = await handler.fetch(new Request('https://www.mehmoodfarooq.com/about'), mockEnv);
  assert.equal(aboutRes.status, 200);
  assert.equal(aboutRes.headers.get('cache-control'), 'public, max-age=0, must-revalidate');

  const assetRes = await handler.fetch(
    new Request('https://www.mehmoodfarooq.com/assets/app-abc123.js'),
    mockEnv
  );
  assert.equal(assetRes.status, 200);
  assert.equal(assetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');

  const adminRes = await handler.fetch(new Request('https://www.mehmoodfarooq.com/admin'), mockEnv);
  assert.equal(adminRes.status, 200);
  assert.equal(adminRes.headers.get('cache-control'), 'no-store');
  assert.equal(adminRes.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive');

  // Admin status API auth still strictly rejects missing tokens
  const apiRes = await handler.fetch(
    new Request('https://www.mehmoodfarooq.com/api/auth/admin-status'),
    mockEnv
  );
  assert.equal(apiRes.status, 401);
});

test('public/_headers configures must-revalidate for public pages while keeping /assets/* immutable', () => {
  const headersFile = readProjectFile('public/_headers');
  assert.match(headersFile, /^\/\n[\s\S]*Cache-Control: public, max-age=0, must-revalidate/m);
  assert.match(headersFile, /^\/assets\/\*\n[\s\S]*Cache-Control: public, max-age=31536000, immutable/m);
  assert.match(headersFile, /^\/admin\n[\s\S]*Cache-Control: no-store/m);
});

test('replacement WebP portrait assets exist with valid RIFF/WEBP headers and no active source references remain', () => {
  for (const relPath of [
    'src/assets/images/mehmood_farooq_portrait.webp',
    'public/mehmood-farooq-portrait.webp',
  ]) {
    const buf = fs.readFileSync(path.resolve(process.cwd(), relPath));
    assert.ok(buf.length > 5000, `${relPath} unexpectedly small (${buf.length} bytes)`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${relPath} missing RIFF header`);
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${relPath} missing WEBP signature`);
  }

  assert.equal(SITE_CONFIG.images.heroPortrait.src, '/src/assets/images/mehmood_farooq_portrait.webp');
  assert.equal(DEFAULT_LIVE_CONTENT.heroPortraitUrl, '/src/assets/images/mehmood_farooq_portrait.webp');
  assert.equal(DEFAULT_LIVE_CONTENT.seoOgImageUrl, '/mehmood-farooq-portrait.webp');

  const indexHtml = readProjectFile('index.html');
  assert.equal(indexHtml.includes(OBSOLETE_PORTRAIT_MARKER), false);
  assert.ok(indexHtml.includes('/mehmood-farooq-portrait.webp'));
});

test('portraitCache rejects obsolete/empty URLs and hydrates valid live portraits cleanly', () => {
  const store = new Map<string, string>();
  const mockStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };

  // Seed stale obsolete portrait entry
  store.set(
    PORTRAIT_CACHE_KEY,
    JSON.stringify({
      heroPortraitUrl: `/src/assets/images/${OBSOLETE_PORTRAIT_MARKER}.jpg`,
      heroPortraitAlt: 'Old alt',
    })
  );
  assert.deepEqual(readCachedPortraitPrefs(mockStorage), {});

  // Writing an obsolete portrait deletes the cache key
  writeCachedPortraitPrefs(
    {
      heroPortraitUrl: `/src/assets/images/${OBSOLETE_PORTRAIT_MARKER}.jpg`,
      heroPortraitAlt: 'Old alt',
    },
    mockStorage
  );
  assert.equal(store.has(PORTRAIT_CACHE_KEY), false);

  // Writing a valid new portrait persists and hydrates cleanly
  const validUrl = 'data:image/webp;base64,UklGRkY=';
  writeCachedPortraitPrefs(
    {
      heroPortraitUrl: validUrl,
      heroPortraitAlt: 'Updated Portrait',
    },
    mockStorage
  );
  assert.deepEqual(readCachedPortraitPrefs(mockStorage), {
    heroPortraitUrl: validUrl,
    heroPortraitAlt: 'Updated Portrait',
  });
});
