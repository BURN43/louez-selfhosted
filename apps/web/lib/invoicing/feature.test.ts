import assert from "node:assert/strict";
import { mock, test } from "node:test";

let selfHosted = true;
let profile: { invoicingEnabled: boolean } | undefined;

mock.module("@/env", { namedExports: { env: {} } });
mock.module("@/lib/evlog", { namedExports: { log: { error: () => undefined } } });
mock.module("@/lib/posthog", { namedExports: { getPostHogServer: () => null } });
mock.module("@/lib/hosting", { namedExports: { isSelfHosted: () => selfHosted } });
mock.module("@louez/db", {
  namedExports: {
    storeLegalProfiles: {},
    db: {
      select: () => ({
        from: () => ({ where: () => ({ limit: async () => (profile ? [profile] : []) }) }),
      }),
    },
  },
});

const shown = async (country?: string) => {
  const { isElectronicInvoicingShown } = await import("./feature");
  return isElectronicInvoicingShown({ id: "store", settings: { country } });
};

test("a self-hosted store sees French e-invoicing only in France, or once it uses it", async () => {
  assert.equal(await shown("FR"), true);
  assert.equal(await shown("DE"), false);
  profile = { invoicingEnabled: false };
  assert.equal(await shown("DE"), false);
  profile = { invoicingEnabled: true };
  assert.equal(await shown("DE"), true);
  profile = undefined;
});

test("Louez Cloud keeps it for every country", async () => {
  selfHosted = false;
  assert.equal(await shown("DE"), true);
  selfHosted = true;
});
