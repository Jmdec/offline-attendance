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
export async function nextAction(employeeId: string) {
  const rec = await (await db()).get("records", `${employeeId}_${localDate()}`);
  if (!rec) return "time_in" as const;
  if (!rec.time_out) return "time_out" as const;
  return "done" as const;
}

export async function punch(emp: LocalEmployee): Promise<LocalRecord> {
  const d = await db();
  const now = new Date();
  const id = `${emp.id}_${localDate(now)}`;
  const existing = await d.get("records", id);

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
