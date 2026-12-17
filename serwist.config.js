// serwist.config.js
// @ts-check
import { serwist } from "@serwist/next/config";

// Palitan ang bersyon tuwing may binago sa face models (para ma-refresh ang cache).
const MODELS_REV = "v1";

const models = [
  "tiny_face_detector_model-weights_manifest.json",
  "tiny_face_detector_model.bin",
  "face_landmark_68_model-weights_manifest.json",
  "face_landmark_68_model.bin",
  "face_recognition_model-weights_manifest.json",
  "face_recognition_model.bin",
].map((f) => ({ url: `/models/${f}`, revision: MODELS_REV }));

export default serwist({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  // Kasama sa precache ang lahat ng prerendered pages (/, /register, /export).
  additionalPrecacheEntries: [
    ...models,
    { url: "/icons/192.png", revision: MODELS_REV },
    { url: "/icons/512.png", revision: MODELS_REV },
    { url: "/icons/maskable.png", revision: MODELS_REV },
  ],
  // Kasama ang malaking model file (6 MB) sa cache
  maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
});
