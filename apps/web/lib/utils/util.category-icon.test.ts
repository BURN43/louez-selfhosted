import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { CATEGORY_ICONS } from "@louez/validations";

import { resolveCategoryIcon, suggestCategoryIcon } from "./util.category-icon";

test("a category's drawing follows its name", () => {
  const expected = {
    Anhänger: "trailer",
    "Autoha\u0308nger": "trailer",
    Minibagger: "excavator",
    Rüttelplatten: "compactor",
    Betonschneider: "saw-cutter",
    Betonsägen: "saw-cutter",
    Bohrmaschinen: "drill",
    Akkuschrauber: "screwdriver",
    Sägen: "saw",
    Leitern: "ladder",
    Stromerzeuger: "engine",
    Motorräder: "motorcycle",
    Motorroller: "motorcycle",
    Farbroller: "paint-roller",
    Baumaschinen: "excavator",
    Zelte: "tent",
    Tische: "table",
    Feuerlöscher: "extinguisher",
    Hochdruckreiniger: "broom",
    Gartengeräte: "plant",
    Werkzeuge: "toolbox",
    Sonstiges: "toolbox",
  };
  for (const [name, icon] of Object.entries(expected))
    assert.equal(suggestCategoryIcon(name), icon, name);
});

test("the drawing a store picked wins over its name, an unknown one does not", () => {
  assert.equal(resolveCategoryIcon({ name: "Leitern", icon: "crane" }), "crane");
  assert.equal(resolveCategoryIcon({ name: "Leitern", icon: "gone" }), "ladder");
  assert.equal(resolveCategoryIcon({ name: "Leitern", icon: null }), "ladder");
});

test("every drawing is in the sprite", () => {
  const sprite = readFileSync(
    new URL("../../public/images/category-icons.svg", import.meta.url),
    "utf8",
  );
  for (const icon of [...CATEGORY_ICONS, "all"]) assert.ok(sprite.includes(`id="${icon}"`), icon);
});
