import assert from "node:assert/strict";
import { mock, test } from "node:test";

import sharp from "sharp";

let selfHosted = true;
let store: { id: string; faviconUrl: string | null; logoUrl: string | null } | null = null;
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
