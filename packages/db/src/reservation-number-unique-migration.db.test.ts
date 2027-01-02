import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Connection, RowDataPacket } from "mysql2/promise";

import { runMigrations } from "./migration-runner.mjs";
import { MIGRATIONS_FOLDER, migrationsUpTo } from "./testing/migrations-folder";
import {
  createTestDatabase,
  skipWithoutTestDatabase,
  type TestDatabase,
} from "./testing/test-database";

// The migration that makes a reservation's number unique in its store. Where several
// share one, the reservation with a document keeps it, else the oldest; each other one
// takes the number with its rank, and its history names both. No other row changes.

const MIGRATION = fileURLToPath(
  new URL("./migrations/0145_payment_cancellation.sql", import.meta.url),
);

const LONG = "L".repeat(50);

/** id, store, number, creation date. */
const ROWS = [
  ["alone", "store_a", "2026-0001", "2026-01-01"],
  ["oldest", "store_a", "2026-0002", "2026-01-01"],
  ["second", "store_a", "2026-0002", "2026-01-02"],
  ["third", "store_a", "2026-0002", "2026-01-03"],
  // The same number in another store is no duplicate.
  ["other_store", "store_b", "2026-0002", "2026-01-04"],
  // The younger one has a contract: the customer may hold it with that number.
  ["no_contract", "store_b", "R2601-0042", "2026-01-01"],
  ["contract", "store_b", "R2601-0042", "2026-01-02"],
  // The number with its rank is already given.
  ["free", "store_c", "7", "2026-01-01"],
  ["blocked", "store_c", "7", "2026-01-02"],
  ["holds_rank", "store_c", "7-2", "2026-01-03"],
  // No room for a rank.
  ["long_first", "store_c", LONG, "2026-01-01"],
  ["long_second", "store_c", LONG, "2026-01-02"],
] as const;

const EXPECTED: Record<string, string> = {
  ...Object.fromEntries(ROWS.map(([id, , number]) => [id, number])),
  second: "2026-0002-2",
  third: "2026-0002-3",
  no_contract: "R2601-0042-2",
  blocked: "7-blocked",
  long_second: `${"L".repeat(28)}-long_second`,
};

describe("reservation numbers made unique", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let folder: string;
  let connection: Connection;

  const numbers = async () => {
    const [rows] = await connection.query<RowDataPacket[]>("SELECT id, number FROM reservations");
    return Object.fromEntries(rows.map((row) => [row.id, row.number]));
  };

  before(async () => {
    folder = await migrationsUpTo("0144_category_icon");
    database = await createTestDatabase("number_unique", { migrationsFolder: folder });
    connection = await database.connect();
    for (const [id, store, number, createdAt] of ROWS) {
      await connection.query(
        `INSERT INTO reservations
           (id, store_id, customer_id, number, reservation_status, start_date, end_date,
            subtotal_amount, deposit_amount, total_amount, created_at)
         VALUES (?, ?, 'customer', ?, 'completed', '2026-02-10 09:00:00', '2026-02-12 09:00:00',
            '80.00', '0.00', '80.00', ?)`,
        [id, store, number, `${createdAt} 08:00:00`],
      );
    }
    await connection.query(
      `INSERT INTO documents (id, reservation_id, document_type, number, file_url, file_name)
       VALUES ('doc', 'contract', 'contract', 'C-1', 'x', 'x.pdf')`,
    );
    await runMigrations({ databaseUrl: database.url, migrationsFolder: MIGRATIONS_FOLDER });
  });

  after(async () => {
    await connection?.end();
    await database?.drop();
    if (folder) await rm(folder, { recursive: true, force: true });
  });

  test("one of each group keeps its number, the others get one of their own", async () => {
    assert.deepEqual(await numbers(), EXPECTED);
  });

  test("each renamed reservation names both numbers in its history, the others none", async () => {
    const [lines] = await connection.query<RowDataPacket[]>(
      "SELECT reservation_id, description FROM reservation_activity ORDER BY reservation_id",
    );
    assert.deepEqual(
      lines.map((line) => [line.reservation_id, line.description]),
      ["blocked", "long_second", "no_contract", "second", "third"].map((id) => [
        id,
        `${ROWS.find(([row]) => row === id)?.[2]} → ${EXPECTED[id]}`,
      ]),
    );
  });

  test("the repair run again changes nothing", async () => {
    const statements = (await readFile(MIGRATION, "utf8"))
      .split("--> statement-breakpoint")
      .filter((statement) => !statement.includes("ALTER TABLE"));
    for (const statement of statements) await connection.query(statement);
    assert.deepEqual(await numbers(), EXPECTED);
    const [[count]] = await connection.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS n FROM reservation_activity",
    );
    assert.equal(count?.n, 5);
  });

  test("the store refuses a second reservation with a number it gave", async () => {
    await assert.rejects(
      connection.query("UPDATE reservations SET number = '2026-0001' WHERE id = 'third'"),
      /reservations_store_number_unique/,
    );
  });
});
