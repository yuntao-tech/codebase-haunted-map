import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ScannerError,
  applyPrDiffToBlueprint,
  parseGitHubRepoUrl,
  resolveServerSecret,
  scanPublicGitHubRepo,
} from "@/lib/github-scanner";
import { UI_COPY } from "@/lib/i18n";
import {
  synthesizeBlueprintWithLlm,
  synthesizeHeuristicBlueprint,
} from "@/lib/llm-architect";
import {
  ScanErrorResponseSchema,
  ScanSuccessResponseSchema,
  type ScanErrorCode,
} from "@/lib/schema";

export const maxDuration = 60;

const ScanRequestSchema = z.object({
  repoUrl: z.string().trim().min(1),
  lang: z.enum(["en", "zh"]).optional(),
  fallbackMode: z.enum(["strict", "heuristic"]).optional(),
  includePrDiff: z.boolean().optional(),
});

function buildErrorResponse(
  code: ScanErrorCode,
  status: number,
  retryAfterSeconds?: number,
) {
  const payload = ScanErrorResponseSchema.parse({
    ok: false,
    code,
    ghostMessage: {
      en: UI_COPY.en.errors.messages[code],
      zh: UI_COPY.zh.errors.messages[code],
    },
    fallbackPresetId: "legacy-shop-api",
    ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
  });

  return NextResponse.json(payload, { status });
}

export async function POST(request: Request) {
  const startedAt = Date.now();

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return buildErrorResponse("INVALID_URL", 400);
  }

  const parsedRequest = ScanRequestSchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    return buildErrorResponse("INVALID_URL", 400);
  }

  const parsedRepo = parseGitHubRepoUrl(parsedRequest.data.repoUrl);
  if (!parsedRepo) {
    return buildErrorResponse("INVALID_URL", 400);
  }

  const githubToken = resolveServerSecret(process.env.GITHUB_TOKEN);
  const llmBaseUrl = resolveServerSecret(process.env.LLM_BASE_URL);
  const llmModel = resolveServerSecret(process.env.LLM_MODEL);
  const isDeepSeek = Boolean(llmBaseUrl && /deepseek\.com/i.test(llmBaseUrl));
  const llmApiKey = isDeepSeek
    ? (resolveServerSecret(process.env.DEEPSEEK_API_KEY) ??
      resolveServerSecret(process.env.OPENAI_API_KEY))
    : resolveServerSecret(process.env.OPENAI_API_KEY);
  const allowHeuristicFallback =
    parsedRequest.data.fallbackMode === "heuristic" ||
    process.env.ENABLE_HEURISTIC_FALLBACK === "true";

  const githubSignal = AbortSignal.timeout(10_000);
  const llmSignal = AbortSignal.timeout(isDeepSeek ? 40_000 : 12_000);

  try {
    const scanSummary = await scanPublicGitHubRepo(parsedRepo, {
      token: githubToken,
      signal: githubSignal,
      includePrDiff: parsedRequest.data.includePrDiff ?? true,
    });

    let blueprint;
    if (llmApiKey) {
      try {
        blueprint = await synthesizeBlueprintWithLlm(scanSummary, {
          apiKey: llmApiKey,
          baseUrl: llmBaseUrl,
          model: llmModel,
          signal: llmSignal,
        });
      } catch (llmError) {
        if (
          allowHeuristicFallback &&
          !(llmError instanceof ScannerError && llmError.code === "SCAN_TIMEOUT")
        ) {
          blueprint = synthesizeHeuristicBlueprint(scanSummary);
        } else {
          throw llmError;
        }
      }
    } else if (allowHeuristicFallback) {
      blueprint = synthesizeHeuristicBlueprint(scanSummary);
    } else {
      throw new ScannerError(
        "LLM_UNAVAILABLE",
        503,
        "LLM API key is not configured.",
      );
    }

    if (scanSummary.activePrDiff) {
      blueprint = applyPrDiffToBlueprint(
        blueprint,
        scanSummary.activePrDiff,
      ).blueprint;
    }

    const payload = ScanSuccessResponseSchema.parse({
      ok: true,
      blueprint,
      scanDurationMs: Math.max(1, Date.now() - startedAt),
      source: "live",
    });

    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    if (error instanceof ScannerError) {
      return buildErrorResponse(
        error.code,
        error.status,
        error.retryAfterSeconds,
      );
    }

    if (
      error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError")
    ) {
      return buildErrorResponse("SCAN_TIMEOUT", 504);
    }

    return buildErrorResponse("UNKNOWN_ERROR", 500);
  }
}
