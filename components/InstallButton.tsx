// components/InstallButton.tsx
"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Lalabas lang kapag pwedeng i-install ang app (at hindi pa naka-install).
export default function InstallButton() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
    };
    const onInstalled = () => setEvt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!evt) return null;

  return (
    <button
      onClick={async () => {
        await evt.prompt();
        await evt.userChoice;
        setEvt(null);
      }}
      className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-600 py-3 text-sm font-semibold text-blue-600"
    >
      <Download className="h-4 w-4" /> Install App
    </button>
  );
}
