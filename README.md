# 🏰 Codebase Haunted Map

> **Turn any public GitHub repository into a dual-layer Gothic castle blueprint in 5 seconds — spot architectural ghosts with a witty guide, and exorcise tech debt into executable `.kiro/specs` in one click.**

[![Built with Kiro](https://img.shields.io/badge/Built%20With-Kiro%20IDE-7c3aed?style=for-the-badge)](https://kiro.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-amber?style=for-the-badge)](./LICENSE)
[![Next.js 16 + React Flow + ELK](https://img.shields.io/badge/Stack-Next.js%2016%20%7C%20React%20Flow%20%7C%20ELK-0f172a?style=for-the-badge)](https://nextjs.org)
[![Zero-Auth · No-Clone](https://img.shields.io/badge/Experience-Zero--Auth%20%C2%B7%20No--Clone-10b981?style=for-the-badge)](#-quick-start-macos-zsh--linux)

- **Live Demo:** https://codebase-haunted-map-280172256229.us-central1.run.app (Google Cloud Run · `us-central1`)
- **2-Min Demo Video:** `[YouTube Public URL — update after upload]`
- **Kiro Workflow Artifacts:** [`/.kiro/steering`](./.kiro/steering) · [`/.kiro/specs`](./.kiro/specs) · [`/.kiro/hooks`](./.kiro/hooks)

---

## ⚡ The 15-Second Pitch

- **What it does:** Paste any public GitHub URL (no `git clone`, no sign-up). Codebase Haunted Map clusters source code into **Castle Wings** (business domains) and **Rooms** (functional modules), roasts technical debt (500+ LOC monoliths, zero-test modules, bidirectional circular imports) with a mischievous ghost under 25 words, and exports EARS-compliant **`.kiro/specs/`** bundles (`requirements.md`, `design.md`, `tasks.md`) to purify the castle room by room.
- **Who it is for:** Developers inheriting legacy codebases, open-source maintainers triaging incoming PRs, and learners navigating unfamiliar architectures.
- **Why it matters:** Raw dependency graphs look like unreadable spaghetti. Haunted Map bridges instant business-level comprehension straight into **Kiro's spec-driven execution workflow**.

---

## 🗺️ Architecture Overview

```mermaid
flowchart LR
  URL["Public GitHub URL"] --> ScanAPI["POST /api/scan (No-Clone Funnel)"]
  ScanAPI --> Trees["GitHub REST Trees + Header Import Probe"]
  Trees --> LLM["Structured LLM / Heuristic Fallback"]
  LLM --> Zod["Zod CastleBlueprintSchema"]

  Presets["public/presets/*.json (<300ms Zero-Key)"] --> Zod
  DiffAPI["POST /api/diff (PR Ghost Guard)"] --> Zod

  Zod --> ELK["elkjs INCLUDE_CHILDREN Orthogonal Layout"]
  ELK --> Canvas["React Flow v12 Dual-Layer Castle HUD"]
  Canvas --> Drawer["Exorcism Drawer (EARS Spec Tabs)"]
  Drawer --> Zip["jszip (.kiro/specs/{slug}.zip)"]
  Zip --> Kiro["Kiro IDE Spec Execution"]
```

---

## ✨ Key Features

1. **Dual-Layer Gothic Blueprint (Not Spaghetti Graphs)**
   - **Castle Wings** group modules by business domain (e.g., *Auth Gatehouse*, *Billing & Order Vault*) with plain-English purpose subtitles.
   - **Castle Rooms** render functional modules inside orthogonal corridors routed by pure-JS `elkjs` (`INCLUDE_CHILDREN`).
2. **5-Second No-Clone Funnel (`POST /api/scan`)**
   - Uses GitHub REST Trees API + selective entry/header import cycle sampling + structured synthesis constrained by `CastleBlueprintSchema` — zero local `git clone` required.
3. **"Scare Me, Then Make It Easy" Ghost Guide**
   - Haunted rooms surface a first-person roast under 25 English words tied to real metrics (*LOC*, *unit test count*, *circular imports*) and **one primary CTA**: **`Exorcise with Kiro Spec →`**.
4. **One-Click `.kiro/specs` Exorcism & PR Ghost Guard**
   - Previews and downloads `.kiro/specs/{slug}/{requirements.md,design.md,tasks.md}` via `jszip`, immediately lighting the room amber and healing resolved crimson deadlock corridors.
   - Switch between `main` and an active PR branch (`POST /api/diff`) to spotlight **`NEW GHOST`** regressions before merge.
5. **100% Castle Illumination Celebration**
   - Purifying every haunted room triggers the golden stardust victory modal with a one-click full-repository `.kiro/specs/` roadmap archive download.

---

## ⚡ 3 Instant Zero-Key Presets (<300ms Load)

Works out of the box with **zero API keys** and zero sign-up:

| Preset ID | Simulated Repo | Structure & Highlights |
| :--- | :--- | :--- |
| `legacy-shop-api` | `acme-corp/legacy-shop-api` | 3 wings, 6 rooms, circular deadlock (`Payment Vault` ↔ `Order State Machine`) + PR #42 `feat/quick-pay` new ghost |
| `clean-saas-kit` | `indie-dev/clean-saas-kit` | 2 wings, 4 rooms, **1 haunted room left** (`Seed Script Crypt`) for instant 100% Illumination demo |
| `agent-workflow-hub` | `orbit-labs/agent-workflow-hub` | 3 wings, 6 rooms, AI multi-agent circular deadlock + PR `feat/recursive-tools` new ghost |

---

## 🤖 Built With Kiro (Steering + Specs + Hooks)

This repository keeps its full [`/.kiro`](./.kiro) engineering workflow tracked at the root:

| Category | File | Role & Trigger |
| :--- | :--- | :--- |
| **Steering** | [`.kiro/steering/product-ux-ghost.md`](./.kiro/steering/product-ux-ghost.md) | Enforces the *"Scare Me, Then Make It Easy"* ghost persona (<25w roasts, single CTA) and 2–4 wing clarity. |
| **Steering** | [`.kiro/steering/ears-spec-standard.md`](./.kiro/steering/ears-spec-standard.md) | Enforces strict `WHEN ... THE SYSTEM SHALL ...` EARS syntax, TS boundary contracts, and test-first tasks. |
| **Steering** | [`.kiro/steering/architecture-and-security.md`](./.kiro/steering/architecture-and-security.md) | Enforces server-only `process.env` secret isolation and pure-JS Apple Silicon / Linux compatibility. |
| **Spec** | [`.kiro/specs/no-clone-scanner/`](./.kiro/specs/no-clone-scanner/requirements.md) | EARS requirements, 3-tier funnel design, and completed tasks for the GitHub scanner & LLM synthesizer. |
| **Spec** | [`.kiro/specs/castle-elk-canvas/`](./.kiro/specs/castle-elk-canvas/requirements.md) | EARS requirements, React Flow + ELK HUD design, and completed tasks for the interactive blueprint. |
| **Hook** | [`.kiro/hooks/api-key-exorcist.json`](./.kiro/hooks/api-key-exorcist.json) | `onFileSave` (`src/**/*.{ts,tsx,js,json}`, `public/**/*.json`, `.env.example`) — blocks accidental hardcoded keys or `NEXT_PUBLIC_` secret leaks. |
| **Hook** | [`.kiro/hooks/preset-schema-guard.json`](./.kiro/hooks/preset-schema-guard.json) | `onFileSave` (`src/lib/schema.ts`, `public/presets/*.json`) — keeps all preset fixtures synced with `CastleBlueprintSchema`. |

---

## 🚀 Quick Start (macOS `zsh` & Linux)

### 1. Preview the Standalone Interactive Prototype
```zsh
open prototype/codebase_haunted_map.html
```

### 2. Run the Full Next.js Application Locally
```zsh
# Install dependencies (pure-JS ARM64 & Linux compatible stack)
pnpm install

# Copy environment template for optional live GitHub + LLM scanning
cp .env.example .env.local

# Launch development server at http://localhost:3000
pnpm dev
```

### 3. Verify Presets, Tests, Production Build & Compliance Audit
```zsh
pnpm validate:presets
pnpm test:sprint3
pnpm exec tsc --noEmit
pnpm lint
pnpm build
zsh scripts/bootstrap-macos.zsh audit
```

---

## ☁️ Deploy to Vercel & Environment Variables

[`vercel.json`](./vercel.json) configures `maxDuration: 60` for `src/app/api/scan/route.ts` and `maxDuration: 30` for `src/app/api/diff/route.ts` so reasoning models (such as DeepSeek) complete without hitting serverless default timeouts.

All 3 built-in presets run with **zero environment variables**. To enable live scanning of arbitrary public GitHub repositories in production, configure these **server-side** environment variables in Vercel:

| Variable | Required | Default / Example | Purpose |
| :--- | :--- | :--- | :--- |
| `GITHUB_TOKEN` | Optional (Recommended) | — | Raises GitHub REST API rate limit from 60 to 5,000 req/hr for `api.github.com` |
| `OPENAI_API_KEY` | Required for live scan (unless heuristic/DeepSeek) | — | Synthesizes semantic business wings & EARS Kiro Specs via OpenAI-compatible API |
| `LLM_BASE_URL` | Optional | `https://api.openai.com/v1` | Custom OpenAI-compatible endpoint (e.g. `https://api.deepseek.com/v1`) |
| `LLM_MODEL` | Optional | `gpt-4o-mini` | Chat completions model ID |
| `DEEPSEEK_API_KEY` | Optional | — | Dedicated key used automatically when `LLM_BASE_URL` targets `deepseek.com` |
| `ENABLE_HEURISTIC_FALLBACK` | Optional | `false` | Set to `"true"` to synthesize deterministic blueprints if no LLM key is present or provider fails |

---

## 🔒 Security & Pure-JS Architecture Guarantees

- **Zero Client Secret Exposure:** Credentials are read exclusively via `process.env` inside Next.js Server Route Handlers (`src/app/api/scan/route.ts`, `src/app/api/diff/route.ts`). Zero `NEXT_PUBLIC_*` secrets exist anywhere in `src/`.
- **SSRF Allowlist Guard:** Live repository probes strictly allow `github.com` / `api.github.com` targets.
- **Pure-JS Cross-Platform Stack:** `@xyflow/react`, `elkjs`, `jszip`, `framer-motion`, `lucide-react`, and `zod` compile identically on macOS Apple Silicon (`arm64`) and Vercel Linux with zero native C++ / `node-gyp` bindings.
- **Tracked `/.kiro` Directory:** `.gitignore` explicitly preserves `!.kiro/` and `!.kiro/**` while ignoring `.env` and `.env.*` (except `.env.example`).

---

## 🛠️ Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4
- **Blueprint Canvas:** `@xyflow/react`, `elkjs` (`INCLUDE_CHILDREN` + `ORTHOGONAL` routing)
- **Motion, Packaging & Validation:** `framer-motion`, `lucide-react`, `jszip`, `zod`
- **AI Engineering Workflow:** **Kiro IDE** (Steering, EARS Specs, Agent Hooks)
