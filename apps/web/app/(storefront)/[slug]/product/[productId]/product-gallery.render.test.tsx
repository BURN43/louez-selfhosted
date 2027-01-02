import "@/lib/testing/install-dom";

import assert from "node:assert/strict";
import { mock, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { NextIntlClientProvider } from "next-intl";

import messages from "@/messages/de.json";

// tsx loads the shared UI package through CommonJS with the classic JSX runtime.
Object.assign(globalThis, { React });

mock.module("@/components/product/product-image", {
  namedExports: { ProductImage: ({ alt }: { alt: string }) => <i>{alt}</i> },
});

test("a product's YouTube video is a link: the page itself asks YouTube for nothing", async () => {
  const { ProductGallery } = await import("./product-gallery");
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="de" timeZone="Europe/Berlin" messages={messages}>
      <ProductGallery
        images={["/files/a.jpg"]}
        videoUrl="youtu.be/dQw4w9WgXcQ"
        productName="Zelt"
      />
    </NextIntlClientProvider>,
  );

  assert.match(html, /<a href="https:\/\/youtu\.be\/dQw4w9WgXcQ"[^>]*rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /<video|<iframe|src="[^"]*youtu/);
});
