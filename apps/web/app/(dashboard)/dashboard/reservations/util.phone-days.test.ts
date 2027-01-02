import assert from "node:assert/strict";
import { test } from "node:test";

import type { ReservationStatus } from "./reservations-types";
import { getNextEntry, getUpcomingEntries, groupByDay } from "./util.phone-days";

const timezone = "Europe/Berlin";
const todayStart = new Date("2031-06-09T22:00:00Z");
const row = (id: string, status: ReservationStatus, start: string, end: string) => ({
  id,
  status,
  startDate: new Date(start),
  endDate: new Date(end),
});
const ids = (entries: ReturnType<typeof getUpcomingEntries<ReturnType<typeof row>>>) =>
  entries.map(({ kind, reservation }) => `${reservation.id}:${kind}`);

test("each pickup and each return stands on its day, what is done or past does not", () => {
  const rows = [
    row("out", "ongoing", "2031-06-08T07:00:00Z", "2031-06-10T07:00:00Z"),
    row("late", "confirmed", "2031-06-09T07:00:00Z", "2031-06-11T07:00:00Z"),
    row("next", "confirmed", "2031-06-10T07:00:00Z", "2031-06-12T07:00:00Z"),
    row("back", "completed", "2031-06-08T07:00:00Z", "2031-06-10T08:00:00Z"),
  ];
  assert.deepEqual(ids(getUpcomingEntries(rows, { todayStart, horizon: null })), [
    "out:return",
    "next:departure",
    "late:return",
    "next:return",
  ]);
});

test("with more to load, nothing past the last start read is shown", () => {
  const rows = [
    row("a", "confirmed", "2031-06-10T07:00:00Z", "2031-06-20T07:00:00Z"),
    row("b", "pending", "2031-06-11T07:00:00Z", "2031-06-12T07:00:00Z"),
  ];
  assert.deepEqual(ids(getUpcomingEntries(rows, { todayStart, horizon: rows[1]!.startDate })), [
    "a:departure",
    "b:departure",
  ]);
});

test("days are the store's, and a late one stands apart from a past request", () => {
  const entries = [
    row("late", "ongoing", "2031-06-01T07:00:00Z", "2031-06-09T16:00:00Z"),
    row("asked", "pending", "2031-06-09T17:00:00Z", "2031-06-12T07:00:00Z"),
    // 00:30 on the 10th in Berlin, still the 9th in UTC.
    row("night", "confirmed", "2031-06-09T22:30:00Z", "2031-06-12T07:00:00Z"),
  ].map(getNextEntry);
  assert.deepEqual(
    groupByDay(entries, { todayStart, timezone }).map((day) => [
      day.key,
      day.isLate,
      day.entries.length,
    ]),
    [
      ["2031-06-09", true, 1],
      ["2031-06-09", false, 1],
      ["2031-06-10", false, 1],
    ],
  );
});
