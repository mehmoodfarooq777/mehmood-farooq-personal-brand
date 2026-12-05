import {
  AUTHORIZED_WORKER_ADMIN_EMAIL,
  FIREBASE_PROJECT_ID,
  verifyFirebaseAdminRequest,
  type TokenVerifierOptions,
} from './lib/firebaseTokenVerifier';

export interface WorkerAssetsBinding {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv {
  FIREBASE_PROJECT_ID?: string;
  ASSETS?: WorkerAssetsBinding;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const ADMIN_PATH_REGEX = /^\/admin(?:\/|$)/;

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      ...extraHeaders,
    },
  });
}

function isSameOriginCorsAllowed(request: Request): string | null {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  try {
    const requestOrigin = new URL(request.url).origin;
    if (origin === requestOrigin) {
      return origin;
    }
  } catch {
    return null;
  }
  return null;
}

export async function handleAdminStatusRequest(
  request: Request,
  options: TokenVerifierOptions = {}
): Promise<Response> {
  const allowedOrigin = isSameOriginCorsAllowed(request);
  const corsHeaders: Record<string, string> = allowedOrigin
    ? {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        Vary: 'Origin',
      }
    : { Vary: 'Origin' };

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Cache-Control': 'no-store',
        ...corsHeaders,
      },
    });
  }

  if (request.method !== 'GET') {
    return jsonResponse(
      {
        authorized: false,
        error: 'Method not allowed.',
      },
      405,
      {
        Allow: 'GET, OPTIONS',
        ...corsHeaders,
      }
    );
  }

  const result = await verifyFirebaseAdminRequest(request, {
    projectId: options.projectId || FIREBASE_PROJECT_ID,
    authorizedEmail: options.authorizedEmail || AUTHORIZED_WORKER_ADMIN_EMAIL,
    clockSkewSeconds: options.clockSkewSeconds,
    nowMs: options.nowMs,
    fetchImpl: options.fetchImpl,
    jwkCache: options.jwkCache,
  });

  if (result.valid === false) {
    return jsonResponse(
      {
        authorized: false,
        code: result.code,
        error: result.message,
      },
      401,
      corsHeaders
    );
  }

  return jsonResponse(
    {
      authorized: true,
      uid: result.claims.uid,
      email: result.claims.email,
      emailVerified: result.claims.emailVerified,
      projectId: result.claims.projectId,
    },
    200,
    corsHeaders
  );
}

function withResponseCachingHeaders(
  pathname: string,
  response: Response,
  isHtmlFallback = false
): Response {
  const headers = new Headers(response.headers);

  if (ADMIN_PATH_REGEX.test(pathname)) {
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('Cache-Control', 'no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  if (pathname.startsWith('/assets/')) {
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  const contentType = (headers.get('content-type') || '').toLowerCase();
  if (
    isHtmlFallback ||
    pathname === '/' ||
    pathname === '/index.html' ||
    contentType.includes('text/html')
  ) {
    headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  return response;
}

export function createWorkerHandler(
  defaultOptions: TokenVerifierOptions = {}
): {
  fetch(
    request: Request,
    env?: WorkerEnv,
    ctx?: WorkerExecutionContext
  ): Promise<Response>;
} {
  return {
    async fetch(
      request: Request,
      env: WorkerEnv = {},
      _ctx?: WorkerExecutionContext
    ): Promise<Response> {
      const url = new URL(request.url);

      if (url.pathname === '/api/auth/admin-status') {
        const projectId =
          env.FIREBASE_PROJECT_ID?.trim() ||
          defaultOptions.projectId ||
          FIREBASE_PROJECT_ID;
        return handleAdminStatusRequest(request, {
          ...defaultOptions,
          projectId,
        });
      }

      if (url.pathname.startsWith('/api/')) {
        return jsonResponse({ error: 'Not found.' }, 404);
      }

      if (env.ASSETS) {
        const assetResponse = await env.ASSETS.fetch(request);
        if (assetResponse.status !== 404) {
          return withResponseCachingHeaders(url.pathname, assetResponse);
        }

        // SPA fallback for client routes without file extensions
        const isNavigation =
          (request.method === 'GET' || request.method === 'HEAD') &&
          !url.pathname.split('/').pop()?.includes('.');

        if (isNavigation) {
          const fallbackUrl = new URL('/index.html', url.origin);
          const fallbackResponse = await env.ASSETS.fetch(
            new Request(fallbackUrl.toString(), {
              method: request.method,
              headers: request.headers,
            })
          );
          return withResponseCachingHeaders(url.pathname, fallbackResponse, true);
        }

        return withResponseCachingHeaders(url.pathname, assetResponse);
      }

      return jsonResponse({ error: 'Not found.' }, 404);
    },
  };
}

const worker = createWorkerHandler();
export default worker;
