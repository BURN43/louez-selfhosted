import assert from "node:assert/strict";
import { before, mock, test } from "node:test";

import type { OptionalModule } from "./hidden-modules";

// The assistant's icon brings a stylesheet, which Node does not read.
mock.module("@/components/dashboard/rail-sized-ai-icon", {
  namedExports: { RailSizedAiIcon: () => null },
});

let buildNavigationItems: typeof import("@/components/dashboard/dashboard-navigation.constants").buildNavigationItems;
let pickHiddenModules: typeof import("./hidden-modules").pickHiddenModules;
before(async () => {
  ({ buildNavigationItems } =
    await import("@/components/dashboard/dashboard-navigation.constants"));
  ({ pickHiddenModules } = await import("./hidden-modules"));
});

const configured = (...on: OptionalModule[]): Record<OptionalModule, boolean> => ({
  aiAssistant: on.includes("aiAssistant"),
  aiVoice: on.includes("aiVoice"),
  aiVisibility: on.includes("aiVisibility"),
  sms: on.includes("sms"),
  reviewBooster: on.includes("reviewBooster"),
  marketplace: on.includes("marketplace"),
  tulip: on.includes("tulip"),
});

const keys = (hidden: readonly OptionalModule[]) =>
  buildNavigationItems(null, 0, hidden).flatMap((item) => [
    item.key,
    ...(item.items ?? []).map((child) => child.key),
  ]);

test("Louez Cloud hides no module, whatever is configured", () => {
  assert.deepEqual(pickHiddenModules(false, configured()), []);
});

test("a self-hosted instance hides the modules without a service, and only those", () => {
  assert.deepEqual(pickHiddenModules(true, configured("sms", "aiAssistant", "aiVisibility")), [
    "aiVoice",
    "reviewBooster",
    "marketplace",
    "tulip",
  ]);
});

test("the menu leaves the hidden modules out", () => {
  const all = keys([]);
  assert.ok(all.includes("aiAssistant") && all.includes("aiVoice") && all.includes("analyticsAi"));

  const withoutVoice = keys(["aiVoice"]);
  assert.ok(withoutVoice.includes("aiAssistant"));
  assert.ok(!withoutVoice.includes("aiVoice"));

  const withoutAi = keys(["aiAssistant", "aiVoice", "aiVisibility"]);
  for (const key of ["aiAssistant", "aiConversations", "aiVoice", "visibilityAi", "analyticsAi"]) {
    assert.ok(!withoutAi.includes(key), key);
  }
  assert.ok(withoutAi.includes("visibility") && withoutAi.includes("analyticsSales"));
});

test("the invoices are listed for a German store only", () => {
  const keys = (showInvoices?: boolean) =>
    buildNavigationItems(null, 0, [], showInvoices).map((item) => item.key);
  assert.equal(keys().includes("invoices"), false);
  assert.equal(keys(true).includes("invoices"), true);
});
