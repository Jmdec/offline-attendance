"use client";
import { useEffect, useRef, useState } from "react";

const IDLE_MS = 30_000; // 30 seconds
const WAKE_MS = 600;
const COUNT = 900;

type Employee = {
  nickname?: string | null;
  first_name?: string | null;
  name?: string | null;
  full_name?: string | null;
};

// unang pangalan lang, para hindi buong pangalan ang kita sa kiosk
const shortName = (e: Employee) => {
  const given = (e.nickname || e.first_name || "").trim();
  if (given) return given;
  const full = (e.name || e.full_name || "").trim();
  // "Alejo, Paola Michelle" o "Paola Michelle Alejo"
  const first = full.includes(",") ? full.split(",")[1].trim() : full;
  return first.split(/\s+/)[0] ?? "";
};

export default function IdleScreen() {
  const tagsRef = useRef<HTMLSpanElement>(null);
  const namesRef = useRef<string[]>([]);
  const [idle, setIdle] = useState(false);
  const [closing, setClosing] = useState(false);
  const [now, setNow] = useState(new Date());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const burst = useRef<{ x: number; y: number; at: number } | null>(null);

  // isang dampi lang: sasabog ang infinity mula sa pinindot
  const wake = (x = window.innerWidth / 2, y = window.innerHeight / 2) => {
    if (burst.current) return;
    burst.current = { x, y, at: performance.now() };
    setClosing(true);
    setTimeout(() => {
      setIdle(false);
      setClosing(false);
      burst.current = null;
    }, WAKE_MS); // nakaharang pa rin para hindi tumagos ang tap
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

  // kunin ang active employees tuwing lalabas ang idle screen
  useEffect(() => {
    if (!idle) return;
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/masterfile", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = await res.json();
        const rows = [json, json?.data, json?.employees, json?.data?.data].find(
          Array.isArray,
        ) as Employee[] | undefined;
        if (rows) namesRef.current = rows.map(shortName).filter(Boolean);
      } catch {
        // walang names: infinity lang ang lalabas
      }
    })();
    return () => controller.abort();
  }, [idle]);

  // orasan
  useEffect(() => {
    if (!idle) return;
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, [idle]);

  // infinity ribbon na gawa sa liwanag
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!idle || !canvas || !ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const dots = Array.from({ length: COUNT }, () => ({
      u: Math.random() * Math.PI * 2, // pwesto sa loop
      v: Math.random() * 2 - 1, // pwesto sa lapad ng ribbon
      speed: 0.22 + Math.random() * 0.08,
      sx: Math.random(), // simula: kalat sa screen
      sy: Math.random(),
    }));
    const stars = Array.from({ length: 90 }, () => ({
      x: Math.random(),
      y: Math.random(),
      p: Math.random() * 6,
    }));
    const start = performance.now();
    // bawat pangalan may sariling pwesto, tagal at animation
    const slots = Array.from({ length: 12 }, (_, i) => ({
      born: start + i * 450, // hindi sabay-sabay lumalabas
      life: 0,
      cell: -1,
      x: 0,
      y: 0,
      kind: i % 4,
      name: "",
    }));

    let frame = 0;
    const draw = (ms: number) => {
      const time = ms / 1000;
      const b = burst.current;
      const k = b ? Math.min((ms - b.at) / WAKE_MS, 1) : 0;

      // binubura nang paunti-unti para may buntot ang liwanag
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      const size = Math.min(w * 0.44, h * 0.55);
      // unang 2.5s: nagtitipon ang mga particles para mabuo ang infinity
      const g = still ? 1 : Math.max(0, Math.min((ms - start) / 2500, 1));
      const ease = 1 - (1 - g) ** 3;
      for (const st of stars) {
        ctx.fillStyle = `rgba(199,210,254,${0.08 + 0.07 * Math.sin(time * 1.5 + st.p)})`;
        ctx.fillRect(st.x * w, st.y * h, 2, 2);
      }
      // mga pangalan na random sa background
      const list = namesRef.current;
      const tags = tagsRef.current?.children;
      slots.forEach((n, i) => {
        const el = tags?.[i] as HTMLElement | undefined;
        if (!el || !list.length) return;
        if (ms > n.born + n.life) {
          // bagong pangalan sa bakanteng pwesto (4x4 para hindi magpatong)
          const used = slots.map((o) => o.cell);
          const free = Array.from({ length: 16 }, (_, c) => c).filter(
            (c) => !used.includes(c),
          );
          n.cell = free[Math.floor(Math.random() * free.length)];
          n.x = 0.14 + ((n.cell % 4) + Math.random() * 0.5) * 0.21;
          n.y = 0.28 + (Math.floor(n.cell / 4) + Math.random() * 0.5) * 0.14;
          n.born = Math.max(n.born, ms);
          n.life = 4000 + Math.random() * 3000;
          n.kind = Math.floor(Math.random() * 4);
          const taken = slots.map((o) => o.name);
          const pool = list.filter((name) => !taken.includes(name));
          const from = pool.length ? pool : list;
          n.name = from[Math.floor(Math.random() * from.length)];
          el.textContent = n.name;
        }
        const age = Math.min(1, Math.max(0, (ms - n.born) / n.life));
        const fade = Math.min(1, Math.sin(age * Math.PI) * 1.8);
        let x = n.x * w;
        let y = n.y * h;
        let scale = 1;
        if (still) {
          // walang galaw
        } else if (n.kind === 0)
          y += (0.5 - age) * 60; // lumulutang pataas
        else if (n.kind === 1)
          scale = 0.6 + age * 0.8; // lumalapit
        else if (n.kind === 2)
          x += (age - 0.5) * 70; // dumudulas
        else y += Math.sin(age * Math.PI * 4) * 10; // kumakaway
        if (b) {
          const dx = x - b.x;
          const dy = y - b.y;
          const dist = Math.hypot(dx, dy) || 1;
          const push = k * k * Math.max(w, h);
          x += (dx / dist) * push;
          y += (dy / dist) * push;
        }
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`;
        el.style.opacity = String(fade * 0.7);
      });

      for (const d of dots) {
        const t = d.u + time * d.speed;
        const den = 1 + Math.sin(t) ** 2;
        const twist = t * 1.5 - time * 0.7;
        const spread = d.v * size * 0.11;
        const depth = d.v * Math.sin(twist); // -1 likod, 1 harap

        let x = w / 2 + (size * Math.cos(t)) / den;
        let y =
          h / 2 +
          (size * Math.sin(t) * Math.cos(t)) / den +
          spread * Math.cos(twist);

        x = d.sx * w + (x - d.sx * w) * ease;
        y = d.sy * h + (y - d.sy * h) * ease;

        // dalawang liwanag na humahabol sa loop
        const lag = (((time * 1.4 - t) % Math.PI) + Math.PI) % Math.PI;
        const glow = Math.max(0, 1 - lag / 0.9) ** 2 * ease;

        if (b) {
          const dx = x - b.x;
          const dy = y - b.y;
          const dist = Math.hypot(dx, dy) || 1;
          const push = k * k * Math.max(w, h);
          x += (dx / dist) * push;
          y += (dy / dist) * push;
        }

        const hue = 230 + 50 * Math.cos(t); // cyan-blue hanggang purple
        ctx.fillStyle = `hsla(${hue}, 95%, ${68 + depth * 14 + glow * 22}%, ${Math.min(1, 0.55 + depth * 0.3 + glow * 0.4)})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.5 + depth * 0.9 + glow * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!still) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [idle]);

  if (!idle) return null;

  return (
    <button
      autoFocus
      aria-label="Tap to start attendance"
      onPointerDown={(e) => wake(e.clientX, e.clientY)}
      onKeyDown={() => wake()}
      className={`fixed inset-0 z-50 touch-manipulation select-none overflow-hidden bg-[radial-gradient(ellipse_at_center,#1e1b4b,#030712_75%)] text-white transition-opacity duration-500 ${
        closing ? "opacity-0 delay-100" : ""
      }`}
    >
      <span ref={tagsRef} aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span
            key={i}
            className="absolute left-0 top-0 whitespace-nowrap text-sm font-medium text-indigo-200 opacity-0 [text-shadow:0_0_8px_#030712,0_0_14px_#6366f1] sm:text-xl"
          />
        ))}
      </span>

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      <span className="absolute inset-x-0 top-[9%] block">
        <span className="block text-7xl font-extralight tabular-nums tracking-tight sm:text-8xl">
          {now.toLocaleTimeString("en-PH", {
            hour: "numeric",
            minute: "2-digit",
          })}
        </span>
        <span className="mt-2 block text-base text-indigo-200">
          {now.toLocaleDateString("en-PH", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </span>
      </span>

      <span className="absolute inset-x-0 bottom-[9%] block">
        <span className="block text-2xl font-semibold tracking-wide">
          Infinitech
        </span>
        <span className="mt-2 block text-lg text-indigo-200 motion-safe:animate-pulse">
          Tap to start attendance
        </span>
      </span>
    </button>
  );
}
