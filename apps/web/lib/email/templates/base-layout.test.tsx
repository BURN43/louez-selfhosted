import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { render } from "@react-email/components";

import { BaseLayout } from "./base-layout";

const previous = process.env.LOUEZ_BILLING;

afterEach(() => {
  if (previous === undefined) delete process.env.LOUEZ_BILLING;
  else process.env.LOUEZ_BILLING = previous;
});

const renderMail = () =>
  render(
    <BaseLayout preview="Vorschau" storeName="Werkzeugverleih" locale="de">
      <p>Hallo</p>
    </BaseLayout>,
  );

describe("the customer e-mail footer's Louez credit", () => {
  it("is absent on a self-hosted instance", async () => {
    delete process.env.LOUEZ_BILLING;
    const html = await renderMail();
    assert.match(html, /Werkzeugverleih/);
    assert.doesNotMatch(html, /louez\.io/i);
  });

  it("stays on Louez Cloud", async () => {
    process.env.LOUEZ_BILLING = "cloud";
    assert.match(await renderMail(), /louez\.io/i);
  });
});
