// app/export/page.tsx
"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Database,
  FileSpreadsheet,
  FileText,
  Trash2,
  Upload,
} from "lucide-react";
import PinGate from "@/components/PinGate";
import {
  localDate,
  removeRecord,
  removeRecords,
  type LocalRecord,
} from "@/lib/localDb";
import {
  backupJSON,
  exportCSV,
  exportTXT,
  exportToDatabase,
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
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    getRows(from, to).then(setRows);
  }, [from, to]);

  const syncNow = async () => {
    setSyncing(true);
    setMsg("Saving to database...");
    try {
      const n = await exportToDatabase(from, to);
      setMsg(`Saved to database (${n} records).`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setSyncing(false);
    }
  };

  const refreshRows = async () => setRows(await getRows(from, to));

  // Burahin ang isang record (local lang, hindi ang nasa database ng Infinitech)
  const deleteOne = async (r: LocalRecord) => {
    if (!confirm(`Delete ${r.full_name} (${r.employee_code}) on ${r.date}?`))
      return;
    try {
      await removeRecord(r.id);
      setMsg("Record deleted.");
      await refreshRows();
    } catch {
      setMsg("Failed to delete record.");
    }
  };

  // Burahin lahat ng nasa napiling From–To
  const deleteRange = async () => {
    if (rows.length === 0) return;
    if (
      !confirm(
        `Delete ALL ${rows.length} records from ${from} to ${to}?\n\nThis cannot be undone. Tip: tap Backup first.`,
      )
    )
      return;
    try {
      const n = await removeRecords(from, to);
      setMsg(`Deleted ${n} records.`);
      await refreshRows();
    } catch {
      setMsg("Failed to delete records.");
    }
  };

  return (
    <main className="flex min-h-dvh items-start justify-center bg-gradient-to-br from-blue-600 to-purple-600 p-4">
      <div className="w-full max-w-3xl space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
        <h1 className="text-xl font-bold">Export Attendance</h1>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            From
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-slate-300 p-3"
            />
          </label>
          <label className="text-sm">
            To
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-slate-300 p-3"
            />
          </label>
        </div>

        <button
          disabled={syncing}
          onClick={syncNow}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 py-4 font-semibold text-white shadow-sm transition hover:bg-purple-700 active:scale-95 disabled:opacity-60"
        >
          <Database className="h-5 w-5" />
          {syncing ? "Saving..." : "Export to Database (Infinitech)"}
        </button>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={async () =>
              setMsg(`Excel file saved (${await exportCSV(from, to)} rows).`)
            }
            className="flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition active:scale-95 bg-green-600 text-white shadow-sm hover:bg-green-700"
          >
            <FileSpreadsheet className="h-5 w-5" /> Excel (.csv)
          </button>
          <button
            onClick={async () =>
              setMsg(`Notepad file saved (${await exportTXT(from, to)} rows).`)
            }
            className="flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition active:scale-95 bg-blue-600 text-white shadow-sm hover:bg-blue-700"
          >
            <FileText className="h-5 w-5" /> Notepad (.txt)
          </button>
          <button
            onClick={async () => {
              await backupJSON();
              setMsg("Backup saved.");
            }}
            className="flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition active:scale-95 border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100"
          >
            <Database className="h-5 w-5" /> Backup (all data)
          </button>
          <label className="cursor-pointer flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition active:scale-95 border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100">
            <Upload className="h-5 w-5" /> Restore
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
          <button
            disabled={rows.length === 0}
            onClick={deleteRange}
            className="col-span-2 flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition active:scale-95 border border-red-200 bg-red-50 text-red-600 shadow-sm hover:bg-red-100 disabled:opacity-40"
          >
            <Trash2 className="h-5 w-5" /> Delete records in this range (
            {rows.length})
          </button>
        </div>

        {msg && <p className="text-sm text-green-700">{msg}</p>}

        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100">
              <tr>
                <th className="whitespace-nowrap p-3">Date</th>
                <th className="whitespace-nowrap p-3">ID Number</th>
                <th className="whitespace-nowrap p-3">Name</th>
                <th className="whitespace-nowrap p-3">In</th>
                <th className="whitespace-nowrap p-3">Out</th>
                <th className="whitespace-nowrap p-3">Late</th>
                <th className="whitespace-nowrap p-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="whitespace-nowrap p-3">{r.date}</td>
                  <td className="whitespace-nowrap p-3">{r.employee_code}</td>
                  <td className="whitespace-nowrap p-3">{r.full_name}</td>
                  <td className="whitespace-nowrap p-3">
                    {fmtTime(r.time_in)}
                  </td>
                  <td className="whitespace-nowrap p-3">
                    {fmtTime(r.time_out)}
                  </td>
                  <td className="whitespace-nowrap p-3">
                    {r.late_minutes ? fmtMins(r.late_minutes) : ""}
                  </td>
                  <td className="whitespace-nowrap p-3">
                    <button
                      onClick={() => deleteOne(r)}
                      aria-label={`Delete ${r.full_name} ${r.date}`}
                      className="flex items-center gap-1 rounded-lg bg-red-50 px-3 py-2 font-medium text-red-600 transition hover:bg-red-100 active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" /> Delete
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-3 text-slate-400">
                    No records in this range.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <a
          href="/"
          className="flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition active:scale-95 border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" /> Back to Attendance
        </a>
      </div>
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
