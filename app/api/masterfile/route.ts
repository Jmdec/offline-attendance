// app/api/masterfile/route.ts
//
// Server-side proxy: kinukuha ang Active employees mula sa Laravel gamit ang
// SYNC_KEY at INFINITECH_URL na nasa .env na ng app (server lang, hindi
// nakikita ng browser). Tinatawag ng Register page via GET /api/masterfile.
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Gawing base URL lang, kahit ang laman ng INFINITECH_URL ay may "/api"
// o "/api/attendance-sync" sa dulo.
const baseUrl = (raw: string) =>
  raw
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api\/attendance-sync$/, "")
    .replace(/\/attendance-sync$/, "")
    .replace(/\/api$/, "");

export async function GET() {
  const key = process.env.SYNC_KEY ?? process.env.ATTENDANCE_SYNC_KEY;
  const base = baseUrl(
    process.env.INFINITECH_URL ?? "https://api.infinitechphil.com",
  );

  if (!key) {
    return NextResponse.json(
      { success: false, message: "SYNC_KEY is not set." },
      { status: 500 },
    );
  }

  try {
    const res = await fetch(`${base}/api/attendance-employees`, {
      headers: { Accept: "application/json", "X-API-Key": key },
      cache: "no-store",
    });

    const text = await res.text();

    return new NextResponse(text, {
      status: res.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Cannot reach the server." },
      { status: 502 },
    );
  }
}
