import { mount, pointerClick } from "@/lib/testing/dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { NextIntlClientProvider } from "next-intl";

import messages from "@/messages/de.json";

import { MapOnTap } from "./map-on-tap";

test("the map is not rendered before the visitor asks for it, and its notice comes first", () => {
  let rendered = 0;
  const ForeignMap = () => {
    rendered += 1;
    return <div data-map="" />;
  };
  const { container, unmount } = mount(
    <NextIntlClientProvider locale="de" timeZone="Europe/Berlin" messages={messages}>
      <MapOnTap
        address="Musterstraße 1, 12345 Musterstadt"
        directionsHref="https://maps.test/route"
      >
        <ForeignMap />
      </MapOnTap>
    </NextIntlClientProvider>,
  );

  assert.equal(rendered, 0);
  assert.match(container.textContent ?? "", /Musterstraße 1.*IP-Adresse an OpenFreeMap/);
  assert.ok(container.querySelector('a[href="https://maps.test/route"]'));

  const load = [...container.querySelectorAll("button")].find(
    (button) => button.textContent === "Karte laden",
  );
  assert.ok(load);
  pointerClick(load);
  assert.ok(container.querySelector("[data-map]"));
  unmount();
});
