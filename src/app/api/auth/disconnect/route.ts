import { NextResponse } from "next/server";
import { revokeGrant } from "@/lib/server/oauth";
import { isSameOrigin } from "@/lib/server/origin";
import { clearSession, readSession } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Revokes GitStory's authorization on GitHub, then clears the session. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: { code: "forbidden", message: "Cross-origin request refused." } }, { status: 403 });
  const session = await readSession();
  const revoked = session ? await revokeGrant(session.accessToken) : true;
  await clearSession();
  return NextResponse.json({ ok: true, revoked }, { headers: { "Cache-Control": "no-store" } });
}
