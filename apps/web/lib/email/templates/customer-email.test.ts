import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { render } from "@react-email/render";

import {
  EMAIL_TEMPLATE_KEYS,
  emailTemplate,
  normalizeEmailDocument,
  type EmailDocument,
  type EmailTemplateKey,
} from "@louez/types";

import { standardEmailDocument } from "../editor/standard-emails";
import { sampleCustomerEmail } from "../util.customer-notification-preview";
import { customerEmailSubject } from "./customer-email";

const store = {
  name: "Verleih <b>Muster</b>",
  email: "hallo@verleih.example",
  phone: "0123",
  address: "Hauptstr. 1, 12345 Ort",
  theme: { primaryColor: "#0e7490" },
  settings: { currency: "EUR", country: "DE", timezone: "Europe/Berlin" },
  logoUrl: null,
};
const items = [{ name: "Betonmischer", quantity: 1, totalPrice: 60, imageUrl: null }];

const compose = (key: EmailTemplateKey, document?: EmailDocument, subject = "Hallo {number}") =>
  sampleCustomerEmail(key, {
    store,
    content: document && { subject, document: normalizeEmailDocument(key, document) },
    items,
    locale: "de",
  });
const textOf = (content: EmailDocument["content"]): EmailDocument => ({ type: "doc", content });

describe("the e-mails a store edits", () => {
  for (const key of EMAIL_TEMPLATE_KEYS) {
    test(`${key}: the standard e-mail is complete as it is`, async () => {
      const element = compose(key);
      const html = await render(element);
      const plain = await render(element, { plainText: true });
      assert.doesNotMatch(html, /\{[a-zA-Z]+\}|undefined|\[object/);
      assert.doesNotMatch(customerEmailSubject(element), /\{|undefined/);
      assert.match(plain, /Alex/);
      // Opening it in the editor and saving it unchanged changes nothing.
      const standard = standardEmailDocument(key, "de");
      assert.deepEqual(normalizeEmailDocument(key, standard), standard);
    });
  }

  test("what the store deletes or hides never takes the e-mail's use away", () => {
    for (const key of EMAIL_TEMPLATE_KEYS) {
      const { blocks, required } = emailTemplate(key);
      const hidden = blocks.map((id) => ({ type: "block", attrs: { id, hidden: true } }) as const);
      for (const document of [textOf([]), textOf([...hidden, ...hidden])]) {
        const kept = normalizeEmailDocument(key, document).content.flatMap((node) =>
          node.type === "block" ? [node.attrs] : [],
        );
        assert.deepEqual(new Set(kept.map(({ id }) => id)), new Set(blocks));
        assert.equal(kept.length, blocks.length);
        for (const { id, hidden: isHidden } of kept) assert.equal(isHidden, !required.includes(id));
      }
    }
  });

  test("the store's name, address and contact close every e-mail, whatever is hidden", async () => {
    const html = await render(compose("customer_request_rejected", textOf([])));
    assert.match(html, /Hauptstr\. 1/);
    assert.match(html, /hallo@verleih\.example/);
  });

  test("text and placeholders are text, never markup; only https links stay links", async () => {
    const html = await render(
      compose(
        "customer_request_rejected",
        textOf([
          {
            type: "paragraph",
            content: [
              { type: "text", text: "<script>alert(1)</script>" },
              { type: "placeholder", attrs: { id: "storeName" } },
              { type: "placeholder", attrs: { id: "total" } },
              {
                type: "text",
                text: "böse",
                marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
              },
              {
                type: "text",
                text: "gut",
                marks: [{ type: "link", attrs: { href: "https://verleih.example/regeln" } }],
              },
            ],
          },
        ]),
      ),
    );
    assert.doesNotMatch(html, /<script|javascript:|<b>Muster/);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /href="https:\/\/verleih\.example\/regeln"/);
  });

  test("the subject fills its placeholders and stays one line", () => {
    const element = compose("customer_request_received", textOf([]), "Anfrage {number}\r\nBcc: x");
    assert.equal(customerEmailSubject(element), "Anfrage 1042 Bcc: x");
  });
});
