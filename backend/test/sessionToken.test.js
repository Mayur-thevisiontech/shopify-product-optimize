import crypto from "node:crypto";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";
import { createProductCatalogService } from "../src/services/productCatalogService.js";
import {
  createTokenExchangeClient,
  verifyShopifySessionToken,
} from "../src/shopify/sessionToken.js";

function signJwt(payload, secret, alg = "HS256") {
  const headerB64 = Buffer.from(JSON.stringify({ alg, typ: "JWT" })).toString(
    "base64url"
  );
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest("base64url");
  return `${headerB64}.${payloadB64}.${sig}`;
}

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("Multi-store App Bridge session token & token exchange", () => {
  const apiKey = "test_client_id";
  const apiSecret = "test_client_secret";

  it("verifies valid HS256 session JWT and rejects invalid/expired tokens", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const validToken = signJwt(
      {
        aud: apiKey,
        dest: "https://design-test-amar-joshi.myshopify.com",
        exp: nowSec + 60,
        nbf: nowSec - 5,
      },
      apiSecret
    );

    const verified = verifyShopifySessionToken(validToken, {
      apiKey,
      apiSecret,
      nowSecFn: () => nowSec,
    });
    assert.equal(verified.shopDomain, "design-test-amar-joshi.myshopify.com");

    const expiredToken = signJwt(
      {
        aud: apiKey,
        dest: "https://design-test-amar-joshi.myshopify.com",
        exp: nowSec - 60,
      },
      apiSecret
    );
    assert.throws(
      () =>
        verifyShopifySessionToken(expiredToken, {
          apiKey,
          apiSecret,
          nowSecFn: () => nowSec,
        }),
      /expired/i
    );

    const wrongSecretToken = signJwt(
      {
        aud: apiKey,
        dest: "https://design-test-amar-joshi.myshopify.com",
        exp: nowSec + 60,
      },
      "wrong_secret"
    );
    assert.throws(
      () =>
        verifyShopifySessionToken(wrongSecretToken, {
          apiKey,
          apiSecret,
          nowSecFn: () => nowSec,
        }),
      /signature/i
    );
  });

  it("exchanges and caches offline access tokens per store", async () => {
    let fetchCalls = 0;
    let lastBody = "";
    const exchangeClient = createTokenExchangeClient({
      apiKey,
      apiSecret,
      fetchImpl: async (url, init) => {
        fetchCalls += 1;
        lastBody = String(init?.body || "");
        const host = new URL(url).hostname;
        return new Response(
          JSON.stringify({ access_token: `shpat_for_${host}`, expires_in: 3600 }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const tokenA1 = await exchangeClient.getAccessToken({
      shopDomain: "testing-medlab.myshopify.com",
      sessionToken: "jwt_a",
    });
    const tokenA2 = await exchangeClient.getAccessToken({
      shopDomain: "testing-medlab.myshopify.com",
      sessionToken: "jwt_a",
    });
    const tokenB = await exchangeClient.getAccessToken({
      shopDomain: "design-test-amar-joshi.myshopify.com",
      sessionToken: "jwt_b",
    });

    assert.equal(tokenA1, "shpat_for_testing-medlab.myshopify.com");
    assert.equal(tokenA2, tokenA1);
    assert.equal(tokenB, "shpat_for_design-test-amar-joshi.myshopify.com");
    assert.equal(fetchCalls, 2);
    assert.match(lastBody, /expiring=1/);
  });

  it("routes /api/health and /api/products/seo per store in multi-store mode", async () => {
    const config = loadConfig({
      SHOPIFY_API_KEY: apiKey,
      SHOPIFY_API_SECRET: apiSecret,
    });
    assert.equal(config.mode, "shopify");
    assert.equal(config.multiStoreConfigured, true);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      const target = String(url);
      if (target.startsWith("http://127.0.0.1:")) {
        return originalFetch(url, init);
      }
      const host = new URL(target).hostname;
      if (target.endsWith("/admin/oauth/access_token")) {
        return new Response(
          JSON.stringify({ access_token: `shpat_${host}` }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      const body = JSON.parse(init.body);
      if (body.query.includes("FetchAccessScopes")) {
        return new Response(
          JSON.stringify({
            data: {
              currentAppInstallation: {
                accessScopes: [
                  { handle: "read_products" },
                  { handle: "write_products" },
                  { handle: "write_files" },
                ],
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            products: {
              pageInfo: { hasNextPage: false, endCursor: null },
              edges: [
                {
                  node: {
                    id: `gid://shopify/Product/${host === "testing-medlab.myshopify.com" ? "101" : "202"}`,
                    title: `Product from ${host}`,
                    handle: "test-product",
                    vendor: host,
                    productType: "Demo",
                    status: "ACTIVE",
                    updatedAt: "2026-01-01T00:00:00Z",
                    descriptionHtml: "<p>Long enough clean HTML description for SEO validation across both stores.</p>",
                    media: { edges: [] },
                  },
                },
              ],
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    try {
      const catalogService = createProductCatalogService({ config });
      const app = createApp({ config, catalogService, staticDir: null });

      await withServer(app, async (baseUrl) => {
        // Unauthenticated /api/health succeeds for Render health checks
        const healthNoAuth = await fetch(`${baseUrl}/api/health`);
        assert.equal(healthNoAuth.status, 200);
        const healthBody = await healthNoAuth.json();
        assert.equal(healthBody.mode, "shopify");
        assert.equal(healthBody.multiStore, true);
        assert.equal(healthBody.storeDomain, null);

        // Unauthenticated /api/products/seo returns 401
        const unauthProducts = await fetch(`${baseUrl}/api/products/seo`);
        assert.equal(unauthProducts.status, 401);

        const nowSec = Math.floor(Date.now() / 1000);
        const jwtStoreA = signJwt(
          {
            aud: apiKey,
            dest: "https://testing-medlab.myshopify.com",
            exp: nowSec + 60,
          },
          apiSecret
        );
        const jwtStoreB = signJwt(
          {
            aud: apiKey,
            dest: "https://design-test-amar-joshi.myshopify.com",
            exp: nowSec + 60,
          },
          apiSecret
        );

        const resA = await fetch(`${baseUrl}/api/products/seo`, {
          headers: { Authorization: `Bearer ${jwtStoreA}` },
        });
        assert.equal(resA.status, 200);
        const dataA = await resA.json();
        assert.equal(dataA.items[0].title, "Product from testing-medlab.myshopify.com");

        const resB = await fetch(`${baseUrl}/api/products/seo`, {
          headers: { Authorization: `Bearer ${jwtStoreB}` },
        });
        assert.equal(resB.status, 200);
        const dataB = await resB.json();
        assert.equal(
          dataB.items[0].title,
          "Product from design-test-amar-joshi.myshopify.com"
        );
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
