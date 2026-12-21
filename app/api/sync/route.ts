// app/api/sync/route.ts
export async function POST(req: Request) {
  const body = await req.text();
  const res = await fetch(`${process.env.INFINITECH_URL}/api/attendance-sync`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-API-Key": process.env.SYNC_KEY!,
    },
    body,
  });
  return new Response(await res.text(), {
    status: res.status,
    headers: { "Content-Type": "application/json" },
  });
}
