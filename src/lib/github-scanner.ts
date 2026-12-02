import path from "node:path";
import {
  CastleBlueprintSchema,
  MAX_GHOST_ROAST_EN_WORDS,
  MAX_GHOST_ROAST_ZH_CHARS,
  countChineseLength,
  countEnglishWords,
  type CastleBlueprint,
  type CastleRoom,
  type DiffRiskFile,
  type GhostType,
  type KiroSpecBundle,
  type ScanErrorCode,
} from "./schema";

export const GITHUB_REPO_URL_REGEX =
  /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

export const ALLOWED_API_HOSTS: ReadonlySet<string> = new Set([
  "api.github.com",
]);

export const ALLOWED_RAW_HOSTS: ReadonlySet<string> = new Set([
  "raw.githubusercontent.com",
]);

const PLACEHOLDER_SECRET_REGEX =
  /replace_with|your_|changeme|example|<.*>/i;

const EXCLUDED_DIR_SEGMENTS = new Set([
  "node_modules",
  "dist",
  "build",
  ".next",
  "out",
  "coverage",
  ".git",
  ".turbo",
  ".cache",
  "vendor",
  "target",
  "__pycache__",
  ".venv",
  "venv",
  ".pytest_cache",
  ".mypy_cache",
  "storybook-static",
]);

const LOCKFILE_NAMES = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "cargo.lock",
  "poetry.lock",
  "pipfile.lock",
  "composer.lock",
  "gemfile.lock",
  "go.sum",
]);

const BINARY_OR_ASSET_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".ico",
  ".pdf",
  ".zip",
  ".tar",
  ".gz",
  ".tgz",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".mp3",
  ".mp4",
  ".mov",
  ".webm",
  ".wasm",
  ".sqlite",
  ".db",
  ".lock",
  ".jar",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
]);

const SOURCE_CODE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".go",
  ".rs",
  ".java",
  ".kt",
  ".rb",
  ".php",
  ".cs",
  ".cpp",
  ".cc",
  ".c",
  ".h",
  ".hpp",
  ".swift",
  ".scala",
  ".vue",
  ".svelte",
]);

const CORE_DIRECTORY_REGEX =
  /(?:^|\/)(services?|controllers?|core|lib|api|domain|handlers?|usecases?|modules?|engine|workers?|routes?|app\/api)(?:\/|$)/i;

const TEST_FILE_REGEX =
  /(?:^|\/)(?:__tests__|tests?|spec)\/|\.(?:test|spec)\.[A-Za-z0-9]+$|_test\.(?:go|py|rs|rb)$|(?:^|\/)test_[^/]+\.py$|Test\.java$/i;

const MANIFEST_FILENAMES = [
  "package.json",
  "pyproject.toml",
  "pom.xml",
  "go.mod",
  "Cargo.toml",
  "requirements.txt",
  "composer.json",
];

const RESOLUTION_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  "/index.ts",
  "/index.tsx",
  "/index.js",
  "/__init__.py",
];

export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  fullName: string;
  canonicalUrl: string;
}

export interface GitHubTreeEntry {
  path: string;
  type: "blob" | "tree" | "commit" | string;
  size?: number;
  sha?: string;
}

export interface FilteredSourceTree {
  sourceFiles: Array<{ path: string; size: number; loc: number }>;
  testFiles: string[];
  allFilePaths: Set<string>;
  readmePath: string | null;
  manifestPath: string | null;
  totalFilteredCount: number;
}

export interface AnalyzedFileDebt {
  path: string;
  size: number;
  loc: number;
  testCount: number;
  isCore: boolean;
  isMonolith: boolean;
  isUntested: boolean;
}

export interface CircularImportPair {
  from: string;
  to: string;
  cycleLength: 2 | 3;
}

export interface DirectoryClusterSummary {
  clusterId: string;
  directory: string;
  fileCount: number;
  totalLoc: number;
  testCount: number;
  monolithCount: number;
  untestedCount: number;
  circularCount: number;
  topFiles: string[];
}

export interface PrDiffResult {
  prNumber?: number;
  prTitle?: string;
  headRef: string;
  baseRef: string;
  changedSourceFiles: string[];
  riskyFiles: DiffRiskFile[];
}

export interface RepoScanSummary {
  repoFullName: string;
  defaultBranch: string;
  description: string | null;
  language: string | null;
  stars: number;
  totalTreeEntries: number;
  sourceFileCount: number;
  testFileCount: number;
  totalEstimatedLoc: number;
  readmeExcerpt: string | null;
  manifestExcerpt: string | null;
  topSourceFiles: AnalyzedFileDebt[];
  circularPairs: CircularImportPair[];
  clusters: DirectoryClusterSummary[];
  compactTreePaths: string[];
  activePrDiff: PrDiffResult | null;
}

export class ScannerError extends Error {
  readonly code: ScanErrorCode;
  readonly status: number;
  readonly retryAfterSeconds?: number;

  constructor(
    code: ScanErrorCode,
    status: number,
    message?: string,
    retryAfterSeconds?: number,
  ) {
    super(message ?? code);
    this.name = "ScannerError";
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * Normalizes server-side secrets and treats `.env.example` placeholder strings as unset.
 */
export function resolveServerSecret(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || PLACEHOLDER_SECRET_REGEX.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Strictly parses a public GitHub repository URL (`https://github.com/owner/repo`)
 * and rejects traversal segments or non-GitHub hosts.
 */
export function parseGitHubRepoUrl(rawUrl: string): ParsedGitHubRepo | null {
  const trimmed = rawUrl.trim();
  const match = GITHUB_REPO_URL_REGEX.exec(trimmed);
  if (!match) return null;

  const owner = match[1];
  const repo = match[2];

  if (
    !owner ||
    !repo ||
    owner === "." ||
    owner === ".." ||
    repo === "." ||
    repo === ".." ||
    owner.includes("..") ||
    repo.includes("..")
  ) {
    return null;
  }

  const fullName = `${owner}/${repo}`;
  return {
    owner,
    repo,
    fullName,
    canonicalUrl: `https://github.com/${fullName}`,
  };
}

/**
 * Enforces HTTPS and exact host allowlist before any server-side outbound request.
 */
export function assertAllowedUrl(
  urlString: string,
  allowedHosts: ReadonlySet<string>,
): URL {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new ScannerError("INVALID_URL", 400, "Malformed outbound URL.");
  }

  if (parsed.protocol !== "https:" || !allowedHosts.has(parsed.hostname)) {
    throw new ScannerError(
      "INVALID_URL",
      400,
      `Blocked disallowed outbound host: ${parsed.hostname}`,
    );
  }

  return parsed;
}

function isAbortOrTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === "AbortError" ||
    error.name === "TimeoutError" ||
    /timed out|aborted/i.test(error.message)
  );
}

function parseRetryAfterSeconds(headers: Headers): number | undefined {
  const retryAfter = headers.get("retry-after");
  if (retryAfter) {
    const parsed = Number.parseInt(retryAfter, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  const reset = headers.get("x-ratelimit-reset");
  if (reset) {
    const resetEpoch = Number.parseInt(reset, 10);
    const nowEpoch = Math.floor(Date.now() / 1000);
    if (Number.isFinite(resetEpoch) && resetEpoch > nowEpoch) {
      return Math.min(resetEpoch - nowEpoch, 3600);
    }
  }
  return undefined;
}

interface SafeFetchOptions {
  allowedHosts: ReadonlySet<string>;
  token?: string;
  signal?: AbortSignal;
  accept?: string;
}

async function performGuardedRequest(
  urlString: string,
  options: SafeFetchOptions,
  hopCount = 0,
): Promise<Response> {
  const safeUrl = assertAllowedUrl(urlString, options.allowedHosts);
  const headers: Record<string, string> = {
    "User-Agent": "Codebase-Haunted-Map/1.0",
    Accept: options.accept ?? "application/vnd.github+json",
  };
  if (options.token && options.allowedHosts === ALLOWED_API_HOSTS) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetch(safeUrl.toString(), {
      method: "GET",
      headers,
      redirect: "manual",
      signal: options.signal,
    });
  } catch (error) {
    if (isAbortOrTimeout(error)) {
      throw new ScannerError("SCAN_TIMEOUT", 504, "GitHub request timed out.");
    }
    throw new ScannerError("UNKNOWN_ERROR", 502, "Network error reaching GitHub.");
  }

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location");
    if (!location || hopCount >= 1) {
      throw new ScannerError(
        "REPO_NOT_FOUND_OR_PRIVATE",
        404,
        "Unexpected redirect from GitHub.",
      );
    }
    const resolvedLocation = new URL(location, safeUrl).toString();
    assertAllowedUrl(resolvedLocation, options.allowedHosts);
    return performGuardedRequest(resolvedLocation, options, hopCount + 1);
  }

  return response;
}

async function safeGitHubFetch(
  urlString: string,
  options: SafeFetchOptions,
): Promise<Response> {
  let response = await performGuardedRequest(urlString, options);

  // If a configured token is rejected on a public repo, retry once anonymously.
  if (response.status === 401 && options.token) {
    response = await performGuardedRequest(urlString, {
      ...options,
      token: undefined,
    });
  }

  if (response.status === 404 || response.status === 451 || response.status === 401) {
    throw new ScannerError(
      "REPO_NOT_FOUND_OR_PRIVATE",
      404,
      "Repository not found or private.",
    );
  }

  if (response.status === 429) {
    throw new ScannerError(
      "RATE_LIMITED",
      429,
      "GitHub API rate limit exceeded.",
      parseRetryAfterSeconds(response.headers),
    );
  }

  if (response.status === 403) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    const bodyText = await response.text().catch(() => "");
    if (
      remaining === "0" ||
      /rate limit|secondary rate|abuse/i.test(bodyText)
    ) {
      throw new ScannerError(
        "RATE_LIMITED",
        429,
        "GitHub API rate limit exceeded.",
        parseRetryAfterSeconds(response.headers),
      );
    }
    throw new ScannerError(
      "REPO_NOT_FOUND_OR_PRIVATE",
      404,
      "Repository access forbidden.",
    );
  }

  if (!response.ok) {
    throw new ScannerError(
      "UNKNOWN_ERROR",
      502,
      `GitHub API responded with status ${response.status}.`,
    );
  }

  return response;
}

export function estimateLoc(byteSize: number): number {
  if (!Number.isFinite(byteSize) || byteSize <= 0) return 0;
  return Math.max(1, Math.round(byteSize / 36));
}

export function isTestFilePath(filePath: string): boolean {
  return TEST_FILE_REGEX.test(filePath);
}

export function isCoreDirectoryPath(filePath: string): boolean {
  return CORE_DIRECTORY_REGEX.test(filePath);
}

function isExcludedPath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const segments = lower.split("/");
  if (segments.some((segment) => EXCLUDED_DIR_SEGMENTS.has(segment))) {
    return true;
  }

  const baseName = segments[segments.length - 1] ?? "";
  if (LOCKFILE_NAMES.has(baseName)) {
    return true;
  }

  if (
    baseName.endsWith(".min.js") ||
    baseName.endsWith(".min.css") ||
    baseName.endsWith(".map") ||
    baseName.endsWith(".d.ts")
  ) {
    return true;
  }

  const ext = path.posix.extname(baseName);
  return BINARY_OR_ASSET_EXTENSIONS.has(ext);
}

export function filterSourceTree(
  entries: GitHubTreeEntry[],
): FilteredSourceTree {
  const sourceFiles: FilteredSourceTree["sourceFiles"] = [];
  const testFiles: string[] = [];
  const allFilePaths = new Set<string>();
  let readmePath: string | null = null;
  let manifestPath: string | null = null;
  let totalFilteredCount = 0;

  for (const entry of entries) {
    if (entry.type !== "blob" || !entry.path) continue;
    if (isExcludedPath(entry.path)) continue;

    totalFilteredCount += 1;
    allFilePaths.add(entry.path);

    const lower = entry.path.toLowerCase();
    const baseName = path.posix.basename(entry.path);

    if (
      lower === "readme.md" ||
      (!readmePath && lower.endsWith("/readme.md"))
    ) {
      readmePath = entry.path;
    }

    const isRootManifest = MANIFEST_FILENAMES.includes(baseName) && !entry.path.includes("/");
    if (isRootManifest) {
      if (
        !manifestPath ||
        MANIFEST_FILENAMES.indexOf(baseName) <
          MANIFEST_FILENAMES.indexOf(path.posix.basename(manifestPath))
      ) {
        manifestPath = entry.path;
      }
    } else if (!manifestPath && MANIFEST_FILENAMES.includes(baseName)) {
      manifestPath = entry.path;
    }

    const ext = path.posix.extname(lower);
    if (!SOURCE_CODE_EXTENSIONS.has(ext)) continue;

    if (isTestFilePath(entry.path)) {
      testFiles.push(entry.path);
      continue;
    }

    const size = Math.max(0, entry.size ?? 0);
    sourceFiles.push({
      path: entry.path,
      size,
      loc: estimateLoc(size),
    });
  }

  sourceFiles.sort((a, b) => b.loc - a.loc || a.path.localeCompare(b.path));

  return {
    sourceFiles,
    testFiles,
    allFilePaths,
    readmePath,
    manifestPath,
    totalFilteredCount,
  };
}

function getTestComparableStem(filePath: string): string {
  const base = path.posix.basename(filePath).toLowerCase();
  return base
    .replace(/\.(test|spec)\.[a-z0-9]+$/i, "")
    .replace(/_test\.[a-z0-9]+$/i, "")
    .replace(/^test_/, "")
    .replace(/test\.java$/i, "")
    .replace(/\.[a-z0-9]+$/i, "");
}

export function countMatchingTestsForFile(
  sourcePath: string,
  testFiles: readonly string[],
): number {
  const stem = getTestComparableStem(sourcePath);
  if (!stem || stem === "index" || stem === "__init__") {
    const parentSegment = path.posix.basename(path.posix.dirname(sourcePath)).toLowerCase();
    if (!parentSegment || parentSegment === ".") return 0;
    return testFiles.filter((testPath) =>
      testPath.toLowerCase().includes(`/${parentSegment}`),
    ).length;
  }

  const sourceDir = path.posix.dirname(sourcePath).toLowerCase();
  let matches = 0;

  for (const testPath of testFiles) {
    const testStem = getTestComparableStem(testPath);
    if (testStem === stem) {
      matches += 1;
      continue;
    }
    const lowerTest = testPath.toLowerCase();
    if (
      sourceDir !== "." &&
      lowerTest.startsWith(`${sourceDir}/`) &&
      lowerTest.includes(stem)
    ) {
      matches += 1;
    }
  }

  return matches;
}

export function analyzeDebtMetrics(
  sourceFiles: ReadonlyArray<{ path: string; size: number; loc: number }>,
  testFiles: readonly string[],
): AnalyzedFileDebt[] {
  return sourceFiles.map((file) => {
    const testCount = countMatchingTestsForFile(file.path, testFiles);
    const isCore = isCoreDirectoryPath(file.path);
    const isMonolith = file.loc >= 500;
    const isUntested =
      testCount === 0 && (isCore ? file.loc >= 80 : file.loc >= 150);

    return {
      path: file.path,
      size: file.size,
      loc: file.loc,
      testCount,
      isCore,
      isMonolith,
      isUntested,
    };
  });
}

function resolveImportTarget(
  sourceFilePath: string,
  rawSpecifier: string,
  allFilePaths: ReadonlySet<string>,
): string | null {
  if (!rawSpecifier.startsWith(".")) return null;
  const sourceDir = path.posix.dirname(sourceFilePath);
  const baseResolved = path.posix.normalize(
    path.posix.join(sourceDir, rawSpecifier),
  );

  if (allFilePaths.has(baseResolved)) {
    return baseResolved;
  }

  for (const suffix of RESOLUTION_EXTENSIONS) {
    const candidate = `${baseResolved}${suffix}`;
    if (allFilePaths.has(candidate)) {
      return candidate;
    }
  }

  return null;
}

function resolvePythonRelativeImport(
  sourceFilePath: string,
  dotPrefix: string,
  modulePath: string,
  allFilePaths: ReadonlySet<string>,
): string | null {
  let baseDir = path.posix.dirname(sourceFilePath);
  for (let i = 1; i < dotPrefix.length; i += 1) {
    baseDir = path.posix.dirname(baseDir);
  }
  const relModule = modulePath.replace(/\./g, "/");
  const candidateBase = relModule
    ? path.posix.normalize(path.posix.join(baseDir, relModule))
    : baseDir;

  for (const suffix of [".py", "/__init__.py", ""]) {
    const candidate = `${candidateBase}${suffix}`;
    if (allFilePaths.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Extracts relative import edges from the first 80 lines of a source file.
 */
export function extractRelativeImports(
  filePath: string,
  headerText: string,
  allFilePaths: ReadonlySet<string>,
): string[] {
  const first80Lines = headerText.split(/\r?\n/).slice(0, 80).join("\n");
  const targets = new Set<string>();

  const jsImportRegex =
    /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]|import\s*\(\s*['"](\.[^'"]+)['"]\s*\)|require\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g;

  for (const match of first80Lines.matchAll(jsImportRegex)) {
    const specifier = match[1] ?? match[2] ?? match[3];
    if (!specifier) continue;
    const resolved = resolveImportTarget(filePath, specifier, allFilePaths);
    if (resolved && resolved !== filePath) {
      targets.add(resolved);
    }
  }

  if (filePath.endsWith(".py")) {
    const pyImportRegex = /^\s*from\s+(\.+)([A-Za-z0-9_.]*)\s+import\s+/gm;
    for (const match of first80Lines.matchAll(pyImportRegex)) {
      const dots = match[1];
      const mod = match[2] ?? "";
      const resolved = resolvePythonRelativeImport(
        filePath,
        dots,
        mod,
        allFilePaths,
      );
      if (resolved && resolved !== filePath) {
        targets.add(resolved);
      }
    }
  }

  return Array.from(targets);
}

/**
 * Detects 2-cycles (`A <-> B`) and 3-cycles (`A -> B -> C -> A`) from sampled file headers.
 */
export function detectCircularImports(
  fileHeaders: ReadonlyMap<string, string>,
  allFilePaths: ReadonlySet<string>,
): CircularImportPair[] {
  const adjacency = new Map<string, Set<string>>();

  for (const [filePath, header] of fileHeaders.entries()) {
    const imports = extractRelativeImports(filePath, header, allFilePaths);
    adjacency.set(filePath, new Set(imports));
  }

  const seenEdges = new Set<string>();
  const pairs: CircularImportPair[] = [];

  const recordPair = (a: string, b: string, cycleLength: 2 | 3) => {
    const key = a < b ? `${a}<->${b}` : `${b}<->${a}`;
    if (seenEdges.has(key)) return;
    seenEdges.add(key);
    pairs.push({ from: a, to: b, cycleLength });
  };

  // 2-cycles: A -> B and B -> A
  for (const [a, aTargets] of adjacency.entries()) {
    for (const b of aTargets) {
      if (adjacency.get(b)?.has(a)) {
        recordPair(a, b, 2);
      }
    }
  }

  // 3-cycles: A -> B -> C -> A
  for (const [a, aTargets] of adjacency.entries()) {
    for (const b of aTargets) {
      const bTargets = adjacency.get(b);
      if (!bTargets) continue;
      for (const c of bTargets) {
        if (c === a || c === b) continue;
        if (adjacency.get(c)?.has(a)) {
          recordPair(a, b, 3);
        }
      }
    }
  }

  return pairs;
}

function getClusterDirectory(filePath: string): string {
  const parts = filePath.split("/");
  if (parts.length <= 1) return "root";
  if (parts[0] === "src" || parts[0] === "app" || parts[0] === "packages") {
    return parts.length >= 3 ? `${parts[0]}/${parts[1]}` : parts[0];
  }
  return parts[0];
}

function buildDirectoryClusters(
  analyzedFiles: readonly AnalyzedFileDebt[],
  circularPairs: readonly CircularImportPair[],
): DirectoryClusterSummary[] {
  const circularFiles = new Set<string>();
  for (const pair of circularPairs) {
    circularFiles.add(pair.from);
    circularFiles.add(pair.to);
  }

  const map = new Map<
    string,
    {
      files: AnalyzedFileDebt[];
      totalLoc: number;
      testCount: number;
      monolithCount: number;
      untestedCount: number;
      circularCount: number;
    }
  >();

  for (const file of analyzedFiles) {
    const dir = getClusterDirectory(file.path);
    const bucket = map.get(dir) ?? {
      files: [],
      totalLoc: 0,
      testCount: 0,
      monolithCount: 0,
      untestedCount: 0,
      circularCount: 0,
    };
    bucket.files.push(file);
    bucket.totalLoc += file.loc;
    bucket.testCount += file.testCount;
    if (file.isMonolith) bucket.monolithCount += 1;
    if (file.isUntested) bucket.untestedCount += 1;
    if (circularFiles.has(file.path)) bucket.circularCount += 1;
    map.set(dir, bucket);
  }

  return Array.from(map.entries())
    .map(([directory, bucket]) => ({
      clusterId: directory.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      directory,
      fileCount: bucket.files.length,
      totalLoc: bucket.totalLoc,
      testCount: bucket.testCount,
      monolithCount: bucket.monolithCount,
      untestedCount: bucket.untestedCount,
      circularCount: bucket.circularCount,
      topFiles: bucket.files.slice(0, 4).map((file) => file.path),
    }))
    .sort((a, b) => b.totalLoc - a.totalLoc);
}

async function fetchRawFileExcerpt(
  repoFullName: string,
  branch: string,
  filePath: string,
  options: { maxLines?: number; maxChars?: number; signal?: AbortSignal },
): Promise<string | null> {
  const encodedPath = filePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const rawUrl = `https://raw.githubusercontent.com/${repoFullName}/${encodeURIComponent(branch)}/${encodedPath}`;

  try {
    const response = await performGuardedRequest(rawUrl, {
      allowedHosts: ALLOWED_RAW_HOSTS,
      signal: options.signal,
      accept: "text/plain",
    });
    if (!response.ok) return null;
    const text = await response.text();
    const lines = options.maxLines
      ? text.split(/\r?\n/).slice(0, options.maxLines).join("\n")
      : text;
    return options.maxChars ? lines.slice(0, options.maxChars) : lines;
  } catch (error) {
    if (isAbortOrTimeout(error) || error instanceof ScannerError) {
      if (error instanceof ScannerError && error.code === "SCAN_TIMEOUT") {
        throw error;
      }
      if (error instanceof ScannerError && error.code === "INVALID_URL") {
        throw error;
      }
    }
    return null;
  }
}

interface GitHubRepoMetadata {
  full_name?: string;
  private?: boolean;
  default_branch?: string;
  description?: string | null;
  language?: string | null;
  stargazers_count?: number;
}

interface GitHubTreeApiResponse {
  tree?: GitHubTreeEntry[];
  truncated?: boolean;
}

interface GitHubPullListItem {
  number?: number;
  title?: string;
  head?: { ref?: string };
  base?: { ref?: string };
}

interface GitHubCompareResponse {
  files?: Array<{
    filename?: string;
    status?: string;
    additions?: number;
    deletions?: number;
  }>;
}

/**
 * Probes an open Pull Request (or explicit head branch) using GitHub Compare API
 * to detect newly introduced large or untested files.
 */
export async function probeActivePrDiff(
  parsedRepo: ParsedGitHubRepo,
  baseBranch: string,
  options: {
    token?: string;
    signal?: AbortSignal;
    headBranch?: string;
    existingTestPaths?: ReadonlySet<string>;
  } = {},
): Promise<PrDiffResult | null> {
  let headRef = options.headBranch?.trim();
  let prNumber: number | undefined;
  let prTitle: string | undefined;

  if (!headRef) {
    const pullsUrl = `https://api.github.com/repos/${parsedRepo.fullName}/pulls?state=open&sort=updated&direction=desc&per_page=1`;
    const pullsResponse = await safeGitHubFetch(pullsUrl, {
      allowedHosts: ALLOWED_API_HOSTS,
      token: options.token,
      signal: options.signal,
    });
    const pulls = (await pullsResponse.json()) as GitHubPullListItem[];
    const firstPr = Array.isArray(pulls) ? pulls[0] : undefined;
    if (!firstPr?.head?.ref) {
      return null;
    }
    headRef = firstPr.head.ref;
    prNumber = firstPr.number;
    prTitle = firstPr.title;
  }

  if (!headRef || headRef === baseBranch) {
    return null;
  }

  const compareUrl = `https://api.github.com/repos/${parsedRepo.fullName}/compare/${encodeURIComponent(baseBranch)}...${encodeURIComponent(headRef)}`;
  const compareResponse = await safeGitHubFetch(compareUrl, {
    allowedHosts: ALLOWED_API_HOSTS,
    token: options.token,
    signal: options.signal,
  });
  const compareData = (await compareResponse.json()) as GitHubCompareResponse;
  const rawFiles = Array.isArray(compareData.files) ? compareData.files : [];

  const testFilesInPr = new Set<string>(options.existingTestPaths ?? []);
  for (const file of rawFiles) {
    if (file.filename && isTestFilePath(file.filename)) {
      testFilesInPr.add(file.filename);
    }
  }
  const testFileList = Array.from(testFilesInPr);

  const changedSourceFiles: string[] = [];
  const riskyFiles: DiffRiskFile[] = [];

  for (const file of rawFiles) {
    const filePath = file.filename;
    if (!filePath || isExcludedPath(filePath)) continue;

    const ext = path.posix.extname(filePath.toLowerCase());
    if (!SOURCE_CODE_EXTENSIONS.has(ext) || isTestFilePath(filePath)) continue;

    changedSourceFiles.push(filePath);
    const additions = Math.max(0, file.additions ?? 0);
    const deletions = Math.max(0, file.deletions ?? 0);
    const testCount = countMatchingTestsForFile(filePath, testFileList);

    if (additions >= 120) {
      riskyFiles.push({
        path: filePath,
        status: file.status ?? "modified",
        additions,
        deletions,
        ghostType: "monolith",
        reason: `+${additions} LOC added in a single PR without splitting`,
      });
    } else if (additions >= 30 && testCount === 0) {
      riskyFiles.push({
        path: filePath,
        status: file.status ?? "modified",
        additions,
        deletions,
        ghostType: "untested",
        reason: `+${additions} LOC added with 0 matching tests`,
      });
    }
  }

  // Ensure an open PR with non-test source edits still flags the heaviest edit if none hit thresholds
  if (riskyFiles.length === 0 && changedSourceFiles.length > 0) {
    const heaviest = rawFiles
      .filter(
        (file) =>
          file.filename &&
          changedSourceFiles.includes(file.filename),
      )
      .sort((a, b) => (b.additions ?? 0) - (a.additions ?? 0))[0];

    if (heaviest?.filename) {
      riskyFiles.push({
        path: heaviest.filename,
        status: heaviest.status ?? "modified",
        additions: Math.max(0, heaviest.additions ?? 0),
        deletions: Math.max(0, heaviest.deletions ?? 0),
        ghostType: "untested",
        reason: "Modified in active PR branch without updated unit tests",
      });
    }
  }

  return {
    prNumber,
    prTitle,
    headRef,
    baseRef: baseBranch,
    changedSourceFiles,
    riskyFiles,
  };
}

/**
 * Executes the 3-tier No-Clone scan against GitHub REST & Raw APIs (Tier 1 + Tier 2).
 */
export async function scanPublicGitHubRepo(
  parsedRepo: ParsedGitHubRepo,
  options: {
    token?: string;
    signal?: AbortSignal;
    includePrDiff?: boolean;
  } = {},
): Promise<RepoScanSummary> {
  // Tier 1: Repository metadata + recursive tree
  const repoUrl = `https://api.github.com/repos/${parsedRepo.fullName}`;
  const repoResponse = await safeGitHubFetch(repoUrl, {
    allowedHosts: ALLOWED_API_HOSTS,
    token: options.token,
    signal: options.signal,
  });
  const repoMeta = (await repoResponse.json()) as GitHubRepoMetadata;

  if (repoMeta.private) {
    throw new ScannerError(
      "REPO_NOT_FOUND_OR_PRIVATE",
      404,
      "Private repositories are not accessible.",
    );
  }

  const repoFullName = repoMeta.full_name ?? parsedRepo.fullName;
  const defaultBranch = repoMeta.default_branch ?? "main";

  const treeUrl = `https://api.github.com/repos/${repoFullName}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`;
  const treeResponse = await safeGitHubFetch(treeUrl, {
    allowedHosts: ALLOWED_API_HOSTS,
    token: options.token,
    signal: options.signal,
  });
  const treeData = (await treeResponse.json()) as GitHubTreeApiResponse;
  const rawEntries = Array.isArray(treeData.tree) ? treeData.tree : [];

  // Tier 2: Heuristic filtering, LOC estimation, test-file pairing, and header probing
  const filtered = filterSourceTree(rawEntries);
  const analyzedFiles = analyzeDebtMetrics(
    filtered.sourceFiles,
    filtered.testFiles,
  );
  const top6Candidates = analyzedFiles.slice(0, 6);

  const [readmeExcerpt, manifestExcerpt, prDiffResult, ...top6Headers] =
    await Promise.all([
      filtered.readmePath
        ? fetchRawFileExcerpt(repoFullName, defaultBranch, filtered.readmePath, {
            maxChars: 1500,
            signal: options.signal,
          })
        : Promise.resolve(null),
      filtered.manifestPath
        ? fetchRawFileExcerpt(repoFullName, defaultBranch, filtered.manifestPath, {
            maxChars: 1500,
            signal: options.signal,
          })
        : Promise.resolve(null),
      options.includePrDiff
        ? probeActivePrDiff(parsedRepo, defaultBranch, {
            token: options.token,
            signal: options.signal,
            existingTestPaths: new Set(filtered.testFiles),
          }).catch(() => null)
        : Promise.resolve(null),
      ...top6Candidates.map((file) =>
        fetchRawFileExcerpt(repoFullName, defaultBranch, file.path, {
          maxLines: 80,
          maxChars: 8000,
          signal: options.signal,
        }),
      ),
    ]);

  const fileHeaders = new Map<string, string>();
  const neighborImports = new Set<string>();

  top6Candidates.forEach((candidate, index) => {
    const header = top6Headers[index];
    if (!header) return;
    fileHeaders.set(candidate.path, header);
    for (const target of extractRelativeImports(
      candidate.path,
      header,
      filtered.allFilePaths,
    )) {
      if (!fileHeaders.has(target)) {
        neighborImports.add(target);
      }
    }
  });

  // One bounded micro-batch of up to 4 imported neighbors so A <-> B cycles are caught
  const extraNeighbors = Array.from(neighborImports).slice(0, 4);
  if (extraNeighbors.length > 0) {
    const neighborHeaders = await Promise.all(
      extraNeighbors.map((neighborPath) =>
        fetchRawFileExcerpt(repoFullName, defaultBranch, neighborPath, {
          maxLines: 80,
          maxChars: 6000,
          signal: options.signal,
        }),
      ),
    );
    extraNeighbors.forEach((neighborPath, index) => {
      const header = neighborHeaders[index];
      if (header) {
        fileHeaders.set(neighborPath, header);
      }
    });
  }

  const circularPairs = detectCircularImports(
    fileHeaders,
    filtered.allFilePaths,
  );
  const clusters = buildDirectoryClusters(analyzedFiles, circularPairs);
  const totalEstimatedLoc = analyzedFiles.reduce(
    (sum, file) => sum + file.loc,
    0,
  );

  return {
    repoFullName,
    defaultBranch,
    description: repoMeta.description ?? null,
    language: repoMeta.language ?? null,
    stars: repoMeta.stargazers_count ?? 0,
    totalTreeEntries: rawEntries.length,
    sourceFileCount: analyzedFiles.length,
    testFileCount: filtered.testFiles.length,
    totalEstimatedLoc,
    readmeExcerpt,
    manifestExcerpt,
    topSourceFiles: analyzedFiles.slice(0, 12),
    circularPairs,
    clusters: clusters.slice(0, 10),
    compactTreePaths: analyzedFiles.slice(0, 60).map((file) => file.path),
    activePrDiff: prDiffResult,
  };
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

function buildFallbackPrKiroSpec(
  room: CastleRoom,
  prBranchName: string,
  matchedFile: DiffRiskFile,
): KiroSpecBundle {
  const cleanSlug =
    `${room.id}-pr-guard`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "pr-ghost-guard";

  return {
    slug: cleanSlug,
    requirementsMd: `# Requirements: PR Guard for ${room.name.en}

## User Story
As a maintainer, I want changes in \`${matchedFile.path}\` on branch \`${prBranchName}\` covered by modular boundaries and unit tests, so that new PR debt cannot slip into production.

## Acceptance Criteria (EARS)
- **WHEN** \`${prBranchName}\` modifies \`${matchedFile.path}\`, **THE SYSTEM SHALL** verify all exported behaviors through deterministic unit tests.
- **IF** a PR diff introduces >120 unguarded lines, **THEN THE SYSTEM SHALL** isolate new logic behind a dedicated helper module before merge.`,
    designMd: `# Design: ${room.name.en} PR Decoupling

## Current Bottleneck
Branch \`${prBranchName}\` added ${matchedFile.additions} lines to \`${matchedFile.path}\` (${matchedFile.reason}).

## Target Module Boundaries
Extract cohesive pure functions from \`${matchedFile.path}\` into a separate sub-module while preserving existing public exports.

\`\`\`ts
export interface PrGuardContract {
  validateChangeSet(input: unknown): boolean;
}
\`\`\``,
    tasksMd: `# Tasks

- [ ] 1. Add characterization unit tests covering existing behavior in \`${matchedFile.path}\`.
- [ ] 2. Extract newly added \`${prBranchName}\` logic into a focused helper module.
- [ ] 3. Verify full test suite and type-check pass before merging \`${prBranchName}\`.`,
  };
}

function findMatchingRoomForPrFile(
  filePath: string,
  rooms: readonly CastleRoom[],
): CastleRoom | null {
  // 1. Exact file match
  const exact = rooms.find((room) => room.metrics.files.includes(filePath));
  if (exact) return exact;

  // 2. Longest shared directory prefix with any file in room.metrics.files
  let bestRoom: CastleRoom | null = null;
  let bestDepth = 0;

  const targetParts = filePath.split("/");
  for (const room of rooms) {
    for (const roomFile of room.metrics.files) {
      const roomParts = roomFile.split("/");
      let depth = 0;
      while (
        depth < targetParts.length - 1 &&
        depth < roomParts.length - 1 &&
        targetParts[depth] === roomParts[depth]
      ) {
        depth += 1;
      }
      if (depth > bestDepth) {
        bestDepth = depth;
        bestRoom = room;
      }
    }
  }

  return bestRoom;
}

/**
 * Maps PR risky/changed files onto existing blueprint rooms and stamps `isNewGhostInPr: true`.
 */
export function applyPrDiffToBlueprint(
  blueprint: CastleBlueprint,
  prDiff: PrDiffResult,
): {
  blueprint: CastleBlueprint;
  affectedRoomIds: string[];
  prBranchName: string;
} {
  const candidates: DiffRiskFile[] =
    prDiff.riskyFiles.length > 0
      ? prDiff.riskyFiles
      : prDiff.changedSourceFiles.slice(0, 3).map((filePath) => ({
          path: filePath,
          status: "modified",
          additions: 40,
          deletions: 0,
          ghostType: "untested" as const,
          reason: "Modified in active PR branch",
        }));

  const roomMatchMap = new Map<string, DiffRiskFile>();
  for (const riskyFile of candidates) {
    const matched = findMatchingRoomForPrFile(riskyFile.path, blueprint.rooms);
    if (matched && !roomMatchMap.has(matched.id)) {
      roomMatchMap.set(matched.id, riskyFile);
    }
  }

  // Guarantee at least 1 visible room highlight if PR changed code files
  if (roomMatchMap.size === 0 && candidates.length > 0 && blueprint.rooms[0]) {
    roomMatchMap.set(blueprint.rooms[0].id, candidates[0]);
  }

  const affectedRoomIds = Array.from(roomMatchMap.keys());
  const nextRooms: CastleRoom[] = blueprint.rooms.map((room) => {
    const matchedFile = roomMatchMap.get(room.id);
    if (!matchedFile) {
      return room;
    }

    const baseFile = path.posix.basename(matchedFile.path);
    const rawRoastEn = `PR ${prDiff.headRef} just added +${matchedFile.additions} lines to ${baseFile} with zero safety net!`;
    const rawRoastZh = `PR ${prDiff.headRef} 给 ${baseFile} 塞进 +${matchedFile.additions} 行新代码，快用 Spec 守住它！`;

    const ghostType: GhostType = room.ghostType ?? matchedFile.ghostType;
    const ghostRoast = room.ghostRoast ?? {
      en:
        countEnglishWords(rawRoastEn) <= MAX_GHOST_ROAST_EN_WORDS
          ? rawRoastEn
          : clampEnglishWords(rawRoastEn, MAX_GHOST_ROAST_EN_WORDS),
      zh:
        countChineseLength(rawRoastZh) <= MAX_GHOST_ROAST_ZH_CHARS
          ? rawRoastZh
          : clampChineseChars(rawRoastZh, MAX_GHOST_ROAST_ZH_CHARS),
    };

    const kiroSpec =
      room.kiroSpec ??
      buildFallbackPrKiroSpec(room, prDiff.headRef, matchedFile);

    const updatedFiles = room.metrics.files.includes(matchedFile.path)
      ? room.metrics.files
      : [matchedFile.path, ...room.metrics.files].slice(0, 4);

    return {
      ...room,
      isNewGhostInPr: true,
      metrics: {
        ...room.metrics,
        loc: room.metrics.loc + matchedFile.additions,
        files: updatedFiles,
      },
      ghostType,
      ghostRoast,
      kiroSpec,
    };
  });

  const updatedBlueprint = CastleBlueprintSchema.parse({
    ...blueprint,
    prBranchName: prDiff.headRef,
    rooms: nextRooms,
  });

  return {
    blueprint: updatedBlueprint,
    affectedRoomIds,
    prBranchName: prDiff.headRef,
  };
}
