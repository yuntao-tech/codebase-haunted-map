# Tasks — No-Clone GitHub Repository Scanner

- [x] 1. Create `src/lib/schema.ts` defining `CastleBlueprintSchema` and TypeScript types with Zod.
- [x] 2. Implement URL validator and SSRF allowlist guard (`api.github.com` only) in `src/lib/github-scanner.ts`.
- [x] 3. Implement recursive tree filtering, byte-to-LOC estimator, test-file matcher, and top-6 header import cycle detector.
- [x] 4. Implement `src/lib/llm-architect.ts` with structured JSON output conforming to `CastleBlueprintSchema` and steering constraints.
- [x] 5. Expose `POST /api/scan` in `src/app/api/scan/route.ts` with timeout handling and ghost-themed fallback responses.
