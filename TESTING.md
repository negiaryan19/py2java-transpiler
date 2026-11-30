# J-Forge V2 Testing

## Final acceptance commands

```bash
npm ci
npm test
npm run lint
npm run build
npm run test:e2e
npm audit --audit-level=high --omit=optional --no-fund
git diff --check
git fsck --full
```

## Evidence recorded on 2026-11-30

- Node suite: 132 passed, 0 failed after the final conversion and syntax regressions were added.
- Browser suite: 5 passed across desktop/mobile Chromium, 1 desktop-only intentional skip, 0 failed.
- ESLint: passed with no reported errors.
- Next.js 16.4.6 default Turbopack production build: passed, 31 routes generated.
- npm audit: 0 vulnerabilities.
- Git diff/integrity checks: passed; unreachable dangling Git trees are harmless and do not indicate corruption.

## What each test class proves

- Unit/regression tests validate deterministic transforms, AST alignment, compatibility reporting, repair, caching, auth, data scoping, webhooks, SSRF, and route contracts.
- The 100-case and 30-case benchmarks check static Java structure. They do not claim javac or runtime parity.
- `final-conversion-acceptance.test.mjs` covers the required 15 categories: 11 supported conversion shapes, malformed syntax, unsupported library reporting, Java/C++ rejection, and empty input.
- Mocked Wandbox tests validate response classification and failure handling deterministically.
- Live acceptance calls verified real OpenJDK compilation/execution for 11 representative supported cases. Five cases also completed live CPython/OpenJDK output parity before provider burst limiting; the remaining generated Java outputs matched their explicit expected outputs.
- Playwright runs a production server and checks landing, theme, navigation, login, comparison labeling, conversion-only flow, console errors, and mobile overflow.

## CI

GitHub Actions contains nine jobs: lint, core conversion, API contracts, security/auth, execution/repair, migration, observability, production build, and Chromium browser smoke. Remote results are reported in the pull request after push.
