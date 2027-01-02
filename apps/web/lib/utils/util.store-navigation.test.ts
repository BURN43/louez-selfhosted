import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildStoreNavigation } from "./util.store-navigation";

const category = (name: string, productCount = 1) => ({
  id: name,
  name,
  slug: name.toLowerCase(),
  productCount,
});

describe("buildStoreNavigation", () => {
  it("links each populated category and leaves empty ones out", () => {
    const navigation = buildStoreNavigation([category("Bikes"), category("Tents", 0)]);
    assert.deepEqual(navigation.header, [
      { id: "Bikes", label: "Bikes", href: "/catalog?category=bikes" },
    ]);
    assert.equal(navigation.isTruncated, false);
  });

  it("names the services only when the store offers some", () => {
    assert.equal("services" in buildStoreNavigation([category("Bikes")]), false);
    assert.deepEqual(
      buildStoreNavigation([], [{ id: "s1", name: "Garden care", slug: "garden-care" }]).services,
      [{ id: "s1", label: "Garden care", href: "/leistungen/garden-care" }],
    );
  });

  it("keeps four in the header and every one in the menu", () => {
    const navigation = buildStoreNavigation(
      ["A", "B", "C", "D", "E"].map((name) => category(name)),
    );
    assert.deepEqual(
      navigation.header.map((item) => item.label),
      ["A", "B", "C", "D"],
    );
    assert.equal(navigation.all.length, 5);
    assert.equal(navigation.isTruncated, true);
  });

  it("stops before long names overflow the row", () => {
    const navigation = buildStoreNavigation([
      category("Construction machinery"),
      category("Scaffolding and ladders"),
    ]);
    assert.equal(navigation.header.length, 1);
    assert.equal(navigation.isTruncated, true);
  });

  it("has nothing to show without products", () => {
    assert.deepEqual(buildStoreNavigation([]), { header: [], all: [], isTruncated: false });
  });
});
