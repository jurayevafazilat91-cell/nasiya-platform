import { describe, expect, it } from "vitest";
import { parseCatalogParams, buildWhere, buildOrderBy, toQueryString } from "./catalog";

describe("parseCatalogParams", () => {
  it("returns defaults for empty params", () => {
    expect(parseCatalogParams({})).toEqual({ sort: "popular", page: 1 });
  });
  it("parses and coerces valid values", () => {
    expect(parseCatalogParams({ q: " krossovka ", category: "poyabzal", min: "100000", max: "900000", rating: "4", stock: "1", sale: "1", sort: "cheap", page: "2" }))
      .toEqual({ q: "krossovka", category: "poyabzal", min: 100000, max: 900000, rating: 4, stock: true, sale: true, sort: "cheap", page: 2 });
  });
  it("drops invalid values instead of throwing", () => {
    expect(parseCatalogParams({ min: "abc", sort: "DROP TABLE", page: "-3", rating: "9", category: ["a", "b"] })).toEqual({ sort: "popular", page: 1, category: "a" });
  });
});

describe("buildWhere", () => {
  it("maps filters to a Prisma where clause", () => {
    expect(buildWhere({ sort: "popular", page: 1, q: "sum", category: "uy", min: 10, max: 20, rating: 4, stock: true, sale: true })).toEqual({
      AND: [
        { OR: [{ name: { contains: "sum" } }, { brand: { contains: "sum" } }, { description: { contains: "sum" } }] },
        { category: { slug: "uy" } },
        { price: { gte: 10 } },
        { price: { lte: 20 } },
        { rating: { gte: 4 } },
        { stock: { gt: 0 } },
        { oldPrice: { not: null } },
      ],
    });
  });
  it("is empty without filters", () => {
    expect(buildWhere({ sort: "new", page: 1 })).toEqual({ AND: [] });
  });
});

describe("buildOrderBy / toQueryString", () => {
  it("sorts cheap first", () => {
    expect(buildOrderBy("cheap")).toEqual([{ price: "asc" }]);
  });
  it("serializes non-default filters only", () => {
    expect(toQueryString({ sort: "popular", page: 1, category: "uy", stock: true })).toBe("category=uy&stock=1");
    expect(toQueryString({ sort: "new", page: 3 })).toBe("sort=new&page=3");
  });
});
