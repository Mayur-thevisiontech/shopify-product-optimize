import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AppError } from "../src/errors.js";
import {
  createShopifyGraphqlClient,
  extractShortId,
  normalizeShopifyProduct,
} from "../src/shopify/graphqlClient.js";

describe("Shopify GraphQL Client", () => {
  it("extracts short IDs and normalizes Shopify product nodes", () => {
    assert.equal(extractShortId("gid://shopify/Product/8429103847101"), "8429103847101");
    assert.equal(extractShortId("prod_1001"), "prod_1001");

    const normalized = normalizeShopifyProduct({
      id: "gid://shopify/Product/99",
      title: "Ceramic Vase",
      handle: "ceramic-vase",
      vendor: "Kiln",
      productType: "Decor",
      status: "active",
      updatedAt: "2026-12-30T00:00:00.000Z",
      descriptionHtml: "<p>Minimal ceramic vase.</p>",
      images: {
        edges: [
          {
            node: {
              id: "gid://shopify/ProductImage/501",
              url: "https://cdn.shopify.com/demo/vase.jpg",
              altText: null,
            },
          },
        ],
      },
    });

    assert.equal(normalized.id, "99");
    assert.equal(normalized.shopifyId, "gid://shopify/Product/99");
    assert.equal(normalized.productStatus, "ACTIVE");
    assert.equal(normalized.images.length, 1);
    assert.equal(normalized.images[0].id, "501");
    assert.equal(normalized.images[0].altText, "");
    assert.equal(normalized.images[0].position, 1);

    const mediaNormalized = normalizeShopifyProduct({
      id: "gid://shopify/Product/100",
      title: "Canvas Wrap",
      handle: "canvas-wrap",
      vendor: "Studio",
      productType: "Art",
      status: "ACTIVE",
      updatedAt: "2026-12-30T00:00:00.000Z",
      descriptionHtml: "<p>Canvas wrap.</p>",
      media: {
        edges: [
          {
            node: {
              id: "gid://shopify/MediaImage/24034948153531",
              mediaContentType: "IMAGE",
              alt: "Canvas wrap front view",
              image: { url: "https://cdn.shopify.com/demo/canvas.jpg" },
            },
          },
          {
            node: {
              id: "gid://shopify/Video/999",
              mediaContentType: "VIDEO",
              alt: "Promo video",
            },
          },
        ],
      },
    });
    assert.equal(mediaNormalized.images.length, 1);
    assert.equal(mediaNormalized.images[0].id, "24034948153531");
    assert.equal(
      mediaNormalized.images[0].mediaId,
      "gid://shopify/MediaImage/24034948153531"
    );
    assert.equal(mediaNormalized.images[0].altText, "Canvas wrap front view");
    assert.equal(
      mediaNormalized.images[0].url,
      "https://cdn.shopify.com/demo/canvas.jpg"
    );
  });

  it("throws SHOPIFY_CONFIG_ERROR when domain or token is missing", () => {
    assert.throws(
      () => createShopifyGraphqlClient({ storeDomain: "", adminAccessToken: "tok" }),
      (err) => err instanceof AppError && err.code === "SHOPIFY_CONFIG_ERROR"
    );
    assert.throws(
      () =>
        createShopifyGraphqlClient({
          storeDomain: "demo.myshopify.com",
          adminAccessToken: "",
        }),
      (err) => err instanceof AppError && err.code === "SHOPIFY_CONFIG_ERROR"
    );
  });

  it("paginates through Shopify Admin GraphQL product pages", async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      if (calls.length === 1) {
        return new Response(
          JSON.stringify({
            data: {
              products: {
                pageInfo: { hasNextPage: true, endCursor: "cursor_1" },
                edges: [
                  {
                    node: {
                      id: "gid://shopify/Product/1",
                      title: "First Product With Ideal Title Length Here",
                      handle: "first-product",
                      vendor: "Demo",
                      productType: "Goods",
                      status: "ACTIVE",
                      updatedAt: "2026-12-30T00:00:00.000Z",
                      descriptionHtml: "<p>First description.</p>",
                      images: { edges: [] },
                    },
                  },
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
                    id: "gid://shopify/Product/2",
                    title: "Second Product With Ideal Title Length",
                    handle: "second-product",
                    vendor: "Demo",
                    productType: "Goods",
                    status: "ACTIVE",
                    updatedAt: "2026-12-30T00:00:00.000Z",
                    descriptionHtml: "<p>Second description.</p>",
                    images: { edges: [] },
                  },
                },
              ],
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const client = createShopifyGraphqlClient({
      storeDomain: "https://example-shop.myshopify.com/",
      adminAccessToken: "test-token-value",
      apiVersion: "2025-01",
      pageSize: 1,
      maxProducts: 10,
      fetchImpl,
    });

    const products = await client.fetchProducts();
    assert.equal(calls.length, 2);
    assert.equal(
      calls[0].url,
      "https://example-shop.myshopify.com/admin/api/2025-01/graphql.json"
    );
    assert.equal(calls[0].init.headers["X-Shopify-Access-Token"], "test-token-value");
    assert.equal(calls[0].body.variables.after, null);
    assert.equal(calls[1].body.variables.after, "cursor_1");
    assert.equal(products.length, 2);
    assert.equal(products[0].id, "1");
    assert.equal(products[1].id, "2");
  });

  it("raises SHOPIFY_API_ERROR on HTTP failures and GraphQL errors", async () => {
    const failingHttp = createShopifyGraphqlClient({
      storeDomain: "demo.myshopify.com",
      adminAccessToken: "tok",
      fetchImpl: async () => new Response("Unauthorized", { status: 401 }),
    });
    await assert.rejects(
      () => failingHttp.fetchProducts(),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 502 &&
        err.code === "SHOPIFY_API_ERROR"
    );

    const failingGql = createShopifyGraphqlClient({
      storeDomain: "demo.myshopify.com",
      adminAccessToken: "tok",
      fetchImpl: async () =>
        new Response(JSON.stringify({ errors: [{ message: "Access denied" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    });
    await assert.rejects(
      () => failingGql.fetchProducts(),
      (err) =>
        err instanceof AppError &&
        err.code === "SHOPIFY_API_ERROR" &&
        err.message === "Access denied"
    );
  });

  it("fetches and caches access scopes via currentAppInstallation", async () => {
    let calls = 0;
    let clock = 1000;
    const client = createShopifyGraphqlClient({
      storeDomain: "demo.myshopify.com",
      adminAccessToken: "tok",
      scopeCacheTtlMs: 60000,
      nowMsFn: () => clock,
      fetchImpl: async () => {
        calls += 1;
        return new Response(
          JSON.stringify({
            data: {
              currentAppInstallation: {
                accessScopes: [
                  { handle: "write_products" },
                  { handle: "read_products" },
                  { handle: "read_products" },
                ],
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const first = await client.fetchAccessScopes();
    assert.deepEqual(first, ["read_products", "write_products"]);
    assert.equal(calls, 1);

    // Cached within TTL
    const second = await client.fetchAccessScopes();
    assert.deepEqual(second, ["read_products", "write_products"]);
    assert.equal(calls, 1);

    // Bypass cache with refresh=true
    await client.fetchAccessScopes({ refresh: true });
    assert.equal(calls, 2);

    // Expires after TTL
    clock += 61000;
    await client.fetchAccessScopes();
    assert.equal(calls, 3);
  });

  it("calls 2025-01 productUpdate(product: ProductUpdateInput!) and maps userErrors to 422", async () => {
    let capturedBody = null;
    const client = createShopifyGraphqlClient({
      storeDomain: "demo.myshopify.com",
      adminAccessToken: "tok",
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(init.body);
        return new Response(
          JSON.stringify({
            data: {
              productUpdate: {
                product: {
                  id: "gid://shopify/Product/123",
                  title: "Updated Walnut Desk Organizer with Brass Tray",
                  descriptionHtml: "<p>Refined product copy.</p>",
                  updatedAt: "2026-12-31T08:55:00.000Z",
                },
                userErrors: [],
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const updated = await client.updateProductSeo({
      shopifyId: "gid://shopify/Product/123",
      title: "Updated Walnut Desk Organizer with Brass Tray",
    });

    assert.match(capturedBody.query, /productUpdate\s*\(\s*product:\s*\$product\s*\)/);
    assert.match(capturedBody.query, /\$product:\s*ProductUpdateInput!/);
    assert.deepEqual(capturedBody.variables, {
      product: {
        id: "gid://shopify/Product/123",
        title: "Updated Walnut Desk Organizer with Brass Tray",
      },
    });
    assert.equal(updated.id, "gid://shopify/Product/123");
    assert.equal(updated.title, "Updated Walnut Desk Organizer with Brass Tray");

    // userErrors -> 422 SHOPIFY_USER_ERROR
    const userErrClient = createShopifyGraphqlClient({
      storeDomain: "demo.myshopify.com",
      adminAccessToken: "tok",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            data: {
              productUpdate: {
                product: null,
                userErrors: [{ field: ["title"], message: "Title can't be blank" }],
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        ),
    });

    await assert.rejects(
      () =>
        userErrClient.updateProductSeo({
          shopifyId: "gid://shopify/Product/123",
          title: "X",
        }),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 422 &&
        err.code === "SHOPIFY_USER_ERROR" &&
        err.message === "Title can't be blank"
    );
  });

  it("calls 2025-01 fileUpdate(files: [FileUpdateInput!]!) and validates MediaImage GIDs", async () => {
    let capturedBody = null;
    const client = createShopifyGraphqlClient({
      storeDomain: "demo.myshopify.com",
      adminAccessToken: "tok",
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(init.body);
        return new Response(
          JSON.stringify({
            data: {
              fileUpdate: {
                files: [
                  {
                    id: "gid://shopify/MediaImage/24034948153531",
                    alt: "Gallery canvas wrap side profile",
                  },
                ],
                userErrors: [],
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    await assert.rejects(
      () =>
        client.updateImageAltTexts({
          updates: [
            {
              mediaId: "gid://shopify/ProductImage/31740585148603",
              altText: "Invalid legacy id",
            },
          ],
        }),
      (err) => err instanceof AppError && err.statusCode === 400 && err.code === "BAD_REQUEST"
    );

    const updated = await client.updateImageAltTexts({
      updates: [
        {
          mediaId: "gid://shopify/MediaImage/24034948153531",
          altText: "Gallery canvas wrap side profile",
        },
      ],
    });
    assert.match(capturedBody.query, /fileUpdate\s*\(\s*files:\s*\$files\s*\)/);
    assert.match(capturedBody.query, /\$files:\s*\[FileUpdateInput!\]!/);
    assert.deepEqual(capturedBody.variables, {
      files: [
        {
          id: "gid://shopify/MediaImage/24034948153531",
          alt: "Gallery canvas wrap side profile",
        },
      ],
    });
    assert.deepEqual(updated, [
      {
        id: "gid://shopify/MediaImage/24034948153531",
        alt: "Gallery canvas wrap side profile",
      },
    ]);

    const errClient = createShopifyGraphqlClient({
      storeDomain: "demo.myshopify.com",
      adminAccessToken: "tok",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            data: {
              fileUpdate: {
                files: [],
                userErrors: [{ field: ["files", "0", "id"], message: "File locked" }],
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        ),
    });

    await assert.rejects(
      () =>
        errClient.updateImageAltTexts({
          updates: [
            {
              mediaId: "gid://shopify/MediaImage/24034948153531",
              altText: "Locked file",
            },
          ],
        }),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 422 &&
        err.code === "SHOPIFY_USER_ERROR" &&
        err.message === "File locked"
    );
  });
});
