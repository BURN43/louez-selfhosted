import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Connection, RowDataPacket } from "mysql2/promise";

import { migrationsUpTo } from "./testing/migrations-folder";
import {
  createTestDatabase,
  skipWithoutTestDatabase,
  type TestDatabase,
} from "./testing/test-database";

const MIGRATION = fileURLToPath(
  new URL("./migrations/0146_unit_records_and_numbers.sql", import.meta.url),
);

describe(
  "migration 0146: units already there get a number (database)",
  { skip: skipWithoutTestDatabase() },
  () => {
    let folder: string | undefined;
    let database: TestDatabase;
    let connection: Connection;

    before(async () => {
      folder = await migrationsUpTo("0144_category_icon");
      database = await createTestDatabase("unit_numbers_migration", { migrationsFolder: folder });
      connection = await database.connect();
    });

    after(async () => {
      await connection?.end();
      await database?.drop();
      if (folder) await rm(folder, { recursive: true, force: true });
    });

    test("each store's units are numbered by age, and the store goes on after the last", async () => {
      await connection.query(
        `INSERT INTO products (id, store_id, name, price, pricing_mode) VALUES
          ('trailer', 'store_a', 'Trailer', '40.00', 'day'),
          ('plate', 'store_a', 'Plate', '40.00', 'day'),
          ('kayak', 'store_b', 'Kayak', '40.00', 'day')`,
      );
      await connection.query(
        `INSERT INTO product_units (id, product_id, identifier, created_at) VALUES
          ('unit_2', 'plate', 'P', '2026-02-01 08:00:00'),
          ('unit_1', 'trailer', 'T', '2026-01-01 08:00:00'),
          ('unit_3', 'trailer', 'U', '2026-03-01 08:00:00'),
          ('unit_b', 'kayak', 'K', '2026-01-01 08:00:00')`,
      );
      const sql = await readFile(MIGRATION, "utf8");
      for (const statement of sql.split("--> statement-breakpoint")) {
        await connection.query(statement);
      }
      const [units] = await connection.query<RowDataPacket[]>(
        "SELECT id, store_id AS store, asset_number AS number FROM product_units ORDER BY id",
      );
      assert.deepEqual(units, [
        { id: "unit_1", store: "store_a", number: "GER-0001" },
        { id: "unit_2", store: "store_a", number: "GER-0002" },
        { id: "unit_3", store: "store_a", number: "GER-0003" },
        { id: "unit_b", store: "store_b", number: "GER-0001" },
      ]);
      const [sequences] = await connection.query<RowDataPacket[]>(
        "SELECT store_id AS store, next_number AS next FROM unit_number_sequences ORDER BY store_id",
      );
      assert.deepEqual(sequences, [
        { store: "store_a", next: 4 },
        { store: "store_b", next: 2 },
      ]);
    });
  },
);
