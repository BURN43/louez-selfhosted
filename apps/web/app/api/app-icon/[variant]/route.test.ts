import assert from "node:assert/strict";
import { mock, test } from "node:test";

import sharp from "sharp";

let selfHosted = true;
let store: {
  id: string;
  name: string;
  faviconUrl: string | null;
  logoUrl: string | null;
  theme?: { primaryColor: string };
} | null = null;
let readFrom: string | null = null;
let logo: string | null = null;

mock.module("@/lib/hosting", { namedExports: { isSelfHosted: () => selfHosted } });
mock.module("@/lib/instance-store.server", {
  namedExports: { getInstanceStore: async () => store },
});
mock.module("@/lib/pdf/image-utils", {
  namedExports: {
    readStoreLogoForPdf: async ({ logoUrl }: { logoUrl: string }) => {
      readFrom = logoUrl;
      return logo;
    },
  },
});
mock.module("next/server", {
  namedExports: { connection: async () => undefined, NextResponse: Response },
});

const get = async (variant: string) => {
  const { GET } = await import("./route");
  return GET(new Request("https://rental.example/"), { params: Promise.resolve({ variant }) });
};

test("the icon is the store's symbol on a square tile", async () => {
  const wide = await sharp({
    create: { width: 400, height: 100, channels: 3, background: "#cc0000" },
  })
    .png()
    .toBuffer();
  logo = `data:image/png;base64,${wide.toString("base64")}`;
  store = {
    id: "store",
    name: "Example",
    faviconUrl: "/files/store/logo/f.png",
    logoUrl: "/files/store/logo/l.png",
  };

  const response = await get("192");
  assert.equal(response.status, 200);
  assert.equal(readFrom, "/files/store/logo/f.png");
  const { width, height, format } = await sharp(
    Buffer.from(await response.arrayBuffer()),
  ).metadata();
  assert.deepEqual([width, height, format], [192, 192, "png"]);
});

test("a wide logo alone gives way to the store's initial on its colour", async () => {
  const color = (data: Buffer, at: number) => [...data.subarray(at, at + 3)];
  const draw = async (width: number, name: string) => {
    const bytes = await sharp({
      create: { width, height: 100, channels: 3, background: "#cc0000" },
    })
      .png()
      .toBuffer();
    logo = `data:image/png;base64,${bytes.toString("base64")}`;
    store = {
      id: "store",
      name,
      faviconUrl: null,
      logoUrl: "/files/store/logo/l.png",
      theme: { primaryColor: "#ffc20e" },
    };
    const response = await get("maskable-192");
    assert.equal(response.status, 200);
    const { data, info } = await sharp(Buffer.from(await response.arrayBuffer()))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [192, 192]);
    return data;
  };

  const wide = await draw(400, "iota");
  assert.deepEqual(color(wide, 0), [255, 194, 14]);
  // The stroke of the capital I runs through the middle of the tile, in dark ink on yellow.
  assert.deepEqual(color(wide, (96 * 192 + 96) * 3), [17, 17, 17]);

  // A square logo stays, and so does one whose store's name the font cannot draw.
  assert.deepEqual(color(await draw(100, "iota"), 0), [255, 255, 255]);
  assert.deepEqual(color(await draw(400, "貸出"), 0), [255, 255, 255]);
});

test("without a logo, or on Louez Cloud, the app's own icon answers", async () => {
  logo = null;
  assert.equal((await get("512")).headers.get("location"), "/icons/icon-512.png");
  selfHosted = false;
  assert.equal((await get("180")).headers.get("location"), "/apple-touch-icon.png");
  selfHosted = true;
});

test("an unknown size is not found", async () => {
  assert.equal((await get("7000")).status, 404);
  assert.equal((await get("constructor")).status, 404);
});
