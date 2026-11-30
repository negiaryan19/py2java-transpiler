# Development State

## Current phase

P1 — conversion, compilation, execution, and evidence quality. P0 remains approval-gated for merge and production deployment.

## Verified work on `main`

- Server actions require server-side authorization; conversion caches are scoped by user or guest identity.
- Password reset, session, API-key, and webhook secrets fail closed when missing, weak, or example placeholders.
- Webhook delivery responses redact server-derived HMACs. The demo receiver validates timestamp-bound HMACs and atomically claims delivery IDs in Neon PostgreSQL across serverless instances.
- Outbound webhook delivery validates addresses, pins validated DNS records for the connection, disables redirects, and applies a six-second timeout.
- CI contains eight independent quality gates. The latest verified local suite result was 120 passing tests, with lint and webpack production build passing.

## P0 release blockers / limitations

- Untrusted Python/Java execution must remain limited to the current configured sandbox behavior. It must not be advertised as hardened multi-tenant isolation without separate worker infrastructure.
- The Vercel preview is protected by Vercel authentication. Authenticated CLI smoke tests passed, while direct public browser access correctly reached the Vercel login page.
- Google OAuth and password-reset email delivery are optional and currently unconfigured in the preview. Local account/session paths remain available; password-reset tokens fail closed without `AUTH_SECRET` and email delivery remains disabled without `RESEND_API_KEY`.
- Production merge and deployment require the owner's final approval.

## P0 acceptance matrix

| # | Requirement | Status | Verified evidence |
|---|---|---|---|
| 1 | Password-reset secret security | Complete | Missing, weak, and placeholder `AUTH_SECRET` values fail closed; regression tests cover placeholder rejection. |
| 2 | Server-action authentication and authorization | Complete | Protected actions derive identity from the signed session and reject unauthenticated access. |
| 3 | User-scoped conversion cache and data isolation | Complete | Database history operations bind `session.sub`; local drafts are namespaced by authenticated user or guest identity. |
| 4 | Webhook signing oracle protection | Complete | Delivery responses never expose a server-derived signature. |
| 5 | Webhook HMAC freshness and replay protection | Complete | Timestamp-bound HMAC verification and atomic PostgreSQL replay claims reject stale, malformed, duplicate, and concurrent duplicate deliveries. |
| 6 | Placeholder environment-secret rejection | Complete | Central secret validation rejects documented example and placeholder forms. |
| 7 | Minimum-strength validation for sensitive secrets | Complete | `AUTH_SECRET`, `APP_API_KEY`, and `WEBHOOK_SECRET` enforce minimum lengths. |
| 8 | Environment configuration and README consistency | Complete | Environment variable tables identify required, optional, and fail-closed behavior consistently. |
| 9 | Truthful webhook verification messages | Complete | UI and API messaging describes verification without exposing or claiming generated server signatures. |
| 10 | Accurate compilation, execution, AST verification and repair states | Complete | Landing and Studio states remain pending until execution; browser smoke testing observed real CPython and OpenJDK output before reporting success. |
| 11 | Placeholder-secret security regression tests | Complete | Security and password-reset suites cover placeholder values. |
| 12 | Malformed timestamp, replay and SSRF regression tests | Complete | Automated suites cover malformed/stale signatures, replay, redirects, private ranges, and unsafe URL forms. |
| 13 | DNS rebinding protection and documented SSRF limitations | Complete | Delivery connects to a prevalidated pinned address, preserves TLS hostname verification, rejects redirects, and documents the remaining external-service boundary. |
| 14 | Documentation, browser QA and production readiness | Complete pending owner approval | Documentation is current; local desktop/mobile browser QA and protected preview smoke checks passed. Merge and production deployment remain approval-gated. |

## Latest acceptance evidence

- Automated suite: 123 passed, 0 failed.
- ESLint: passed.
- Webpack production build: passed.
- Dependency audit: 0 high-or-higher vulnerabilities and 0 total reported vulnerabilities.
- Secret scan: no live credential or private-key material found; the only key-shaped match is the intentional synthetic Google-key fixture in `tests/security-gateway.test.mjs`.
- Git integrity: `git fsck --full` and `git diff --check` passed.
- Vercel preview: `https://py2java-transpiler-n8d89rdnh-error406.vercel.app` (`READY`, protected by Vercel authentication).
- Preview HTTP checks: `/` 200, `/api/v1/health` 200, `/api/auth/session` 200, unauthenticated `/api/v1/convert` 401, unsigned `/api/v1/webhook-demo` 401.
- Desktop browser: `print(1 + 1)` converted, CPython returned `2`, OpenJDK returned `2`, and verification reported a real output match.
- Mobile browser: 390 x 844 viewport rendered the landing page and Studio controls without browser console warnings or errors.
- GitHub PR: `https://github.com/negiaryan19/py2java-transpiler/pull/5`; mergeable with all 16 reported CI job runs successful at `f7a163e`.

## Current branch and next action

- Branch: `feat/p1-verification-engine`, stacked on `fix/p0-acceptance` while PR #5 awaits merge approval.
- Latest milestone: dead-code/dependency audit, source-language validation, structured compiler evidence, explanation formatting, and recursion-analysis correction.
- Current preview: `https://py2java-transpiler-na15o6vb6-error406.vercel.app` (`READY`, protected by Vercel authentication).
- Next release action: merge PR #5 with owner approval, retarget PR #6 to `main`, rerun CI, and approve production deployment.

## P1 engine audit

- Real OpenJDK 21 compilation and CPython 3 execution are provided by the remote Wandbox API; they are not a J-Forge-owned hardened worker boundary.
- Compiler failures now expose bounded structured diagnostics (file, line, column, severity, message, and source line) alongside the raw provider error for repair and Conversion Passport consumers.
- Conversion Passport JSON and Markdown preserve the observed compiler runtime, execution provider, raw compiler error, and structured diagnostics.
- Python-only conversion, analysis, verification, repair, intelligence, and execution entry points reject high-confidence Java/C++ input instead of producing misleading output.
- Explanation output renders common Markdown structure safely as React elements, and Code Analysis tabs expose explicit selected and empty/error states.
- Removed the unreachable legacy Monaco AST viewer and its supporting components; the active AST experience is `app/components/CodeComparisonView.jsx`.
- Removed two unreferenced server actions superseded by `/api/v1/explain`, `/api/v1/ast-diff`, and the active intelligence workflow.
- Corrected recursion analysis so a function declaration or a later top-level call is not misreported as self-recursion.
- Replaced the health endpoint's unconditional hardcoded-key claim with accurate secret-validation and release-scan metadata.
- API and health descriptions identify the remote provider accurately. A dedicated hardened execution-worker service remains a separate infrastructure milestone and must stay disabled until such infrastructure exists.
