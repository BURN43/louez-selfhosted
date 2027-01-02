"use client";

import { useStore } from "@/contexts/store-context";
import { useCounterFormat } from "@/app/(dashboard)/dashboard/reservations/[id]/use-counter-format";

/** "yesterday, 18:00", "Fri 8 Jan, 18:00": a moment as the booking's page says it. */
export const useDayAndTime = (now: Date) => {
  const { timezone, currency } = useStore();
  const format = useCounterFormat({ now, timezone, currency });
  return (date: Date) => `${format.day(date)}, ${format.time(date)}`;
};
