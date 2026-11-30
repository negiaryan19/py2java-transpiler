# Five-Minute Faculty Demonstration

## 0:00–0:35 — Problem

“J-Forge helps migrate supported Python programs to readable Java while keeping generation, static checks, compilation, execution, and output comparison visibly separate.”

Open the landing page and point to the six-stage pipeline.

## 0:35–1:30 — Conversion

Launch Studio. Enter:

```python
def square(x: int) -> int:
    return x * x

print(square(9))
```

Choose **Convert Only** first. Show generated Java and explain that this proves generation plus static checks only.

## 1:30–2:20 — Compilation and execution

Select **Convert & Verify**. Show the OpenJDK compiler/provider evidence, Python and Java stdout, and behavioral match. Explain that Wandbox is external and results are tied to this test input.

## 2:20–3:00 — AST and diagnostics

Open AST Explorer/Code Comparison. Point out the heuristic disclaimer. Introduce a Java edit that causes a compiler error, run Java, and show bounded line/column diagnostics. Do not claim static mapping as compilation.

## 3:00–3:35 — Gemini architecture

Explain: authorized Gemini synthesis is optional; deterministic conversion remains available; generated code always passes the same static/evidence pipeline. Do not expose the key.

## 3:35–4:10 — Authentication and isolation

Show login and History. Explain signed 12-hour sessions, PBKDF2 password hashes, user-scoped Neon queries, namespaced drafts, cache ownership, logout/account-switch clearing, and optional OAuth/email configuration.

## 4:10–4:40 — REST API and webhooks

Open API Gateway. Run the valid scenario with a configured API key, then show a 401 scenario without it. Explain 32-character secret minimums, HMAC freshness, atomic Neon replay claims, SSRF validation, pinned DNS, and redacted server signatures.

## 4:40–5:00 — Results and limits

State the release evidence: 132 Node tests, desktop/mobile browser smoke, lint/build/audit, 15-category corpus, and 11 real OpenJDK runs. Close with limits: supported Python subset, external Wandbox rate limits, manual unsupported-library migration, and production awaiting approval.

## Backup if an external service is unavailable

Use **Convert Only**, show stored compiler evidence screenshots/report, run the local test summary, and state clearly that live execution is temporarily unavailable. Never substitute static success for runtime success.
