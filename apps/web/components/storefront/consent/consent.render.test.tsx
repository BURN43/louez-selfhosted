import { mount, pointerClick, settle } from "@/lib/testing/dom";

import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";
import React, { type ComponentProps } from "react";

import { NextIntlClientProvider } from "next-intl";

import { ConsentProvider } from "@/contexts/consent-context";
import { AnalyticsProvider } from "@/contexts/analytics-context";
import { consentStorageKey } from "@/lib/consent/consent-record";
import { type ConsentServiceId, VISIT_STORAGE_PREFIX } from "@/lib/consent/services";
import messages from "@/messages/de.json";

import { MapOnTap } from "../map-on-tap";
import { ConsentSettingsButton } from "./consent-settings-button";

// tsx loads the shared UI package through CommonJS with the classic JSX runtime.
Object.assign(globalThis, { React });

mock.module("@/components/storefront/ui/storefront-link", {
  namedExports: { StorefrontLink: (props: ComponentProps<"a">) => <a {...props} /> },
});
let ConsentBanner: (typeof import("./consent-banner"))["ConsentBanner"];
before(async () => {
  ({ ConsentBanner } = await import("./consent-banner"));
});

const KEY = consentStorageKey("store-1");
const SERVICES: ConsentServiceId[] = ["shop", "choice", "visits", "openfreemap"];

const open = ({
  services = SERVICES,
  mode = "auto",
}: { services?: ConsentServiceId[]; mode?: "auto" | "always" | "off" } = {}) => {
  const page = mount(
    <NextIntlClientProvider locale="de" timeZone="Europe/Berlin" messages={messages}>
      <ConsentProvider storeId="store-1" mode={mode} services={services}>
        <AnalyticsProvider storeSlug="velos">
          <MapOnTap address="Musterstraße 1" directionsHref="https://maps.test/route">
            <div data-map="" />
          </MapOnTap>
          <ConsentSettingsButton />
          <ConsentBanner storeName="Beispielverleih" />
        </AnalyticsProvider>
      </ConsentProvider>
    </NextIntlClientProvider>,
  );
  const button = (name: string) => {
    const found = [...document.querySelectorAll("button")].filter(
      (candidate) => candidate.textContent?.trim() === name,
    );
    return found.at(-1) ?? null;
  };
  return {
    unmount: page.unmount,
    button,
    press: async (name: string) => {
      const target = button(name);
      assert.ok(target, name);
      pointerClick(target);
      await settle();
    },
    hasBanner: () => document.querySelector("[data-slot=consent-banner]") !== null,
    hasMap: () => document.querySelector("[data-map]") !== null,
  };
};
const keys = () => [...Object.keys(window.localStorage), ...Object.keys(window.sessionStorage)];
const VISIT_KEY = `${VISIT_STORAGE_PREFIX}velos`;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

test("before a choice, and after refusing, nothing loads and nothing but the choice is kept", async () => {
  const page = open();
  assert.ok(page.hasBanner());
  assert.equal(page.hasMap(), false);
  assert.deepEqual(keys(), []);

  await page.press("Nur notwendige");
  assert.equal(page.hasBanner(), false);
  assert.equal(page.hasMap(), false);
  assert.deepEqual(keys(), [KEY]);
  page.unmount();

  const again = open();
  assert.equal(again.hasBanner(), false, "not asked twice");
  await again.press("Karte laden");
  assert.ok(again.hasMap(), "a refusal leaves the tap");
  assert.deepEqual(keys(), [KEY], "and the tap decides for this once");
  again.unmount();
});

test("consent loads the map and keeps the visit; withdrawing it takes both away", async () => {
  const page = open();
  await page.press("Alle akzeptieren");
  assert.ok(page.hasMap());
  assert.deepEqual(keys().sort(), [KEY, VISIT_KEY].sort());
  const visit = window.sessionStorage.getItem(VISIT_KEY);
  page.unmount();

  const later = open();
  await settle();
  assert.ok(later.hasMap());
  assert.equal(window.sessionStorage.getItem(VISIT_KEY), visit, "the same visit");

  await later.press("Cookie-Einstellungen");
  await later.press("Nur notwendige");
  assert.equal(later.hasMap(), false);
  assert.deepEqual(keys(), [KEY]);
  later.unmount();
});

test("always load allows the map alone; the rest is still asked", async () => {
  const page = open();
  await page.press("Immer laden");
  assert.ok(page.hasMap());
  assert.ok(page.hasBanner());
  assert.deepEqual(keys(), [KEY]);
  page.unmount();
});

test("the choice starts with nothing selected, and saving it changes only what was touched", async () => {
  const page = open();
  await page.press("Auswählen");
  const switches = [...document.querySelectorAll<HTMLElement>("[role=switch]")];
  assert.deepEqual(
    switches.map((element) => element.getAttribute("aria-checked")),
    ["false", "false"],
  );
  const external = switches[1];
  assert.ok(external);
  pointerClick(external);
  await settle();
  await page.press("Auswahl speichern");
  assert.ok(page.hasMap());
  assert.equal(window.sessionStorage.getItem(VISIT_KEY), null);
  page.unmount();
});

test("a service added later asks again, and stays shut until then", async () => {
  const before = open({ services: ["shop", "visits"] });
  await before.press("Alle akzeptieren");
  before.unmount();

  const page = open();
  await settle();
  assert.ok(page.hasBanner());
  assert.equal(page.hasMap(), false);
  assert.ok(window.sessionStorage.getItem(VISIT_KEY), "what was allowed stays allowed");
  page.unmount();
});

test("switched off, nobody is asked and an earlier consent opens nothing", async () => {
  const before = open();
  await before.press("Alle akzeptieren");
  before.unmount();

  const page = open({ mode: "off" });
  await settle();
  assert.equal(page.hasBanner(), false);
  assert.equal(page.button("Cookie-Einstellungen"), null);
  assert.equal(page.button("Immer laden"), null);
  assert.equal(page.hasMap(), false);
  page.unmount();
});
