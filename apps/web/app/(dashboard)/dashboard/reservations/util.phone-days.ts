import { toStoreDate } from "@louez/utils";

import { buildDayAgenda, type AgendaEntry } from "@/lib/dashboard/util.day-agenda";

import type { ReservationStatus } from "./reservations-types";

interface DayReservation {
  status: ReservationStatus | null;
  startDate: Date;
  endDate: Date;
}

const LEAVES: readonly ReservationStatus[] = ["pending", "quote", "confirmed"];
const COMES_BACK: readonly ReservationStatus[] = [...LEAVES, "ongoing"];
const LATE: readonly ReservationStatus[] = ["confirmed", "ongoing"];

const has = (statuses: readonly ReservationStatus[], { status }: DayReservation) =>
  statuses.includes(status ?? "pending");

/**
 * Every hand-over and every return still to do from today on, by the clock.
 * `rows` are read oldest start first: with more to load, nothing past the last
 * row's start is shown yet, since a row not read may fall before it.
 */
export const getUpcomingEntries = <Row extends DayReservation>(
  rows: Row[],
  { todayStart, horizon }: { todayStart: Date; horizon: Date | null },
): AgendaEntry<Row>[] => {
  const shown = (date: Date) => date >= todayStart && (horizon === null || date <= horizon);
  return buildDayAgenda({
    departures: rows.filter((row) => has(LEAVES, row) && shown(row.startDate)),
    returns: rows.filter((row) => has(COMES_BACK, row) && shown(row.endDate)),
    now: todayStart,
  }).entries;
};

/** What a reservation waits for, its one line in a filtered list: once out, its return. */
export const getNextEntry = <Row extends DayReservation>(reservation: Row): AgendaEntry<Row> => {
  const isOut = reservation.status === "ongoing" || reservation.status === "completed";
  return {
    kind: isOut ? "return" : "departure",
    at: isOut ? reservation.endDate : reservation.startDate,
    reservation,
  };
};

export interface PhoneDay<Row> {
  /** The store's day, `2027-01-08`. */
  key: string;
  at: Date;
  /** Left over from a previous day: never handed over, or never brought back. */
  isLate: boolean;
  entries: AgendaEntry<Row>[];
}

/** The entries under their days, in the order they came. */
export const groupByDay = <Row extends DayReservation>(
  entries: AgendaEntry<Row>[],
  { todayStart, timezone }: { todayStart: Date; timezone: string },
): PhoneDay<Row>[] => {
  const days: PhoneDay<Row>[] = [];
  for (const entry of entries) {
    const key = toStoreDate(entry.at, timezone);
    const isLate = entry.at < todayStart && has(LATE, entry.reservation);
    const last = days.at(-1);
    if (last?.key === key && last.isLate === isLate) last.entries.push(entry);
    else days.push({ key, at: entry.at, isLate, entries: [entry] });
  }
  return days;
};
