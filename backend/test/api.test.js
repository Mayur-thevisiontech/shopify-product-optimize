import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createProductCatalogService } from "../src/services/productCatalogService.js";

const EXPECTED_CSP =
  "frame-ancestors https://admin.shopify.com https://*.myshopify.com;";

describe("REST API routes (mock mode)", () => {
  let server;
  let baseUrl;

  before(async () => {
    const config = loadConfig({});
    const catalogService = createProductCatalogService({ config });
    const app = createApp({ config, catalogService, staticDir: null });
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("GET /api/health returns ok in mock mode with null storeDomain and embedded CSP", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("access-control-allow-origin"), "*");
    assert.equal(res.headers.get("content-security-policy"), EXPECTED_CSP);
    assert.equal(res.headers.get("x-frame-options"), null);
    const body = await res.json();
    assert.equal(body.status, "ok");
    assert.equal(body.mode, "mock");
    assert.equal(body.shopifyConfigured, false);
    assert.equal(body.storeDomain, null);
    assert.equal(body.canWriteProducts, true);
    assert.equal(body.canWriteFiles, true);
    assert.deepEqual(body.grantedScopes, [
      "read_products",
      "write_products",
      "write_files",
    ]);
    assert.equal(body.adminAccessToken, undefined);
  });

  it("OPTIONS preflight allows PATCH and POST methods", async () => {
    const res = await fetch(`${baseUrl}/api/products/prod_1006/seo`, {
      method: "OPTIONS",
    });
    assert.equal(res.status, 204);
    assert.match(res.headers.get("access-control-allow-methods") || "", /PATCH/);
    assert.match(res.headers.get("access-control-allow-methods") || "", /POST/);
  });

  it("POST /api/products/seo/bulk-update validates batch shape (400) and applies mock batch with error isolation", async () => {
    const emptyRes = await fetch(`${baseUrl}/api/products/seo/bulk-update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ updates: [] }),
    });
    assert.equal(emptyRes.status, 400);
    assert.equal((await emptyRes.json()).error.code, "BAD_REQUEST");

    const tooManyRes = await fetch(`${baseUrl}/api/products/seo/bulk-update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        updates: Array.from({ length: 251 }, (_, i) => ({
          id: `prod_${i}`,
          title: "Valid Title Thirty Characters Long",
        })),
      }),
    });
    assert.equal(tooManyRes.status, 400);

    const missingIdRes = await fetch(`${baseUrl}/api/products/seo/bulk-update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ updates: [{ title: "Missing product id" }] }),
    });
    assert.equal(missingIdRes.status, 400);

    const bulkRes = await fetch(`${baseUrl}/api/products/seo/bulk-update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        updates: [
          {
            id: "prod_1008",
            title: "Compact Waterproof Mini Bluetooth Speaker in Teal",
            descriptionHtml:
              "<p>Take punchy 360-degree sound anywhere with this pocket-sized Bluetooth 5.3 speaker built with IP67 waterproof protection and 12-hour battery life.</p><ul><li>USB-C fast charging</li><li>Braided clip loop for travel</li></ul>",
          },
          {
            id: "prod_does_not_exist",
            title: "Should Fail Isolated Without Stopping Batch",
          },
          {
            id: "prod_1009",
            title: "Organic Bamboo Cutting Board Set with Juice Grooves",
          },
        ],
      }),
    });
    assert.equal(bulkRes.status, 200);
    const body = await bulkRes.json();
    assert.equal(body.source, "mock");
    assert.equal(body.appliedTo, "mock");
    assert.equal(body.total, 3);
    assert.equal(body.succeeded, 2);
    assert.equal(body.failed, 1);
    assert.equal(body.results[0].ok, true);
    assert.equal(body.results[0].product.score, 100);
    assert.equal(body.results[0].product.status, "pass");
    assert.equal(body.results[1].ok, false);
    assert.equal(body.results[1].error.code, "NOT_FOUND");
    assert.equal(body.results[2].ok, true);
    assert.equal(body.results[2].product.checks.title.status, "pass");

    // Verify mock persistence
    const persisted = await (await fetch(`${baseUrl}/api/products/prod_1008/seo`)).json();
    assert.equal(persisted.product.score, 100);
  });

  it("PATCH /api/products/:id/seo validates input and rejects unsafe HTML", async () => {
    const emptyRes = await fetch(`${baseUrl}/api/products/prod_1006/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(emptyRes.status, 400);
    assert.equal((await emptyRes.json()).error.code, "BAD_REQUEST");

    const blankTitleRes = await fetch(`${baseUrl}/api/products/prod_1006/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "   " }),
    });
    assert.equal(blankTitleRes.status, 400);

    const longTitleRes = await fetch(`${baseUrl}/api/products/prod_1006/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "A".repeat(256) }),
    });
    assert.equal(longTitleRes.status, 400);

    const scriptRes = await fetch(`${baseUrl}/api/products/prod_1006/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ descriptionHtml: "<p>Safe</p><script>alert(1)</script>" }),
    });
    assert.equal(scriptRes.status, 400);
    assert.match((await scriptRes.json()).error.message, /script/i);

    const styleRes = await fetch(`${baseUrl}/api/products/prod_1006/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ descriptionHtml: "<style>body{display:none}</style><p>Hi</p>" }),
    });
    assert.equal(styleRes.status, 400);

    const malformedRes = await fetch(`${baseUrl}/api/products/prod_1006/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    assert.equal(malformedRes.status, 400);
    assert.equal((await malformedRes.json()).error.code, "BAD_REQUEST");
  });

  it("PATCH /api/products/:id/seo updates mock product in memory and re-scores", async () => {
    const before = await (await fetch(`${baseUrl}/api/products/prod_1006/seo`)).json();
    const newTitle = "Stonewashed Belgian Flax Linen Throw Blanket in Oat";
    const newDesc =
      "<p>Crafted from 100% European flax linen and stone-washed for immediate softness, this breathable throw blanket brings effortless texture to sofas, beds, and reading chairs.</p><ul><li>Pre-washed for a relaxed drape</li><li>Naturally thermoregulating year-round weave</li></ul>";

    const patchRes = await fetch(`${baseUrl}/api/products/prod_1006/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle, descriptionHtml: newDesc }),
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.source, "mock");
    assert.equal(patched.appliedTo, "mock");
    assert.equal(patched.product.title, newTitle);
    assert.equal(patched.product.checks.title.status, "pass");
    assert.equal(patched.product.checks.description.status, "pass");
    assert.ok(patched.product.score > before.product.score);

    // Subsequent GET reflects the updated mock product
    const afterRes = await (await fetch(`${baseUrl}/api/products/prod_1006/seo`)).json();
    assert.equal(afterRes.product.title, newTitle);

    const missingRes = await fetch(`${baseUrl}/api/products/prod_missing/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Valid Product Title With Optimal Length" }),
    });
    assert.equal(missingRes.status, 404);
  });

  it("PATCH /api/products/:id/seo validates and saves image altText in mock mode", async () => {
    const emptyImgs = await fetch(`${baseUrl}/api/products/prod_1007/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: [] }),
    });
    assert.equal(emptyImgs.status, 400);

    const longAlt = await fetch(`${baseUrl}/api/products/prod_1007/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: [{ id: "img_1007_2", altText: "X".repeat(513) }] }),
    });
    assert.equal(longAlt.status, 400);

    const wrongImg = await fetch(`${baseUrl}/api/products/prod_1007/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: [{ id: "not_on_product", altText: "Side view" }] }),
    });
    assert.equal(wrongImg.status, 400);

    const okRes = await fetch(`${baseUrl}/api/products/prod_1007/seo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        images: [
          {
            id: "img_1007_2",
            altText: "Back panel view of black trail running pack with breathable mesh harness",
          },
          {
            id: "img_1007_3",
            altText: "Close-up of zippered hydration vest pocket on trail running backpack",
          },
        ],
      }),
    });
    assert.equal(okRes.status, 200);
    const body = await okRes.json();
    assert.equal(body.product.checks.images.missingCount, 0);
    assert.equal(body.product.checks.images.status, "pass");
    assert.equal(body.product.checks.images.score, 30);
  });

  it("GET /api/seo/summary returns aggregate KPIs", async () => {
    const res = await fetch(`${baseUrl}/api/seo/summary`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.source, "mock");
    assert.equal(body.totalProducts, 12);
    assert.equal(
      body.statusCounts.pass + body.statusCounts.warning + body.statusCounts.fail,
      12
    );
    assert.ok(body.checkStatusCounts.title);
    assert.ok(body.checkStatusCounts.description);
    assert.ok(body.checkStatusCounts.images);
    assert.ok(Array.isArray(body.topIssues));
  });

  it("GET /api/products/seo supports filtering, search, sorting, and pagination", async () => {
    const res = await fetch(
      `${baseUrl}/api/products/seo?status=warning,fail&issue=alt&sort=score_asc&page=1&limit=4`
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.source, "mock");
    assert.deepEqual(body.filters.status, ["warning", "fail"]);
    assert.equal(body.filters.issue, "alt");
    assert.equal(body.pagination.page, 1);
    assert.equal(body.pagination.limit, 4);
    assert.ok(body.items.length > 0 && body.items.length <= 4);

    const searchRes = await fetch(`${baseUrl}/api/products/seo?search=walnut`);
    assert.equal(searchRes.status, 200);
    const searchBody = await searchRes.json();
    assert.equal(searchBody.pagination.total, 1);
    assert.equal(searchBody.items[0].id, "prod_1005");
  });

  it("GET /api/products/seo returns 400 on invalid query params", async () => {
    const res = await fetch(`${baseUrl}/api/products/seo?status=unknown`);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error.code, "BAD_REQUEST");
  });

  it("GET /api/products/:id/seo supports short id and URL-encoded shopifyId", async () => {
    const res = await fetch(`${baseUrl}/api/products/prod_1005/seo`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.source, "mock");
    assert.equal(body.product.id, "prod_1005");
    assert.equal(body.product.score, 90);
    assert.equal(body.product.status, "warning");
    assert.equal(body.product.checks.images.score, 20);
    assert.equal(body.product.checks.images.missingAltImages.length, 1);
    assert.ok(body.product.descriptionHtml.includes("<p>"));
    assert.ok(body.product.descriptionText.length >= 150);

    const gid = encodeURIComponent("gid://shopify/Product/8429103847105");
    const gidRes = await fetch(`${baseUrl}/api/products/${gid}/seo`);
    assert.equal(gidRes.status, 200);
    const gidBody = await gidRes.json();
    assert.equal(gidBody.product.id, "prod_1005");
  });

  it("returns 404 JSON envelope for unknown product and unknown route", async () => {
    const prodRes = await fetch(`${baseUrl}/api/products/prod_does_not_exist/seo`);
    assert.equal(prodRes.status, 404);
    const prodBody = await prodRes.json();
    assert.equal(prodBody.error.code, "NOT_FOUND");

    const routeRes = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(routeRes.status, 404);
    const routeBody = await routeRes.json();
    assert.equal(routeBody.error.code, "NOT_FOUND");
  });
});

describe("Single-origin embedded mode (Shopify storeDomain + static/SPA serving)", () => {
  let server;
  let baseUrl;
  let tmpStaticDir;

  before(async () => {
    tmpStaticDir = fs.mkdtempSync(path.join(os.tmpdir(), "optiproduct-dist-"));
    fs.mkdirSync(path.join(tmpStaticDir, "assets"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpStaticDir, "index.html"),
      '<!doctype html><html><head><meta name="shopify-api-key" content="08edd74c3cf3daf5600000850f24eadc" /><!--shopify-app-bridge-script--></head><body><div id="root">OptiProduct SPA</div><script type="module" src="/assets/app.js"></script></body></html>'
    );
    fs.writeFileSync(
      path.join(tmpStaticDir, "assets", "app.js"),
      "console.log('optiproduct');"
    );

    const config = loadConfig({
      SHOPIFY_STORE_DOMAIN: "design-test-amar-joshi.myshopify.com",
      SHOPIFY_ADMIN_ACCESS_TOKEN: "dummy-test-token-never-exposed",
    });
    const fakeShopifyClient = {
      fetchProducts: async () => [],
      fetchAccessScopes: async () => ["read_products"],
      updateProductSeo: async () => {
        throw new Error("Should not be called without write_products scope");
      },
    };
    const catalogService = createProductCatalogService({
      config,
      shopifyClient: fakeShopifyClient,
    });
    const app = createApp({ config, catalogService, staticDir: tmpStaticDir });

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (tmpStaticDir && fs.existsSync(tmpStaticDir)) {
      fs.rmSync(tmpStaticDir, { recursive: true, force: true });
    }
  });

  it("GET /api/health exposes storeDomain only (never tokens) in shopify mode", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-security-policy"), EXPECTED_CSP);
    assert.equal(res.headers.get("x-frame-options"), null);
    const body = await res.json();
    assert.equal(body.mode, "shopify");
    assert.equal(body.shopifyConfigured, true);
    assert.equal(body.storeDomain, "design-test-amar-joshi.myshopify.com");
    assert.equal(body.canWriteProducts, false);
    assert.equal(body.canWriteFiles, false);
    assert.deepEqual(body.grantedScopes, ["read_products"]);
    assert.ok(!JSON.stringify(body).includes("dummy-test-token"));
  });

  it("serves index.html on /, static assets, and SPA fallback with CSP headers", async () => {
    const rootRes = await fetch(`${baseUrl}/?shop=design-test-amar-joshi.myshopify.com`);
    assert.equal(rootRes.status, 200);
    assert.equal(rootRes.headers.get("content-security-policy"), EXPECTED_CSP);
    assert.equal(rootRes.headers.get("x-frame-options"), null);
    assert.ok((await rootRes.text()).includes("OptiProduct SPA"));

    const assetRes = await fetch(`${baseUrl}/assets/app.js`);
    assert.equal(assetRes.status, 200);
    assert.equal(assetRes.headers.get("content-security-policy"), EXPECTED_CSP);
    assert.ok((await assetRes.text()).includes("optiproduct"));

    const spaRes = await fetch(`${baseUrl}/products/audit-view`);
    assert.equal(spaRes.status, 200);
    assert.equal(spaRes.headers.get("content-security-policy"), EXPECTED_CSP);
    assert.ok((await spaRes.text()).includes("OptiProduct SPA"));
  });

  it("injects synchronous first-script App Bridge ONLY for iframe or ?embedded=1", async () => {
    const appBridgeTag =
      '<script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>';

    // Top-level non-embedded launch -> NO App Bridge script (prevents reload loop)
    const topRes = await fetch(`${baseUrl}/?shop=design-test-amar-joshi.myshopify.com`);
    assert.equal(topRes.status, 200);
    assert.match(topRes.headers.get("vary") || "", /Sec-Fetch-Dest/i);
    assert.match(topRes.headers.get("cache-control") || "", /no-store/i);
    const topHtml = await topRes.text();
    assert.ok(!topHtml.includes("app-bridge.js"));
    assert.ok(!topHtml.includes("<!--shopify-app-bridge-script-->"));

    // ?embedded=1 launch -> synchronous App Bridge MUST be the very first <script>
    const embRes = await fetch(`${baseUrl}/?embedded=1&shop=design-test-amar-joshi.myshopify.com`);
    assert.equal(embRes.status, 200);
    const embHtml = await embRes.text();
    assert.ok(embHtml.includes(appBridgeTag));
    const firstScriptIdx = embHtml.search(/<script\b/i);
    assert.equal(firstScriptIdx, embHtml.indexOf(appBridgeTag));

    // Sec-Fetch-Dest: iframe -> synchronous App Bridge MUST be the very first <script>
    const iframeRes = await fetch(`${baseUrl}/products/audit`, {
      headers: { "Sec-Fetch-Dest": "iframe" },
    });
    assert.equal(iframeRes.status, 200);
    const iframeHtml = await iframeRes.text();
    assert.ok(iframeHtml.includes(appBridgeTag));
    assert.equal(iframeHtml.search(/<script\b/i), iframeHtml.indexOf(appBridgeTag));
  });

  it("keeps unknown /api/* routes returning JSON 404 instead of SPA HTML", async () => {
    const res = await fetch(`${baseUrl}/api/missing-endpoint`);
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type") || "", /application\/json/i);
    assert.equal(res.headers.get("content-security-policy"), EXPECTED_CSP);
    const body = await res.json();
    assert.equal(body.error.code, "NOT_FOUND");
    assert.equal(body.error.message, "Route 'GET /api/missing-endpoint' was not found.");
  });
});

describe("Shopify write_products scope gating & live PATCH flow (mocked GraphQL)", () => {
  async function startMockedShopifyApp(shopifyClient) {
    const config = loadConfig({
      SHOPIFY_STORE_DOMAIN: "design-test-amar-joshi.myshopify.com",
      SHOPIFY_ADMIN_ACCESS_TOKEN: "dummy-never-exposed",
    });
    const catalogService = createProductCatalogService({ config, shopifyClient });
    const app = createApp({ config, catalogService, staticDir: null });
    let server;
    let baseUrl;
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
    return {
      baseUrl,
      close: () => new Promise((resolve) => server.close(resolve)),
    };
  }

  it("returns 403 MISSING_WRITE_SCOPE without calling productUpdate when read-only", async () => {
    let mutationCalls = 0;
    const srv = await startMockedShopifyApp({
      fetchProducts: async () => [],
      fetchAccessScopes: async () => ["read_products"],
      updateProductSeo: async () => {
        mutationCalls += 1;
        return null;
      },
    });
    try {
      const res = await fetch(`${srv.baseUrl}/api/products/101/seo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New Valid Product Title Thirty Five Chars" }),
      });
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.error.code, "MISSING_WRITE_SCOPE");
      assert.equal(mutationCalls, 0);
    } finally {
      await srv.close();
    }
  });

  it("updates product via mocked GraphQL, updates cache, re-scores, and maps userErrors to 422", async () => {
    const { AppError } = await import("../src/errors.js");
    const productFixture = {
      id: "101",
      shopifyId: "gid://shopify/Product/101",
      title: "Short Mug",
      handle: "short-mug",
      vendor: "Kiln",
      productType: "Drinkware",
      productStatus: "ACTIVE",
      updatedAt: "2026-12-30T00:00:00.000Z",
      descriptionHtml: "<p>Too short.</p>",
      images: [
        {
          id: "img1",
          url: "https://cdn.shopify.com/demo/mug.jpg",
          altText: "Hand-glazed speckled stoneware coffee mug",
          position: 1,
        },
      ],
    };

    const srv = await startMockedShopifyApp({
      fetchProducts: async () => [productFixture],
      fetchAccessScopes: async () => ["read_products", "write_products"],
      updateProductSeo: async ({ shopifyId, title, descriptionHtml }) => {
        if (title === "TRIGGER_USER_ERROR") {
          throw new AppError(422, "SHOPIFY_USER_ERROR", "Handle invalid", [
            { field: ["title"], message: "Handle invalid" },
          ]);
        }
        return {
          id: shopifyId,
          title: title ?? productFixture.title,
          descriptionHtml: descriptionHtml ?? productFixture.descriptionHtml,
          updatedAt: "2026-12-31T08:55:00.000Z",
        };
      },
    });

    try {
      const health = await (await fetch(`${srv.baseUrl}/api/health`)).json();
      assert.equal(health.canWriteProducts, true);
      assert.deepEqual(health.grantedScopes, ["read_products", "write_products"]);

      const newTitle = "Hand-Glazed Speckled Stoneware Coffee Mug 12oz";
      const newDesc =
        "<p>Thrown from durable stoneware clay with a satin mineral glaze, this 12oz everyday coffee mug retains heat well and feels balanced in the hand.</p><ul><li>Dishwasher and microwave safe</li><li>Wide ergonomic handle</li></ul>";

      const patchRes = await fetch(`${srv.baseUrl}/api/products/101/seo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle, descriptionHtml: newDesc }),
      });
      assert.equal(patchRes.status, 200);
      const patched = await patchRes.json();
      assert.equal(patched.source, "shopify");
      assert.equal(patched.appliedTo, "shopify");
      assert.equal(patched.product.title, newTitle);
      assert.equal(patched.product.score, 100);
      assert.equal(patched.product.status, "pass");

      // Cached GET reflects update without refetching
      const getRes = await (await fetch(`${srv.baseUrl}/api/products/101/seo`)).json();
      assert.equal(getRes.product.title, newTitle);
      assert.equal(getRes.product.score, 100);

      // userErrors mapped to 422
      const errRes = await fetch(`${srv.baseUrl}/api/products/101/seo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "TRIGGER_USER_ERROR" }),
      });
      assert.equal(errRes.status, 422);
      assert.equal((await errRes.json()).error.code, "SHOPIFY_USER_ERROR");
    } finally {
      await srv.close();
    }
  });

  it("returns 403 MISSING_WRITE_SCOPE for image alt edits when write_files is absent (without mutating title)", async () => {
    let productMutations = 0;
    let fileMutations = 0;
    const srv = await startMockedShopifyApp({
      fetchProducts: async () => [],
      fetchAccessScopes: async () => ["read_products", "write_products"],
      updateProductSeo: async () => {
        productMutations += 1;
        return null;
      },
      updateImageAltTexts: async () => {
        fileMutations += 1;
        return [];
      },
    });
    try {
      const health = await (await fetch(`${srv.baseUrl}/api/health`)).json();
      assert.equal(health.canWriteProducts, true);
      assert.equal(health.canWriteFiles, false);

      const res = await fetch(`${srv.baseUrl}/api/products/101/seo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Valid Updated Title With Thirty Five Chars",
          images: [{ id: "24034948153531", altText: "Descriptive alt text" }],
        }),
      });
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.error.code, "MISSING_WRITE_SCOPE");
      assert.deepEqual(body.error.details.missingScopes, ["write_files"]);
      assert.equal(productMutations, 0);
      assert.equal(fileMutations, 0);
    } finally {
      await srv.close();
    }
  });

  it("saves both title and image alt text via MediaImage GIDs and reports partial failure details", async () => {
    const { AppError } = await import("../src/errors.js");
    const productFixture = {
      id: "101",
      shopifyId: "gid://shopify/Product/101",
      title: "Short Bag",
      handle: "short-bag",
      vendor: "Studio",
      productType: "Bags",
      productStatus: "ACTIVE",
      updatedAt: "2026-12-30T00:00:00.000Z",
      descriptionHtml:
        "<p>Handcrafted durable gallery canvas tote bag designed for daily commuting, studio supplies, and weekend market trips with reinforced stitched handles and interior slip pocket.</p>",
      images: [
        {
          id: "24034948153531",
          mediaId: "gid://shopify/MediaImage/24034948153531",
          url: "https://cdn.shopify.com/demo/bag.jpg",
          altText: "",
          position: 1,
        },
      ],
    };

    const srv = await startMockedShopifyApp({
      fetchProducts: async () => [productFixture],
      fetchAccessScopes: async () => [
        "read_products",
        "write_products",
        "write_files",
      ],
      updateProductSeo: async ({ shopifyId, title }) => ({
        id: shopifyId,
        title: title ?? productFixture.title,
        descriptionHtml: productFixture.descriptionHtml,
        updatedAt: "2026-12-31T09:02:00.000Z",
      }),
      updateImageAltTexts: async ({ updates }) => {
        if (updates[0].altText === "FAIL_IMAGE") {
          throw new AppError(422, "SHOPIFY_USER_ERROR", "File locked", [
            { field: ["files", "0", "id"], message: "File locked" },
          ]);
        }
        return updates.map((u) => ({ id: u.mediaId, alt: u.altText }));
      },
    });

    try {
      const okRes = await fetch(`${srv.baseUrl}/api/products/101/seo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Gallery Canvas Wrap Tote Bag in Natural Ecru",
          images: [
            {
              id: "24034948153531",
              altText: "Natural ecru gallery canvas wrap tote bag front view",
            },
          ],
        }),
      });
      assert.equal(okRes.status, 200);
      const okBody = await okRes.json();
      assert.equal(okBody.product.score, 100);
      assert.equal(okBody.product.status, "pass");
      assert.equal(
        okBody.product.checks.images.items[0].mediaId,
        "gid://shopify/MediaImage/24034948153531"
      );
      assert.equal(okBody.product.checks.images.missingCount, 0);

      // Partial failure when productUpdate succeeds and fileUpdate fails
      const partialRes = await fetch(`${srv.baseUrl}/api/products/101/seo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Updated Gallery Canvas Wrap Tote Bag Natural",
          images: [
            {
              id: "gid://shopify/MediaImage/24034948153531",
              altText: "FAIL_IMAGE",
            },
          ],
        }),
      });
      assert.equal(partialRes.status, 422);
      const partialBody = await partialRes.json();
      assert.equal(partialBody.error.code, "SHOPIFY_USER_ERROR");
      assert.equal(partialBody.error.details.productUpdated, true);
      assert.equal(partialBody.error.details.failedStep, "images");

      // Title saved before failure is reflected in cache
      const cached = await (await fetch(`${srv.baseUrl}/api/products/101/seo`)).json();
      assert.equal(
        cached.product.title,
        "Updated Gallery Canvas Wrap Tote Bag Natural"
      );
    } finally {
      await srv.close();
    }
  });

  it("bulk-update checks ALL scopes upfront (0 mutations if missing) and retries throttled items", async () => {
    const { AppError } = await import("../src/errors.js");

    // 1. Missing write_files on batch -> 403 before mutating ANY item
    let mutationCalls = 0;
    const readOnlySrv = await startMockedShopifyApp({
      fetchProducts: async () => [],
      fetchAccessScopes: async () => ["read_products", "write_products"],
      updateProductSeo: async () => {
        mutationCalls += 1;
        return null;
      },
      updateImageAltTexts: async () => {
        mutationCalls += 1;
        return [];
      },
    });
    try {
      const res = await fetch(`${readOnlySrv.baseUrl}/api/products/seo/bulk-update`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updates: [
            { id: "101", title: "Valid Product Title With Optimal Length" },
            { id: "102", images: [{ id: "24034948153531", altText: "Alt text" }] },
          ],
        }),
      });
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.error.code, "MISSING_WRITE_SCOPE");
      assert.deepEqual(body.error.details.missingScopes, ["write_files"]);
      assert.equal(mutationCalls, 0);
    } finally {
      await readOnlySrv.close();
    }

    // 2. Throttle retry succeeds on attempt 2, isolates failure on item 2, updates cache
    let item1Attempts = 0;
    const product1 = {
      id: "201",
      shopifyId: "gid://shopify/Product/201",
      title: "Old Lamp",
      handle: "old-lamp",
      vendor: "Studio",
      productType: "Lighting",
      productStatus: "ACTIVE",
      updatedAt: "2026-12-30T00:00:00.000Z",
      descriptionHtml:
        "<p>Sculpted from solid brushed brass with a warm linen shade, this bedside table lamp delivers soft glare-free illumination for desks, nightstands, and reading corners.</p>",
      images: [
        {
          id: "24034948153531",
          mediaId: "gid://shopify/MediaImage/24034948153531",
          url: "https://cdn.shopify.com/demo/lamp.jpg",
          altText: "Brushed brass bedside table lamp with linen shade",
          position: 1,
        },
      ],
    };

    const config = loadConfig({
      SHOPIFY_STORE_DOMAIN: "design-test-amar-joshi.myshopify.com",
      SHOPIFY_ADMIN_ACCESS_TOKEN: "dummy-never-exposed",
    });
    const backoffDelays = [];
    const catalogService = createProductCatalogService({
      config,
      retryDelayMs: 5,
      maxThrottleRetries: 2,
      sleepFn: async (ms) => {
        backoffDelays.push(ms);
      },
      shopifyClient: {
        fetchProducts: async () => [product1],
        fetchAccessScopes: async () => [
          "read_products",
          "write_products",
          "write_files",
        ],
        updateProductSeo: async ({ shopifyId, title }) => {
          item1Attempts += 1;
          if (item1Attempts === 1) {
            throw new AppError(502, "SHOPIFY_API_ERROR", "THROTTLED", {
              status: 429,
            });
          }
          return {
            id: shopifyId,
            title,
            descriptionHtml: product1.descriptionHtml,
            updatedAt: "2026-12-31T09:25:00.000Z",
          };
        },
      },
    });
    const app = createApp({ config, catalogService, staticDir: null });
    let retryServer;
    let retryBaseUrl;
    await new Promise((resolve) => {
      retryServer = app.listen(0, () => {
        retryBaseUrl = `http://127.0.0.1:${retryServer.address().port}`;
        resolve();
      });
    });

    try {
      const bulkRes = await fetch(`${retryBaseUrl}/api/products/seo/bulk-update`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updates: [
            { id: "201", title: "Minimalist Brushed Brass Bedside Table Lamp" },
            { id: "999", title: "Missing Product Should Be Isolated Here" },
          ],
        }),
      });
      assert.equal(bulkRes.status, 200);
      const body = await bulkRes.json();
      assert.equal(body.source, "shopify");
      assert.equal(body.appliedTo, "shopify");
      assert.equal(body.total, 2);
      assert.equal(body.succeeded, 1);
      assert.equal(body.failed, 1);
      assert.equal(item1Attempts, 2);
      assert.deepEqual(backoffDelays, [5]);
      assert.equal(body.results[0].ok, true);
      assert.equal(body.results[0].product.score, 100);
      assert.equal(body.results[1].ok, false);
      assert.equal(body.results[1].error.code, "NOT_FOUND");
    } finally {
      await new Promise((resolve) => retryServer.close(resolve));
    }
  });
});
