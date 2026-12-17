// components/PWASetup.tsx
"use client";
import { useEffect } from "react";

// Ang service worker ay ni-re-register na ng SerwistProvider sa layout.
// Dito, hinihingi lang natin sa browser na huwag burahin ang data (IndexedDB).
export default function PWASetup() {
  useEffect(() => {
    navigator.storage?.persist?.();
  }, []);
  return null;
}
