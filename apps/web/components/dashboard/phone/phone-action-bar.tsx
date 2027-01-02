import type { ReactNode } from "react";

/**
 * The phone page's next step, fixed under the thumb in the tab bar's place
 * (the page calls `useHideMobileTabBar`), with the room it covers kept free.
 */
export const PhoneActionBar = ({ note, children }: { note?: ReactNode; children: ReactNode }) => (
  <>
    <div aria-hidden className={note ? "h-32 md:hidden" : "h-24 md:hidden"} />
    <div
      data-phone-bar
      className="fixed inset-x-0 bottom-0 z-30 edge-t-s border-border bg-background px-xl pt-l pb-[calc(var(--space-l)+env(safe-area-inset-bottom,0px))] md:hidden"
    >
      {note ? <div className="mb-m text-body-m text-muted-foreground">{note}</div> : null}
      <div className="flex gap-m">{children}</div>
    </div>
  </>
);
