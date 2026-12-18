import { NextResponse } from "next/server";
import { isSameOrigin } from "@/lib/server/origin";
import { clearSession } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Signs out of GitStory. The app authorization on GitHub stays in place (see /api/auth/disconnect). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: { code: "forbidden", message: "Cross-origin request refused." } }, { status: 403 });
  await clearSession();
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
