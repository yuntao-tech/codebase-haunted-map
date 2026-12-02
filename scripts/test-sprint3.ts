import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { POST as diffPost } from "../src/app/api/diff/route";
import { POST as scanPost } from "../src/app/api/scan/route";
import { computeCastleGeometry } from "../src/lib/elk-layout";
import {
  ALLOWED_API_HOSTS,
  ALLOWED_RAW_HOSTS,
  ScannerError,
  analyzeDebtMetrics,
  applyPrDiffToBlueprint,
  assertAllowedUrl,
  detectCircularImports,
  estimateLoc,
  extractRelativeImports,
  filterSourceTree,
  parseGitHubRepoUrl,
  resolveServerSecret,
  type GitHubTreeEntry,
  type RepoScanSummary,
} from "../src/lib/github-scanner";
import {
  buildStrictOpenAiBlueprintSchema,
  repairBlueprintDraft,
  synthesizeHeuristicBlueprint,
} from "../src/lib/llm-architect";
import {
  CastleBlueprintSchema,
  DiffApiResponseSchema,
  ScanApiResponseSchema,
  countChineseLength,
  countEnglishWords,
} from "../src/lib/schema";

function assertRectsDoNotOverlap(
  rects: Array<{ id: string; x: number; y: number; width: number; height: number }>,
  label: string,
) {
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i];
      const b = rects[j];
      const overlaps =
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y;
      assert.equal(
        overlaps,
        false,
        `${label} overlap detected between ${a.id} and ${b.id}`,
      );
    }
  }
}

async function testUrlAndSsrfGuards() {
  const valid1 = parseGitHubRepoUrl("https://github.com/vercel/next.js");
  assert.deepEqual(valid1, {
    owner: "vercel",
    repo: "next.js",
    fullName: "vercel/next.js",
    canonicalUrl: "https://github.com/vercel/next.js",
  });

  const valid2 = parseGitHubRepoUrl("https://github.com/acme-corp/legacy-shop.git/");
  assert.equal(valid2?.fullName, "acme-corp/legacy-shop");

  const invalidUrls = [
    "",
    "https://gitlab.com/owner/repo",
    "https://github.com/owner/repo/issues/1",
    "http://127.0.0.1:3000/owner/repo",
    "https://github.com/../etc/passwd",
    "https://github.com/owner/..",
    "javascript:alert(1)",
    "https://api.github.com/repos/a/b",
  ];
  for (const url of invalidUrls) {
    assert.equal(parseGitHubRepoUrl(url), null, `Expected invalid URL: ${url}`);
  }

  assert.equal(
    assertAllowedUrl("https://api.github.com/repos/a/b", ALLOWED_API_HOSTS)
      .hostname,
    "api.github.com",
  );
  assert.equal(
    assertAllowedUrl(
      "https://raw.githubusercontent.com/a/b/main/README.md",
      ALLOWED_RAW_HOSTS,
    ).hostname,
    "raw.githubusercontent.com",
  );

  for (const badTarget of [
    "http://api.github.com/repos/a/b",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost:3000/api/scan",
    "https://evil.github.com/repos/a/b",
    "https://raw.githubusercontent.com/a/b/main/x",
  ]) {
    assert.throws(
      () => assertAllowedUrl(badTarget, ALLOWED_API_HOSTS),
      (err) => err instanceof ScannerError && err.code === "INVALID_URL",
      `Expected SSRF guard to block ${badTarget}`,
    );
  }

  assert.equal(resolveServerSecret("ghp_replace_with_your_readonly_token"), undefined);
  assert.equal(resolveServerSecret("sk-replace_with_your_api_key"), undefined);
  assert.equal(resolveServerSecret("  "), undefined);
  assert.equal(resolveServerSecret("real-token-123"), "real-token-123");

  console.log("  ✓ URL parsing & SSRF host allowlist tests passed");
}

function testTreeFilteringAndCycleDetection() {
  assert.equal(estimateLoc(0), 0);
  assert.equal(estimateLoc(18000), 500);

  const entries: GitHubTreeEntry[] = [
    { path: "README.md", type: "blob", size: 1200 },
    { path: "package.json", type: "blob", size: 800 },
    { path: "pnpm-lock.yaml", type: "blob", size: 150000 },
    { path: "node_modules/lodash/index.js", type: "blob", size: 90000 },
    { path: "dist/bundle.min.js", type: "blob", size: 120000 },
    { path: ".next/server/app.js", type: "blob", size: 80000 },
    { path: "public/logo.png", type: "blob", size: 42000 },
    { path: "src/billing/paymentService.ts", type: "blob", size: 22000 },
    { path: "src/orders/orderState.ts", type: "blob", size: 7200 },
    { path: "src/auth/session.ts", type: "blob", size: 3600 },
    { path: "src/auth/session.test.ts", type: "blob", size: 1400 },
    { path: "src/core/engine.ts", type: "blob", size: 3600 },
  ];

  const filtered = filterSourceTree(entries);
  assert.equal(filtered.readmePath, "README.md");
  assert.equal(filtered.manifestPath, "package.json");
  assert.deepEqual(filtered.testFiles, ["src/auth/session.test.ts"]);
  assert.equal(filtered.sourceFiles.length, 4);
  assert.equal(filtered.sourceFiles[0].path, "src/billing/paymentService.ts");

  const debt = analyzeDebtMetrics(filtered.sourceFiles, filtered.testFiles);
  const paymentDebt = debt.find((d) => d.path === "src/billing/paymentService.ts")!;
  assert.equal(paymentDebt.isMonolith, true);
  assert.equal(paymentDebt.isUntested, true);

  const sessionDebt = debt.find((d) => d.path === "src/auth/session.ts")!;
  assert.equal(sessionDebt.testCount, 1);
  assert.equal(sessionDebt.isUntested, false);

  const coreDebt = debt.find((d) => d.path === "src/core/engine.ts")!;
  assert.equal(coreDebt.isCore, true);
  assert.equal(coreDebt.isUntested, true);

  // Relative import extraction + 2-cycle & 3-cycle detection
  const allPaths = new Set([
    "src/billing/paymentService.ts",
    "src/orders/orderState.ts",
    "src/a.ts",
    "src/b.ts",
    "src/c.ts",
  ]);
  const headers = new Map<string, string>([
    [
      "src/billing/paymentService.ts",
      `import { updateOrder } from "../orders/orderState";\nexport function charge() {}`,
    ],
    [
      "src/orders/orderState.ts",
      `const pay = require("../billing/paymentService");\nexport function updateOrder() {}`,
    ],
    ["src/a.ts", `import "./b";`],
    ["src/b.ts", `import "./c";`],
    ["src/c.ts", `import "./a";`],
  ]);

  const imports = extractRelativeImports(
    "src/billing/paymentService.ts",
    headers.get("src/billing/paymentService.ts")!,
    allPaths,
  );
  assert.deepEqual(imports, ["src/orders/orderState.ts"]);

  const cycles = detectCircularImports(headers, allPaths);
  assert.ok(
    cycles.some(
      (c) =>
        c.cycleLength === 2 &&
        ((c.from === "src/billing/paymentService.ts" &&
          c.to === "src/orders/orderState.ts") ||
          (c.from === "src/orders/orderState.ts" &&
            c.to === "src/billing/paymentService.ts")),
    ),
    "Expected 2-cycle between paymentService.ts and orderState.ts",
  );
  assert.ok(
    cycles.some((c) => c.cycleLength === 3),
    "Expected 3-cycle among src/a.ts, src/b.ts, src/c.ts",
  );

  console.log("  ✓ Tree filtering, debt analysis & circular import tests passed");
}

function testHeuristicAndRepairAndPrDiff() {
  const strictSchema = buildStrictOpenAiBlueprintSchema();
  assert.equal((strictSchema as { additionalProperties: boolean }).additionalProperties, false);
  assert.ok(
    Array.isArray((strictSchema as { required: string[] }).required) &&
      (strictSchema as { required: string[] }).required.includes("prBranchName"),
  );

  const sampleScan: RepoScanSummary = {
    repoFullName: "acme/demo-app",
    defaultBranch: "main",
    description: "Demo e-commerce service",
    language: "TypeScript",
    stars: 42,
    totalTreeEntries: 12,
    sourceFileCount: 5,
    testFileCount: 1,
    totalEstimatedLoc: 1400,
    readmeExcerpt: "# Demo App",
    manifestExcerpt: '{"name": "demo-app"}',
    topSourceFiles: [
      {
        path: "src/billing/payment.ts",
        size: 25000,
        loc: 694,
        testCount: 0,
        isCore: true,
        isMonolith: true,
        isUntested: true,
      },
      {
        path: "src/orders/order.ts",
        size: 9000,
        loc: 250,
        testCount: 0,
        isCore: true,
        isMonolith: false,
        isUntested: true,
      },
      {
        path: "src/auth/login.ts",
        size: 5000,
        loc: 139,
        testCount: 2,
        isCore: true,
        isMonolith: false,
        isUntested: false,
      },
      {
        path: "src/utils/date.ts",
        size: 3200,
        loc: 89,
        testCount: 1,
        isCore: false,
        isMonolith: false,
        isUntested: false,
      },
    ],
    circularPairs: [
      {
        from: "src/billing/payment.ts",
        to: "src/orders/order.ts",
        cycleLength: 2,
      },
    ],
    clusters: [
      {
        clusterId: "src-billing",
        directory: "src/billing",
        fileCount: 1,
        totalLoc: 694,
        testCount: 0,
        monolithCount: 1,
        untestedCount: 1,
        circularCount: 1,
        topFiles: ["src/billing/payment.ts"],
      },
      {
        clusterId: "src-orders",
        directory: "src/orders",
        fileCount: 1,
        totalLoc: 250,
        testCount: 0,
        monolithCount: 0,
        untestedCount: 1,
        circularCount: 1,
        topFiles: ["src/orders/order.ts"],
      },
      {
        clusterId: "src-auth",
        directory: "src/auth",
        fileCount: 1,
        totalLoc: 139,
        testCount: 2,
        monolithCount: 0,
        untestedCount: 0,
        circularCount: 0,
        topFiles: ["src/auth/login.ts"],
      },
    ],
    compactTreePaths: [
      "src/billing/payment.ts",
      "src/orders/order.ts",
      "src/auth/login.ts",
      "src/utils/date.ts",
    ],
    activePrDiff: null,
  };

  const heuristic = synthesizeHeuristicBlueprint(sampleScan);
  CastleBlueprintSchema.parse(heuristic);
  assert.ok(heuristic.corridors.some((c) => c.bidirectionalCircular));

  // Verify repairBlueprintDraft fixes overly long ghostRoast and missing EARS syntax
  const messyDraft = {
    repoFullName: "wrong/repo",
    defaultBranch: "master",
    prBranchName: null,
    summary: { en: "Demo summary", zh: "示例总结" },
    wings: [
      { id: "Wing Auth", title: { en: "Auth", zh: "鉴权" }, purpose: { en: "Auth", zh: "鉴权" } },
      { id: "Wing Billing", title: { en: "Billing", zh: "账单" }, purpose: { en: "Billing", zh: "账单" } },
    ],
    rooms: [
      {
        id: "Room Pay",
        wingId: "Wing Billing",
        name: { en: "Pay", zh: "支付" },
        status: "haunted",
        isNewGhostInPr: false,
        metrics: { loc: 694, testCount: 0, circularDeps: 1, files: ["src/billing/payment.ts"] },
        ghostType: "monolith",
        ghostRoast: {
          en: "word ".repeat(35),
          zh: "字".repeat(60),
        },
        kiroSpec: {
          slug: "Pay Spec!!",
          requirementsMd: "Not EARS yet",
          designMd: "Split it",
          tasksMd: "Do things",
        },
      },
      {
        id: "Room Order",
        wingId: "Wing Billing",
        name: { en: "Order", zh: "订单" },
        status: "haunted",
        isNewGhostInPr: false,
        metrics: { loc: 250, testCount: 0, circularDeps: 1, files: ["src/orders/order.ts"] },
        ghostType: "deadlock",
        ghostRoast: { en: "Stuck in loop!", zh: "陷入循环！" },
        kiroSpec: null,
      },
    ],
    corridors: [{ id: "self", source: "Room Pay", target: "Room Pay", bidirectionalCircular: false }],
  };

  const repaired = repairBlueprintDraft(messyDraft, sampleScan);
  CastleBlueprintSchema.parse(repaired);
  for (const room of repaired.rooms) {
    if (room.ghostRoast) {
      assert.ok(countEnglishWords(room.ghostRoast.en) <= 25);
      assert.ok(countChineseLength(room.ghostRoast.zh) <= 45);
    }
  }
  assert.ok(repaired.corridors.every((c) => c.source !== c.target));

  // Verify applyPrDiffToBlueprint highlights matching room
  const prApplied = applyPrDiffToBlueprint(repaired, {
    prNumber: 7,
    prTitle: "feat: express checkout",
    headRef: "feat/express-checkout",
    baseRef: "main",
    changedSourceFiles: ["src/auth/login.ts"],
    riskyFiles: [
      {
        path: "src/auth/login.ts",
        status: "modified",
        additions: 150,
        deletions: 4,
        ghostType: "monolith",
        reason: "+150 LOC added",
      },
    ],
  });
  assert.equal(prApplied.prBranchName, "feat/express-checkout");
  assert.ok(prApplied.affectedRoomIds.length >= 1);
  assert.ok(prApplied.blueprint.rooms.some((r) => r.isNewGhostInPr));

  console.log("  ✓ Heuristic synthesizer, draft repair & PR diff tests passed");
}

async function testPresetWidescreenLayouts() {
  const presetFiles = [
    "legacy-shop-api.json",
    "clean-saas-kit.json",
    "agent-workflow-hub.json",
  ];
  for (const file of presetFiles) {
    const raw = fs.readFileSync(
      path.resolve(process.cwd(), "public/presets", file),
      "utf-8",
    );
    const bp = CastleBlueprintSchema.parse(JSON.parse(raw));
    const geo = await computeCastleGeometry(bp);
    assert.ok(
      geo.bounds.width > geo.bounds.height,
      `Expected widescreen bounds for ${file}, got ${geo.bounds.width}x${geo.bounds.height}`,
    );

    const wingRects = Object.entries(geo.wings).map(([id, rect]) => ({
      id,
      ...rect,
    }));
    const roomRects = Object.entries(geo.rooms).map(([id, rect]) => ({
      id,
      x: rect.absX,
      y: rect.absY,
      width: rect.width,
      height: rect.height,
    }));

    assertRectsDoNotOverlap(wingRects, `${file} wings`);
    assertRectsDoNotOverlap(roomRects, `${file} rooms`);
  }

  console.log("  ✓ Widescreen ELK layout overlap-free checks passed for all 3 presets");
}

async function withEnvAndFetchMock(
  envPatch: Record<string, string | undefined>,
  mockFetch: typeof fetch,
  fn: () => Promise<void>,
) {
  const prevEnv = new Map<string, string | undefined>();
  for (const [k, v] of Object.entries(envPatch)) {
    prevEnv.set(k, process.env[k]);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const origFetch = globalThis.fetch;
  globalThis.fetch = mockFetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = origFetch;
    for (const [k, v] of prevEnv.entries()) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

async function testApiRouteHandlersMocked() {
  // 1. INVALID_URL
  {
    const req = new Request("http://localhost:3000/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repoUrl: "http://127.0.0.1:8080/secret/repo" }),
    });
    const res = await scanPost(req);
    assert.equal(res.status, 400);
    const parsed = ScanApiResponseSchema.parse(await res.json());
    assert.equal(parsed.ok, false);
    if (!parsed.ok) assert.equal(parsed.code, "INVALID_URL");
  }

  // 2. REPO_NOT_FOUND_OR_PRIVATE (404)
  await withEnvAndFetchMock(
    { GITHUB_TOKEN: undefined, OPENAI_API_KEY: "test-key" },
    (async () => new Response("Not Found", { status: 404 })) as typeof fetch,
    async () => {
      const req = new Request("http://localhost:3000/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl: "https://github.com/acme/private-vault" }),
      });
      const res = await scanPost(req);
      assert.equal(res.status, 404);
      const parsed = ScanApiResponseSchema.parse(await res.json());
      assert.equal(parsed.ok, false);
      if (!parsed.ok) assert.equal(parsed.code, "REPO_NOT_FOUND_OR_PRIVATE");
    },
  );

  // 3. RATE_LIMITED (429 / 403)
  await withEnvAndFetchMock(
    { GITHUB_TOKEN: undefined, OPENAI_API_KEY: "test-key" },
    (async () =>
      new Response("API rate limit exceeded", {
        status: 403,
        headers: {
          "x-ratelimit-remaining": "0",
          "retry-after": "45",
        },
      })) as typeof fetch,
    async () => {
      const req = new Request("http://localhost:3000/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl: "https://github.com/acme/throttled" }),
      });
      const res = await scanPost(req);
      assert.equal(res.status, 429);
      const parsed = ScanApiResponseSchema.parse(await res.json());
      assert.equal(parsed.ok, false);
      if (!parsed.ok) {
        assert.equal(parsed.code, "RATE_LIMITED");
        assert.equal(parsed.retryAfterSeconds, 45);
      }
    },
  );

  // Shared mock GitHub + OpenAI fetch
  const createLiveMockFetch = (): typeof fetch =>
    (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url === "https://api.github.com/repos/acme/live-castle") {
        return new Response(
          JSON.stringify({
            full_name: "acme/live-castle",
            private: false,
            default_branch: "main",
            description: "Live mocked repository",
            language: "TypeScript",
            stargazers_count: 108,
          }),
          { status: 200 },
        );
      }

      if (
        url ===
        "https://api.github.com/repos/acme/live-castle/git/trees/main?recursive=1"
      ) {
        return new Response(
          JSON.stringify({
            tree: [
              { path: "README.md", type: "blob", size: 500 },
              { path: "package.json", type: "blob", size: 400 },
              { path: "src/billing/pay.ts", type: "blob", size: 21000 },
              { path: "src/orders/order.ts", type: "blob", size: 12000 },
              { path: "src/auth/guard.ts", type: "blob", size: 5400 },
              { path: "src/infra/mailer.ts", type: "blob", size: 3200 },
              { path: "src/infra/mailer.test.ts", type: "blob", size: 1200 },
            ],
          }),
          { status: 200 },
        );
      }

      if (url.includes("/pulls?")) {
        return new Response(
          JSON.stringify([
            { number: 12, title: "feat: fast pay", head: { ref: "feat/fast-pay" } },
          ]),
          { status: 200 },
        );
      }

      if (url.includes("/compare/main...feat%2Ffast-pay")) {
        return new Response(
          JSON.stringify({
            files: [
              {
                filename: "src/auth/guard.ts",
                status: "modified",
                additions: 140,
                deletions: 5,
              },
            ],
          }),
          { status: 200 },
        );
      }

      if (url.startsWith("https://raw.githubusercontent.com/acme/live-castle/main/")) {
        if (url.endsWith("pay.ts")) {
          return new Response(`import "../orders/order";\nexport const p = 1;`, {
            status: 200,
          });
        }
        if (url.endsWith("order.ts")) {
          return new Response(`import "../billing/pay";\nexport const o = 1;`, {
            status: 200,
          });
        }
        return new Response("// stub file", { status: 200 });
      }

      if (url === "https://api.openai.com/v1/chat/completions") {
        const llmBlueprint = {
          repoFullName: "acme/live-castle",
          defaultBranch: "main",
          prBranchName: "feat/fast-pay",
          summary: {
            en: "Modular commerce API with auth, billing, orders, and mail delivery.",
            zh: "包含鉴权、支付、订单与邮件投递的模块化电商接口。",
          },
          wings: [
            {
              id: "wing-core",
              title: { en: "Wing I · Commerce Core", zh: "侧翼 I · 交易核心" },
              purpose: {
                en: "Handles billing checkout and order state machine.",
                zh: "处理支付结算与订单状态机。",
              },
            },
            {
              id: "wing-edge",
              title: { en: "Wing II · Edge & Alerts", zh: "侧翼 II · 边界与通知" },
              purpose: {
                en: "Guards routes and dispatches transactional emails.",
                zh: "负责权限守卫与异步邮件发送。",
              },
            },
          ],
          rooms: [
            {
              id: "room-pay",
              wingId: "wing-core",
              name: { en: "Payment Service", zh: "支付室" },
              status: "haunted",
              isNewGhostInPr: false,
              metrics: { loc: 583, testCount: 0, circularDeps: 1, files: ["src/billing/pay.ts"] },
              ghostType: "monolith",
              ghostRoast: {
                en: "583 lines and zero tests—I dare you to touch checkout!",
                zh: "583 行零单测还循环引用，敢动我就卡死！",
              },
              kiroSpec: {
                slug: "payment-split",
                requirementsMd:
                  "As a dev, I want payment split, so that tests pass.\nWHEN paying, THE SYSTEM SHALL run unit-tested pricing.",
                designMd: "Extract PricingEngine interface.",
                tasksMd: "- [ ] 1. Add characterization tests for pay.ts.",
              },
            },
            {
              id: "room-order",
              wingId: "wing-core",
              name: { en: "Order Ledger", zh: "订单账本" },
              status: "haunted",
              isNewGhostInPr: false,
              metrics: { loc: 333, testCount: 0, circularDeps: 1, files: ["src/orders/order.ts"] },
              ghostType: "deadlock",
              ghostRoast: {
                en: "Locked in a circular dance with Payment Service!",
                zh: "我和支付室互相 import 锁死啦！",
              },
              kiroSpec: {
                slug: "order-decouple",
                requirementsMd:
                  "As a dev, I want order decoupled, so that cycles vanish.\nWHEN order updates, THE SYSTEM SHALL emit domain events.",
                designMd: "Emit OrderUpdatedEvent.",
                tasksMd: "- [ ] 1. Add unit tests for order state.",
              },
            },
            {
              id: "room-guard",
              wingId: "wing-edge",
              name: { en: "Auth Guard", zh: "权限守卫" },
              status: "healthy",
              isNewGhostInPr: false,
              metrics: { loc: 150, testCount: 2, circularDeps: 0, files: ["src/auth/guard.ts"] },
              ghostType: null,
              ghostRoast: null,
              kiroSpec: null,
            },
            {
              id: "room-mailer",
              wingId: "wing-edge",
              name: { en: "Mailer Tower", zh: "邮件钟楼" },
              status: "healthy",
              isNewGhostInPr: false,
              metrics: { loc: 89, testCount: 1, circularDeps: 0, files: ["src/infra/mailer.ts"] },
              ghostType: null,
              ghostRoast: null,
              kiroSpec: null,
            },
          ],
          corridors: [
            {
              id: "c1",
              source: "room-pay",
              target: "room-order",
              bidirectionalCircular: true,
            },
          ],
        };

        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(llmBlueprint) } }],
          }),
          { status: 200 },
        );
      }

      return new Response("Unexpected URL in mock", { status: 500 });
    }) as typeof fetch;

  // 4. LLM_UNAVAILABLE when OPENAI_API_KEY / DEEPSEEK_API_KEY is unset/placeholder in strict mode
  await withEnvAndFetchMock(
    {
      GITHUB_TOKEN: undefined,
      OPENAI_API_KEY: "sk-replace_with_your_api_key",
      DEEPSEEK_API_KEY: undefined,
      LLM_BASE_URL: undefined,
      ENABLE_HEURISTIC_FALLBACK: undefined,
    },
    createLiveMockFetch(),
    async () => {
      const req = new Request("http://localhost:3000/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl: "https://github.com/acme/live-castle" }),
      });
      const res = await scanPost(req);
      assert.equal(res.status, 503);
      const parsed = ScanApiResponseSchema.parse(await res.json());
      assert.equal(parsed.ok, false);
      if (!parsed.ok) assert.equal(parsed.code, "LLM_UNAVAILABLE");
    },
  );

  // 5. Full mocked LLM scan + circular corridor + PR diff highlighting
  await withEnvAndFetchMock(
    {
      GITHUB_TOKEN: undefined,
      OPENAI_API_KEY: "sk-live-mock-token-999999999999",
      LLM_BASE_URL: "https://api.openai.com/v1",
      LLM_MODEL: "gpt-4o-mini",
    },
    createLiveMockFetch(),
    async () => {
      const req = new Request("http://localhost:3000/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoUrl: "https://github.com/acme/live-castle",
          includePrDiff: true,
        }),
      });
      const res = await scanPost(req);
      assert.equal(res.status, 200);
      const parsed = ScanApiResponseSchema.parse(await res.json());
      assert.equal(parsed.ok, true);
      if (parsed.ok) {
        assert.equal(parsed.source, "live");
        assert.equal(parsed.blueprint.prBranchName, "feat/fast-pay");
        assert.ok(parsed.blueprint.corridors.some((c) => c.bidirectionalCircular));
        assert.ok(parsed.blueprint.rooms.some((r) => r.id === "room-guard" && r.isNewGhostInPr));

        // 6. Test POST /api/diff directly on a clean blueprint without PR annotations
        const cleanBlueprint = {
          ...parsed.blueprint,
          prBranchName: undefined,
          rooms: parsed.blueprint.rooms.map((r) =>
            r.id === "room-guard"
              ? {
                  ...r,
                  isNewGhostInPr: false,
                  ghostType: null,
                  ghostRoast: null,
                  kiroSpec: null,
                }
              : r,
          ),
        };
        const diffReq = new Request("http://localhost:3000/api/diff", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repoUrl: "https://github.com/acme/live-castle",
            blueprint: cleanBlueprint,
          }),
        });
        const diffRes = await diffPost(diffReq);
        assert.equal(diffRes.status, 200);
        const diffParsed = DiffApiResponseSchema.parse(await diffRes.json());
        assert.equal(diffParsed.ok, true);
        if (diffParsed.ok) {
          assert.equal(diffParsed.hasOpenPr, true);
          assert.equal(diffParsed.prBranchName, "feat/fast-pay");
          assert.ok(diffParsed.affectedRoomIds.includes("room-guard"));
        }
      }
    },
  );

  // 7. Heuristic fallback mode when OPENAI_API_KEY is unset
  await withEnvAndFetchMock(
    { GITHUB_TOKEN: undefined, OPENAI_API_KEY: undefined },
    createLiveMockFetch(),
    async () => {
      const req = new Request("http://localhost:3000/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoUrl: "https://github.com/acme/live-castle",
          fallbackMode: "heuristic",
        }),
      });
      const res = await scanPost(req);
      assert.equal(res.status, 200);
      const parsed = ScanApiResponseSchema.parse(await res.json());
      assert.equal(parsed.ok, true);
    },
  );

  console.log("  ✓ /api/scan & /api/diff route handler integration tests passed");
}

async function testOptionalLivePublicRepoSmoke() {
  const prevHeuristic = process.env.ENABLE_HEURISTIC_FALLBACK;
  const prevOpenAi = process.env.OPENAI_API_KEY;
  process.env.ENABLE_HEURISTIC_FALLBACK = "true";
  delete process.env.OPENAI_API_KEY;

  try {
    const req = new Request("http://localhost:3000/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        repoUrl: "https://github.com/sindresorhus/is-plain-obj",
        fallbackMode: "heuristic",
        includePrDiff: false,
      }),
    });
    const res = await scanPost(req);
    const parsed = ScanApiResponseSchema.parse(await res.json());
    if (parsed.ok) {
      console.log(
        `  ✓ Live GitHub smoke test passed (sindresorhus/is-plain-obj in ${parsed.scanDurationMs}ms, ${parsed.blueprint.rooms.length} rooms)`,
      );
    } else {
      console.log(
        `  ℹ Live GitHub smoke test returned structured fallback (${parsed.code}) — schema valid`,
      );
    }
  } catch (err) {
    console.log(
      `  ℹ Live GitHub smoke test skipped (${err instanceof Error ? err.message : String(err)})`,
    );
  } finally {
    if (prevHeuristic === undefined) delete process.env.ENABLE_HEURISTIC_FALLBACK;
    else process.env.ENABLE_HEURISTIC_FALLBACK = prevHeuristic;
    if (prevOpenAi !== undefined) process.env.OPENAI_API_KEY = prevOpenAi;
  }
}

async function main() {
  console.log("🧪 Running Sprint 3 verification suite...");
  await testUrlAndSsrfGuards();
  testTreeFilteringAndCycleDetection();
  testHeuristicAndRepairAndPrDiff();
  await testPresetWidescreenLayouts();
  await testApiRouteHandlersMocked();
  await testOptionalLivePublicRepoSmoke();
  console.log("🏆 Sprint 3 verification suite completed!");
}

main().catch((err) => {
  console.error("❌ Sprint 3 test suite failed:", err);
  process.exit(1);
});
