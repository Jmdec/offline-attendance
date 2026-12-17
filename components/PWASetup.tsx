// components/PWASetup.tsx
"use client";
import { useEffect } from "react";

export default function PWASetup() {
  useEffect(() => {
    // Huwag burahin ng browser ang data
    navigator.storage?.persist?.();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js");
    }
  }, []);
  return null;
}
