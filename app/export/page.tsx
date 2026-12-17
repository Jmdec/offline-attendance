// app/export/page.tsx
"use client";

import { useEffect, useState } from "react";
import PinGate from "@/components/PinGate";
import { localDate, type LocalRecord } from "@/lib/localDb";
import {
  backupJSON,
  exportCSV,
  exportTXT,
  getRows,
  restoreJSON,
} from "@/lib/export";
import { fmtMins, fmtTime } from "@/lib/types";

function ExportPanel() {
  const today = new Date();
  const [from, setFrom] = useState(
    localDate(new Date(today.getFullYear(), today.getMonth(), 1)),
  );
  const [to, setTo] = useState(localDate(today));
  const [rows, setRows] = useState<LocalRecord[]>([]);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getRows(from, to).then(setRows);
  }, [from, to]);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 p-6">
      <h1 className="text-xl font-bold">Export Attendance</h1>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          From
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="mt-1 block rounded border p-2"
          />
        </label>
        <label className="text-sm">
          To
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="mt-1 block rounded border p-2"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={async () =>
            setMsg(`Excel file saved (${await exportCSV(from, to)} rows).`)
          }
          className="rounded-xl bg-green-600 px-4 py-2 font-semibold text-white"
        >
          Excel (.csv)
        </button>
        <button
          onClick={async () =>
            setMsg(`Notepad file saved (${await exportTXT(from, to)} rows).`)
          }
          className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white"
        >
          Notepad (.txt)
        </button>
        <button
          onClick={async () => {
            await backupJSON();
            setMsg("Backup saved.");
          }}
          className="rounded-xl border px-4 py-2 font-semibold"
        >
          Backup (all data)
        </button>
        <label className="cursor-pointer rounded-xl border px-4 py-2 font-semibold">
          Restore
          <input
            type="file"
            accept="application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const r = await restoreJSON(f);
                setMsg(
                  `Restored ${r.employees} employees, ${r.records} records.`,
                );
                setRows(await getRows(from, to));
              } catch {
                setMsg("Invalid backup file.");
              }
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {msg && <p className="text-sm text-green-700">{msg}</p>}

      <div className="overflow-x-auto rounded border">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100">
            <tr>
              <th className="p-2">Date</th>
              <th className="p-2">ID Number</th>
              <th className="p-2">Name</th>
              <th className="p-2">In</th>
              <th className="p-2">Out</th>
              <th className="p-2">Late</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-2">{r.date}</td>
                <td className="p-2">{r.employee_code}</td>
                <td className="p-2">{r.full_name}</td>
                <td className="p-2">{fmtTime(r.time_in)}</td>
                <td className="p-2">{fmtTime(r.time_out)}</td>
                <td className="p-2">
                  {r.late_minutes ? fmtMins(r.late_minutes) : ""}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-3 text-slate-400">
                  No records in this range.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <a
        href="/"
        className="block text-center text-sm text-slate-500 underline"
      >
        Back to Attendance
      </a>
    </main>
  );
}

export default function ExportPage() {
  return (
    <PinGate>
      <ExportPanel />
    </PinGate>
  );
}
