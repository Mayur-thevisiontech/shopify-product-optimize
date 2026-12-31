import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MOCK_PRODUCTS } from "../src/data/mockProducts.js";
import {
  buildSeoSummary,
  evaluateProductSeo,
  filterSortPaginateReports,
  parseListQuery,
  scoreDescription,
  scoreImages,
  scoreTitle,
  stripHtmlToText,
} from "../src/seo/scorer.js";

describe("stripHtmlToText", () => {
  it("strips tags, script/style blocks, and decodes entities", () => {
    const html =
      '<style>.x{color:red}</style><p>Hello &amp; <strong>world</strong>!</p><script>alert(1)</script><ul><li>Item&nbsp;1</li><li>Item 2</li></ul>';
    assert.equal(stripHtmlToText(html), "Hello & world! Item 1 Item 2");
  });

  it("handles non-string inputs safely", () => {
    assert.equal(stripHtmlToText(null), "");
    assert.equal(stripHtmlToText(undefined), "");
    assert.equal(stripHtmlToText(""), "");
  });
});

describe("scoreTitle", () => {
  it("passes an optimal 30-60 char clean title", () => {
    const res = scoreTitle("Organic Cotton Crewneck Sweater in Oat Heather");
    assert.equal(res.status, "pass");
    assert.equal(res.score, 35);
    assert.equal(res.maxScore, 35);
    assert.equal(res.issues.length, 0);
    assert.equal(res.fixHint, null);
  });

  it("passes titles with standard acronyms without false-positive caps warning", () => {
    const res = scoreTitle("Minimalist Brass Table Lamp with Warm LED Bulb");
    assert.equal(res.status, "pass");
    assert.equal(res.hasExcessiveCaps, false);
    assert.equal(res.score, 35);
  });

  it("fails missing or whitespace-only titles", () => {
    const res = scoreTitle("   ");
    assert.equal(res.status, "fail");
    assert.equal(res.score, 0);
    assert.equal(res.issues[0].code, "title_missing");
  });

  it("warns when title is shorter than 30 chars", () => {
    const res = scoreTitle("Linen Throw Blanket");
    assert.equal(res.status, "warning");
    assert.equal(res.score, 23);
    assert.ok(res.issues.some((i) => i.code === "title_too_short"));
  });

  it("warns when title exceeds 60 chars", () => {
    const res = scoreTitle(
      "Ultra Lightweight Waterproof Trail Running Backpack with Hydration Vest Pockets"
    );
    assert.equal(res.status, "warning");
    assert.equal(res.score, 25);
    assert.ok(res.issues.some((i) => i.code === "title_too_long"));
  });

  it("detects excessive caps", () => {
    const res = scoreTitle("PORTABLE BLUETOOTH SPEAKER WATERPROOF MINI");
    assert.equal(res.status, "warning");
    assert.equal(res.hasExcessiveCaps, true);
    assert.ok(res.issues.some((i) => i.code === "title_excessive_caps"));
  });

  it("detects spam punctuation, promotional copy, and keyword stuffing", () => {
    const promo = scoreTitle("Bamboo Cutting Board Set BUY NOW!!!");
    assert.equal(promo.hasSpamSignals, true);
    assert.ok(promo.issues.some((i) => i.code === "title_spam"));

    const stuffed = scoreTitle("Leather Wallet Leather Wallet Leather Bag");
    assert.equal(stuffed.hasSpamSignals, true);
    assert.ok(stuffed.issues.some((i) => i.code === "title_spam"));
  });
});

describe("scoreDescription", () => {
  const validHtml =
    "<p>Crafted from solid black walnut with hand-rubbed linseed oil finish, this desk organizer keeps pens, phones, and notebooks arranged cleanly.</p><ul><li>FSC-certified hardwood</li><li>Cork non-slip base</li></ul>";

  it("passes clean semantic HTML >= 150 chars", () => {
    const res = scoreDescription(validHtml);
    assert.equal(res.status, "pass");
    assert.equal(res.score, 35);
    assert.equal(res.hasHtmlStructure, true);
    assert.equal(res.hasCleanMarkup, true);
    assert.equal(res.hasPlaceholderText, false);
    assert.equal(res.issues.length, 0);
  });

  it("fails empty or tag-only descriptions", () => {
    const empty = scoreDescription("<p>   </p><br/>");
    assert.equal(empty.status, "fail");
    assert.equal(empty.score, 0);
    assert.equal(empty.issues[0].code, "description_missing");
  });

  it("warns when plain-text length is below 150 chars", () => {
    const shortDesc = scoreDescription("<p>Short cozy blanket for sofa lounging.</p>");
    assert.equal(shortDesc.status, "warning");
    assert.equal(shortDesc.score, 21);
    assert.ok(shortDesc.issues.some((i) => i.code === "description_too_short"));
  });

  it("flags script/style tags, unbalanced HTML, placeholders, and walls of text", () => {
    const dangerous = scoreDescription(
      `<script>console.log(1)</script><p>${"Solid ceramic mug crafted for daily brewing. ".repeat(5)}</p>`
    );
    assert.equal(dangerous.hasCleanMarkup, false);
    assert.ok(dangerous.issues.some((i) => i.code === "description_poor_structure"));

    const unbalanced = scoreDescription(
      `<p>${"Soft organic cotton sheet set with breathable weave. ".repeat(4)}`
    );
    assert.equal(unbalanced.hasCleanMarkup, false);
    assert.ok(unbalanced.issues.some((i) => i.code === "description_poor_structure"));

    const placeholder = scoreDescription(
      "<p>Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis.</p>"
    );
    assert.equal(placeholder.hasPlaceholderText, true);
    assert.ok(placeholder.issues.some((i) => i.code === "description_poor_structure"));

    const wall = scoreDescription(
      "Compact pocket-sized Bluetooth speaker built for hiking trails, beach days, and evening backyard gatherings. ".repeat(
        6
      )
    );
    assert.equal(wall.hasHtmlStructure, false);
    assert.ok(wall.issues.some((i) => i.code === "description_poor_structure"));
  });
});

describe("scoreImages", () => {
  it("passes 100% descriptive alt-tag coverage", () => {
    const res = scoreImages([
      {
        id: "1",
        url: "https://cdn.shopify.com/demo/mug-front.jpg",
        altText: "Hand-glazed stoneware coffee mug in speckled ivory",
      },
      {
        id: "2",
        url: "https://cdn.shopify.com/demo/mug-handle.jpg",
        altText: "Close-up of ergonomic ceramic mug handle",
      },
    ]);
    assert.equal(res.status, "pass");
    assert.equal(res.score, 30);
    assert.equal(res.coveragePercent, 100);
    assert.equal(res.presentCount, 2);
    assert.equal(res.missingCount, 0);
    assert.equal(res.missingAltImages.length, 0);
  });

  it("warns when product has zero images", () => {
    const res = scoreImages([], "Ceramic Mug");
    assert.equal(res.status, "warning");
    assert.equal(res.score, 0);
    assert.equal(res.totalCount, 0);
    assert.equal(res.coveragePercent, 0);
    assert.equal(res.issues[0].code, "images_missing");
  });

  it("fails when all images are missing alt text", () => {
    const res = scoreImages([
      { id: "1", url: "https://cdn.shopify.com/demo/a.jpg", altText: "" },
      { id: "2", url: "https://cdn.shopify.com/demo/b.jpg", altText: "   " },
    ]);
    assert.equal(res.status, "fail");
    assert.equal(res.score, 0);
    assert.equal(res.missingCount, 2);
    assert.equal(res.missingAltImages.length, 2);
    assert.ok(res.missingAltImages[0].fixHint.includes("a.jpg"));
    assert.equal(res.issues[0].code, "alt_missing_all");
  });

  it("warns on partial alt coverage and matches exact contract math (2/3 -> 20/30)", () => {
    const res = scoreImages([
      { id: "1", url: "https://cdn.shopify.com/demo/1.jpg", altText: "Front view of walnut tray" },
      { id: "2", url: "https://cdn.shopify.com/demo/2.jpg", altText: "Detail view of brass insert" },
      { id: "3", url: "https://cdn.shopify.com/demo/3.jpg", altText: "" },
    ]);
    assert.equal(res.status, "warning");
    assert.equal(res.score, 20);
    assert.equal(res.coveragePercent, 67);
    assert.equal(res.presentCount, 2);
    assert.equal(res.missingCount, 1);
    assert.equal(res.missingAltImages.length, 1);
    assert.equal(res.items[2].filename, "3.jpg");
    assert.ok(res.issues.some((i) => i.code === "alt_missing_some"));
  });

  it("flags filename-like and generic placeholder alt text as low quality", () => {
    const res = scoreImages([
      { id: "1", url: "https://cdn.shopify.com/demo/1.jpg", altText: "IMG_4821.jpg" },
      { id: "2", url: "https://cdn.shopify.com/demo/2.jpg", altText: "product" },
    ]);
    assert.equal(res.status, "warning");
    assert.equal(res.presentCount, 2);
    assert.equal(res.missingCount, 0);
    assert.equal(res.lowQualityCount, 2);
    assert.equal(res.score, 26); // 30 - (2 * 2)
    assert.ok(res.issues.some((i) => i.code === "alt_low_quality"));
  });
});

describe("evaluateProductSeo & summary & filters", () => {
  it("evaluates the demo catalog into balanced pass, warning, and fail statuses", () => {
    const reports = MOCK_PRODUCTS.map((p) => evaluateProductSeo(p));
    const summary = buildSeoSummary(reports, {
      source: "mock",
      generatedAt: "2026-12-31T06:20:00.000Z",
    });

    assert.equal(summary.totalProducts, 12);
    assert.ok(summary.statusCounts.pass >= 3);
    assert.ok(summary.statusCounts.warning >= 3);
    assert.ok(summary.statusCounts.fail >= 2);
    assert.ok(summary.averageScore > 0 && summary.averageScore <= 100);
    assert.equal(
      summary.imageStats.withAlt + summary.imageStats.missingAlt,
      summary.imageStats.totalImages
    );
    assert.ok(summary.topIssues.length > 0);
  });

  it("marks product with all images missing alt as fail even if title & description pass", () => {
    const product = MOCK_PRODUCTS.find((p) => p.id === "prod_1010");
    const report = evaluateProductSeo(product);
    assert.equal(report.checks.title.status, "pass");
    assert.equal(report.checks.description.status, "pass");
    assert.equal(report.checks.images.status, "fail");
    assert.equal(report.score, 70);
    assert.equal(report.status, "fail");
  });

  it("filters by status, issue alias, search, and paginates deterministically", () => {
    const reports = MOCK_PRODUCTS.map((p) => evaluateProductSeo(p));
    const parsed = parseListQuery({
      status: "warning,fail",
      issue: "alt",
      sort: "score_asc",
      page: "1",
      limit: "5",
    });
    assert.equal(parsed.error, undefined);

    const { items, pagination } = filterSortPaginateReports(reports, parsed);
    assert.ok(items.length > 0 && items.length <= 5);
    assert.ok(pagination.total >= items.length);
    for (const item of items) {
      assert.ok(item.status === "warning" || item.status === "fail");
      assert.ok(
        item.issues.some(
          (i) => i.code.startsWith("alt_") || i.code === "images_missing"
        )
      );
    }
    for (let i = 1; i < items.length; i += 1) {
      assert.ok(items[i].score >= items[i - 1].score);
    }
  });

  it("rejects invalid query params in parseListQuery", () => {
    assert.ok(parseListQuery({ status: "bogus" }).error);
    assert.ok(parseListQuery({ sort: "invalid" }).error);
    assert.ok(parseListQuery({ page: "0" }).error);
    assert.ok(parseListQuery({ limit: "200" }).error);
  });
});
