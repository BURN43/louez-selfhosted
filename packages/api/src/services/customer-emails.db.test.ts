import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, beforeEach, describe, mock, test } from "node:test";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

// tsx loads these packages as CommonJS, whose `export *` names ESM cannot see.
const require = createRequire(import.meta.url);
for (const name of ["@louez/types", "@louez/utils", "@louez/validations"]) {
  const namedExports: Record<string, unknown> = require(name);
  mock.module(name, { namedExports });
}

const STORE = "ce_store_a_000000001";
const KEY = "customer_request_accepted";

describe("the store's customer e-mails (database)", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let louezDb: typeof import("@louez/db");
  let service: typeof import("./customer-emails");

  before(async () => {
    database = await createTestDatabase("api_customer_emails");
    louezDb = await import("@louez/db");
    service = await import("./customer-emails");
  });

  after(async () => {
    await louezDb?.db.$client.end();
    await database?.drop();
  });

  beforeEach(async () => {
    await louezDb.db.delete(louezDb.stores);
    await louezDb.db.insert(louezDb.stores).values({
      id: STORE,
      userId: "owner",
      name: "Verleih",
      slug: "ce-verleih",
      emailSettings: {
        confirmationEnabled: true,
        reminderPickupEnabled: true,
        reminderReturnEnabled: true,
        replyToEmail: null,
        requestAcceptedContent: { message: "Alter Text" },
        confirmationContent: { message: "Bleibt" },
      },
    });
  });

  const stored = async () => {
    const [row] = await louezDb.db.select().from(louezDb.stores);
    return row!;
  };
  const save = () =>
    service.saveCustomerEmail(STORE, {
      template: KEY,
      email: {
        locale: "de",
        subject: "Anfrage {number}",
        document: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Danke!" }] }],
        },
      },
    });

  test("a saved e-mail keeps its blocks, and the event's switch stays as it was", async () => {
    const before = (await stored()).customerNotificationSettings?.[KEY];
    await save();
    const settings = (await stored()).customerNotificationSettings;
    const nodes = settings?.templates?.[KEY]?.email?.document.content ?? [];
    assert.deepEqual(
      nodes.flatMap((node) => (node.type === "block" ? [node.attrs.id] : [])),
      ["logo", "status", "booking", "button", "legal", "contact"],
    );
    if (before) assert.deepEqual(settings?.[KEY], before);
  });

  test("back to standard drops this e-mail's text, old and new, and no other", async () => {
    await save();
    await service.resetCustomerEmail(STORE, KEY);
    const row = await stored();
    assert.deepEqual(row.customerNotificationSettings?.templates?.[KEY], {});
    assert.equal(row.emailSettings?.requestAcceptedContent, undefined);
    assert.deepEqual(row.emailSettings?.confirmationContent, { message: "Bleibt" });
  });

  test("the look is kept beside the older settings; a logo of elsewhere is refused", async () => {
    const design = {
      logoUrl: null,
      color: "#0e7490",
      font: "arial" as const,
      footer: "Mo–Fr 9–18 Uhr",
    };
    await service.saveEmailDesign(STORE, design);
    await assert.rejects(
      service.saveEmailDesign(STORE, { ...design, logoUrl: "https://elsewhere.example/x.png" }),
    );
    const { emailSettings } = await stored();
    assert.deepEqual(emailSettings?.design, design);
    assert.deepEqual(emailSettings?.confirmationContent, { message: "Bleibt" });
  });
});
