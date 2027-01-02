"use client";

import { CircleHelp } from "lucide-react";
import type { ReactNode } from "react";

import { Popover, PopoverPopup, PopoverTrigger } from "@louez/ui";
import { cn } from "@louez/utils";

interface HelpTipProps {
  /** Accessible name of the button. */
  label: string;
  /** Replaces the question mark. */
  icon?: ReactNode;
  className?: string;
  /** Marks the button for the landing demos. */
  demoTarget?: string;
  children: ReactNode;
}

/**
 * A short explanation behind a small icon. A tooltip never opens under a
 * finger, so this is a popover: it opens on tap, on hover and from the
 * keyboard. The icon is 24 px, the area that answers a finger 44 px.
 */
export const HelpTip = ({ label, icon, className, demoTarget, children }: HelpTipProps) => (
  <Popover>
    <PopoverTrigger
      aria-label={label}
      className={cn(
        "relative inline-flex size-6 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground before:absolute before:-inset-2.5",
        className,
      )}
      data-demo-target={demoTarget}
      delay={80}
      openOnHover
      type="button"
    >
      {icon ?? <CircleHelp aria-hidden="true" className="size-4" />}
    </PopoverTrigger>
    <PopoverPopup className="max-w-64" tooltipStyle>
      {children}
    </PopoverPopup>
  </Popover>
);
