// File: app/api/attendance/active-employees/route.ts
//
// Read-only endpoint para sa Offline Attendance app.
// - Sariling key lang ang tinatanggap (hindi admin session).
// - Ang ibinabalik: id_number at full_name ng ACTIVE employees. Wala nang iba.
//
// .env.local / server env:
//   ATTENDANCE_API_KEY=<random string>
//   ATTENDANCE_ALLOWED_ORIGIN=https://your-attendance-domain.com
//     (comma-separated kung marami; "*" para payagan lahat, hindi inirerekomenda)
import { timingSafeEqual } from "crypto";
import { type NextRequest, NextResponse } from "next/server";

const laravelUrl = process.env.LARAVEL_API_URL || "http://localhost:8000";

const allowedOrigins = (process.env.ATTENDANCE_ALLOWED_ORIGIN ?? "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

function corsHeaders(request: NextRequest): Record<string, string> {
  const origin = request.headers.get("origin") ?? "";
  const ok = allowedOrigins.includes("*") || allowedOrigins.includes(origin);

  return {
    ...(ok
      ? {
          "Access-Control-Allow-Origin": allowedOrigins.includes("*")
            ? "*"
            : origin,
        }
      : {}),
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    Vary: "Origin",
  };
}

function keyMatches(provided: string, expected: string) {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);

  return a.length === b.length && timingSafeEqual(a, b);
}

const fullName = (e: any) =>
  [
    e.first_name,
    e.middle_name
      ? `${String(e.middle_name).trim().charAt(0).toUpperCase()}.`
      : null,
    e.last_name,
    e.suffix,
  ]
    .filter(Boolean)
    .join(" ");

// Preflight (kailangan ng browser dahil may Authorization header)
export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function GET(request: NextRequest) {
  const headers = corsHeaders(request);
  const json = (body: unknown, status = 200) =>
    NextResponse.json(body, { status, headers });

  const expectedKey = process.env.ATTENDANCE_API_KEY;
  const serviceToken = process.env.LARAVEL_SERVICE_TOKEN;

  if (!expectedKey || !serviceToken) {
    return json(
      { success: false, message: "Attendance service is not configured." },
      500,
    );
  }

  const provided = (request.headers.get("authorization") ?? "")
    .replace(/^Bearer\s+/i, "")
    .trim();

  if (!provided || !keyMatches(provided, expectedKey)) {
    return json({ success: false, message: "Unauthorized." }, 401);
  }

  try {
    const response = await fetch(`${laravelUrl}/api/employee-masterfile`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${serviceToken}`,
      },
      cache: "no-store",
    });

    const text = await response.text();

    if (!response.ok) {
      console.error(
        "❌ active-employees: Laravel responded",
        response.status,
        text.substring(0, 200),
      );
      return json(
        { success: false, message: "Failed to load employees." },
        502,
      );
    }

    let parsed: any;

    try {
      parsed = JSON.parse(text);
    } catch {
      return json(
        { success: false, message: "Invalid response from backend." },
        502,
      );
    }

    const rows: any[] = Array.isArray(parsed?.data) ? parsed.data : [];

    const data = rows
      .filter((e) => String(e.status).trim().toLowerCase() === "active")
      .filter((e) => e.id_number)
      .map((e) => ({
        id_number: String(e.id_number).trim(),
        full_name: fullName(e),
      }))
      .sort((a, b) =>
        a.id_number.localeCompare(b.id_number, undefined, { numeric: true }),
      );

    return json({ success: true, data });
  } catch (error) {
    console.error("❌ active-employees GET error:", error);
    return json(
      { success: false, message: "Failed to connect to backend." },
      500,
    );
  }
}
