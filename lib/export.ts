// lib/export.ts
import { db, type LocalRecord } from "./localDb";

const hhmm = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-PH", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
    : "";

const download = (content: string, filename: string, type: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

export async function getRows(
  from: string,
  to: string,
): Promise<LocalRecord[]> {
  const all = await (await db()).getAllFromIndex("records", "by-date");
  return all
    .filter((r) => r.date >= from && r.date <= to)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.full_name.localeCompare(b.full_name),
    );
}

// Excel (.csv)
export async function exportCSV(from: string, to: string) {
  const data = await getRows(from, to);
  const head = "Date,ID Number,Name,Time In,Time Out,Late (min)";
  const body = data.map((r) =>
    [
      r.date,
      `"${r.employee_code.replace(/"/g, '""')}"`,
      `"${r.full_name.replace(/"/g, '""')}"`,
      hhmm(r.time_in),
      hhmm(r.time_out),
      r.late_minutes,
    ].join(","),
  );
  download(
    "\uFEFF" + [head, ...body].join("\r\n"), // BOM para tama ang Excel
    `attendance_${from}_${to}.csv`,
    "text/csv;charset=utf-8",
  );
  return data.length;
}

// Notepad (.txt, tab-separated)
export async function exportTXT(from: string, to: string) {
  const data = await getRows(from, to);
  const head = [
    "Date",
    "ID Number",
    "Name",
    "Time In",
    "Time Out",
    "Late",
  ].join("\t");
  const body = data.map((r) =>
    [
      r.date,
      r.employee_code,
      r.full_name,
      hhmm(r.time_in),
      hhmm(r.time_out),
      r.late_minutes,
    ].join("\t"),
  );
  download(
    [head, ...body].join("\r\n"),
    `attendance_${from}_${to}.txt`,
    "text/plain;charset=utf-8",
  );
  return data.length;
}

// Full backup: empleyado + face data + records
export async function backupJSON() {
  const d = await db();
  const dump = {
    employees: await d.getAll("employees"),
    records: await d.getAll("records"),
  };
  const stamp = new Date().toISOString().slice(0, 10);
  download(
    JSON.stringify(dump),
    `attendance_backup_${stamp}.json`,
    "application/json",
  );
}

export async function restoreJSON(file: File) {
  const dump = JSON.parse(await file.text());
  const d = await db();
  for (const e of dump.employees ?? []) await d.put("employees", e);
  for (const r of dump.records ?? []) await d.put("records", r);
  return {
    employees: (dump.employees ?? []).length as number,
    records: (dump.records ?? []).length as number,
  };
}
