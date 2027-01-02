import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { type Browser, chromium } from "playwright-core";
import { compile } from "tailwindcss";

// tsx loads the shared UI package through CommonJS with the classic JSX runtime.
Object.assign(globalThis, { React });

// iOS zooms the page when a focused field is set under 16px, at any width, so
// on a touch screen every field reads at 16px at least (the last rules of
// packages/ui/src/styles/globals.css). Measured in a real browser on the shared
// components with their own classes, a field's smaller text utilities included.
// Skipped where no Chrome is installed.

const MIN_FONT_SIZE = 16;
const MIN_TARGET = 44;
const WIDTHS = [320, 390, 640, 768, 844, 1024];

const require = createRequire(import.meta.url);
const WEB = fileURLToPath(new URL("../../", import.meta.url));
const UI_STYLES = path.join(WEB, "../../packages/ui/src/styles/globals.css");

const chrome = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  chromium.executablePath(),
].find((file): file is string => Boolean(file && existsSync(file)));

const compileStyles = async (html: string) => {
  const compiler = await compile(
    `@import "tailwindcss";
     @import "${WEB}graphical/generated/tailwind-theme.css";
     @import "${WEB}graphical/generated/theme.css";
     @import "${UI_STYLES}";`,
    {
      base: WEB,
      loadStylesheet: async (id, base) => {
        const file =
          id === "tailwindcss" ? require.resolve("tailwindcss/index.css") : path.resolve(base, id);
        return { path: file, base: path.dirname(file), content: readFileSync(file, "utf8") };
      },
    },
  );
  const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap((match) =>
    (match[1] ?? "")
      .replaceAll("&amp;", "&")
      .replaceAll("&gt;", ">")
      .replaceAll("&#x27;", "'")
      .split(/\s+/),
  );
  return compiler.build(classes);
};

const renderFields = async () => {
  const { Button, Checkbox, Input, InputGroup, InputGroupInput, Switch, Textarea } =
    await import("@louez/ui");

  return renderToStaticMarkup(
    <div>
      <section id="fields">
        {["text", "search", "email", "number", "date", "tel", "password"].map((type) => (
          <Input key={type} type={type} aria-label={type} />
        ))}
        <Input size="sm" aria-label="small" />
        <Input className="text-body-s" aria-label="smaller text" />
        <InputGroup>
          <InputGroupInput aria-label="grouped" />
        </InputGroup>
        <Textarea aria-label="textarea" />
        <input className="text-body-xs" aria-label="bare, one-time code" />
        <select className="text-body-s" aria-label="select" />
        <div contentEditable className="text-body-m" role="textbox" aria-label="rich text" />
        <div className="text-body-xl">
          <input className="text-[length:inherit]" aria-label="title" />
        </div>
      </section>
      <section id="controls" className="flex gap-[60px] p-[60px]">
        <Button size="icon-xs" aria-label="icon button" />
        <Checkbox aria-label="checkbox" />
        <Switch aria-label="switch" />
      </section>
    </div>,
  );
};

describe("fields and controls under a finger", { skip: chrome ? false : "no Chrome" }, () => {
  let browser: Browser;
  let document = "";

  before(async () => {
    const html = await renderFields();
    const css = await compileStyles(html);
    document = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body class="theme-lagon">${html}</body></html>`;
    browser = await chromium.launch({ executablePath: chrome });
  });
  after(async () => {
    await browser?.close();
  });

  const openPage = async (width: number, touch: boolean) => {
    const context = await browser.newContext({
      viewport: { width, height: 800 },
      hasTouch: touch,
      isMobile: touch,
    });
    const page = await context.newPage();
    await page.setContent(document);
    return page;
  };

  const fontSizes = (page: Awaited<ReturnType<typeof openPage>>) =>
    page.$$eval("#fields :is(input, textarea, select, [contenteditable])", (fields) =>
      fields.map((field) => ({
        label: field.getAttribute("aria-label"),
        size: Number.parseFloat(getComputedStyle(field).fontSize),
      })),
    );

  for (const width of WIDTHS) {
    test(`no field under ${MIN_FONT_SIZE}px on a touch screen ${width}px wide`, async () => {
      const page = await openPage(width, true);
      const sizes = await fontSizes(page);
      assert.equal(sizes.length, 15);
      assert.deepEqual(
        sizes.filter(({ size }) => size < MIN_FONT_SIZE),
        [],
      );
      assert.ok((sizes.at(-1)?.size ?? 0) > MIN_FONT_SIZE, "a larger field keeps its size");
      await page.context().close();
    });
  }

  test("a mouse keeps the 14px fields", async () => {
    const page = await openPage(1280, false);
    const sizes = await fontSizes(page);
    assert.equal(sizes.find(({ label }) => label === "text")?.size, 14);
    await page.context().close();
  });

  test(`a small control answers on ${MIN_TARGET}px under a finger, not under a mouse`, async () => {
    const targets = async (touch: boolean) => {
      const page = await openPage(1024, touch);
      const reach = await page.$$eval("#controls > [data-slot]", (controls) =>
        controls.map((control) => {
          const box = control.getBoundingClientRect();
          const x = box.x + box.width / 2;
          const y = box.y + box.height / 2;
          // 21px either side of the centre: the edge of a 44px target.
          return [
            [x - 21, y],
            [x + 21, y],
            [x, y - 21],
            [x, y + 21],
          ].every(([left = 0, top = 0]) =>
            control.contains(window.document.elementFromPoint(left, top)),
          );
        }),
      );
      await page.context().close();
      return reach;
    };
    assert.deepEqual(await targets(true), [true, true, true]);
    assert.deepEqual(await targets(false), [false, false, false]);
  });
});
