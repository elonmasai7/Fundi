/** Camera permission and frame capture helpers; no device state is shared globally. */

/** Request the rear-facing camera where available and attach it to the preview video. */
export async function startCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera capture is not supported by this browser. Use a secure HTTPS connection or localhost.");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  video.srcObject = stream;
  await video.play();
  return stream;
}

/** Capture the currently visible video frame into a caller-owned canvas. */
export function captureFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): ImageData {
  if (!video.videoWidth || !video.videoHeight) throw new Error("Camera is not ready yet");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas 2D context is unavailable");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

/** Stop all media tracks so the camera indicator turns off when leaving capture. */
export function stopCamera(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}
