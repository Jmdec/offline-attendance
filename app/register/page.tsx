// app/register/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ScanFace, Trash2 } from "lucide-react";
import PinGate from "@/components/PinGate";
import FaceCamera from "@/components/FaceCamera";
import type { FaceSample } from "@/lib/types";
import {
  enroll,
  recognize,
  listEmployees,
  removeEmployee,
  type LocalEmployee,
} from "@/lib/localDb";

const SAMPLES = 4;
const ID_RE = /^\d{2}-\d{4}$/; // hal. 25-0007 (taon-numero)

// "250007" -> "25-0007"
const formatId = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 6);
  return d.length > 2 ? `${d.slice(0, 2)}-${d.slice(2)}` : d;
};

// Susunod na ID: YY-0001, YY-0002... (YY = taon ngayon)
const nextId = (list: { employee_code: string }[]) => {
  const yy = String(new Date().getFullYear()).slice(-2);
  const max = list
    .filter((e) => e.employee_code.startsWith(`${yy}-`))
    .reduce(
      (m, e) => Math.max(m, parseInt(e.employee_code.slice(3), 10) || 0),
      0,
    );
  return `${yy}-${String(max + 1).padStart(4, "0")}`;
};

function Register() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [list, setList] = useState<LocalEmployee[]>([]);

  const refresh = useCallback(async () => setList(await listEmployees()), []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  // I-prefill ang susunod na ID isang beses
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (!prefilled && list.length >= 0) {
      listEmployees().then((l) => {
        setCode((c) => c || nextId(l));
        setPrefilled(true);
      });
    }
  }, [prefilled, list.length]);

  const onComplete = async (samples: FaceSample[]) => {
    setCapturing(false);
    const id = code.trim();
    try {
      // Iwas dobleng rehistro ng iisang mukha sa ibang code
      try {
        const match = await recognize(samples[0].descriptor);
        if (match.id !== id) {
          setMsg({
            ok: false,
            text: `This face is already registered as ${match.full_name} (${match.employee_code}).`,
          });
          return;
        }
      } catch {
        /* walang katugma, ayos lang */
      }
      await enroll(
        { id, employee_code: id, full_name: name.trim() },
        samples.map((s) => s.descriptor),
      );
      setMsg({
        ok: true,
        text: `${name.trim()} registered (${samples.length} samples).`,
      });
      setName("");
      const l = await listEmployees();
      setList(l);
      setCode(nextId(l));
    } catch (e) {
      setMsg({
        ok: false,
        text: e instanceof Error ? e.message : "Failed to save.",
      });
    }
  };

  return (
    <main className="flex min-h-dvh items-start justify-center bg-gradient-to-br from-blue-600 to-purple-600 p-4">
      <div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
        <h1 className="text-xl font-bold">Register Employee</h1>

        {!capturing ? (
          <>
            <input
              value={code}
              onChange={(e) => setCode(formatId(e.target.value))}
              placeholder="ID number (e.g. 25-0007)"
              inputMode="numeric"
              maxLength={7}
              className="w-full rounded-xl border border-slate-300 p-4 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
            />
            {code && !ID_RE.test(code) && (
              <p className="text-left text-xs text-orange-600">
                Format: 2-digit year, dash, 4 digits (e.g. 25-0007).
              </p>
            )}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
              className="w-full rounded-xl border border-slate-300 p-4 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
            />
            <button
              disabled={!ID_RE.test(code) || !name.trim()}
              onClick={() => {
                const used = list.find((e) => e.id === code);
                if (
                  used &&
                  !confirm(
                    `ID ${code} is already ${used.full_name}. Replace this employee?`,
                  )
                )
                  return;
                setMsg(null);
                setCapturing(true);
              }}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition active:scale-95 bg-blue-600 text-white shadow-lg hover:bg-blue-700 disabled:opacity-40"
            >
              <ScanFace className="h-5 w-5" /> Scan Face
            </button>
          </>
        ) : (
          <>
            <FaceCamera onComplete={onComplete} count={SAMPLES} />
            <button
              onClick={() => setCapturing(false)}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-4 font-semibold transition active:scale-95 border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100"
            >
              Cancel
            </button>
          </>
        )}

        {msg && (
          <p
            className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}
          >
            {msg.text}
          </p>
        )}

        <div className="pt-2">
          <h2 className="mb-2 text-sm font-semibold">
            Registered ({list.length})
          </h2>
          <ul className="divide-y rounded-xl border text-sm">
            {list.map((e) => (
              <li
                key={e.id}
                className="flex items-center justify-between gap-2 p-3"
              >
                <span>
                  {e.full_name}{" "}
                  <span className="text-slate-400">({e.employee_code})</span>
                </span>
                <button
                  onClick={async () => {
                    if (confirm(`Remove ${e.full_name}?`)) {
                      await removeEmployee(e.id);
                      refresh();
                    }
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-lg bg-red-50 px-3 py-2 font-medium text-red-600 transition hover:bg-red-100 active:scale-95"
                >
                  <Trash2 className="h-4 w-4" /> Remove
                </button>
              </li>
            ))}
            {list.length === 0 && (
              <li className="p-2 text-slate-400">No one yet.</li>
            )}
          </ul>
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

export default function RegisterPage() {
  return (
    <PinGate>
      <Register />
    </PinGate>
  );
}
