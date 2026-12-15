/** Own camera, local inference, service-worker, and region state at the UI boundary. */

import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";

import type { FundiPageProps } from "./layout";

import { captureFrame, startCamera, stopCamera } from "./camera";
import { assessWithWasm } from "./engine";
import { issueSignedPassport } from "./custody/issue";
import { createPassportQr } from "./custody/qr";
import { inferDevice, loadModels } from "./inference";
import { translate, type Language } from "./i18n";
import { drawLetterboxed } from "./preprocess";
import { registerOfflineWorker } from "./sw";
import type { AssessRequest, Condition, Passport, RegionPack } from "./types";

export type RegionCode = "KE" | "DE";

const REGION_CACHE_NAME = "fundi-shell-v3";

async function cacheVersionedRegionPack(
  region: RegionCode,
  version: number,
  bytes: Uint8Array,
): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const cache = await caches.open(REGION_CACHE_NAME);
    const cacheUrl = new URL(
      `/regions/${region}/${encodeURIComponent(String(version))}.json`,
      window.location.origin,
    );
    const response = new Response(bytes.slice(), {
      headers: { "Content-Type": "application/json" },
    });
    await cache.put(new Request(cacheUrl), response);
  } catch {
    // A failed cache write must not block an otherwise valid online assessment.
  }
}

interface LoadedRegionPack {
  pack: RegionPack;
  bytes: Uint8Array;
}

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

/** Load the selected versioned pack and preserve its exact source bytes for custody hashes. */
export function useRegionPack(region: RegionCode): LoadedRegionPack | null {
  const [loaded, setLoaded] = useState<LoadedRegionPack | null>(null);
  useEffect(() => {
    let active = true;
    setLoaded(null);
    fetch(`/regions/${region}.json`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Region pack unavailable");
        const bytes = new Uint8Array(await response.arrayBuffer());
        const value = JSON.parse(new TextDecoder().decode(bytes)) as RegionPack;
        await cacheVersionedRegionPack(region, value.version, bytes);
        if (active) setLoaded({ pack: value, bytes });
      })
      .catch(() => { if (active) setLoaded(null); });
    return () => { active = false; };
  }, [region]);
  return loaded;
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
  packBytes: Uint8Array | null;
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
  sign: () => Promise<void>;
  signingBusy: boolean;
  signingError: string | null;
  signedPassportText: string | null;
  signedPassportQr: string | null;
  clear: () => void;
  captureCanvasRef: RefObject<HTMLCanvasElement>;
  modelCanvasRef: RefObject<HTMLCanvasElement>;
} {
  const captureCanvasRef = useRef<HTMLCanvasElement>(null);
  const modelCanvasRef = useRef<HTMLCanvasElement>(null);
  const [passport, setPassport] = useState<Passport | null>(null);
  const [busy, setBusy] = useState(false);
  const [signingBusy, setSigningBusy] = useState(false);
  const [signingError, setSigningError] = useState<string | null>(null);
  const [signedPassportText, setSignedPassportText] = useState<string | null>(null);
  const [signedPassportQr, setSignedPassportQr] = useState<string | null>(null);
  const requestRef = useRef<AssessRequest | null>(null);
  async function create(): Promise<void> {
    const { videoRef, pack, condition, location, language, setError } = options;
    const video = videoRef.current;
    const sourceCanvas = captureCanvasRef.current;
    const modelCanvas = modelCanvasRef.current;
    if (!video || !sourceCanvas || !modelCanvas || !pack) return;
    setBusy(true);
    setError(null);
    setPassport(null);
    setSignedPassportText(null);
    setSignedPassportQr(null);
    setSigningError(null);
    requestRef.current = null;
    try {
      captureFrame(video, sourceCanvas);
      const context = drawLetterboxed(sourceCanvas, modelCanvas);
      const image = context.getImageData(0, 0, modelCanvas.width, modelCanvas.height);
      const inference = await inferDevice(image, condition, location);
      requestRef.current = inference.request;
      setPassport(await assessWithWasm(inference.request, pack));
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      const key = message.toLowerCase().includes("wasm") ? "wasmMissing" : "assessmentFailed";
      setError(translate(language, key));
    } finally {
      setBusy(false);
    }
  }
  async function sign(): Promise<void> {
    if (!requestRef.current || !options.packBytes) {
      setSigningError(translate(options.language, "signingNotReady"));
      return;
    }
    setSigningBusy(true);
    setSigningError(null);
    try {
      const signed = await issueSignedPassport(requestRef.current, options.packBytes);
      const qr = await createPassportQr(signed.text);
      setSignedPassportText(signed.text);
      setSignedPassportQr(qr);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      setSigningError(message || translate(options.language, "signingFailed"));
    } finally {
      setSigningBusy(false);
    }
  }
  function clear(): void {
    requestRef.current = null;
    setPassport(null);
    setSignedPassportText(null);
    setSignedPassportQr(null);
    setSigningError(null);
  }
  return {
    passport, busy, create, sign, signingBusy, signingError, signedPassportText,
    signedPassportQr, clear, captureCanvasRef, modelCanvasRef,
  };
}


/** Bind all UI state and browser services into the props consumed by the page. */
export function useFundiController(): FundiPageProps {
  const [language, setLanguage] = useState<Language>("en");
  const [region, setRegion] = useState<RegionCode>("KE");
  const [condition, setCondition] = useState<Condition>("Dead");
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const online = useOnlineStatus(language, setError);
  const loadedPack = useRegionPack(region);
  const pack = loadedPack?.pack ?? null;
  const packBytes = loadedPack?.bytes ?? null;
  const modelsReady = useModelStatus();
  const camera = useDeviceCamera(streamRef, language, setError);
  const deviceLocation = useDeviceLocation(language, setError);
  const assessment = useCurrentAssessment(
    camera.videoRef, pack, packBytes, condition, deviceLocation.location, language, setError,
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
    onIssueSigned: () => { void assessment.sign(); },
    signingBusy: assessment.signingBusy,
    signingError: assessment.signingError,
    signedPassportText: assessment.signedPassportText,
    signedPassportQr: assessment.signedPassportQr,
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
  packBytes: Uint8Array | null,
  condition: Condition,
  location: AssessRequest["location"],
  language: Language,
  setError: (message: string | null) => void,
): ReturnType<typeof useAssessment> {
  return useAssessment({ videoRef, pack, packBytes, condition, location, language, setError });
}
