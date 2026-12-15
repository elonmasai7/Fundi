/** Manage the optional camera scanner without coupling camera lifetime to UI language. */

import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";

import { scanVideoFrame } from "./scan";

type Translate = (key: string) => string;

interface CameraState {
  videoRef: RefObject<HTMLVideoElement>;
  active: boolean;
  error: string | null;
  start: () => Promise<void>;
  read: () => Promise<void>;
  stop: () => void;
}

/** Acquire camera access, read QR frames, and release tracks on stop or unmount. */
export function useVerifyCamera(
  translate: Translate,
  onPayload: (payload: string) => void,
  verifyText: (payload: string) => Promise<void>,
): CameraState {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useCameraPlayback(videoRef, streamRef, active, translate, setError);
  useCameraCleanup(videoRef, streamRef);
  const start = useCallback(() => startCamera(streamRef, setActive, setError, translate), [translate]);
  const read = useCallback(() => readCamera(videoRef, onPayload, verifyText, setError, translate), [onPayload, verifyText, translate]);
  const stop = useCallback(() => stopCamera(streamRef, videoRef, setActive), []);
  return { videoRef, active, error, start, read, stop };
}

function useCameraPlayback(
  videoRef: RefObject<HTMLVideoElement>,
  streamRef: MutableRefObject<MediaStream | null>,
  active: boolean,
  translate: Translate,
  setError: (value: string | null) => void,
): void {
  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (video && stream) {
      video.srcObject = stream;
      void video.play().catch(() => setError(translate("cameraUnavailable")));
    }
  }, [active, setError, translate, videoRef, streamRef]);
}

function useCameraCleanup(
  videoRef: RefObject<HTMLVideoElement>,
  streamRef: MutableRefObject<MediaStream | null>,
): void {
  useEffect(() => () => stopMediaStream(streamRef.current, videoRef.current), [videoRef, streamRef]);
}

async function startCamera(
  streamRef: MutableRefObject<MediaStream | null>,
  setActive: (value: boolean) => void,
  setError: (value: string | null) => void,
  translate: Translate,
): Promise<void> {
  setError(null);
  if (!navigator.mediaDevices?.getUserMedia) {
    setError(translate("cameraUnavailable"));
    return;
  }
  try {
    streamRef.current = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" }, audio: false,
    });
    setActive(true);
  } catch {
    setError(translate("cameraUnavailable"));
  }
}

async function readCamera(
  videoRef: RefObject<HTMLVideoElement>,
  onPayload: (payload: string) => void,
  verifyText: (payload: string) => Promise<void>,
  setError: (value: string | null) => void,
  translate: Translate,
): Promise<void> {
  const video = videoRef.current;
  if (!video) {
    setError(translate("cameraUnavailable"));
    return;
  }
  try {
    const payload = await scanVideoFrame(video);
    if (!payload) {
      setError(translate("noQrFound"));
      return;
    }
    onPayload(payload);
    setError(null);
    await verifyText(payload);
  } catch {
    setError(translate("cameraUnavailable"));
  }
}

function stopCamera(
  streamRef: MutableRefObject<MediaStream | null>,
  videoRef: RefObject<HTMLVideoElement>,
  setActive: (value: boolean) => void,
): void {
  stopMediaStream(streamRef.current, videoRef.current);
  streamRef.current = null;
  setActive(false);
}

function stopMediaStream(stream: MediaStream | null, video: HTMLVideoElement | null): void {
  stream?.getTracks().forEach((track) => track.stop());
  if (video) video.srcObject = null;
}
