// lib/localDb.ts
import { openDB, type DBSchema } from "idb";

export interface LocalEmployee {
  id: string;
  employee_code: string;
  full_name: string;
  descriptors: number[][];
}

export interface LocalRecord {
  id: string; // `${employee_id}_${date}`
  employee_id: string;
  employee_code: string;
  full_name: string;
  date: string; // YYYY-MM-DD (local)
  time_in: string | null; // ISO
  time_out: string | null; // ISO
  late_minutes: number;
}

// Record na galing sa database ng Infinitech (/api/db-records)
export interface RemoteRecord {
  employee_id?: string | number | null;
  employee_number?: string | null; // gamit ng /api/sync
  employee_code?: string | null;
  full_name?: string | null;
  date: string;
  time_in?: string | null;
  time_out?: string | null;
  late_minutes?: number | string | null;
}

interface DB extends DBSchema {
  employees: { key: string; value: LocalEmployee };
  records: { key: string; value: LocalRecord; indexes: { "by-date": string } };
}

export const db = () =>
  openDB<DB>("attendance", 1, {
    upgrade(d) {
      d.createObjectStore("employees", { keyPath: "id" });
      d.createObjectStore("records", { keyPath: "id" }).createIndex(
        "by-date",
        "date",
      );
    },
  });

// LOCAL date (hindi toISOString, UTC kasi iyon at magiging maling araw)
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const dist = (a: number[], b: number[]) =>
  Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));

// Mas mababa = mas mahigpit. 0.6 ang default ng face-api, 0.5 ang mas ligtas.
export const MATCH_THRESHOLD = 0.5;

// Oras ng pasok
const WORK_START_MINUTES = 8 * 60; // 8:00 AM

// Pareho sa Laravel: "250057" -> "25-0057"
const normCode = (v: string) => v.trim().replace(/^(\d{2})(\d{4})$/, "$1-$2");

// ---------- Recognize ----------
export async function recognize(descriptor: number[]) {
  const employees = await (await db()).getAll("employees");
  if (employees.length === 0)
    throw new Error("No registered employees yet. Register first.");

  let best: { emp: LocalEmployee; d: number } | null = null;
  for (const emp of employees)
    for (const saved of emp.descriptors) {
      const d = dist(descriptor, saved);
      if (!best || d < best.d) best = { emp, d };
    }
  if (!best || best.d > MATCH_THRESHOLD)
    throw new Error("Face not recognized.");
  return best.emp;
}

// ---------- Punch ----------
// Hanapin ang record ngayong araw gamit ang ID number (hindi ang internal id),
// para makita rin ang galing sa database. Pinakamaagang time in ang kinukuha.
async function findRecord(code: string, date: string) {
  const list = await (await db()).getAllFromIndex("records", "by-date", date);
  return list
    .filter((r) => normCode(r.employee_code) === normCode(code))
    .sort((a, b) => (a.time_in ?? "~").localeCompare(b.time_in ?? "~"))[0];
}

export async function nextAction(employeeId: string) {
  const emp = await (await db()).get("employees", employeeId);
  const rec = emp && (await findRecord(emp.employee_code, localDate()));
  if (!rec) return "time_in" as const;
  if (!rec.time_out) return "time_out" as const;
  return "done" as const;
}

export async function punch(emp: LocalEmployee): Promise<LocalRecord> {
  const d = await db();
  const now = new Date();
  const id = `${emp.id}_${localDate(now)}`;
  const existing = await findRecord(emp.employee_code, localDate(now));

  if (!existing) {
    const mins = now.getHours() * 60 + now.getMinutes() - WORK_START_MINUTES;
    const rec: LocalRecord = {
      id,
      employee_id: emp.id,
      employee_code: emp.employee_code,
      full_name: emp.full_name,
      date: localDate(now),
      time_in: now.toISOString(),
      time_out: null,
      late_minutes: Math.max(0, mins),
    };
    await d.put("records", rec);
    return rec;
  }

  if (existing.time_out)
    throw new Error("Attendance for today is already complete.");

  // Iwas aksidenteng double-scan
  if (now.getTime() - new Date(existing.time_in!).getTime() < 5 * 60_000)
    throw new Error("Already timed in. Time out is allowed after 5 minutes.");

  const rec = { ...existing, time_out: now.toISOString() };
  await d.put("records", rec);
  return rec;
}

// ---------- Merge from database (Export page) ----------
// "2026-12-21" o "2026-12-20T16:00:00Z" -> local YYYY-MM-DD
const toLocalDay = (v: string) => (v.length > 10 ? localDate(new Date(v)) : v);

// Tumatanggap ng ISO, "YYYY-MM-DD HH:mm:ss", o "HH:mm:ss"
const toISO = (date: string, v?: string | null) => {
  if (!v) return null;
  const full = /^\d{1,2}:\d{2}/.test(v)
    ? `${date}T${v.padStart(v.indexOf(":") === 1 ? v.length + 1 : v.length, "0")}`
    : v.replace(" ", "T");
  const t = new Date(full);
  return Number.isNaN(t.getTime()) ? null : t.toISOString();
};

const lateFrom = (iso: string | null) => {
  if (!iso) return 0;
  const t = new Date(iso);
  return Math.max(0, t.getHours() * 60 + t.getMinutes() - WORK_START_MINUTES);
};

// Isama ang records mula database. Hindi pinapatungan ang local na value,
// pinupunan lang ang kulang (hal. walang time out).
export async function mergeRemoteRecords(remote: RemoteRecord[]) {
  const tx = (await db()).transaction(["employees", "records"], "readwrite");
  const employees = await tx.objectStore("employees").getAll();
  const store = tx.objectStore("records");
  const all = await store.getAll();

  const empByCode = new Map(
    employees.map((e) => [normCode(e.employee_code), e]),
  );
  const recByKey = new Map(
    all.map((r) => [`${normCode(r.employee_code)}_${r.date}`, r]),
  );

  let added = 0;
  let updated = 0;

  for (const item of remote) {
    const code = normCode(
      String(item.employee_number ?? item.employee_code ?? ""),
    );
    if (!code || !item.date) continue;

    const date = toLocalDay(item.date);
    const key = `${code}_${date}`;
    const timeIn = toISO(date, item.time_in);
    const timeOut = toISO(date, item.time_out);
    // walang late_minutes sa database, kaya kinukuwenta mula sa time_in
    const late = Number(item.late_minutes ?? lateFrom(timeIn)) || 0;
    const existing = recByKey.get(key);

    if (!existing) {
      const emp = empByCode.get(code);
      const employeeId = emp?.id ?? String(item.employee_id ?? code);
      const rec: LocalRecord = {
        id: `${employeeId}_${date}`,
        employee_id: employeeId,
        employee_code: code,
        full_name: item.full_name ?? emp?.full_name ?? code,
        date,
        time_in: timeIn,
        time_out: timeOut,
        late_minutes: late,
      };
      await store.put(rec);
      recByKey.set(key, rec);
      added++;
      continue;
    }

    const next: LocalRecord = {
      ...existing,
      time_in: existing.time_in ?? timeIn,
      time_out: existing.time_out ?? timeOut,
      late_minutes: existing.time_in ? existing.late_minutes : late,
    };

    if (
      next.time_in !== existing.time_in ||
      next.time_out !== existing.time_out
    ) {
      await store.put(next);
      recByKey.set(key, next);
      updated++;
    }
  }

  await tx.done;
  return { added, updated };
}

// ---------- Delete records (Export page) ----------
// Burahin ang isang attendance record (local lang).
export async function removeRecord(id: string) {
  await (await db()).delete("records", id);
}

// Burahin lahat ng records mula `from` hanggang `to` (YYYY-MM-DD, kasama ang
// dalawang dulo). Ibinabalik ang bilang ng nabura.
export async function removeRecords(from: string, to: string) {
  const [lo, hi] = from <= to ? [from, to] : [to, from];
  const tx = (await db()).transaction("records", "readwrite");
  const keys = await tx.store
    .index("by-date")
    .getAllKeys(IDBKeyRange.bound(lo, hi));

  await Promise.all([...keys.map((k) => tx.store.delete(k)), tx.done]);
  return keys.length;
}

// ---------- Enroll ----------
export async function enroll(
  emp: Omit<LocalEmployee, "descriptors">,
  descriptors: number[][],
) {
  await (await db()).put("employees", { ...emp, descriptors });
}

export async function listEmployees() {
  return (await db()).getAll("employees");
}

export async function removeEmployee(id: string) {
  await (await db()).delete("employees", id);
}
