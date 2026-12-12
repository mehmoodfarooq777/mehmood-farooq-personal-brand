# Security Summary

**Reviewed Files**: 9 (`src/worker.ts`, `src/lib/firebaseTokenVerifier.ts`, `src/lib/adminAuthApi.ts`, `src/components/AdminDashboard.tsx`, `server.ts`, `firebase-applet-config.json`, `firestore.rules`, `src/lib/siteConfigValidation.ts`, `firebase-blueprint.json`)
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Missing Backend ID Token Verifier | `src/worker.ts`, `src/lib/firebaseTokenVerifier.ts` | 1 | `src/worker.ts` and `/api/auth/admin-status` were absent from the codebase, leaving no server-side Web Crypto JWT verification endpoint for Firebase ID tokens. | High | Fixed | Implemented `src/worker.ts` and shared `verifyFirebaseAdminToken` verifying RS256 signatures against Google's official Secure Token JWKs before reading claims. |
| Missing Local API Route Parity | `server.ts` | 358 | Local Express server did not serve `/api/auth/admin-status`, causing `/api/*` requests during local dev/preview to fall through to SPA HTML. | Medium | Fixed | Mounted `/api/auth/admin-status` in `server.ts` using the shared `handleAdminStatusRequest` handler and returned JSON `404` for unknown `/api/*` paths. |
| Frontend Bearer Token Integration | `src/lib/adminAuthApi.ts`, `src/components/AdminDashboard.tsx` | 16 | Admin dashboard did not send the signed-in user's Firebase ID token to `/api/auth/admin-status` in the `Authorization: Bearer` header. | Medium | Fixed | Added `fetchAdminStatus` retrieving `user.getIdToken()` and sending `Authorization: Bearer <token>` on authenticated admin load/refresh. |
| Unbounded Nested `pageSeo` Maps | `firestore.rules` | 57 | `isValidPageSeoMap()` previously accepted arbitrary keys, missing fields, non-string types, or oversized payloads inside nested per-page SEO maps. | Medium | Fixed | Replaced with `isValidSeoEntry()` and `isValidPageSeoMap()` enforcing exact map sizes (`6` pages, `5` fields each), string types, and max field lengths (`title <= 160`, `description <= 320`, `keywords <= 400`, `canonicalUrl <= 300`, `ogImageUrl <= 700000`). |
| Index-0-Only Array Validation | `firestore.rules`, `src/lib/siteConfigValidation.ts`, `firebase-blueprint.json` | 101 | Array validators only checked element `[0]`, allowing malformed or unvalidated objects/strings in later elements (`[1..]`) of `aboutParagraphs`, `aboutExperience`, `businessServices`, and `customSocialLinks`. | Medium | Fixed | Updated `isValidParaList`, `isValidExpList`, `isValidSvcList`, and `isValidSocList` to validate every element up to aligned caps (`4`, `3`, `3`, `2`) within Firestore's 1,000-expression limit. |
| Incomplete `siteConfig` Field Validation | `firestore.rules` | 129 | Previously `isValidSiteConfig` expanded to `633` CEL operators / `987` AST nodes (`1,014+` including `return` statements), crossing Firestore's hard `1,000`-expression limit during `siteConfig/draft` & `siteConfig/public` writes and causing `permission-denied` on `Publish Changes`. | High | Fixed | Consolidated `isAdminToken(t)` and `isValidSiteConfigScalars(d)`, removed redundant type/size evaluations, and cached array `.size()` via `let n`, reducing worst-case `siteConfig` create/update budget to `574` operators / `927` AST nodes (`951` total incl. `return`s), safely below `1,000`. |
| Redacted `siteConfig` Rule Preflight Diagnostics | `src/lib/siteConfigValidation.ts`, `src/components/AdminDashboard.tsx` | 316 | Client preflight only reported the first violation without structured non-PII diagnostics when `Save Draft`, `Publish Changes`, or `Discard Draft` encountered schema or rules errors. | Low | Fixed | Added `collectAllSiteConfigRuleViolations` and `summarizeSiteConfigDiagnostics` logging key counts, missing/unexpected keys, boolean UID/timestamp presence flags, array sizes, and rule condition names without exposing emails, tokens, or draft text. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Cryptographic Signature Verification | `src/lib/firebaseTokenVerifier.ts` | Validates JWT header (`alg === "RS256"`, non-empty `kid`), fetches Google's official Secure Token JWK set, and verifies the RSASSA-PKCS1-v1_5 SHA-256 signature with Web Crypto before parsing or inspecting payload claims. |
| Claims & Authorization Enforcement | `src/lib/firebaseTokenVerifier.ts` | Enforces exact `aud` (`poetic-cargo-cdrm3`), exact `iss` (`https://securetoken.google.com/poetic-cargo-cdrm3`), non-empty `sub`, unexpired `exp`, bounded `iat`/`auth_time` (60s clock-skew tolerance), `email_verified === true`, and `email === "info@trdispatch.us"`. |
| Key Caching & Response Hygiene | `src/lib/firebaseTokenVerifier.ts`, `src/worker.ts` | Respects Google's `Cache-Control` and `Age` headers for JWK caching, never enables wildcard CORS on `/api/auth/admin-status`, and applies `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow, noarchive`. |
| Strict Admin Rules & Draft Privacy | `firestore.rules` | Keeps `siteConfig/public` publicly get-only (`allow list: if false`) and `siteConfig/draft` completely inaccessible to visitors and non-admin users; requires `email_verified == true`, lowercase email `mehmoodfarooq789@gmail.com`, `updatedByUid == request.auth.uid`, and `updatedAt == request.time`. |
| Visitor Inquiry & Collection Isolation | `firestore.rules` | Visitors may only create `inquiries` documents when `status == 'new'`, `adminNotes == ''`, and `createdAt == request.time`, and cannot `get`, `list`, `update`, or `delete` any inquiries; `mediaItems` and `siteVersions` remain strictly admin-only. |
| Expression Limit Safety | `firestore.rules` | Verified via `@firebase/eslint-plugin-security-rules/parser` AST expansion across every collection and permission rule (`siteConfig` worst-case `574` operators / `927` AST nodes / `951` total incl. `return`s, well below Firestore's `1,000` limit). |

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
| 1 | Request hits `handleAdminStatusRequest` in `src/worker.ts:56` with `Authorization: Bearer <jwt>` | Extracts raw token and checks HTTP method (`GET`) |
| 2 | `verifyFirebaseAdminToken` (`src/lib/firebaseTokenVerifier.ts:346`) parses header, enforces `alg === "RS256"` and non-empty `kid`, fetches Google JWK, and executes `crypto.subtle.verify` | Any non-RS256, unknown `kid`, tampered payload, or invalid signature is immediately rejected with HTTP `401` JSON before claims are read |
| 3 | Payload claims are decoded and verified (`aud`, `iss`, `sub`, `exp`, `iat`, `auth_time`, `email_verified === true`, `email === "info@trdispatch.us"`) | Unverified, expired, wrong-project, wrong-email, or future-dated tokens return HTTP `401` JSON; valid tokens return HTTP `200` JSON |

#### Conclusion
**Fix Verified** - Only cryptographically verified RS256 Firebase ID tokens issued for project `poetic-cargo-cdrm3` with `email_verified === true` and `email === "info@trdispatch.us"` are accepted by `/api/auth/admin-status`, and all invalid inputs return JSON `401` responses.

---

### Firestore Rules Schema, Array-Item & Expression-Budget Hardening (`firestore.rules`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Partial Nested Map Validation & Index-0-Only Array Checks |
| Impact | Medium |
| Affected File | `firestore.rules:57-202` |
| Test Scenario | Nested `pageSeo` extra/oversized fields, invalid `[1]` items in `aboutExperience` / `businessServices` / `customSocialLinks` / `aboutParagraphs`, shadow keys on `siteConfig`, and worst-case Firestore rule expression-budget checks across all collections |

#### How It Was Fixed
Hardened `isValidSeoEntry()` and `isValidPageSeoMap()` across all 6 route keys, updated array validators to inspect every element within aligned item limits (`4`, `3`, `3`, `2`), validated all 57 scalar/complex `siteConfig` fields alongside `data.size() == 57`, and compacted helper/AST expression evaluation (`isAdminToken(t)`, single `isValidSiteConfigScalars(d)`, `let n = a.size()`, direct `request.resource.data`) so full-document `setDoc` writes to `siteConfig/draft` and `siteConfig/public` remain strictly under Firestore's `1,000`-expression ceiling (`574` CEL operators / `951` total AST+return nodes). Added non-PII `summarizeSiteConfigDiagnostics` logging in `AdminDashboard.tsx` for `saveDraft`, `publishChanges`, and `discardDraftLoadLive`.

#### Verification Scope & Environment Notes
- Verified with `npx eslint firestore.rules` (0 errors) and `npx tsx --test tests/*.test.ts` (22/22 passing unit & AST tests covering all 57 keys, per-item array/map rejection, worker auth/caching, redacted diagnostics, draft/publish full-document `setDoc` alignment, and `< 1,000` expression caps).
- Note: Local Firebase Emulator Suite requires a Java runtime which is not installed in this environment; live rule enforcement was checked via deployment (`DeployRules` to `poetic-cargo-cdrm3/ai-studio-mehmoodfarooqbui-7315a6bc-2b53-493c-8d0d-62c199f7cb33`) and unauthenticated Firestore REST endpoint probes (`siteConfig/public` readable, `siteConfig/draft`, `inquiries`, `mediaItems`, and `siteVersions` denied).
