// components/FaceCamera.tsx
"use client";
import { useEffect, useRef, useState } from "react";
import type { FaceSample } from "@/lib/types";

interface Props {
  onComplete: (samples: FaceSample[]) => void;
  /** ilang samples ang kukunin (1 para sa scan, 4 para sa register) */
  count?: number;
}

type Phase = "front" | "turn" | "return" | "blink" | "capture";
type Point = { x: number; y: number };

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const center = (p: Point[]) => ({
  x: p.reduce((s, q) => s + q.x, 0) / p.length,
  y: p.reduce((s, q) => s + q.y, 0) / p.length,
});

// posisyon ng ilong kumpara sa mata at bibig: ~0.5 kapag diretso.
// Hindi ito nagbabago kahit itagilid, igalaw o ikiling ang flat na picture.
const headTurn = (l: Point, r: Point, mouth: Point, nose: Point) => {
  const ux = r.x - l.x,
    uy = r.y - l.y;
  const vx = mouth.x - l.x,
    vy = mouth.y - l.y;
  const nx = nose.x - l.x,
    ny = nose.y - l.y;
  const det = ux * vy - uy * vx;
  const a = (nx * vy - ny * vx) / det;
  const b = (ux * ny - uy * nx) / det;
  return a + b / 2;
};

// gaano kabukas ang mata (bumababa kapag nakapikit)
const eyeOpen = (e: Point[]) =>
  (dist(e[1], e[5]) + dist(e[2], e[4])) / (2 * dist(e[0], e[3]));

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

        const fast = new faceapi.TinyFaceDetectorOptions({
          inputSize: 224,
          scoreThreshold: 0.5,
        });
        const precise = new faceapi.TinyFaceDetectorOptions({
          inputSize: 320,
          scoreThreshold: 0.6,
        });
        const describe = () =>
          faceapi
            .detectSingleFace(video, precise)
            .withFaceLandmarks()
            .withFaceDescriptor();

        let samples: FaceSample[] = [];
        let phase: Phase = "front";
        let owner: Float32Array | undefined; // mukhang nagsimula ng check
        let side: "LEFT" | "RIGHT" = "LEFT";
        let openSamples: number[] = []; // sukat ng bukas na mata
        let closedFrames = 0;
        let steady = 0;
        let misses = 0;
        let startedAt = 0;
        let lastTaken = 0;

        const restart = (message: string) => {
          samples = [];
          phase = "front";
          owner = undefined;
          side = Math.random() < 0.5 ? "LEFT" : "RIGHT";
          openSamples = [];
          closedFrames = 0;
          steady = 0;
          misses = 0;
          startedAt = Date.now();
          setTaken(0);
          setStatus(message);
        };
        restart("Look straight at the camera.");

        const step = async () => {
          const faces = await faceapi
            .detectAllFaces(video, fast)
            .withFaceLandmarks();
          if (cancelled) return;

          if (faces.length > 1) return restart("One person only, please.");
          if (faces.length === 0) {
            // nawala ang mukha: ulit sa umpisa (iwas palit ng picture)
            if (++misses >= 4) restart("No face found. Look at the camera.");
            return;
          }
          misses = 0;

          if (phase !== "capture" && Date.now() - startedAt > 20_000) {
            return restart("Let's try again. Look straight at the camera.");
          }

          const marks = faces[0].landmarks;
          const left = marks.getLeftEye();
          const right = marks.getRightEye();
          const mouth = marks.getMouth();
          const turn = headTurn(
            center(left),
            center(right),
            center([mouth[0], mouth[6]]),
            marks.getNose()[3],
          );
          const front = turn > 0.4 && turn < 0.6;
          const eyes = (eyeOpen(left) + eyeOpen(right)) / 2;

          if (phase === "front") {
            steady = front ? steady + 1 : 0;
            if (steady < 3) return setStatus("Look straight at the camera.");
            const r = await describe();
            if (!r || cancelled) return;
            owner = r.descriptor;
            phase = "turn";
            steady = 0;
          } else if (phase === "turn") {
            const turned = side === "LEFT" ? turn > 0.65 : turn < 0.35;
            steady = turned ? steady + 1 : 0;
            if (steady >= 2) phase = "return";
            else setStatus(`Turn your head to YOUR ${side}.`);
          } else if (phase === "return") {
            if (front) phase = "blink";
            else setStatus("Good! Now look straight again.");
          } else if (phase === "blink") {
            if (!front) return setStatus("Look straight, then blink.");
            // sukatin muna ang bukas na mata bago magpakurap
            if (openSamples.length < 8) {
              openSamples.push(eyes);
              return setStatus("Keep your eyes open...");
            }
            const base = [...openSamples].sort((a, b) => a - b)[4];
            // 2 sunod na frame na nakapikit, tapos dumilat ulit
            const open = eyes / base;
            if (open < 0.82) closedFrames++;
            else if (closedFrames >= 2 && open > 0.9) {
              phase = "capture";
              lastTaken = Date.now(); // ipakita muna ang mensahe
            } else if (closedFrames < 2) closedFrames = 0;
            setStatus(
              phase === "capture"
                ? "Blink detected! Hold still..."
                : closedFrames >= 2
                  ? "Good, now open your eyes."
                  : `CLOSE your eyes for 1 second. (eyes: ${Math.round(open * 100)}%)`,
            );
          } else {
            if (!front || Date.now() - lastTaken < 600) return;
            const r = await describe();
            if (!r || !owner || cancelled) return;
            if (faceapi.euclideanDistance(owner, r.descriptor) > 0.5) {
              return restart("Face changed. Please start again.");
            }
            lastTaken = Date.now();
            samples.push({ descriptor: Array.from(r.descriptor) });
            setTaken(samples.length);
          }
        };

        const loop = async () => {
          if (cancelled) return;
          try {
            await step();
          } catch {
            /* laktawan ang frame na pumalya */
          }
          if (cancelled) return;
          if (samples.length >= count) {
            stream?.getTracks().forEach((t) => t.stop());
            doneRef.current(samples);
            return;
          }
          timer = setTimeout(loop, 40); // mabilis para mahuli ang pagkurap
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
        <div className="pointer-events-none absolute inset-y-4 left-1/2 aspect-[3/4] -translate-x-1/2 rounded-[50%] border-4 border-white/70" />
      </div>
      <p className="text-base font-semibold text-slate-700">{status}</p>
      {count > 1 && (
        <p className="text-sm font-medium">
          Samples: {taken} / {count}
        </p>
      )}
    </div>
  );
}
