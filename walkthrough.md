# Security Summary

**Reviewed Files**: 6 (`src/worker.ts`, `src/lib/firebaseTokenVerifier.ts`, `src/lib/adminAuthApi.ts`, `src/components/AdminDashboard.tsx`, `server.ts`, `firebase-applet-config.json`)
**Issues Resolved**: 3

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Missing Backend ID Token Verifier | `src/worker.ts`, `src/lib/firebaseTokenVerifier.ts` | 1 | `src/worker.ts` and `/api/auth/admin-status` were absent from the codebase, leaving no server-side Web Crypto JWT verification endpoint for Firebase ID tokens. | High | Fixed | Implemented `src/worker.ts` and shared `verifyFirebaseAdminToken` verifying RS256 signatures against Google's official Secure Token JWKs before reading claims. |
| Missing Local API Route Parity | `server.ts` | 358 | Local Express server did not serve `/api/auth/admin-status`, causing `/api/*` requests during local dev/preview to fall through to SPA HTML. | Medium | Fixed | Mounted `/api/auth/admin-status` in `server.ts` using the shared `handleAdminStatusRequest` handler and returned JSON `404` for unknown `/api/*` paths. |
| Frontend Bearer Token Integration | `src/lib/adminAuthApi.ts`, `src/components/AdminDashboard.tsx` | 16 | Admin dashboard did not send the signed-in user's Firebase ID token to `/api/auth/admin-status` in the `Authorization: Bearer` header. | Medium | Fixed | Added `fetchAdminStatus` retrieving `user.getIdToken()` and sending `Authorization: Bearer <token>` on authenticated admin load/refresh. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Cryptographic Signature Verification | `src/lib/firebaseTokenVerifier.ts` | Validates JWT header (`alg === "RS256"`, non-empty `kid`), fetches Google's official Secure Token JWK set, and verifies the RSASSA-PKCS1-v1_5 SHA-256 signature with Web Crypto before parsing or inspecting payload claims. |
| Claims & Authorization Enforcement | `src/lib/firebaseTokenVerifier.ts` | Enforces exact `aud` (`poetic-cargo-cdrm3`), exact `iss` (`https://securetoken.google.com/poetic-cargo-cdrm3`), non-empty `sub`, unexpired `exp`, bounded `iat`/`auth_time` (60s clock-skew tolerance), `email_verified === true`, and `email === "info@trdispatch.us"`. |
| Key Caching & Response Hygiene | `src/lib/firebaseTokenVerifier.ts`, `src/worker.ts` | Respects Google's `Cache-Control` and `Age` headers for JWK caching, never enables wildcard CORS on `/api/auth/admin-status`, and applies `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow, noarchive`. |
| Firestore Rules & Secrets | `firestore.rules`, `firebase-applet-config.json` | Existing Firestore security rules and Firebase configuration remain intact with no private secrets exposed in client bundles. |

## PoC Verification

### Missing Server-Side Firebase ID-Token Verification on `/api/auth/admin-status`

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing / Unverified Admin Token Endpoint |
| Impact | High |
| Affected File | `src/worker.ts:1` & `src/lib/firebaseTokenVerifier.ts:320` |
| Test Scenario | `GET /api/auth/admin-status` with missing token, `alg: "none"`, invalid RS256 signature with spoofed `email: "info@trdispatch.us"`, wrong `aud`, wrong `iss`, expired `exp`, future `iat`/`auth_time`, unverified email, and wrong email |

#### How It Was Fixed
Added `verifyFirebaseAdminToken` in `src/lib/firebaseTokenVerifier.ts` and exposed it via `/api/auth/admin-status` in `src/worker.ts` (and `server.ts`). The handler extracts the Bearer token, enforces `alg === "RS256"`, verifies the RSA signature using Google's `kid`-matched public JWK via `crypto.subtle.verify` prior to reading payload claims, and validates `aud`, `iss`, `sub`, `exp`, `iat`, `auth_time`, `email_verified === true`, and `email === "info@trdispatch.us"`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request hits `handleAdminStatusRequest` in `src/worker.ts:53` with `Authorization: Bearer <jwt>` | Extracts raw token and checks HTTP method (`GET`) |
| 2 | `verifyFirebaseAdminToken` (`src/lib/firebaseTokenVerifier.ts:346`) parses header, enforces `alg === "RS256"` and non-empty `kid`, fetches Google JWK, and executes `crypto.subtle.verify` | Any non-RS256, unknown `kid`, tampered payload, or invalid signature is immediately rejected with HTTP `401` JSON before claims are read |
| 3 | Payload claims are decoded and verified (`aud`, `iss`, `sub`, `exp`, `iat`, `auth_time`, `email_verified === true`, `email === "info@trdispatch.us"`) | Unverified, expired, wrong-project, wrong-email, or future-dated tokens return HTTP `401` JSON; valid tokens return HTTP `200` JSON |

#### Conclusion
**Fix Verified** - Only cryptographically verified RS256 Firebase ID tokens issued for project `poetic-cargo-cdrm3` with `email_verified === true` and `email === "info@trdispatch.us"` are accepted by `/api/auth/admin-status`, and all invalid inputs return JSON `401` responses.
