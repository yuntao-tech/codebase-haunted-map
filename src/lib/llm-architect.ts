import path from "node:path";
import { z } from "zod";
import {
  ScannerError,
  type AnalyzedFileDebt,
  type DirectoryClusterSummary,
  type RepoScanSummary,
} from "./github-scanner";
import {
  CastleBlueprintBaseSchema,
  CastleBlueprintSchema,
  MAX_GHOST_ROAST_EN_WORDS,
  MAX_GHOST_ROAST_ZH_CHARS,
  countChineseLength,
  countEnglishWords,
  type CastleBlueprint,
  type CastleCorridor,
  type CastleRoom,
  type CastleWing,
  type GhostType,
  type KiroSpecBundle,
  type LocalizedText,
} from "./schema";

const DEFAULT_LLM_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_LLM_MODEL = "gpt-4o-mini";

const STRICT_FORBIDDEN_KEYWORDS = new Set([
  "$schema",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "minLength",
  "maxLength",
  "pattern",
  "default",
]);

function sanitizeJsonSchemaForStrictOpenAi(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => sanitizeJsonSchemaForStrictOpenAi(item));
  }
  if (!node || typeof node !== "object") {
    return node;
  }

  const record = node as Record<string, unknown>;
  const next: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(record)) {
    if (STRICT_FORBIDDEN_KEYWORDS.has(key)) continue;
    next[key] = sanitizeJsonSchemaForStrictOpenAi(value);
  }

  if (next.type === "object" && next.properties && typeof next.properties === "object") {
    const props = next.properties as Record<string, unknown>;
    next.additionalProperties = false;
    next.required = Object.keys(props);
  }

  return next;
}

/**
 * Derives an OpenAI Structured Outputs (`strict: true`) JSON Schema from `CastleBlueprintBaseSchema`.
 */
export function buildStrictOpenAiBlueprintSchema(): Record<string, unknown> {
  const rawJsonSchema = z.toJSONSchema(CastleBlueprintBaseSchema) as Record<
    string,
    unknown
  >;
  const sanitized = sanitizeJsonSchemaForStrictOpenAi(rawJsonSchema) as Record<
    string,
    unknown
  >;

  const properties = (sanitized.properties ?? {}) as Record<string, unknown>;
  properties.prBranchName = {
    anyOf: [{ type: "string" }, { type: "null" }],
    description: "Active PR branch name or null if none.",
  };
  sanitized.properties = properties;
  sanitized.required = Object.keys(properties);
  sanitized.additionalProperties = false;

  return sanitized;
}

const SYSTEM_PROMPT = `You are the Codebase Haunted Map Architect.
Transform a static repository skeleton + objective debt metrics into a bilingual (English + Chinese) Dual-Layer Gothic Castle Blueprint JSON.

Follow these strict rules from /.kiro/steering/:
1. Dual-Layer Castle Clarity (30-Second Test):
   - Output 2 to 4 Business Wings (domain areas, NOT raw directory dumps) with plain-language one-sentence purpose in both "en" and "zh".
   - Output 4 to 8 Module Rooms mapped to those wingIds, using real file paths from the scan (at most 4 files per room) and accurate objective metrics (loc, testCount, circularDeps).
   - Output a concise one-sentence "summary" ("en" + "zh") explaining what the repo does in plain language.
2. "Scare Me, Then Make It Easy" Ghost Persona:
   - Any room with high LOC (>= 500), 0 tests on core logic, or circular imports MUST have status "haunted" and a non-null ghostType ("monolith" | "untested" | "deadlock" | "legacy_crypt").
   - ghostRoast MUST be playful, mischievous, first-person ("I ..."), tied directly to concrete numbers/files from the scan, and STRICTLY <= 25 English words (en) and <= 45 Chinese characters (zh).
   - Healthy rooms should have status "healthy", ghostType: null, ghostRoast: null, kiroSpec: null.
3. EARS Specification Standard (for every haunted room — keep each file concise so responses stay fast):
   - slug: lowercase kebab-case identifier (e.g., "payment-vault-split").
   - requirementsMd: 6-8 lines max. MUST include 1 User Story ("As a maintainer, I want ..., so that ...") + 2 concise EARS criteria ("WHEN ..., THE SYSTEM SHALL ..." and "IF ..., THEN THE SYSTEM SHALL ...").
   - designMd: 6-8 lines max. State the bottleneck in 1 sentence and 1 compact TypeScript interface contract.
   - tasksMd: 3 short "- [ ] N. ..." checkboxes where Task 1 adds characterization/unit tests before refactoring.
4. Corridors:
   - Connect rooms logically; set bidirectionalCircular: true ONLY when circular import pairs connect files across those two rooms. Never emit self-loops (source === target).
   - Return ONLY valid JSON matching the exact top-level shape:
     {
       "repoFullName": "owner/repo",
       "defaultBranch": "main",
       "prBranchName": null,
       "summary": { "en": "...", "zh": "..." },
       "wings": [{ "id": "...", "title": { "en": "...", "zh": "..." }, "purpose": { "en": "...", "zh": "..." } }],
       "rooms": [{ "id": "...", "wingId": "...", "name": { "en": "...", "zh": "..." }, "status": "healthy|haunted|exorcised", "isNewGhostInPr": false, "metrics": { "loc": 0, "testCount": 0, "circularDeps": 0, "files": ["..."] }, "ghostType": "monolith|untested|deadlock|legacy_crypt|null", "ghostRoast": { "en": "...", "zh": "..." } | null, "kiroSpec": { "slug": "...", "requirementsMd": "...", "designMd": "...", "tasksMd": "..." } | null }],
       "corridors": [{ "id": "...", "source": "...", "target": "...", "bidirectionalCircular": false }]
     }`;

function buildUserPrompt(scan: RepoScanSummary): string {
  const payload = {
    repoFullName: scan.repoFullName,
    defaultBranch: scan.defaultBranch,
    prBranchName: scan.activePrDiff?.headRef ?? null,
    description: scan.description,
    language: scan.language,
    stats: {
      sourceFileCount: scan.sourceFileCount,
      testFileCount: scan.testFileCount,
      totalEstimatedLoc: scan.totalEstimatedLoc,
    },
    clusters: scan.clusters,
    topSourceFiles: scan.topSourceFiles,
    circularPairs: scan.circularPairs,
    compactTreePaths: scan.compactTreePaths.slice(0, 40),
    readmeExcerpt: scan.readmeExcerpt?.slice(0, 1200) ?? null,
    manifestExcerpt: scan.manifestExcerpt?.slice(0, 1200) ?? null,
  };

  return `Analyze this repository skeleton and synthesize the CastleBlueprint JSON:\n${JSON.stringify(payload, null, 2)}`;
}

function stripMarkdownFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function toKebabCase(input: string, fallback: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}

function humanizeIdentifier(raw: string): string {
  const clean = raw
    .replace(/^(src|app|lib|packages)\//i, "")
    .replace(/[-_/]+/g, " ")
    .trim();
  if (!clean) return "Core Module";
  return clean.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function clampEnglishWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return text.trim();
  return `${words.slice(0, maxWords - 1).join(" ")}!`;
}

function clampChineseChars(text: string, maxChars: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars - 1)}！`;
}

function buildDefaultRoast(
  roomName: LocalizedText,
  metrics: { loc: number; testCount: number; circularDeps: number; files: string[] },
  ghostType: GhostType,
): LocalizedText {
  const mainFile = metrics.files[0]
    ? path.posix.basename(metrics.files[0])
    : roomName.en;

  let en: string;
  let zh: string;

  if (ghostType === "deadlock" || metrics.circularDeps > 0) {
    en = `I'm locked in ${metrics.circularDeps || 1} circular import cycle around ${mainFile}—change one line and watch everything spin!`;
    zh = `我和 ${mainFile} 陷在 ${metrics.circularDeps || 1} 处双向循环依赖里互相拉扯，动一行就一起炸！`;
  } else if (ghostType === "monolith" || metrics.loc >= 500) {
    en = `I crammed ${metrics.loc} lines into ${mainFile} with ${metrics.testCount} tests—poke me if you dare!`;
    zh = `我把 ${metrics.loc} 行代码全塞进 ${mainFile}，配了 ${metrics.testCount} 个单测，敢改吗？`;
  } else {
    en = `I run ${metrics.loc} lines in ${mainFile} with zero unit tests—one typo and nobody notices until prod!`;
    zh = `我顶着 ${metrics.loc} 行 ${mainFile} 逻辑裸奔零单测，上线才知哪里漏风！`;
  }

  return {
    en: clampEnglishWords(en, MAX_GHOST_ROAST_EN_WORDS),
    zh: clampChineseChars(zh, MAX_GHOST_ROAST_ZH_CHARS),
  };
}

function buildDefaultKiroSpec(
  roomId: string,
  roomName: string,
  files: readonly string[],
  ghostType: GhostType,
  loc: number,
  circularDeps: number,
): KiroSpecBundle {
  const primaryFile = files[0] ?? `src/${roomId}.ts`;
  const slug = toKebabCase(`${roomId}-refactor`, "module-exorcism");
  const bottleneck =
    ghostType === "deadlock" || circularDeps > 0
      ? `\`${primaryFile}\` participates in ${circularDeps || 1} circular import cycle(s), coupling sibling modules tightly.`
      : `\`${primaryFile}\` concentrates ~${loc} lines of logic without isolated unit-testable boundaries.`;

  return {
    slug,
    requirementsMd: `# Requirements: ${roomName} Decoupling

## User Story
As a maintainer, I want \`${primaryFile}\` split into focused, unit-tested domain units, so that future changes remain safe and predictable.

## Acceptance Criteria (EARS)
- **WHEN** \`${roomName}\` executes its core workflow, **THE SYSTEM SHALL** delegate pure business rules to stateless helper functions with explicit unit test coverage.
- **IF** invalid input or downstream dependency failure occurs, **THEN THE SYSTEM SHALL** return a typed error result without corrupting shared state.`,
    designMd: `# Design: ${roomName} Modular Architecture

## Current Bottleneck
${bottleneck}

## Target Module Boundaries
Extract pure domain logic and typed contracts from \`${primaryFile}\` while keeping public callers backward-compatible.

\`\`\`ts
export interface ${roomName.replace(/[^A-Za-z0-9]/g, "") || "Module"}Port {
  execute(input: unknown): Promise<unknown>;
}
\`\`\``,
    tasksMd: `# Tasks

- [ ] 1. Add characterization unit tests covering current public behavior of \`${primaryFile}\`.
- [ ] 2. Extract pure domain helpers and break circular/monolithic dependencies out of \`${primaryFile}\`.
- [ ] 3. Rewire callers to the extracted boundary and verify full test suite and type-check pass.`,
  };
}

function ensureValidKiroSpec(
  rawSpec: unknown,
  roomId: string,
  roomName: string,
  files: readonly string[],
  ghostType: GhostType,
  loc: number,
  circularDeps: number,
): KiroSpecBundle {
  const fallback = buildDefaultKiroSpec(
    roomId,
    roomName,
    files,
    ghostType,
    loc,
    circularDeps,
  );

  if (!rawSpec || typeof rawSpec !== "object") {
    return fallback;
  }

  const candidate = rawSpec as Record<string, unknown>;
  const slug =
    typeof candidate.slug === "string"
      ? toKebabCase(candidate.slug, fallback.slug)
      : fallback.slug;

  let requirementsMd =
    typeof candidate.requirementsMd === "string" &&
    candidate.requirementsMd.trim().length > 0
      ? candidate.requirementsMd.trim()
      : fallback.requirementsMd;

  const hasUserStory = /as an?\s+.+?,\s*i want\s+.+?(?:,\s*)?so that\s+/i.test(
    requirementsMd,
  );
  const hasEars =
    /\b(WHEN|IF)\b/.test(requirementsMd) &&
    /\bTHE SYSTEM SHALL\b/.test(requirementsMd);

  if (!hasUserStory || !hasEars) {
    requirementsMd = `${requirementsMd}\n\n## User Story\nAs a maintainer, I want ${roomName} modularized with clear boundaries, so that regressions are caught early.\n\n## Acceptance Criteria (EARS)\n- **WHEN** ${roomName} runs core logic, **THE SYSTEM SHALL** enforce typed module boundaries with unit tests.\n- **IF** an unexpected state occurs, **THEN THE SYSTEM SHALL** fail safely without side effects.`;
  }

  const designMd =
    typeof candidate.designMd === "string" &&
    candidate.designMd.trim().length > 0
      ? candidate.designMd.trim()
      : fallback.designMd;

  let tasksMd =
    typeof candidate.tasksMd === "string" && candidate.tasksMd.trim().length > 0
      ? candidate.tasksMd.trim()
      : fallback.tasksMd;

  if (!/^\s*-\s+\[\s\]\s+\S+/m.test(tasksMd)) {
    tasksMd = `${tasksMd}\n\n- [ ] 1. Add characterization unit tests for \`${files[0] ?? roomId}\`.\n- [ ] 2. Extract decoupled sub-modules and verify type safety.`;
  }

  return {
    slug,
    requirementsMd,
    designMd,
    tasksMd,
  };
}

function normalizeLocalized(
  raw: unknown,
  fallbackEn: string,
  fallbackZh: string,
): LocalizedText {
  if (!raw || typeof raw !== "object") {
    return { en: fallbackEn, zh: fallbackZh };
  }
  const obj = raw as Record<string, unknown>;
  const en =
    typeof obj.en === "string" && obj.en.trim().length > 0
      ? obj.en.trim()
      : fallbackEn;
  const zh =
    typeof obj.zh === "string" && obj.zh.trim().length > 0
      ? obj.zh.trim()
      : fallbackZh;
  return { en, zh };
}

function injectCircularCorridors(
  rooms: readonly CastleRoom[],
  corridors: CastleCorridor[],
  scan: RepoScanSummary,
): CastleCorridor[] {
  const existingKeys = new Set(
    corridors.map((c) => `${c.source}->${c.target}`),
  );
  const next = [...corridors];

  const findRoomByFile = (filePath: string): CastleRoom | undefined =>
    rooms.find((r) => r.metrics.files.includes(filePath)) ??
    rooms.find((r) =>
      r.metrics.files.some(
        (f) => path.posix.dirname(f) === path.posix.dirname(filePath),
      ),
    );

  for (const pair of scan.circularPairs) {
    const srcRoom = findRoomByFile(pair.from);
    const tgtRoom = findRoomByFile(pair.to);
    if (!srcRoom || !tgtRoom || srcRoom.id === tgtRoom.id) continue;

    const existing = next.find(
      (c) =>
        (c.source === srcRoom.id && c.target === tgtRoom.id) ||
        (c.source === tgtRoom.id && c.target === srcRoom.id),
    );
    if (existing) {
      existing.bidirectionalCircular = true;
      continue;
    }

    const key = `${srcRoom.id}->${tgtRoom.id}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);

    next.push({
      id: `corridor-circ-${next.length + 1}`,
      source: srcRoom.id,
      target: tgtRoom.id,
      bidirectionalCircular: true,
    });
  }

  // Ensure at least a light connected floorplan if LLM returned zero corridors
  if (next.length === 0 && rooms.length >= 2) {
    for (let i = 0; i < Math.min(rooms.length - 1, 4); i += 1) {
      next.push({
        id: `corridor-${i + 1}`,
        source: rooms[i].id,
        target: rooms[i + 1].id,
        bidirectionalCircular: false,
      });
    }
  }

  return next;
}

/**
 * Deterministically repairs an LLM draft (clamping word limits, validating IDs,
 * EARS syntax, and corridor integrity) before final `CastleBlueprintSchema.parse()`.
 */
export function repairBlueprintDraft(
  raw: unknown,
  scan: RepoScanSummary,
): CastleBlueprint {
  const heuristic = synthesizeHeuristicBlueprint(scan);
  if (!raw || typeof raw !== "object") {
    return heuristic;
  }

  const draft = raw as Record<string, unknown>;

  const rawWings = Array.isArray(draft.wings) ? draft.wings : [];
  const seenWingIds = new Set<string>();
  const wings: CastleWing[] = [];

  for (let i = 0; i < rawWings.length && wings.length < 4; i += 1) {
    const w = rawWings[i];
    if (!w || typeof w !== "object") continue;
    const rec = w as Record<string, unknown>;
    const rawId =
      typeof rec.id === "string" && rec.id.trim()
        ? toKebabCase(rec.id, `wing-${i + 1}`)
        : `wing-${i + 1}`;
    const id = seenWingIds.has(rawId) ? `${rawId}-${i + 1}` : rawId;
    seenWingIds.add(id);

    wings.push({
      id,
      title: normalizeLocalized(
        rec.title,
        `Wing ${wings.length + 1} · Domain`,
        `侧翼 ${wings.length + 1} · 业务域`,
      ),
      purpose: normalizeLocalized(
        rec.purpose,
        "Core domain responsibilities.",
        "负责该业务域的核心逻辑处理。",
      ),
    });
  }

  while (wings.length < 2) {
    const fallbackWing = heuristic.wings[wings.length] ?? {
      id: `wing-extra-${wings.length + 1}`,
      title: {
        en: `Wing ${wings.length + 1} · Support`,
        zh: `侧翼 ${wings.length + 1} · 支撑域`,
      },
      purpose: {
        en: "Supporting helpers and runtime utilities.",
        zh: "提供基础工具与运行时支撑能力。",
      },
    };
    const id = seenWingIds.has(fallbackWing.id)
      ? `${fallbackWing.id}-${wings.length + 1}`
      : fallbackWing.id;
    seenWingIds.add(id);
    wings.push({ ...fallbackWing, id });
  }

  const rawRooms = Array.isArray(draft.rooms) ? draft.rooms : [];
  const seenRoomIds = new Set<string>();
  const rooms: CastleRoom[] = [];
  const validFilesSet = new Set(scan.compactTreePaths);

  for (let i = 0; i < rawRooms.length && rooms.length < 8; i += 1) {
    const r = rawRooms[i];
    if (!r || typeof r !== "object") continue;
    const rec = r as Record<string, unknown>;

    const rawId =
      typeof rec.id === "string" && rec.id.trim()
        ? toKebabCase(rec.id, `room-${i + 1}`)
        : `room-${i + 1}`;
    const id = seenRoomIds.has(rawId) ? `${rawId}-${i + 1}` : rawId;
    seenRoomIds.add(id);

    const candidateWingId =
      typeof rec.wingId === "string" ? toKebabCase(rec.wingId, "") : "";
    const wingId = seenWingIds.has(candidateWingId)
      ? candidateWingId
      : wings[rooms.length % wings.length].id;

    const name = normalizeLocalized(
      rec.name,
      humanizeIdentifier(id),
      `${humanizeIdentifier(id)} 模块`,
    );

    const rawMetrics =
      rec.metrics && typeof rec.metrics === "object"
        ? (rec.metrics as Record<string, unknown>)
        : {};
    const rawFiles = Array.isArray(rawMetrics.files)
      ? rawMetrics.files.filter(
          (f): f is string => typeof f === "string" && f.trim().length > 0,
        )
      : [];
    const checkedFiles = rawFiles.filter((f) => validFilesSet.has(f));
    const files = (
      checkedFiles.length > 0
        ? checkedFiles
        : rawFiles.length > 0
          ? rawFiles
          : [scan.topSourceFiles[rooms.length]?.path ?? `src/${id}.ts`]
    ).slice(0, 4);

    const loc = Math.max(
      0,
      Math.round(Number(rawMetrics.loc) || scan.topSourceFiles[rooms.length]?.loc || 120),
    );
    const testCount = Math.max(
      0,
      Math.round(Number(rawMetrics.testCount) || 0),
    );
    const circularDeps = Math.max(
      0,
      Math.round(Number(rawMetrics.circularDeps) || 0),
    );

    const status =
      rec.status === "healthy" ||
      rec.status === "haunted" ||
      rec.status === "exorcised"
        ? rec.status
        : loc >= 500 || testCount === 0 || circularDeps > 0
          ? "haunted"
          : "healthy";

    const isNewGhostInPr = Boolean(rec.isNewGhostInPr);
    const needsGhost = status === "haunted" || isNewGhostInPr;

    const ghostType: GhostType | null = needsGhost
      ? rec.ghostType === "monolith" ||
        rec.ghostType === "untested" ||
        rec.ghostType === "deadlock" ||
        rec.ghostType === "legacy_crypt"
        ? rec.ghostType
        : circularDeps > 0
          ? "deadlock"
          : loc >= 500
            ? "monolith"
            : "untested"
      : null;

    let ghostRoast: LocalizedText | null = null;
    if (needsGhost && ghostType) {
      const defaultRoast = buildDefaultRoast(
        name,
        { loc, testCount, circularDeps, files },
        ghostType,
      );
      const normalized = normalizeLocalized(
        rec.ghostRoast,
        defaultRoast.en,
        defaultRoast.zh,
      );
      ghostRoast = {
        en:
          countEnglishWords(normalized.en) <= MAX_GHOST_ROAST_EN_WORDS
            ? normalized.en
            : clampEnglishWords(normalized.en, MAX_GHOST_ROAST_EN_WORDS),
        zh:
          countChineseLength(normalized.zh) <= MAX_GHOST_ROAST_ZH_CHARS
            ? normalized.zh
            : clampChineseChars(normalized.zh, MAX_GHOST_ROAST_ZH_CHARS),
      };
    }

    const kiroSpec =
      needsGhost && ghostType
        ? ensureValidKiroSpec(
            rec.kiroSpec,
            id,
            name.en,
            files,
            ghostType,
            loc,
            circularDeps,
          )
        : null;

    rooms.push({
      id,
      wingId,
      name,
      status,
      isNewGhostInPr,
      metrics: { loc, testCount, circularDeps, files },
      ghostType,
      ghostRoast,
      kiroSpec,
    });
  }

  let extraIdx = 0;
  while (rooms.length < 4) {
    const fallbackRoom = heuristic.rooms[extraIdx];
    extraIdx += 1;
    if (!fallbackRoom) break;
    const id = seenRoomIds.has(fallbackRoom.id)
      ? `${fallbackRoom.id}-${rooms.length + 1}`
      : fallbackRoom.id;
    seenRoomIds.add(id);
    const wingId = seenWingIds.has(fallbackRoom.wingId)
      ? fallbackRoom.wingId
      : wings[rooms.length % wings.length].id;
    rooms.push({ ...fallbackRoom, id, wingId });
  }

  const rawCorridors = Array.isArray(draft.corridors) ? draft.corridors : [];
  const seenCorridorIds = new Set<string>();
  const corridors: CastleCorridor[] = [];

  for (let i = 0; i < rawCorridors.length; i += 1) {
    const c = rawCorridors[i];
    if (!c || typeof c !== "object") continue;
    const rec = c as Record<string, unknown>;
    const source = typeof rec.source === "string" ? toKebabCase(rec.source, "") : "";
    const target = typeof rec.target === "string" ? toKebabCase(rec.target, "") : "";
    if (!seenRoomIds.has(source) || !seenRoomIds.has(target) || source === target) {
      continue;
    }
    const rawId =
      typeof rec.id === "string" && rec.id.trim()
        ? toKebabCase(rec.id, `corridor-${i + 1}`)
        : `corridor-${i + 1}`;
    const id = seenCorridorIds.has(rawId) ? `${rawId}-${i + 1}` : rawId;
    seenCorridorIds.add(id);
    corridors.push({
      id,
      source,
      target,
      bidirectionalCircular: Boolean(rec.bidirectionalCircular),
    });
  }

  const finalCorridors = injectCircularCorridors(rooms, corridors, scan);

  const prBranchName =
    typeof draft.prBranchName === "string" && draft.prBranchName.trim().length > 0
      ? draft.prBranchName.trim()
      : scan.activePrDiff?.headRef;

  return CastleBlueprintSchema.parse({
    repoFullName: scan.repoFullName,
    defaultBranch: scan.defaultBranch,
    ...(prBranchName ? { prBranchName } : {}),
    summary: normalizeLocalized(
      draft.summary,
      heuristic.summary.en,
      heuristic.summary.zh,
    ),
    wings,
    rooms,
    corridors: finalCorridors,
  });
}

function deriveRoomTitleFromFile(file: AnalyzedFileDebt, index: number): LocalizedText {
  const base = path.posix
    .basename(file.path, path.posix.extname(file.path))
    .replace(/[-_.]+/g, " ")
    .trim();
  const label =
    base && base.toLowerCase() !== "index"
      ? humanizeIdentifier(base)
      : humanizeIdentifier(path.posix.dirname(file.path)) || `Module ${index + 1}`;

  return {
    en: label,
    zh: `${label} 室`,
  };
}

function buildWingBuckets(
  clusters: readonly DirectoryClusterSummary[],
): Array<{ wing: CastleWing; directoryKeys: string[] }> {
  const selected = clusters.slice(0, 3);
  if (selected.length === 0) {
    return [
      {
        wing: {
          id: "wing-core",
          title: { en: "Wing I · Core Domain", zh: "侧翼 I · 核心业务域" },
          purpose: {
            en: "Handles primary application workflows and business rules.",
            zh: "承载仓库核心业务流程与领域逻辑。",
          },
        },
        directoryKeys: ["root"],
      },
      {
        wing: {
          id: "wing-infra",
          title: { en: "Wing II · Runtime & Utils", zh: "侧翼 II · 支撑与工具域" },
          purpose: {
            en: "Provides shared helpers, adapters, and configuration.",
            zh: "提供公共工具、外部适配与配置支撑。",
          },
        },
        directoryKeys: ["infra"],
      },
    ];
  }

  if (selected.length === 1) {
    const label = humanizeIdentifier(selected[0].directory);
    return [
      {
        wing: {
          id: "wing-core",
          title: { en: `Wing I · ${label}`, zh: `侧翼 I · ${label}域` },
          purpose: {
            en: `Primary modules inside ${selected[0].directory} (${selected[0].fileCount} files).`,
            zh: `集中承载 ${selected[0].directory} 下的核心业务模块。`,
          },
        },
        directoryKeys: [selected[0].directory],
      },
      {
        wing: {
          id: "wing-support",
          title: { en: "Wing II · Support Vault", zh: "侧翼 II · 支撑金库" },
          purpose: {
            en: "Shared utilities, configuration, and auxiliary handlers.",
            zh: "负责公共工具函数、配置与辅助逻辑。",
          },
        },
        directoryKeys: [],
      },
    ];
  }

  const roman = ["I", "II", "III", "IV"];
  return selected.map((cluster, idx) => {
    const label = humanizeIdentifier(cluster.directory);
    return {
      wing: {
        id: `wing-${toKebabCase(cluster.clusterId, `domain-${idx + 1}`)}`,
        title: {
          en: `Wing ${roman[idx]} · ${label}`,
          zh: `侧翼 ${roman[idx]} · ${label}域`,
        },
        purpose: {
          en: `Houses ${cluster.fileCount} source modules (~${cluster.totalLoc} LOC) under ${cluster.directory}.`,
          zh: `承载 ${cluster.directory} 下 ${cluster.fileCount} 个源码模块（约 ${cluster.totalLoc} 行）。`,
        },
      },
      directoryKeys: [cluster.directory],
    };
  });
}

/**
 * Deterministic zero-dependency CastleBlueprint synthesizer used when LLM fallback
 * is enabled or as a structural anchor for draft repair.
 */
export function synthesizeHeuristicBlueprint(
  scan: RepoScanSummary,
): CastleBlueprint {
  const wingBuckets = buildWingBuckets(scan.clusters);
  const wings = wingBuckets.map((b) => b.wing);

  const circularFiles = new Set<string>();
  for (const pair of scan.circularPairs) {
    circularFiles.add(pair.from);
    circularFiles.add(pair.to);
  }

  const candidateFiles = scan.topSourceFiles.slice(0, 6);
  const rooms: CastleRoom[] = [];
  const usedRoomIds = new Set<string>();

  for (let i = 0; i < Math.max(4, candidateFiles.length); i += 1) {
    const file = candidateFiles[i];
    if (!file) {
      const wing = wings[i % wings.length];
      const fallbackId = `room-support-${i + 1}`;
      usedRoomIds.add(fallbackId);
      rooms.push({
        id: fallbackId,
        wingId: wing.id,
        name: {
          en: `Support Chamber ${i + 1}`,
          zh: `支撑密室 ${i + 1}`,
        },
        status: "healthy",
        isNewGhostInPr: false,
        metrics: {
          loc: 45,
          testCount: 1,
          circularDeps: 0,
          files: [`src/support-${i + 1}.ts`],
        },
        ghostType: null,
        ghostRoast: null,
        kiroSpec: null,
      });
      continue;
    }

    const matchingBucket =
      wingBuckets.find((b) =>
        b.directoryKeys.some((dir) =>
          dir === "root"
            ? !file.path.includes("/")
            : file.path.startsWith(`${dir}/`) || file.path === dir,
        ),
      ) ?? wingBuckets[i % wingBuckets.length];

    const rawRoomId = toKebabCase(
      `room-${path.posix.basename(file.path, path.posix.extname(file.path))}`,
      `room-${i + 1}`,
    );
    const roomId = usedRoomIds.has(rawRoomId)
      ? `${rawRoomId}-${i + 1}`
      : rawRoomId;
    usedRoomIds.add(roomId);

    const circularDeps = circularFiles.has(file.path) ? 1 : 0;
    const isHaunted = file.isMonolith || file.isUntested || circularDeps > 0;
    const ghostType: GhostType | null = !isHaunted
      ? null
      : circularDeps > 0
        ? "deadlock"
        : file.isMonolith
          ? "monolith"
          : "untested";

    const name = deriveRoomTitleFromFile(file, i);
    const metrics = {
      loc: file.loc,
      testCount: file.testCount,
      circularDeps,
      files: [file.path],
    };

    rooms.push({
      id: roomId,
      wingId: matchingBucket.wing.id,
      name,
      status: isHaunted ? "haunted" : "healthy",
      isNewGhostInPr: false,
      metrics,
      ghostType,
      ghostRoast:
        isHaunted && ghostType
          ? buildDefaultRoast(name, metrics, ghostType)
          : null,
      kiroSpec:
        isHaunted && ghostType
          ? buildDefaultKiroSpec(
              roomId,
              name.en,
              metrics.files,
              ghostType,
              metrics.loc,
              metrics.circularDeps,
            )
          : null,
    });
  }

  // Ensure at least 1 haunted room if all top files are small so the user can demo Exorcise flow
  if (rooms.every((r) => r.status === "healthy") && rooms[0]) {
    const first = rooms[0];
    const ghostType: GhostType = "legacy_crypt";
    rooms[0] = {
      ...first,
      status: "haunted",
      ghostType,
      ghostRoast: buildDefaultRoast(first.name, first.metrics, ghostType),
      kiroSpec: buildDefaultKiroSpec(
        first.id,
        first.name.en,
        first.metrics.files,
        ghostType,
        first.metrics.loc,
        first.metrics.circularDeps,
      ),
    };
  }

  const corridors = injectCircularCorridors(rooms, [], scan);

  const summaryEn =
    scan.description?.trim() ||
    `${scan.repoFullName} (${scan.language ?? "Code"}): ${scan.sourceFileCount} source files (~${scan.totalEstimatedLoc.toLocaleString()} LOC) organized across ${wings.length} functional wings.`;
  const summaryZh = scan.description?.trim()
    ? `${scan.repoFullName}：${scan.description.trim()}（约 ${scan.sourceFileCount} 个源码文件，${scan.totalEstimatedLoc} 行）。`
    : `${scan.repoFullName}（${scan.language ?? "源码"}）：包含 ${scan.sourceFileCount} 个源码文件（约 ${scan.totalEstimatedLoc} 行），已聚合为 ${wings.length} 个古堡业务侧翼。`;

  return CastleBlueprintSchema.parse({
    repoFullName: scan.repoFullName,
    defaultBranch: scan.defaultBranch,
    ...(scan.activePrDiff?.headRef
      ? { prBranchName: scan.activePrDiff.headRef }
      : {}),
    summary: {
      en: summaryEn,
      zh: summaryZh,
    },
    wings,
    rooms,
    corridors,
  });
}

interface OpenAiChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
    code?: string;
  };
}

/**
 * Calls an OpenAI-compatible Chat Completions endpoint using Structured Outputs
 * (`z.toJSONSchema(CastleBlueprintBaseSchema)`) and validates via `CastleBlueprintSchema.parse()`.
 */
export async function synthesizeBlueprintWithLlm(
  scan: RepoScanSummary,
  options: {
    apiKey: string;
    baseUrl?: string;
    model?: string;
    signal?: AbortSignal;
  },
): Promise<CastleBlueprint> {
  const baseUrl = (options.baseUrl || DEFAULT_LLM_BASE_URL).replace(/\/+$/, "");
  const model = options.model || DEFAULT_LLM_MODEL;
  const endpoint = `${baseUrl}/chat/completions`;
  const isDeepSeek = /deepseek\.com/i.test(baseUrl);
  const strictSchema = isDeepSeek ? null : buildStrictOpenAiBlueprintSchema();

  const requestCompletion = async (useStrictJsonSchema: boolean) => {
    const responseFormat =
      useStrictJsonSchema && strictSchema
        ? {
            type: "json_schema",
            json_schema: {
              name: "castle_blueprint",
              strict: true,
              schema: strictSchema,
            },
          }
        : { type: "json_object" };

    return fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${options.apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        max_tokens: 8192,
        response_format: responseFormat,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(scan) },
        ],
      }),
      signal: options.signal,
    });
  };

  let response: Response;
  try {
    response = await requestCompletion(!isDeepSeek);
    if (!isDeepSeek && response.status === 400) {
      response = await requestCompletion(false);
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "AbortError" ||
        error.name === "TimeoutError" ||
        /timed out|aborted/i.test(error.message))
    ) {
      throw new ScannerError("SCAN_TIMEOUT", 504, "LLM synthesis timed out.");
    }
    throw new ScannerError(
      "LLM_UNAVAILABLE",
      503,
      "Failed to reach LLM provider.",
    );
  }

  if (response.status === 429) {
    throw new ScannerError(
      "RATE_LIMITED",
      429,
      "LLM provider rate limit exceeded.",
    );
  }

  if (
    response.status === 401 ||
    response.status === 403 ||
    response.status >= 500
  ) {
    throw new ScannerError(
      "LLM_UNAVAILABLE",
      503,
      `LLM provider returned HTTP ${response.status}.`,
    );
  }

  if (!response.ok) {
    throw new ScannerError(
      "LLM_UNAVAILABLE",
      503,
      `LLM provider error (${response.status}).`,
    );
  }

  let data: OpenAiChatCompletionResponse;
  try {
    data = (await response.json()) as OpenAiChatCompletionResponse;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "AbortError" ||
        error.name === "TimeoutError" ||
        /timed out|aborted/i.test(error.message))
    ) {
      throw new ScannerError("SCAN_TIMEOUT", 504, "LLM synthesis timed out.");
    }
    throw new ScannerError(
      "BLUEPRINT_VALIDATION_FAILED",
      502,
      "LLM response was not valid JSON.",
    );
  }

  const rawContent = data.choices?.[0]?.message?.content;
  if (!rawContent || typeof rawContent !== "string") {
    throw new ScannerError(
      "BLUEPRINT_VALIDATION_FAILED",
      502,
      "LLM returned empty blueprint content.",
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripMarkdownFences(rawContent));
  } catch {
    throw new ScannerError(
      "BLUEPRINT_VALIDATION_FAILED",
      502,
      "LLM output could not be parsed as JSON.",
    );
  }

  try {
    return repairBlueprintDraft(parsedJson, scan);
  } catch {
    throw new ScannerError(
      "BLUEPRINT_VALIDATION_FAILED",
      502,
      "LLM blueprint failed CastleBlueprintSchema validation.",
    );
  }
}
