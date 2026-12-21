// app/api/db-records/route.ts
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

  if (!isDate(from) || !isDate(to))
    return Response.json({ message: "Invalid date range." }, { status: 422 });

  const [start_date, end_date] = from <= to ? [from, to] : [to, from];
  const qs = new URLSearchParams({ start_date, end_date });

  try {
    const res = await fetch(
      `${process.env.INFINITECH_URL}/api/attendance-records?${qs}`,
      {
        headers: {
          Accept: "application/json",
          "X-API-Key": process.env.SYNC_KEY!,
        },
        cache: "no-store",
      },
    );
    return new Response(await res.text(), {
      status: res.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return Response.json(
      { message: "Cannot reach the Infinitech server." },
      { status: 502 },
    );
  }
}
