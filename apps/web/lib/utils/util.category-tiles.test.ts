import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildCategoryTiles } from "./util.category-tiles";

const link = (categoryId: string | null, images: string[] | null, productId = "product") => ({
  productId,
  categoryId,
  images,
});

describe("buildCategoryTiles", () => {
  it("shows the category's own image, never one of its products", () => {
    const tiles = buildCategoryTiles(
      [
        { id: "bikes", name: "Bikes", slug: "bikes", imageUrl: "own.webp" },
        { id: "tents", name: "Tents", slug: "tents", imageUrl: null },
      ],
      [
        link("bikes", ["bike.webp"]),
        link("tents", null, "first"),
        link("tents", ["tent.webp"], "second"),
      ],
    );
    assert.deepEqual(tiles, [
      {
        id: "bikes",
        name: "Bikes",
        imageUrl: "own.webp",
        icon: "bicycle",
        href: "/catalog?category=bikes",
      },
      {
        id: "tents",
        name: "Tents",
        imageUrl: null,
        icon: "tent",
        href: "/catalog?category=tents",
      },
    ]);
  });

  it("leaves out a category without products and keeps one alone", () => {
    const tiles = buildCategoryTiles(
      [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
      ],
      [link("b", []), link(null, ["loose.webp"])],
    );
    assert.deepEqual(
      tiles.map(({ id, imageUrl }) => ({ id, imageUrl })),
      [{ id: "b", imageUrl: null }],
    );
  });
});
