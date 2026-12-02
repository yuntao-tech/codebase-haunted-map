import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ScannerError,
  applyPrDiffToBlueprint,
  parseGitHubRepoUrl,
  probeActivePrDiff,
  resolveServerSecret,
} from "@/lib/github-scanner";
import { UI_COPY } from "@/lib/i18n";
import {
  CastleBlueprintSchema,
  DiffSuccessResponseSchema,
  ScanErrorResponseSchema,
  type ScanErrorCode,
} from "@/lib/schema";

export const maxDuration = 30;

const DiffRequestSchema = z.object({
  repoUrl: z.string().trim().min(1),
  blueprint: CastleBlueprintSchema,
  baseBranch: z.string().trim().min(1).optional(),
  headBranch: z.string().trim().min(1).optional(),
});

function buildDiffErrorResponse(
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
    return buildDiffErrorResponse("INVALID_URL", 400);
  }

  const parsedRequest = DiffRequestSchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    return buildDiffErrorResponse("INVALID_URL", 400);
  }

  const parsedRepo = parseGitHubRepoUrl(parsedRequest.data.repoUrl);
  if (!parsedRepo) {
    return buildDiffErrorResponse("INVALID_URL", 400);
  }

  const githubToken = resolveServerSecret(process.env.GITHUB_TOKEN);
  const signal = AbortSignal.timeout(12_000);
  const baseBranch =
    parsedRequest.data.baseBranch ?? parsedRequest.data.blueprint.defaultBranch;

  try {
    const prDiff = await probeActivePrDiff(parsedRepo, baseBranch, {
      token: githubToken,
      signal,
      headBranch: parsedRequest.data.headBranch,
    });

    if (!prDiff) {
      const payload = DiffSuccessResponseSchema.parse({
        ok: true,
        hasOpenPr: false,
        prBranchName: null,
        affectedRoomIds: [],
        changedFilesCount: 0,
        riskyFiles: [],
        blueprint: parsedRequest.data.blueprint,
        diffDurationMs: Math.max(1, Date.now() - startedAt),
      });
      return NextResponse.json(payload, { status: 200 });
    }

    const applied = applyPrDiffToBlueprint(
      parsedRequest.data.blueprint,
      prDiff,
    );

    const payload = DiffSuccessResponseSchema.parse({
      ok: true,
      hasOpenPr: true,
      prBranchName: applied.prBranchName,
      ...(prDiff.prNumber ? { prNumber: prDiff.prNumber } : {}),
      ...(prDiff.prTitle ? { prTitle: prDiff.prTitle } : {}),
      affectedRoomIds: applied.affectedRoomIds,
      changedFilesCount: prDiff.changedSourceFiles.length,
      riskyFiles: prDiff.riskyFiles,
      blueprint: applied.blueprint,
      diffDurationMs: Math.max(1, Date.now() - startedAt),
    });

    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    if (error instanceof ScannerError) {
      return buildDiffErrorResponse(
        error.code,
        error.status,
        error.retryAfterSeconds,
      );
    }

    if (
      error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError")
    ) {
      return buildDiffErrorResponse("SCAN_TIMEOUT", 504);
    }

    return buildDiffErrorResponse("UNKNOWN_ERROR", 500);
  }
}
