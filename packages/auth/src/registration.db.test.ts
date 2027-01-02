import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

// Who may create an account on a standalone instance: everyone until the first
// account exists, nobody after. The login page and the create hook both ask this.

process.env.LOUEZ_MODE = "standalone";

describe("registration on a standalone instance", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;

  before(async () => {
    database = await createTestDatabase("registration");
  });

  after(async () => {
    const { db } = await import("@louez/db");
    await db.$client.end();
    await database.drop();
  });

  test("closes once the first account exists", async () => {
    const { db, users } = await import("@louez/db");
    const { isRegistrationOpen } = await import("./registration");

    assert.equal(await isRegistrationOpen(), true);
    await db.insert(users).values({ email: "owner@example.com" });
    assert.equal(await isRegistrationOpen(), false);
  });
});
