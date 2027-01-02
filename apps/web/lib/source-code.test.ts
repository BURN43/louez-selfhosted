import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { getSourceUrl, louezSourceUrlSchema, UPSTREAM_SOURCE_URL } from "./source-code";

const original = process.env.LOUEZ_SOURCE_URL;
afterEach(() => {
  if (original === undefined) delete process.env.LOUEZ_SOURCE_URL;
  else process.env.LOUEZ_SOURCE_URL = original;
});

test("unset or empty, the link opens the upstream repository", () => {
  delete process.env.LOUEZ_SOURCE_URL;
  assert.equal(getSourceUrl(), "https://github.com/Synapsr/Louez");
  process.env.LOUEZ_SOURCE_URL = "";
  assert.equal(getSourceUrl(), UPSTREAM_SOURCE_URL);
});

test("set, the link opens the instance's own source, read at call time", () => {
  process.env.LOUEZ_SOURCE_URL = "https://git.example.com/rental/louez";
  assert.equal(getSourceUrl(), "https://git.example.com/rental/louez");
});

test("only http(s) URLs pass the env schema", () => {
  for (const value of [undefined, "https://example.com/src", "http://localhost:8080/src"]) {
    assert.equal(louezSourceUrlSchema.safeParse(value).success, true, String(value));
  }
  for (const value of ["javascript:alert(1)", "ftp://example.com/src", "example.com/src"]) {
    assert.equal(louezSourceUrlSchema.safeParse(value).success, false, value);
  }
});

test("with env validation skipped, an invalid value never becomes the link", () => {
  process.env.LOUEZ_SOURCE_URL = "javascript:alert(1)";
  assert.equal(getSourceUrl(), UPSTREAM_SOURCE_URL);
});
