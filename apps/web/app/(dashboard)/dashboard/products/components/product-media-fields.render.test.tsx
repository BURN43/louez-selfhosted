import "@/lib/testing/install-dom";

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { act, type ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";

import { WhatsNewContext } from "@/components/shared/whats-new-provider";
import { useAppForm } from "@/hooks/form/form";
import { mount, settle } from "@/lib/testing/dom";
import messages from "@/messages/en.json";

import { ProductImageGallery } from "../[id]/components/product-image-gallery";
import type { ProductImageEnhanceControls } from "../hooks/use-product-image-enhance";
import { ProductMediaFields } from "./product-media-fields";

// A saved photo whose file left the storage: the form names it and stops
// counting it, and the product page shows what customers see.

Object.assign(globalThis, { self: window });
// The test browser loads no image, yet calls each one complete: here they are
// still loading until a test fails them.
Object.defineProperty(window.HTMLImageElement.prototype, "complete", { get: () => false });

const copy = messages.dashboard.products.form;
const noPhotos = messages.dashboard.products.detail.info.noImages;
const KEPT = "https://images.test/kept.jpg";
const GONE = "https://images.test/gone.jpg";
const noop = () => {};

const imageEnhance: ProductImageEnhanceControls = {
  enabled: false,
  backgroundRemovalEnabled: false,
  statusByImage: {},
  operationByImage: {},
  isRunning: false,
  isCancelling: false,
  batchProgress: null,
  credits: {
    enabled: false,
    enhanceCredits: 0,
    bgRemovalCredits: 0,
    totalCredits: null,
    isLoading: false,
    isExhausted: false,
    showExhaustedAlert: false,
    dismissExhaustedAlert: noop,
    batchTargetCount: 0,
  },
  canAffordOperation: () => true,
  showCreditsDialog: noop,
  enhanceImage: noop,
  removeBackground: noop,
  enhanceAllImages: noop,
  cancelRun: noop,
};

let unmount = () => {};
afterEach(() => unmount());

const render = (node: ReactNode) => {
  const view = mount(
    <NextIntlClientProvider locale="en" timeZone="Europe/Paris" messages={messages}>
      <WhatsNewContext.Provider
        value={{
          dismissFeature: noop,
          isFeatureDismissed: () => true,
          markSeen: noop,
          unseenIds: [],
        }}
      >
        {node}
      </WhatsNewContext.Provider>
    </NextIntlClientProvider>,
  );
  unmount = view.unmount;
  return view.container;
};

/** The browser's answer for a file the storage no longer has. */
const failImage = (container: HTMLElement, src: string) => {
  const image = [...container.querySelectorAll("img")].find((node) =>
    decodeURIComponent(node.src).includes(src),
  );
  assert.ok(image, `${src} is shown first`);
  act(() => {
    image.dispatchEvent(new window.Event("error") as unknown as Event);
  });
};

const MediaFields = ({
  removed,
  images = [KEPT, GONE],
  onReorder = noop,
  onReplace = noop,
  enhance = imageEnhance,
  phoneGallery = false,
}: {
  removed: number[];
  images?: string[];
  onReorder?: (images: string[]) => void;
  onReplace?: (index: number, file: File) => void;
  enhance?: ProductImageEnhanceControls;
  phoneGallery?: boolean;
}) => {
  const form = useAppForm({ defaultValues: { images, videoUrl: "" } });
  return (
    <ProductMediaFields
      form={form as never}
      imagesPreviews={images}
      isDragging={false}
      isUploadingImages={false}
      handleImageUpload={noop}
      handleDragOver={noop}
      handleDragEnter={noop}
      handleDragLeave={noop}
      handleDrop={noop}
      removeImage={(index) => removed.push(index)}
      reorderImages={onReorder}
      recropImage={noop}
      replaceImage={onReplace}
      canRecrop
      imageEnhance={enhance}
      phoneGallery={phoneGallery}
      imageHistory={[]}
      selectImageVersion={noop}
      deleteImageVersion={noop}
    />
  );
};

test("the form names a photo that no longer loads, leaves it out of the count, and removes it", () => {
  const removed: number[] = [];
  const container = render(<MediaFields removed={removed} />);
  assert.ok(container.textContent?.includes("2/5"));
  assert.ok(!container.textContent?.includes(copy.imageMissing));

  failImage(container, GONE);

  assert.ok(container.textContent?.includes("1/5"));
  assert.ok(container.textContent?.includes(copy.imageMissing));
  assert.ok(container.textContent?.includes(copy.imageMissingDescription));
  assert.equal(container.querySelectorAll(`[aria-label="${copy.openImageViewer}"]`).length, 1);

  const removeButtons = container.querySelectorAll<HTMLElement>(
    `[aria-label="${copy.removeImage}"]`,
  );
  act(() => removeButtons[1]?.click());
  assert.deepEqual(removed, [1]);
});

const FIVE = [1, 2, 3, 4, 5].map((n) => `https://images.test/${n}.jpg`);

const openActions = async (position: number) => {
  const name = copy.imageActions.replace("{position}", String(position));
  const trigger = document.querySelector<HTMLElement>(`[aria-label="${name}"]`);
  assert.ok(trigger, `photo ${position} has its actions button`);
  await act(async () => trigger.click());
  await settle();
};

const press = async (role: string, label: string) => {
  const item = [...document.querySelectorAll<HTMLElement>(role)].find(
    (node) => node.textContent === label,
  );
  assert.ok(item, `${label} is offered`);
  await act(async () => item.click());
  await settle();
};
const MENU_ITEM = '[role="menuitem"]';

test("five photos: the limit is explained, and each one can still be replaced", async () => {
  const replaced: [number, string][] = [];
  const container = render(
    <MediaFields
      removed={[]}
      images={FIVE}
      onReplace={(index, file) => replaced.push([index, file.name])}
    />,
  );
  assert.ok(container.textContent?.includes(copy.imagesLimitReached.replace("{max}", "5")));

  await openActions(4);
  await press(MENU_ITEM, copy.imageReplace);
  const input = container.querySelector<HTMLInputElement>(
    `input[aria-label="${copy.imageReplace}"]`,
  );
  assert.ok(input);
  const file = new window.File(["x"], "new.png", { type: "image/png" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  act(() => {
    input.dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event);
  });
  assert.deepEqual(replaced, [[3, "new.png"]]);
});

test("the actions menu orders the photos", async () => {
  const orders: string[][] = [];
  render(<MediaFields removed={[]} images={FIVE} onReorder={(next) => orders.push(next)} />);
  const [a, b, c, d, e] = FIVE;

  await openActions(3);
  await press(MENU_ITEM, copy.imageSetMain);
  await openActions(3);
  await press(MENU_ITEM, copy.imageMoveForward);
  await openActions(3);
  await press(MENU_ITEM, copy.imageMoveBack);
  assert.deepEqual(orders, [
    [c, a, b, d, e],
    [a, c, b, d, e],
    [a, b, d, c, e],
  ]);
});

test("the actions menu asks before it deletes a photo", async () => {
  const removed: number[] = [];
  render(<MediaFields removed={removed} images={FIVE} />);

  await openActions(2);
  await press(MENU_ITEM, copy.removeImage);
  assert.deepEqual(removed, []);
  assert.ok(document.body.textContent?.includes(copy.imageDeleteTitle));
  await press('[role="alertdialog"] button', copy.removeImage);
  assert.deepEqual(removed, [1]);
});

test("the product page leaves the photo out, and says there is none once all are gone", () => {
  const container = render(<ProductImageGallery images={[KEPT, GONE]} />);

  failImage(container, GONE);
  assert.equal(container.querySelectorAll("button").length, 1);
  assert.ok(!container.textContent?.includes(noPhotos));

  failImage(container, KEPT);
  assert.equal(container.querySelectorAll("button").length, 0);
  assert.ok(container.textContent?.includes(noPhotos));
});

test("without an image model nothing of it is offered; with one it is", async () => {
  const texts = () =>
    [...document.querySelectorAll(MENU_ITEM)].map((node) => node.textContent ?? "");
  const container = render(<MediaFields removed={[]} images={FIVE} />);
  assert.ok(!container.textContent?.includes(copy.aiEnhanceBatchAction));
  assert.equal(container.querySelector(`[aria-label="${copy.aiEnhanceAction}"]`), null);
  await openActions(1);
  assert.ok(!texts().includes(copy.aiEnhanceAction));
  unmount();

  const withAi = render(
    <MediaFields removed={[]} images={FIVE} enhance={{ ...imageEnhance, enabled: true }} />,
  );
  assert.ok(withAi.textContent?.includes(copy.aiEnhanceBatchAction));
});

test("on a phone the large photo is replaced by its own button, and the chosen one shows", async () => {
  const replaced: number[] = [];
  const container = render(
    <MediaFields
      removed={[]}
      images={FIVE}
      phoneGallery
      onReplace={(index) => replaced.push(index)}
    />,
  );
  const gallery = container.querySelector<HTMLElement>("[data-phone-gallery]");
  const show = gallery?.querySelector<HTMLElement>(
    `[aria-label="${copy.phone.showPhoto.replace("{position}", "3")}"]`,
  );
  act(() => show?.click());
  assert.equal(gallery?.querySelector("img")?.getAttribute("src"), FIVE[2]);

  act(() =>
    gallery?.querySelector<HTMLElement>('[data-attr="product.phone-replace-photo"]')?.click(),
  );
  const input = container.querySelector<HTMLInputElement>(
    `input[aria-label="${copy.imageReplace}"]`,
  );
  assert.ok(input);
  const file = new window.File(["x"], "new.png", { type: "image/png" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  act(() => {
    input.dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event);
  });
  assert.deepEqual(replaced, [2]);
});
