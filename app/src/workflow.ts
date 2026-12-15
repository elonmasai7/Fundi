/** Own camera, local inference, service-worker, and region state at the UI boundary. */

import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";

import type { FundiPageProps } from "./layout";

import { captureFrame, startCamera, stopCamera } from "./camera";
import { assessWithWasm } from "./engine";
import { inferDevice, loadModels } from "./inference";
import { translate, type Language } from "./i18n";
import { drawLetterboxed } from "./preprocess";
import { registerOfflineWorker } from "./sw";
import type { AssessRequest, Condition, Passport, RegionPack } from "./types";

export type RegionCode = "KE" | "DE";

/** Watch browser connectivity and register the offline service worker. */
export function useOnlineStatus(
  language: Language,
  setError: (message: string | null) => void,
): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    void registerOfflineWorker().catch(() => setError(translate(language, "workerUnavailable")));
    const update = (): void => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [language, setError]);
  return online;
}

/** Load the selected versioned pack from the same-origin offline cache. */
export function useRegionPack(region: RegionCode): RegionPack | null {
  const [pack, setPack] = useState<RegionPack | null>(null);
  useEffect(() => {
    let active = true;
    setPack(null);
    fetch(`/regions/${region}.json`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Region pack unavailable");
        return response.json() as Promise<RegionPack>;
      })
      .then((value) => { if (active) setPack(value); })
      .catch(() => { if (active) setPack(null); });
    return () => { active = false; };
  }, [region]);
  return pack;
}

/** Load both local ONNX models and expose readiness without a remote fallback. */
export function useModelStatus(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void loadModels().then(() => { if (active) setReady(true); }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  return ready;
}

/** Acquire the rear-facing camera only after a deliberate user action. */
export function useDeviceCamera(
  streamRef: MutableRefObject<MediaStream | null>,
  language: Language,
  setError: (message: string | null) => void,
): { videoRef: RefObject<HTMLVideoElement>; ready: boolean; open: () => Promise<void> } {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => () => stopCamera(streamRef.current), [streamRef]);
  async function open(): Promise<void> {
    setError(null);
    if (!videoRef.current) return;
    try {
      streamRef.current = await startCamera(videoRef.current);
      setReady(true);
    } catch {
      setError(translate(language, "cameraDenied"));
    }
  }
  return { videoRef, ready, open };
}

/** Request optional geolocation; assessment remains valid when it is denied. */
export function useDeviceLocation(
  language: Language,
  setError: (message: string | null) => void,
): { location: AssessRequest["location"]; request: () => void } {
  const [location, setLocation] = useState<AssessRequest["location"]>(null);
  function request(): void {
    if (!navigator.geolocation) {
      setError(translate(language, "locationUnsupported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => setLocation({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => setError(translate(language, "locationDenied")),
      { enableHighAccuracy: false, timeout: 8_000, maximumAge: 60_000 },
    );
  }
  return { location, request };
}

interface AssessmentOptions {
  videoRef: RefObject<HTMLVideoElement>;
  pack: RegionPack | null;
  condition: Condition;
  location: AssessRequest["location"];
  language: Language;
  setError: (message: string | null) => void;
}

/** Execute the complete photo-to-Rust passport flow and retain its result. */
export function useAssessment(options: AssessmentOptions): {
  passport: Passport | null;
  busy: boolean;
  create: () => Promise<void>;
  clear: () => void;
  captureCanvasRef: RefObject<HTMLCanvasElement>;
  modelCanvasRef: RefObject<HTMLCanvasElement>;
} {
  const captureCanvasRef = useRef<HTMLCanvasElement>(null);
  const modelCanvasRef = useRef<HTMLCanvasElement>(null);
  const [passport, setPassport] = useState<Passport | null>(null);
  const [busy, setBusy] = useState(false);
  async function create(): Promise<void> {
    const { videoRef, pack, condition, location, language, setError } = options;
    const video = videoRef.current;
    const sourceCanvas = captureCanvasRef.current;
    const modelCanvas = modelCanvasRef.current;
    if (!video || !sourceCanvas || !modelCanvas || !pack) return;
    setBusy(true);
    setError(null);
    setPassport(null);
    try {
      captureFrame(video, sourceCanvas);
      const context = drawLetterboxed(sourceCanvas, modelCanvas);
      const image = context.getImageData(0, 0, modelCanvas.width, modelCanvas.height);
      const inference = await inferDevice(image, condition, location);
      setPassport(await assessWithWasm(inference.request, pack));
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      const key = message.toLowerCase().includes("wasm") ? "wasmMissing" : "assessmentFailed";
      setError(translate(language, key));
    } finally {
      setBusy(false);
    }
  }
  return { passport, busy, create, clear: () => setPassport(null), captureCanvasRef, modelCanvasRef };
}


/** Bind all UI state and browser services into the props consumed by the page. */
export function useFundiController(): FundiPageProps {
  const [language, setLanguage] = useState<Language>("en");
  const [region, setRegion] = useState<RegionCode>("KE");
  const [condition, setCondition] = useState<Condition>("Dead");
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const online = useOnlineStatus(language, setError);
  const pack = useRegionPack(region);
  const modelsReady = useModelStatus();
  const camera = useDeviceCamera(streamRef, language, setError);
  const deviceLocation = useDeviceLocation(language, setError);
  const assessment = useCurrentAssessment(
    camera.videoRef, pack, condition, deviceLocation.location, language, setError,
  );
  return {
    language,
    onLanguageChange: setLanguage,
    online,
    region,
    condition,
    pack,
    modelsReady,
    error,
    cameraReady: camera.ready,
    videoRef: camera.videoRef,
    captureCanvasRef: assessment.captureCanvasRef,
    modelCanvasRef: assessment.modelCanvasRef,
    busy: assessment.busy,
    passport: assessment.passport,
    locationAdded: deviceLocation.location !== null,
    onRegionChange: (value) => {
      setRegion(value);
      assessment.clear();
    },
    onConditionChange: setCondition,
    onStartCamera: () => { void camera.open(); },
    onCapture: () => { void assessment.create(); },
    onRequestLocation: deviceLocation.request,
  };
}


function useCurrentAssessment(
  videoRef: RefObject<HTMLVideoElement>,
  pack: RegionPack | null,
  condition: Condition,
  location: AssessRequest["location"],
  language: Language,
  setError: (message: string | null) => void,
): ReturnType<typeof useAssessment> {
  return useAssessment({ videoRef, pack, condition, location, language, setError });
}
