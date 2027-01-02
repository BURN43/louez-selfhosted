import "@/lib/testing/install-dom";

import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { act } from "react";
import { NextIntlClientProvider } from "next-intl";

import { mount, settle } from "@/lib/testing/dom";
import messages from "@/messages/en.json";

// The phone's save bar: shown with a change, it saves and discards, and says
// when a save has no network to go through.

mock.module("next/navigation", {
  namedExports: { usePathname: () => "/dashboard/products/p1", useRouter: () => ({}) },
});
mock.module("@/components/shared/keyboard-shortcuts-provider", {
  namedExports: { useKeyboardHotkey: () => ({ label: "⌘S" }) },
});
mock.module("@/hooks/use-leave-guard", {
  namedExports: { useLeaveGuard: () => ({ dialog: null }) },
});

let unmount = () => {};
let online = true;
Object.defineProperty(window.navigator, "onLine", { get: () => online, configurable: true });
Object.defineProperty(globalThis.navigator, "onLine", { get: () => online, configurable: true });
afterEach(() => {
  unmount();
  online = true;
});

const calls: string[] = [];
const show = async (props: { isDirty: boolean; isLoading?: boolean }) => {
  calls.length = 0;
  const { FloatingSaveBar } = await import("./floating-save-bar");
  const mounted = mount(
    <NextIntlClientProvider locale="en" timeZone="Europe/Berlin" messages={messages}>
      <FloatingSaveBar
        isDirty={props.isDirty}
        isLoading={props.isLoading ?? false}
        onReset={() => calls.push("discard")}
        onSubmit={() => calls.push("save")}
      />
    </NextIntlClientProvider>,
  );
  unmount = mounted.unmount;
  await settle();
  return () => mounted.container.querySelector<HTMLElement>("[data-phone-bar]");
};

test("no change, no bar; with one it discards and saves", async () => {
  let bar = await show({ isDirty: false });
  assert.equal(bar(), null);
  unmount();
  bar = await show({ isDirty: true });
  for (const button of bar()?.querySelectorAll("button") ?? []) act(() => button.click());
  assert.deepEqual(calls, ["discard", "save"]);
});

test("without a network the bar says nothing is saved yet, until it is back", async () => {
  const bar = await show({ isDirty: true, isLoading: true });
  const note = messages.common.offlineNotSaved;
  assert.ok(!bar()?.textContent?.includes(note));
  online = false;
  act(() => void window.dispatchEvent(new window.Event("offline")));
  assert.ok(bar()?.textContent?.includes(note));
  online = true;
  act(() => void window.dispatchEvent(new window.Event("online")));
  assert.ok(!bar()?.textContent?.includes(note));
});
