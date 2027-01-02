import { NextResponse } from "next/server";

import { pollPrintJobsInput } from "@louez/api/contracts/printing";
import { pollPrintJobs } from "@louez/api/services/printing";

/** The print client says it is there, how its last job went, and takes the next one. */
export async function POST(request: Request) {
  const key = /^Bearer (lzp_[\w-]{43})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!key) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const input = pollPrintJobsInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const answer = await pollPrintJobs(key, input.data);
  if (!answer) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { job } = answer;
  return NextResponse.json(
    { job: job && { ...job, pdf: job.pdf.toString("base64") } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
