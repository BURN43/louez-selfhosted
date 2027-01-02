import assert from "node:assert/strict";
import test from "node:test";

import { InternalHostError, isPublicAddress, resolvePublicHost } from "./util.public-host";

test("internal addresses are told from public ones", () => {
  for (const address of [
    "127.0.0.1",
    "10.1.2.3",
    "172.20.0.5",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "255.255.255.255",
    "::1",
    "::",
    "::ffff:127.0.0.1",
    "fd00::1",
    "fe80::1",
    "2002:7f00:1::",
    "not-an-address",
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
});

test("a name with one internal address is refused, whatever the others", async () => {
  await assert.rejects(
    resolvePublicHost("mail.example.com", async () => [
      { address: "8.8.8.8" },
      { address: "127.0.0.1" },
    ]),
    InternalHostError,
  );
  await assert.rejects(
    resolvePublicHost("mail.example.com", async () => []),
    InternalHostError,
  );
});

test("the address is returned, so the name is not resolved a second time", async () => {
  assert.equal(
    await resolvePublicHost("mail.example.com", async () => [{ address: "8.8.4.4" }]),
    "8.8.4.4",
  );
});
