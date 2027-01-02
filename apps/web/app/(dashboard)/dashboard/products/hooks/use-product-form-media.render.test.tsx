import "@/lib/testing/install-dom";

import assert from "node:assert/strict";
import { afterEach, before, mock, test } from "node:test";
import { act } from "react";
import { NextIntlClientProvider } from "next-intl";

import type { ProductImageHistory } from "@louez/types";

import { toastManager } from "@louez/ui";

import { useAppForm } from "@/hooks/form/form";
import { mount, settle } from "@/lib/testing/dom";
import messages from "@/messages/en.json";

// Replacing a photo of the product form: the new file takes the old one's
// place, with the five photos a product holds already there.

Object.assign(globalThis, { self: window, FileReader: window.FileReader });

const deleted: string[] = [];
let uploads = 0;
mock.module("@/hooks/use-image-upload", {
  namedExports: {
    useImageUpload: () => ({
      uploadImage: async () => {
        uploads += 1;
        return { url: `https://images.test/new-${uploads}.png` };
      },
      deleteImage: async (url: string) => {
        deleted.push(url);
      },
    }),
  },
});
mock.module("./use-product-image-enhance", {
  namedExports: { useProductImageEnhance: () => ({ isRunning: false, enhanceReviewItems: [] }) },
});

type UseProductFormMedia = typeof import("./use-product-form-media").useProductFormMedia;
let useProductFormMedia: UseProductFormMedia;
before(async () => {
  ({ useProductFormMedia } = await import("./use-product-form-media"));
});

const PHOTOS = [1, 2, 3, 4, 5].map((n) => `https://images.test/${n}.jpg`);
const HISTORY: ProductImageHistory[] = PHOTOS.map((url) => ({
  id: `history-${url}`,
  versions: [{ id: `version-${url}`, url, kind: "original" }],
}));

let media: ReturnType<UseProductFormMedia>;
let values: { images: string[]; imageHistory: ProductImageHistory[] };

let photos = PHOTOS;
const Form = () => {
  const form = useAppForm({ defaultValues: { images: photos, imageHistory: HISTORY } });
  return (
    <form.Subscribe selector={(state) => state.values}>
      {(current) => <Media form={form as never} current={current} />}
    </form.Subscribe>
  );
};

const Media = ({ form, current }: { form: never; current: typeof values }) => {
  values = current;
  media = useProductFormMedia({
    form,
    imagesPreviews: current.images,
    imageHistory: current.imageHistory,
  });
  return null;
};

let unmount = () => {};
afterEach(() => unmount());

const render = () => {
  uploads = 0;
  deleted.length = 0;
  unmount = mount(
    <NextIntlClientProvider locale="en" timeZone="Europe/Paris" messages={messages}>
      <Form />
    </NextIntlClientProvider>,
  ).unmount;
};

const replace = async (index: number, type: string) => {
  const file = new window.File([new Uint8Array([1, 2, 3])], "photo", { type }) as unknown as File;
  await act(async () => {
    await media.replaceImage(index, file);
  });
  await settle();
};

const withNewAt = (index: number) =>
  PHOTOS.map((url, place) => (place === index ? "https://images.test/new-1.png" : url));

test("at the limit, a replaced photo keeps its place once through the crop dialog", async () => {
  render();
  await replace(2, "image/png");
  assert.equal(media.isCropDialogOpen, true);
  assert.deepEqual(values.images, PHOTOS, "nothing changes before the dialog is confirmed");

  await act(async () => {
    await media.keepCurrentCropOriginalAndProceed();
  });
  await settle();

  assert.deepEqual(values.images, withNewAt(2));
  assert.equal(media.isCropDialogOpen, false);
  assert.ok(
    !JSON.stringify(values.imageHistory).includes(PHOTOS[2] ?? ""),
    "the old photo leaves with its versions",
  );
  assert.deepEqual(deleted, [], "the saved file stays until the form is saved");
});

test("a file the crop dialog cannot open replaces the photo right away", async () => {
  render();
  await replace(0, "image/gif");
  assert.equal(media.isCropDialogOpen, false);
  assert.deepEqual(values.images, withNewAt(0));
});

test("a file that is not a photo changes nothing", async () => {
  render();
  await replace(4, "application/pdf");
  assert.equal(uploads, 0);
  assert.deepEqual(values.images, PHOTOS);
});

test("two photos for one free place: the one taken is said, not dropped in silence", async () => {
  photos = PHOTOS.slice(0, 4);
  const toasts: unknown[] = [];
  const add = mock.method(toastManager, "add", (toast: { title?: unknown }) => {
    toasts.push(toast.title);
    return "toast";
  });
  render();
  photos = PHOTOS;
  const files = ["a", "b"].map(
    (name) =>
      new window.File([new Uint8Array([1])], name, { type: "image/png" }) as unknown as File,
  );
  await act(async () => {
    await media.handleImageUpload({
      target: { files, value: "" },
    } as unknown as Parameters<typeof media.handleImageUpload>[0]);
  });
  for (let tries = 0; tries < 20 && media.cropQueueItems.length === 0; tries += 1) await settle();
  add.mock.restore();
  assert.deepEqual(toasts, ["1 of 2 photos added"]);
  assert.equal(media.cropQueueItems.length, 1);
});
