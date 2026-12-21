// app/page.tsx
"use client";

import { useEffect, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Loader,
  LogIn,
  LogOut,
  Download,
  UserPlus,
  XCircle,
} from "lucide-react";
import FaceCamera from "@/components/FaceCamera";
import InstallButton from "@/components/InstallButton";
import { fmtMins, fmtTime, type FaceSample } from "@/lib/types";
import {
  recognize,
  nextAction,
  punch as savePunch,
  localDate,
  mergeRemoteRecords,
  type LocalEmployee,
  type LocalRecord,
} from "@/lib/localDb";

interface ScanResult {
  employee: LocalEmployee;
  action: "time_in" | "time_out" | "done";
}

type Step =
  | { name: "start" }
  | { name: "loading"; text: string }
  | { name: "camera" }
  | { name: "confirm"; scan: ScanResult }
  | { name: "success"; record: LocalRecord }
  | { name: "error"; message: string };

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!now) return <p className="h-8" />;
  return (
    <div>
      <p className="text-3xl font-bold tabular-nums">
        {now.toLocaleTimeString("en-PH", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })}
      </p>
      <p className="text-sm text-slate-500">
        {now.toLocaleDateString("en-PH", {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
        })}
      </p>
    </div>
  );
}

// Kunin muna ang attendance ngayong araw mula database, para alam kung nag-time
// in na sa ibang device. Ibinabalik ang status para makita sa screen.
async function pullToday(code: string) {
  if (!navigator.onLine) return "Offline: local data only.";
  const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
  const today = localDate();
  try {
    const res = await fetch(`/api/db-records?from=${today}&to=${today}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return `Database error ${res.status} (${today}).`;
    const json = await res.json();
    const data: Parameters<typeof mergeRemoteRecords>[0] = json?.data ?? [];
    await mergeRemoteRecords(data);
    const mine = data.find((r) => digits(r.employee_number) === digits(code));
    return mine
      ? `Database ${today}: your time in is ${mine.time_in ?? "blank"}.`
      : `Database ${today}: ${data.length} records, none for ${code}.`;
  } catch {
    return `Cannot reach database (${today}).`;
  }
}

export default function AttendancePage() {
  const [step, setStep] = useState<Step>({ name: "start" });
  const [dbStatus, setDbStatus] = useState("");

  const fail = (error: unknown) =>
    setStep({
      name: "error",
      message:
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.",
    });

  const handleFace = async ([face]: FaceSample[]) => {
    setStep({ name: "loading", text: "Recognizing face..." });
    try {
      const employee = await recognize(face.descriptor);
      setDbStatus(await pullToday(employee.employee_code));
      const action = await nextAction(employee.id);
      setStep({ name: "confirm", scan: { employee, action } });
    } catch (e) {
      fail(e);
    }
  };

  const punch = async (employee: LocalEmployee) => {
    setStep({ name: "loading", text: "Saving..." });
    try {
      setStep({ name: "success", record: await savePunch(employee) });
    } catch (e) {
      fail(e);
    }
  };

  const reset = () => setStep({ name: "start" });

  // Bumalik sa umpisa nang kusa para sa susunod na empleyado
  useEffect(() => {
    if (step.name === "success" || step.name === "error") {
      const t = setTimeout(reset, 6000);
      return () => clearTimeout(t);
    }
  }, [step]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-blue-600 to-purple-600 p-4">
      <div className="w-full max-w-sm space-y-5 rounded-2xl bg-white p-6 text-center text-slate-900 shadow-xl">
        <div>
          <h1 className="text-2xl font-bold">Infinitech Attendance</h1>
          <p className="text-sm text-slate-500">8:00 AM – 5:00 PM</p>
        </div>

        {step.name === "start" && (
          <>
            <Clock />
            <button
              onClick={() => setStep({ name: "camera" })}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-5 text-lg font-semibold text-white shadow-lg transition hover:bg-blue-700 active:scale-95"
            >
              <Camera className="h-5 w-5" /> Scan Face
            </button>
            <InstallButton />
            <div className="grid grid-cols-2 gap-3">
              <a
                href="/register"
                className="flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition active:scale-95 border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100"
              >
                <UserPlus className="h-5 w-5" /> Register
              </a>
              <a
                href="/export"
                className="flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition active:scale-95 border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100"
              >
                <Download className="h-5 w-5" /> Export
              </a>
            </div>
          </>
        )}

        {step.name === "loading" && (
          <div className="py-10">
            <Loader className="mx-auto mb-3 h-8 w-8 animate-spin text-blue-600" />
            <p className="text-sm">{step.text}</p>
          </div>
        )}

        {step.name === "camera" && (
          <>
            <FaceCamera onComplete={handleFace} count={1} />
            <button
              onClick={reset}
              className="w-full rounded-xl border border-slate-300 py-3 font-medium text-slate-600 transition hover:bg-slate-100 active:scale-95"
            >
              Cancel
            </button>
          </>
        )}

        {step.name === "confirm" && (
          <>
            <div>
              <p className="text-xl font-bold">
                {step.scan.employee.full_name}
              </p>
              <p className="text-sm text-slate-500">
                {step.scan.employee.employee_code}
              </p>
              <p className="mt-1 text-xs text-slate-400">{dbStatus}</p>
            </div>
            {step.scan.action === "done" ? (
              <p className="text-sm">Your attendance for today is complete.</p>
            ) : (
              <button
                onClick={() => punch(step.scan.employee)}
                className={`flex w-full items-center justify-center gap-2 rounded-xl py-4 font-semibold text-white ${
                  step.scan.action === "time_in"
                    ? "bg-green-600"
                    : "bg-blue-600"
                }`}
              >
                {step.scan.action === "time_in" ? (
                  <>
                    <LogIn className="h-5 w-5" /> Time In
                  </>
                ) : (
                  <>
                    <LogOut className="h-5 w-5" /> Time Out
                  </>
                )}
              </button>
            )}
            <button
              onClick={reset}
              className="w-full rounded-xl border border-slate-300 py-3 font-medium text-slate-600 transition hover:bg-slate-100 active:scale-95"
            >
              {step.scan.action === "done" ? "Close" : "This isn't me / Cancel"}
            </button>
          </>
        )}

        {step.name === "success" && (
          <>
            <CheckCircle2 className="mx-auto h-14 w-14 text-green-600" />
            <div>
              <p className="text-lg font-bold">{step.record.full_name}</p>
              <p className="text-3xl font-bold">
                {fmtTime(step.record.time_out ?? step.record.time_in)}
              </p>
              <p className="text-sm text-slate-500">
                {step.record.time_out
                  ? "Time Out recorded"
                  : "Time In recorded"}
              </p>
              {!step.record.time_out && step.record.late_minutes > 0 && (
                <p className="mt-1 text-sm font-medium text-orange-600">
                  Late: {fmtMins(step.record.late_minutes)}
                </p>
              )}
            </div>
            <button
              onClick={reset}
              className="w-full rounded-xl border py-3 font-medium"
            >
              Done
            </button>
          </>
        )}

        {step.name === "error" && (
          <>
            <XCircle className="mx-auto h-14 w-14 text-red-500" />
            <p className="text-sm">{step.message}</p>
            <button
              onClick={reset}
              className="w-full rounded-xl border py-3 font-medium"
            >
              Try again
            </button>
          </>
        )}
      </div>
    </main>
  );
}
