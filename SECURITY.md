# Security Policy & Architecture

## Client-Side Isolation & Zero-Secret Design
- **No Hardcoded Secrets or API Keys**: All forecasting, FEFO expiry analysis, Monte Carlo risk simulation, and redistribution optimization run deterministically in-memory without external API keys or credentials.
- **No Unsafe DOM Sinks**: Zero usage of `dangerouslySetInnerHTML`, `eval`, `Function()`, or unescaped HTML injection.
- **Input Validation & Sanitization**:
  - User-supplied text queries (AI Copilot) are length-bounded and stripped of control/HTML characters before processing.
  - Batch additions validate facility/medicine IDs, clamp quantities to safe finite bounds (`1..100000`), and validate ISO date strings (`YYYY-MM-DD`).
- **HTTP Security Headers**: Configured in both `vercel.json` and `nginx.conf`:
  - `Content-Security-Policy` (restricts scripts/connect/frames to `'self'`)
  - `Strict-Transport-Security` (HSTS)
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy`
