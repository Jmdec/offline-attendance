let loading: Promise<typeof import("@vladmandic/face-api")> | null = null;

export function loadFaceModels() {
  loading ??= (async () => {
    const faceapi = await import("@vladmandic/face-api");
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
      faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
      faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    ]);
    return faceapi;
  })().catch((err) => {
    loading = null; // allows a retry
    throw err;
  });
  return loading;
}
