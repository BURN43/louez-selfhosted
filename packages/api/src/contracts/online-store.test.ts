import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mock, test } from "node:test";

// tsx loads these packages as CommonJS, whose `export *` names ESM cannot see.
const require = createRequire(import.meta.url);
for (const name of [
  "@louez/types",
  "@louez/utils",
  "@louez/utils/sanitize-rich-text",
  "@louez/validations",
]) {
  const namedExports: Record<string, unknown> = require(name);
  mock.module(name, { namedExports });
}

const { updateAppearanceInput } = await import("./online-store");

// An agent or a CLI written before the layout options went still sends them.
test("removed layout options are ignored, the rest of the call stands", () => {
  const parsed = updateAppearanceInput.parse({
    primaryColor: "#111111",
    heroHeading: "  Trailers for rent ",
    heroLayout: "split",
    heroAlign: "start",
    heroVerticalAlign: "end",
    catalogBrowseMode: "categories",
  });
  assert.deepEqual(parsed, { primaryColor: "#111111", heroHeading: "Trailers for rent" });
});
