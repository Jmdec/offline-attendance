// components/FaceCamera.tsx
"use client";
import { useEffect, useRef, useState } from "react";
import type { FaceSample } from "@/lib/types";

interface Props {
  onComplete: (samples: FaceSample[]) => void;
  /** ilang samples ang kukunin (1 para sa scan, 4 para sa register) */
  count?: number;
}

export default function FaceCamera({ onComplete, count = 1 }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const doneRef = useRef(onComplete);
  doneRef.current = onComplete;

  const [status, setStatus] = useState("Loading face models...");
  const [taken, setTaken] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stream: MediaStream | undefined;
    const samples: FaceSample[] = [];
    let lastTaken = 0;

    (async () => {
      try {
        const faceapi = await import("@vladmandic/face-api");
        await (faceapi.tf as unknown as { ready: () => Promise<void> }).ready();
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
          faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
          faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
        ]);
        if (cancelled) return;

        setStatus("Starting camera...");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: 640, height: 480 },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        setStatus(
          count > 1
            ? "Look at the camera. Slowly turn your head a little."
            : "Look at the camera...",
        );

        const options = new faceapi.TinyFaceDetectorOptions({
          inputSize: 320,
          scoreThreshold: 0.6,
        });

        const loop = async () => {
          if (cancelled) return;
          try {
            const r = await faceapi
              .detectSingleFace(video, options)
              .withFaceLandmarks()
              .withFaceDescriptor();

            const now = Date.now();
            if (r && now - lastTaken > 900) {
              lastTaken = now;
              samples.push({ descriptor: Array.from(r.descriptor) });
              setTaken(samples.length);
              if (samples.length >= count) {
                stream?.getTracks().forEach((t) => t.stop());
                doneRef.current(samples);
                return;
              }
            } else if (!r) {
              setStatus("No face found. Face the camera with good light.");
            }
          } catch {
            /* laktawan ang frame na pumalya */
          }
          timer = setTimeout(loop, 300);
        };
        loop();
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : String(e);
        setError(
          /permission|denied|notallowed/i.test(msg)
            ? "Camera access was blocked. Allow the camera in your browser."
            : `Camera/model error: ${msg}`,
        );
      }
    })();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [count]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          muted
          playsInline
          className="aspect-[4/3] w-full -scale-x-100 object-cover"
        />
      </div>
      <p className="text-sm text-slate-600">{status}</p>
      {count > 1 && (
        <p className="text-sm font-medium">
          Samples: {taken} / {count}
        </p>
      )}
    </div>
  );
}
