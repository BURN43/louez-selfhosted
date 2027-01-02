import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const SMTP_KEYS = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_SECURE",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "SMTP_FROM",
];
for (const key of SMTP_KEYS) delete process.env[key];

const transport = await import("./transport");
const { env } = await import("./env");

const SAVED = {
  host: "smtp.example.com",
  port: 465,
  secure: true,
  user: "shop@example.com",
  password: "saved",
  from: '"Shop" <shop@example.com>',
};

beforeEach(async () => {
  transport.setStoredSmtpSource(async () => null);
  await transport.refreshStoredSmtp();
});

test("without variables and without saved settings nothing is sent", async () => {
  assert.equal(transport.isEmailConfigured(), false);
  assert.equal(await transport.currentSmtp(), null);
});

test("saved settings are used once read", async () => {
  transport.setStoredSmtpSource(async () => SAVED);
  await transport.refreshStoredSmtp();
  assert.equal(transport.isEmailConfigured(), true);
  assert.deepEqual(await transport.currentSmtp(), { config: SAVED, isTyped: true });
});

test("a failed read keeps the last known settings", async () => {
  transport.setStoredSmtpSource(async () => SAVED);
  await transport.refreshStoredSmtp();
  transport.setStoredSmtpSource(async () => {
    throw new Error("database away");
  });
  await transport.refreshStoredSmtp();
  assert.equal(transport.isEmailConfigured(), true);
});

test("the SMTP_* variables win, and only as a complete set", async (t) => {
  transport.setStoredSmtpSource(async () => SAVED);
  await transport.refreshStoredSmtp();
  const mutable: Record<string, unknown> = env;
  t.after(() => {
    for (const key of SMTP_KEYS) delete mutable[key];
  });
  Object.assign(mutable, { SMTP_HOST: "mail.internal", SMTP_USER: "u", SMTP_PASSWORD: "p" });
  assert.equal((await transport.currentSmtp())?.config.host, SAVED.host);
  mutable.SMTP_FROM = "shop@example.com";
  const smtp = await transport.currentSmtp();
  assert.equal(smtp?.config.host, "mail.internal");
  assert.equal(smtp?.isTyped, false);
});

test("typed settings reach public mail servers only, on a mail port", async () => {
  await assert.rejects(transport.typedTransport({ ...SAVED, host: "127.0.0.1" }), {
    code: "EINTERNALHOST",
  });
  await assert.rejects(transport.typedTransport({ ...SAVED, host: "localhost" }), {
    code: "EINTERNALHOST",
  });
  await assert.rejects(transport.typedTransport({ ...SAVED, host: "8.8.8.8", port: 22 }), {
    code: "EINTERNALHOST",
  });
});

test("port 587 insists on encryption and checks the certificate for the typed name", async () => {
  const typed = await transport.typedTransport({
    ...SAVED,
    host: "8.8.8.8",
    port: 587,
    secure: false,
  });
  const options = typed.options as { requireTLS?: boolean; tls?: { servername?: string } };
  assert.equal(options.requireTLS, true);
  assert.equal(options.tls?.servername, "8.8.8.8");
});

test("a refusal is told without the server's own words", () => {
  const error = (code: string, message = "") => Object.assign(new Error(message), { code });
  assert.equal(transport.smtpProblemOf(error("EAUTH", "535 secret")), "auth");
  assert.equal(transport.smtpProblemOf(error("ENOTFOUND")), "host");
  assert.equal(transport.smtpProblemOf(error("ETIMEDOUT")), "connection");
  assert.equal(transport.smtpProblemOf(error("ESOCKET", "self-signed certificate")), "tls");
  assert.equal(transport.smtpProblemOf("odd"), "unknown");
});
