import { z } from "zod";

export const MAX_GHOST_ROAST_EN_WORDS = 25;
export const MAX_GHOST_ROAST_ZH_CHARS = 45;

export function countEnglishWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed
    .split(/[\s—–]+/)
    .map((token) => token.replace(/^[^\p{L}\p{N}#]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean).length;
}

export function countChineseLength(text: string): number {
  return text.trim().length;
}

const USER_STORY_REGEX = /as an?\s+.+?,\s*i want\s+.+?(?:,\s*)?so that\s+/i;
const EARS_CONDITION_REGEX = /\b(WHEN|IF)\b/;
const EARS_RESPONSE_REGEX = /\bTHE SYSTEM SHALL\b/;
const TASK_CHECKBOX_REGEX = /^\s*-\s+\[\s\]\s+\S+/m;

export const LocalizedTextSchema = z.object({
  en: z.string().trim().min(1, "English text cannot be empty"),
  zh: z.string().trim().min(1, "Chinese text cannot be empty"),
});

export const KiroSpecBundleSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "slug must be lowercase kebab-case under .kiro/specs/{slug}/",
    )
    .describe("kebab-case directory name under .kiro/specs/{slug}/"),
  requirementsMd: z
    .string()
    .trim()
    .min(1)
    .describe("EARS formatted requirements.md content"),
  designMd: z
    .string()
    .trim()
    .min(1)
    .describe("Modular decoupling architecture design.md content"),
  tasksMd: z
    .string()
    .trim()
    .min(1)
    .describe("Atomic checkbox refactoring steps tasks.md content"),
});

export const RoomStatusSchema = z.enum(["healthy", "haunted", "exorcised"]);

export const GhostTypeSchema = z.enum([
  "monolith",
  "untested",
  "deadlock",
  "legacy_crypt",
]);

export const RoomMetricsSchema = z.object({
  loc: z.number().int().nonnegative(),
  testCount: z.number().int().nonnegative(),
  circularDeps: z.number().int().nonnegative(),
  files: z.array(z.string().trim().min(1)).max(4),
});

export const CastleRoomSchema = z.object({
  id: z.string().trim().min(1),
  wingId: z
    .string()
    .trim()
    .min(1)
    .describe("Parent CastleWing ID, mapped to React Flow parentId"),
  name: LocalizedTextSchema,
  status: RoomStatusSchema,
  isNewGhostInPr: z
    .boolean()
    .default(false)
    .describe("Highlighted when comparing PR branch"),
  metrics: RoomMetricsSchema,
  ghostType: GhostTypeSchema.nullable(),
  ghostRoast: LocalizedTextSchema.nullable().describe(
    "Under 25 English words, witty first-person complaint",
  ),
  kiroSpec: KiroSpecBundleSchema.nullable(),
});

export const CastleWingSchema = z.object({
  id: z.string().trim().min(1),
  title: LocalizedTextSchema,
  purpose: LocalizedTextSchema.describe(
    "Plain-language business domain responsibility",
  ),
});

export const CastleCorridorSchema = z.object({
  id: z.string().trim().min(1),
  source: z.string().trim().min(1).describe("Source room ID"),
  target: z.string().trim().min(1).describe("Target room ID"),
  bidirectionalCircular: z.boolean().default(false),
});

/**
 * Unrefined object schema exported separately so LLM Structured Outputs can
 * serialize it cleanly via `z.toJSONSchema(CastleBlueprintBaseSchema)`.
 */
export const CastleBlueprintBaseSchema = z.object({
  repoFullName: z
    .string()
    .trim()
    .regex(
      /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/,
      "repoFullName must follow owner/repo format",
    ),
  defaultBranch: z.string().trim().min(1),
  prBranchName: z.string().trim().min(1).optional(),
  summary: LocalizedTextSchema.describe(
    "One-sentence repo pitch for the 30-second test",
  ),
  wings: z.array(CastleWingSchema).min(2).max(4),
  rooms: z.array(CastleRoomSchema).min(4).max(8),
  corridors: z.array(CastleCorridorSchema),
});

export const CastleBlueprintSchema = CastleBlueprintBaseSchema.superRefine(
  (blueprint, ctx) => {
    const wingIds = new Set<string>();
    blueprint.wings.forEach((wing, index) => {
      if (wingIds.has(wing.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["wings", index, "id"],
          message: `Duplicate wing id "${wing.id}".`,
        });
      }
      wingIds.add(wing.id);
    });

    const roomIds = new Set<string>();
    blueprint.rooms.forEach((room, index) => {
      if (roomIds.has(room.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["rooms", index, "id"],
          message: `Duplicate room id "${room.id}".`,
        });
      }
      roomIds.add(room.id);

      if (!wingIds.has(room.wingId)) {
        ctx.addIssue({
          code: "custom",
          path: ["rooms", index, "wingId"],
          message: `Room "${room.id}" references missing wingId "${room.wingId}".`,
        });
      }

      const requiresGhostBundle =
        room.status === "haunted" || room.isNewGhostInPr === true;

      if (requiresGhostBundle) {
        if (!room.ghostType) {
          ctx.addIssue({
            code: "custom",
            path: ["rooms", index, "ghostType"],
            message: `Haunted or PR-ghost room "${room.id}" must define a non-null ghostType.`,
          });
        }

        if (!room.ghostRoast) {
          ctx.addIssue({
            code: "custom",
            path: ["rooms", index, "ghostRoast"],
            message: `Haunted or PR-ghost room "${room.id}" must define a non-null ghostRoast.`,
          });
        } else {
          const enWords = countEnglishWords(room.ghostRoast.en);
          if (enWords > MAX_GHOST_ROAST_EN_WORDS) {
            ctx.addIssue({
              code: "custom",
              path: ["rooms", index, "ghostRoast", "en"],
              message: `ghostRoast.en for room "${room.id}" has ${enWords} words (must be <= ${MAX_GHOST_ROAST_EN_WORDS}).`,
            });
          }

          const zhChars = countChineseLength(room.ghostRoast.zh);
          if (zhChars > MAX_GHOST_ROAST_ZH_CHARS) {
            ctx.addIssue({
              code: "custom",
              path: ["rooms", index, "ghostRoast", "zh"],
              message: `ghostRoast.zh for room "${room.id}" has ${zhChars} characters (must be <= ${MAX_GHOST_ROAST_ZH_CHARS}).`,
            });
          }
        }

        if (!room.kiroSpec) {
          ctx.addIssue({
            code: "custom",
            path: ["rooms", index, "kiroSpec"],
            message: `Haunted or PR-ghost room "${room.id}" must include a complete kiroSpec bundle.`,
          });
        } else {
          const { requirementsMd, tasksMd } = room.kiroSpec;

          if (!USER_STORY_REGEX.test(requirementsMd)) {
            ctx.addIssue({
              code: "custom",
              path: ["rooms", index, "kiroSpec", "requirementsMd"],
              message: `requirementsMd for room "${room.id}" must include a User Story ("As a ..., I want ..., so that ...").`,
            });
          }

          if (
            !EARS_CONDITION_REGEX.test(requirementsMd) ||
            !EARS_RESPONSE_REGEX.test(requirementsMd)
          ) {
            ctx.addIssue({
              code: "custom",
              path: ["rooms", index, "kiroSpec", "requirementsMd"],
              message: `requirementsMd for room "${room.id}" must include EARS syntax ("WHEN"/"IF" + "THE SYSTEM SHALL").`,
            });
          }

          if (!TASK_CHECKBOX_REGEX.test(tasksMd)) {
            ctx.addIssue({
              code: "custom",
              path: ["rooms", index, "kiroSpec", "tasksMd"],
              message: `tasksMd for room "${room.id}" must include at least one atomic "- [ ]" checkbox task.`,
            });
          }
        }
      }
    });

    const corridorIds = new Set<string>();
    blueprint.corridors.forEach((corridor, index) => {
      if (corridorIds.has(corridor.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["corridors", index, "id"],
          message: `Duplicate corridor id "${corridor.id}".`,
        });
      }
      corridorIds.add(corridor.id);

      if (!roomIds.has(corridor.source)) {
        ctx.addIssue({
          code: "custom",
          path: ["corridors", index, "source"],
          message: `Corridor "${corridor.id}" source "${corridor.source}" does not exist in rooms.`,
        });
      }

      if (!roomIds.has(corridor.target)) {
        ctx.addIssue({
          code: "custom",
          path: ["corridors", index, "target"],
          message: `Corridor "${corridor.id}" target "${corridor.target}" does not exist in rooms.`,
        });
      }

      if (corridor.source === corridor.target) {
        ctx.addIssue({
          code: "custom",
          path: ["corridors", index, "target"],
          message: `Corridor "${corridor.id}" cannot form a self-loop on room "${corridor.source}".`,
        });
      }
    });
  },
);

export const ScanErrorCodeSchema = z.enum([
  "INVALID_URL",
  "REPO_NOT_FOUND_OR_PRIVATE",
  "RATE_LIMITED",
  "SCAN_TIMEOUT",
  "LLM_UNAVAILABLE",
  "BLUEPRINT_VALIDATION_FAILED",
  "UNKNOWN_ERROR",
]);

export const ScanErrorResponseSchema = z.object({
  ok: z.literal(false),
  code: ScanErrorCodeSchema,
  ghostMessage: LocalizedTextSchema,
  fallbackPresetId: z.string().trim().min(1).default("legacy-shop-api"),
  retryAfterSeconds: z.number().int().positive().optional(),
});

export const ScanSuccessResponseSchema = z.object({
  ok: z.literal(true),
  blueprint: CastleBlueprintSchema,
  scanDurationMs: z.number().nonnegative(),
  source: z.enum(["live", "preset"]),
});

export const ScanApiResponseSchema = z.discriminatedUnion("ok", [
  ScanSuccessResponseSchema,
  ScanErrorResponseSchema,
]);

export const DiffRiskFileSchema = z.object({
  path: z.string().trim().min(1),
  status: z.string().trim().min(1),
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
  ghostType: z.enum(["monolith", "untested"]),
  reason: z.string().trim().min(1),
});

export const DiffSuccessResponseSchema = z.object({
  ok: z.literal(true),
  hasOpenPr: z.boolean(),
  prBranchName: z.string().trim().min(1).nullable(),
  prNumber: z.number().int().positive().optional(),
  prTitle: z.string().trim().min(1).optional(),
  affectedRoomIds: z.array(z.string().trim().min(1)),
  changedFilesCount: z.number().int().nonnegative(),
  riskyFiles: z.array(DiffRiskFileSchema),
  blueprint: CastleBlueprintSchema,
  diffDurationMs: z.number().nonnegative(),
});

export const DiffApiResponseSchema = z.discriminatedUnion("ok", [
  DiffSuccessResponseSchema,
  ScanErrorResponseSchema,
]);

export type LocalizedText = z.infer<typeof LocalizedTextSchema>;
export type KiroSpecBundle = z.infer<typeof KiroSpecBundleSchema>;
export type RoomStatus = z.infer<typeof RoomStatusSchema>;
export type GhostType = z.infer<typeof GhostTypeSchema>;
export type RoomMetrics = z.infer<typeof RoomMetricsSchema>;
export type CastleRoom = z.infer<typeof CastleRoomSchema>;
export type CastleWing = z.infer<typeof CastleWingSchema>;
export type CastleCorridor = z.infer<typeof CastleCorridorSchema>;
export type CastleBlueprint = z.infer<typeof CastleBlueprintSchema>;
export type ScanErrorCode = z.infer<typeof ScanErrorCodeSchema>;
export type ScanErrorResponse = z.infer<typeof ScanErrorResponseSchema>;
export type ScanSuccessResponse = z.infer<typeof ScanSuccessResponseSchema>;
export type ScanApiResponse = z.infer<typeof ScanApiResponseSchema>;
export type DiffRiskFile = z.infer<typeof DiffRiskFileSchema>;
export type DiffSuccessResponse = z.infer<typeof DiffSuccessResponseSchema>;
export type DiffApiResponse = z.infer<typeof DiffApiResponseSchema>;
