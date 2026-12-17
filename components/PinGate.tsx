// components/PinGate.tsx
"use client";
import { useState } from "react";
import { ADMIN_PIN } from "@/lib/config";

export default function PinGate({ children }: { children: React.ReactNode }) {
  const [ok, setOk] = useState(false);
  const [pin, setPin] = useState("");
  const [bad, setBad] = useState(false);

  if (ok) return <>{children}</>;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-xs space-y-4 rounded-2xl bg-white p-6 text-center shadow">
        <h1 className="text-lg font-bold">Admin PIN</h1>
        <input
          type="password"
          inputMode="numeric"
          autoFocus
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setBad(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (pin === ADMIN_PIN) setOk(true);
              else setBad(true);
            }
          }}
          className="w-full rounded border p-3 text-center text-xl tracking-widest"
          placeholder="••••"
        />
        {bad && <p className="text-sm text-red-600">Wrong PIN.</p>}
        <button
          onClick={() => (pin === ADMIN_PIN ? setOk(true) : setBad(true))}
          className="w-full rounded-xl bg-blue-600 py-3 font-semibold text-white"
        >
          Enter
        </button>
        <a href="/" className="block text-sm text-slate-500 underline">
          Back
        </a>
      </div>
    </main>
  );
}
