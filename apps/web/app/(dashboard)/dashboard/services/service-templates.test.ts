import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mock, test } from "node:test";

import messages from "@/messages/de.json";

import { SERVICE_TEMPLATES } from "./service-templates";

// tsx loads this package as CommonJS, whose `export *` names ESM cannot see.
const namedExports: Record<string, unknown> = createRequire(import.meta.url)("@louez/validations");
mock.module("@louez/validations", { namedExports });

test("every template can be saved as it is, and promises nothing a store may not hold", async () => {
  const reserved = /parkett|estrich|fliese|mosaik|putz(?!en)|stuck|dämm/i;
  for (const key of ["drywall", "flooring"] as const) {
    assert.doesNotMatch(
      Object.values(messages.dashboard.services.templates[key]).join(" "),
      reserved,
    );
  }
  const { createServiceInput } = await import("@louez/api/contracts/store-services");
  const texts = messages.dashboard.services.templates;
  assert.equal(Object.keys(texts).length, SERVICE_TEMPLATES.length);
  for (const { key, icon } of SERVICE_TEMPLATES) {
    const { name, description, points } = texts[key];
    const service = { name, description, points: points.split("\n"), icon, images: [] };
    assert.ok(createServiceInput.safeParse({ ...service, isActive: true }).success, key);
    assert.doesNotMatch(
      [name, description, points].join(" "),
      /meister(?!service)|zertifiziert|festpreis|24\/7|notdienst|garantie|fachbetrieb/i,
    );
  }
});
