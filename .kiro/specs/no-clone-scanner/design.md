# Design — 3-Tier No-Clone Analysis Funnel

## Architecture Pipeline
1. **Tier 1: Skeleton Probe (~0.5s)**
   - `GET /repos/{owner}/{repo}` -> resolves `default_branch` and repo description.
   - `GET /repos/{owner}/{repo}/git/trees/{default_branch}?recursive=1` -> fetches full file paths and byte sizes in a single HTTP request.
2. **Tier 2: Heuristic Debt Detector (~1.2s)**
   - Computes approximate LOC (`Math.round(size / 36)`).
   - Flags `monolith` candidates (`LOC >= 500`) and `untested` candidates (no matching `.test.` / `.spec.` path in tree).
   - Concurrently fetches `README.md`, manifest (`package.json` / `pyproject.toml` / `pom.xml`), and the first 80 lines of the top 6 largest source files to extract `import` edges.
3. **Tier 3: Semantic Castle Synthesis (~2.5s)**
   - Passes compact tree summary + objective debt metrics to the LLM constrained by `CastleBlueprintSchema` (Zod) and `/.kiro/steering/` rules to produce 2–4 Business Wings, 4–8 Module Rooms, Ghost Roasts, and EARS Kiro Specs.
