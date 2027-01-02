"use client";

import type { ComponentType } from "react";

import { cn } from "@louez/utils";

/** Two or three choices side by side, one of them on: the phone pages' switch. */
export const PhoneSegments = <Value extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  /** Names the group for a screen reader. */
  label: string;
  value: Value;
  options: ReadonlyArray<{
    value: Value;
    label: string;
    icon?: ComponentType<{ className?: string }>;
  }>;
  onChange: (value: Value) => void;
  className?: string;
}) => (
  <div
    role="group"
    aria-label={label}
    className={cn(
      "flex h-12 min-w-0 divide-x divide-foreground overflow-hidden corner-s edge-s border-foreground",
      className,
    )}
  >
    {options.map(({ value: option, label: text, icon: Icon }) => (
      <button
        key={option}
        type="button"
        aria-pressed={option === value}
        onClick={() => onChange(option)}
        className="flex min-w-0 flex-1 items-center justify-center gap-s px-s text-body-l font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:bg-foreground aria-pressed:text-background"
      >
        {Icon ? <Icon className="size-5 shrink-0 max-[22.5rem]:hidden" /> : null}
        <span className="truncate">{text}</span>
      </button>
    ))}
  </div>
);
