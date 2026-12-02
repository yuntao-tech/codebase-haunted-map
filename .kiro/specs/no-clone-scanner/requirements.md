# Requirements — No-Clone GitHub Repository Scanner

## Overview
As a developer evaluating or inheriting an unfamiliar public GitHub repository, I want to generate an architectural blueprint in under 5 seconds without cloning the repo locally, so that I can immediately understand business domains and spot high-risk technical debt.

## Acceptance Criteria (EARS)
1. **WHEN** a user submits a valid public `https://github.com/{owner}/{repo}` URL, **THE SYSTEM SHALL** fetch the recursive Git tree via GitHub REST API and return a validated `CastleBlueprint` JSON within 5 seconds.
2. **WHEN** analyzing repository tree entries, **THE SYSTEM SHALL** exclude lockfiles, build artifacts (`node_modules`, `dist`, `.next`), and binary assets before calculating approximate lines of code (`LOC`) and missing unit test pairs.
3. **WHEN** core source files contain mutual relative imports (`A -> B` and `B -> A`), **THE SYSTEM SHALL** mark the connecting `CastleCorridor` with `bidirectionalCircular: true`.
4. **IF** the target repository is private, non-existent, or rate-limited by GitHub API, **THEN THE SYSTEM SHALL** return a humorous ghost-themed message with a single-click fallback button to load a built-in preset blueprint.
5. **WHERE** server-side API credentials (`GITHUB_TOKEN`, `OPENAI_API_KEY`) are configured, **THE SYSTEM SHALL** access them strictly inside server route handlers and never serialize tokens to client responses.
