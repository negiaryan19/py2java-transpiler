# Development State

## Current phase

P0 — security, stability, and production-readiness acceptance.

## Verified work on `main`

- Server actions require server-side authorization; conversion caches are scoped by user or guest identity.
- Password reset, session, API-key, and webhook secrets fail closed when missing, weak, or example placeholders.
- Webhook delivery responses redact server-derived HMACs. The demo receiver validates timestamp-bound HMACs and rejects duplicate delivery IDs within its process.
- Outbound webhook delivery validates addresses, pins validated DNS records for the connection, disables redirects, and applies a six-second timeout.
- CI contains eight independent quality gates. The latest verified local suite result was 120 passing tests, with lint and webpack production build passing.

## P0 release blockers / limitations

- Replay detection is process-local. It is not durable or atomic across multiple serverless instances; use shared durable storage before claiming distributed replay protection.
- Untrusted Python/Java execution must remain limited to the current configured sandbox behavior. It must not be advertised as hardened multi-tenant isolation without separate worker infrastructure.
- Browser and Vercel preview acceptance evidence is still required for a P0 release sign-off.

## Current branch and next action

- Branch: `fix/p0-acceptance`, created from verified remote `main` commit `5637d14`.
- Next: update P0 acceptance documentation, run preview/browser QA, and record only observed results.
