import assert from "node:assert/strict";
import { test } from "node:test";

import { moveProductImage } from "./product-images";

test("moves one photo and keeps the order of the others", () => {
  const photos = ["a", "b", "c", "d"];
  assert.deepEqual(moveProductImage(photos, 2, 0), ["c", "a", "b", "d"]);
  assert.deepEqual(moveProductImage(photos, 1, 2), ["a", "c", "b", "d"]);
  assert.deepEqual(moveProductImage(photos, 3, 2), ["a", "b", "d", "c"]);
});

test("a move past either end changes nothing", () => {
  const photos = ["a", "b"];
  assert.equal(moveProductImage(photos, 0, -1), photos);
  assert.equal(moveProductImage(photos, 1, 2), photos);
  assert.equal(moveProductImage(photos, 5, 0), photos);
});
