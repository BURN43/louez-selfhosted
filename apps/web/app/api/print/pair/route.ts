import { NextResponse } from "next/server";

import { connectWorkstationInput } from "@louez/api/contracts/printing";
import { consumeRateLimit } from "@louez/api/platform/rate-limit";
import { connectWorkstation } from "@louez/api/services/printing";

import { getClientIp } from "@/lib/request";

const LIMIT = { windowMs: 10 * 60_000, max: 10 };

/** The print client trades the code shown in the settings for its key. */
export async function POST(request: Request) {
  const limit = await consumeRateLimit(
    `print-pair:${getClientIp(request.headers)}`.slice(0, 64),
    LIMIT,
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "too_many_attempts" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }
  const input = connectWorkstationInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const paired = await connectWorkstation(input.data.code);
  return paired
    ? NextResponse.json(paired, { headers: { "Cache-Control": "no-store" } })
    : NextResponse.json({ error: "code_invalid" }, { status: 403 });
}
