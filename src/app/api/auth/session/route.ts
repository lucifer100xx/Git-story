import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/server/env";
import { readSession } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public view of the session. Never includes tokens. */
export async function GET() {
  const env = serverEnv();
  const session = await readSession();
  return NextResponse.json(
    {
      authEnabled: env.authEnabled,
      serverToken: Boolean(env.publicToken),
      user: session ? session.user : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
