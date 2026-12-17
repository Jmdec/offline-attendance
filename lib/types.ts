// lib/types.ts
export interface FaceSample {
  descriptor: number[]; // 128 numbers galing sa face-api
}

export const fmtTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-PH", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
    : "";

export const fmtMins = (m: number) => {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? `${h}h ${r}m` : `${r}m`;
};
