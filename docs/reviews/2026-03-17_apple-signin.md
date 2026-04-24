# Code Review: Apple Sign-In Implementation (Task 46-3)

**Date:** 2026-03-17
**Reviewer:** Self-review (codex-delegate unavailable - OpenAI usage limit)

## Critical Issues (must fix before merge)

None found.

## Warnings (should fix) — Fixed

- **[social-common.ts:21-24] SameSite=Lax blocks Apple form_post cookies in dev**
  Apple's form_post callback is a cross-site POST from `appleid.apple.com`.
  `SameSite=Lax` only allows cookies on top-level GET navigations, not cross-site POSTs.
  → **Fixed**: Changed to always use `SameSite=None` + `Secure=true` for Apple provider.
  Chrome treats localhost as secure context, so `Secure=true` works in development.

## Suggestions (nice to have)

- **[apple.ts:171] Nonce in error message**: The error message includes the raw nonce value.
  In production, this is logged to server console only (not exposed to client), so acceptable.

- **[callback/route.ts:85-90] Email fallback logic**: The email determination has a second
  branch that checks `userInfo?.email` with `isEmailVerified(claims.email_verified)`.
  This handles the edge case where id_token has `email_verified=true` but no email field,
  and the user parameter provides the email (first auth only). Defensive but correct.

## Missing Tests

- Rate limit (429) test for Apple callback POST — covered by existing `rate-limit.test.ts` unit tests.
- `.env.example` update blocked by hook — needs manual edit to add Apple env vars.

## Overall Assessment

Clean implementation following the established Google OAuth pattern. All Apple-specific concerns
(ES256 client secret, form_post, SHA-256 nonce hashing, string email_verified, user param parsing)
are correctly handled. 29 new tests (20 unit + 9 integration) all pass.
