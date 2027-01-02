import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// A recorded payment is cancelled, never deleted: its row is the store's record of the
// money. Only a test reservation, and an account deleted as a whole, take theirs with them.

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const ALLOWED = [
  "apps/web/lib/account-deletion/database-repository.ts",
  "packages/api/src/services/test-reservations.ts",
];

test("no other code deletes a payment", async () => {
  const deleting: string[] = [];
  const packages = await readdir(`${ROOT}packages`);
  const folders = [
    ...["app", "components", "lib"].map((name) => `apps/web/${name}`),
    ...packages.map((name) => `packages/${name}/src`),
  ];
  let read = 0;
  for (const folder of folders) {
    const names = await readdir(`${ROOT}${folder}`, { recursive: true }).catch(() => []);
    for (const name of names) {
      if (!/\.tsx?$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
      const path = `${folder}/${name}`;
      read++;
      const source = await readFile(`${ROOT}${path}`, "utf8");
      if (/\.delete\(\s*(\w+\.)?payments\s*\)/.test(source)) deleting.push(path);
    }
  }
  assert.ok(read > 500, `the sources were not found: ${read}`);
  assert.deepEqual(deleting.sort(), ALLOWED);
});
