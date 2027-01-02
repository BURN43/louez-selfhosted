import type { ReactNode } from "react";

import { cn } from "@louez/utils";

/** A block of the phone's home, edge to edge, a hairline under it. */
export const HomePhoneSection = ({
  title,
  late = false,
  children,
}: {
  title: string;
  /** The title in the destructive ink. */
  late?: boolean;
  children: ReactNode;
}) => (
  <section className="-mx-(--dashboard-gutter) edge-b-s border-border px-(--dashboard-gutter) py-xl first:pt-zero">
    <h2 data-phone-title className={cn("mb-m text-body-xl", late && "text-destructive")}>
      {title}
    </h2>
    {children}
  </section>
);
