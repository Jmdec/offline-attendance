"use client";
import { useEffect, useState } from "react";
import { ScanFace } from "lucide-react";

const IDLE_MS = 30_000; // 30 seconds

export default function IdleScreen() {
  const [idle, setIdle] = useState(false);
  const [closing, setClosing] = useState(false);
  const [now, setNow] = useState(new Date());

  // isang dampi lang, gising na
  const wake = () => {
    setClosing(true); // mawawala agad sa paningin
    setTimeout(() => {
      setIdle(false);
      setClosing(false);
    }, 400); // para hindi tumagos ang tap sa button sa likod
  };

  // detect kung walang gumagamit
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (document.querySelector("video"))
          reset(); // gamit ang camera
        else setIdle(true);
      }, IDLE_MS);
    };
    const events = ["pointerdown", "pointermove", "keydown", "scroll"];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, []);

  // orasan
  useEffect(() => {
    if (!idle) return;
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, [idle]);

  if (!idle) return null;

  return (
    <button
      autoFocus
      onPointerDown={wake}
      onKeyDown={wake}
      className={`fixed inset-0 z-50 flex touch-manipulation select-none items-center justify-center bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 text-white ${
        closing ? "opacity-0" : ""
      }`}
    >
      <style>{`
        @keyframes drift { 0%,100% { transform: translateY(-12px) } 50% { transform: translateY(12px) } }
        @keyframes scan { 0%,100% { top: 10% } 50% { top: 90% } }
        @keyframes ring { from { transform: scale(1); opacity: .6 } to { transform: scale(1.7); opacity: 0 } }
        @media (prefers-reduced-motion: reduce) { .anim { animation: none !important } }
      `}</style>

      <div
        className="anim flex flex-col items-center gap-8"
        style={{ animation: "drift 8s ease-in-out infinite" }}
      >
        <div className="text-center">
          <p className="text-6xl font-bold tabular-nums">
            {now.toLocaleTimeString("en-PH", {
              hour: "numeric",
              minute: "2-digit",
            })}
          </p>
          <p className="mt-2 text-blue-200">
            {now.toLocaleDateString("en-PH", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </p>
        </div>

        <div className="relative flex h-44 w-44 items-center justify-center">
          {[0, 1].map((i) => (
            <span
              key={i}
              className="anim absolute inset-0 rounded-full border-2 border-blue-400 opacity-0"
              style={{ animation: `ring 3s ease-out ${i * 1.5}s infinite` }}
            />
          ))}
          <ScanFace size={120} strokeWidth={1} />
          <span
            className="anim absolute left-6 right-6 h-0.5 bg-cyan-300 shadow-[0_0_12px_2px] shadow-cyan-300"
            style={{ animation: "scan 2.5s ease-in-out infinite" }}
          />
        </div>

        <p className="animate-pulse text-lg tracking-wide">
          Tap to start attendance
        </p>
      </div>
    </button>
  );
}
