// app/export/page.tsx
"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CloudDownload,
  Database,
  FileSpreadsheet,
  FileText,
  Trash2,
  Upload,
} from "lucide-react";
import PinGate from "@/components/PinGate";
import {
  localDate,
  mergeRemoteRecords,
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

  // Filter at pagination: pang-view lang, hindi apektado ang export at delete
  const PAGE_SIZE = 10;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "late" | "no_out">("all");
  const [page, setPage] = useState(1);

  const term = search.trim().toLowerCase();
  const filtered = rows.filter(
    (r) =>
      (!term ||
        r.full_name.toLowerCase().includes(term) ||
        r.employee_code.toLowerCase().includes(term)) &&
      (status === "all" ||
        (status === "late" ? r.late_minutes > 0 : !r.time_out)),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  // Pinakabago muna
  const visible = [...filtered]
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || a.full_name.localeCompare(b.full_name),
    )
    .slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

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

  // Kunin ang attendance mula sa database ng Infinitech (From–To) at isama
  // sa local records.
  const [fetching, setFetching] = useState(false);
  const fetchOnline = async () => {
    setFetching(true);
    setMsg("Fetching from database...");
    try {
      const res = await fetch(`/api/db-records?from=${from}&to=${to}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);

      if (!res.ok)
        throw new Error(json?.message ?? `Server returned ${res.status}`);

      const data = json?.data ?? [];
      const r = await mergeRemoteRecords(data);

      setMsg(
        `Fetched ${data.length} records from database (${r.added} new, ${r.updated} updated).`,
      );
      await refreshRows();
    } catch (e) {
      setMsg(
        e instanceof Error
          ? `Fetch failed: ${e.message}`
          : "Fetch failed. Check your connection.",
      );
    } finally {
      setFetching(false);
    }
  };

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
      <div className="w-full max-w-3xl space-y-4 rounded-2xl bg-white p-4 sm:p-6 text-slate-900 shadow-xl">
        <h1 className="text-xl font-bold">Export Attendance</h1>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            From
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 p-3"
            />
          </label>
          <label className="text-sm">
            To
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 p-3"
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

        <button
          disabled={fetching}
          onClick={fetchOnline}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-purple-200 bg-purple-50 py-4 font-semibold text-purple-700 shadow-sm transition hover:bg-purple-100 active:scale-95 disabled:opacity-60"
        >
          <CloudDownload className="h-5 w-5" />
          {fetching ? "Fetching..." : "Fetch from Database (Infinitech)"}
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

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name or ID number"
            aria-label="Search name or ID number"
            className="w-full min-w-0 rounded-xl border border-slate-300 p-3 text-sm sm:flex-1"
          />
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as "all" | "late" | "no_out");
              setPage(1);
            }}
            aria-label="Filter by status"
            className="rounded-xl border border-slate-300 bg-white p-3 text-sm"
          >
            <option value="all">All</option>
            <option value="late">Late only</option>
            <option value="no_out">No time out</option>
          </select>
          <button
            onClick={() => {
              setFrom(localDate());
              setTo(localDate());
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95"
          >
            Today
          </button>
        </div>

        {filtered.length === 0 ? (
          <p className="rounded-xl border p-3 text-sm text-slate-400">
            {rows.length === 0
              ? "No records in this range."
              : "No records match your filter."}
          </p>
        ) : (
          <>
            {/* Phone: cards */}
            <ul className="space-y-2 md:hidden">
              {visible.map((r) => (
                <li key={r.id} className="rounded-xl border p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words font-semibold">{r.full_name}</p>
                      <p className="text-slate-500">
                        {r.employee_code} · {r.date}
                      </p>
                    </div>
                    <button
                      onClick={() => deleteOne(r)}
                      aria-label={`Delete ${r.full_name} ${r.date}`}
                      className="shrink-0 rounded-lg bg-red-50 p-3 text-red-600 transition hover:bg-red-100 active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <dl className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center">
                    <div>
                      <dt className="text-xs text-slate-500">In</dt>
                      <dd className="font-medium">{fmtTime(r.time_in)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Out</dt>
                      <dd className="font-medium">{fmtTime(r.time_out)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Late</dt>
                      <dd className="font-medium text-amber-600">
                        {r.late_minutes ? fmtMins(r.late_minutes) : "-"}
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            {/* Tablet / desktop: table */}
            <div className="hidden overflow-x-auto rounded-xl border md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="whitespace-nowrap p-2">Date</th>
                    <th className="whitespace-nowrap p-2">ID Number</th>
                    <th className="p-2">Name</th>
                    <th className="whitespace-nowrap p-2">In</th>
                    <th className="whitespace-nowrap p-2">Out</th>
                    <th className="whitespace-nowrap p-2">Late</th>
                    <th className="p-2">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="whitespace-nowrap p-2">{r.date}</td>
                      <td className="whitespace-nowrap p-2">
                        {r.employee_code}
                      </td>
                      <td className="p-2">{r.full_name}</td>
                      <td className="whitespace-nowrap p-2">
                        {fmtTime(r.time_in)}
                      </td>
                      <td className="whitespace-nowrap p-2">
                        {fmtTime(r.time_out)}
                      </td>
                      <td className="whitespace-nowrap p-2">
                        {r.late_minutes ? fmtMins(r.late_minutes) : ""}
                      </td>
                      <td className="p-2 text-right">
                        <button
                          onClick={() => deleteOne(r)}
                          aria-label={`Delete ${r.full_name} ${r.date}`}
                          className="rounded-lg bg-red-50 p-2 text-red-600 transition hover:bg-red-100 active:scale-95"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {filtered.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-sm">
            <button
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
              className="rounded-xl border border-slate-300 px-4 py-3 font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-center text-slate-500">
              Page {current} of {pages} · {filtered.length} records
            </span>
            <button
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
              className="rounded-xl border border-slate-300 px-4 py-3 font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}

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
