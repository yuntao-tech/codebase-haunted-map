# Architecture, Platform & Zero-Secret Steering

## 1. Native Apple Silicon (ARM64) & Next.js Stack
- Use `@xyflow/react` (v12+) paired with `elkjs` (`hierarchyHandling: 'INCLUDE_CHILDREN'`, `edgeRouting: 'ORTHOGONAL'`) for pure-JavaScript layout calculation with zero native C++ compilation dependencies.
- Use `jszip` in client components to package `.kiro/specs/{slug}/` downloads without server disk writes.

## 2. Strict Secret Isolation
- NEVER place `GITHUB_TOKEN`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY` in client-side code, `NEXT_PUBLIC_*` variables, or preset JSON files.
- Read credentials exclusively via `process.env` inside Next.js Server Route Handlers (`src/app/api/**/route.ts`).
- Ensure `/.kiro` remains tracked at the root of the public Git repository (`!.kiro/**` in `.gitignore`).
