/** Small accessible presentation components for the Fundi capture workflow. */

import type { RefObject } from "react";

import { translate, type Language } from "./i18n";
import { PassportView } from "./passport";
import type { Condition, Passport, RegionPack } from "./types";
import type { RegionCode } from "./workflow";

type Translator = (key: string) => string;

interface HeaderProps {
  language: Language;
  onLanguageChange: (language: Language) => void;
  online: boolean;
  t: Translator;
}

/** Show brand, connectivity, and the accessible language selector. */
export function Header({ language, onLanguageChange, online, t }: HeaderProps): JSX.Element {
  return (
    <header className="topbar">
      <a className="brand" href="#top" aria-label={t("homeLabel")}>
        <img className="brand-logo" src="/fundi-logo.png" alt="" /><span>Fundi</span>
      </a>
      <div className="topbar-controls">
        <span className={`connection-status ${online ? "is-online" : "is-offline"}`}>
          <span className="status-dot" />{online ? t("online") : t("offline")}
        </span>
        <label className="language-select">
          <span className="sr-only">{t("languageLabel")}</span>
          <select value={language} onChange={(event) => onLanguageChange(event.target.value as Language)}>
            <option value="en">English</option><option value="sw">Kiswahili</option>
          </select>
        </label>
        <a className="verify-link" href="/verify">{t("verifyPassport")}</a>
      </div>
    </header>
  );
}

/** Explain the local-first process before the user starts a capture. */
export function Hero({ t }: { t: Translator }): JSX.Element {
  return (
    <section id="top" className="hero">
      <div className="hero-copy">
        <span className="eyebrow">{t("heroEyebrow")}</span>
        <h1>{t("appTitle")}<br /><span>{t("subtitle")}</span></h1>
        <p>{t("appDescription")}</p>
      </div>
      <div className="hero-stat" aria-label={t("localProcessing")}>
        <span className="stat-icon">◎</span>
        <strong>{t("localProcessing")}</strong>
        <small>{t("localProcessingDetails")}</small>
      </div>
    </section>
  );
}

interface CapturePanelProps {
  videoRef: RefObject<HTMLVideoElement>;
  captureCanvasRef: RefObject<HTMLCanvasElement>;
  modelCanvasRef: RefObject<HTMLCanvasElement>;
  cameraReady: boolean;
  busy: boolean;
  modelsReady: boolean;
  pack: RegionPack | null;
  passport: Passport | null;
  condition: Condition;
  region: RegionCode;
  locationAdded: boolean;
  error: string | null;
  onStartCamera: () => void;
  onCapture: () => void;
  onConditionChange: (condition: Condition) => void;
  onRegionChange: (region: RegionCode) => void;
  onRequestLocation: () => void;
  t: Translator;
}

/** Compose the camera, capture controls, optional location, and visible errors. */
export function CapturePanel(props: CapturePanelProps): JSX.Element {
  return (
    <div className="capture-panel panel">
      <div className="section-heading">
        <div><span className="eyebrow">01 / {props.t("identifyStep")}</span><h2>{props.t("identify")}</h2></div>
        <span className="step-number">01</span>
      </div>
      <CameraCapture {...props} />
      <DeviceOptions {...props} />
      <button className="text-button" onClick={props.onRequestLocation}>
        {props.locationAdded ? props.t("locationAdded") : props.t("location")}
      </button>
      <CaptureMessages {...props} />
    </div>
  );
}

/** Keep the video preview and capture buttons grouped with their backing canvases. */
function CameraCapture(props: CapturePanelProps): JSX.Element {
  const t = props.t;
  return (
    <>
      <div className="camera-frame">
        <video ref={props.videoRef} playsInline muted aria-label={t("cameraPreview")} />
        {!props.cameraReady && <div className="camera-placeholder">
          <span className="camera-symbol">⌗</span><strong>{t("cameraPreview")}</strong>
          <small>{t("cameraGuide")}</small>
        </div>}
        <div className="camera-corner corner-tl" /><div className="camera-corner corner-tr" />
        <div className="camera-corner corner-bl" /><div className="camera-corner corner-br" />
      </div>
      <canvas ref={props.captureCanvasRef} className="hidden-canvas" />
      <canvas ref={props.modelCanvasRef} className="hidden-canvas" />
      <div className="capture-actions">
        {!props.cameraReady ? (
          <button className="button button-secondary" onClick={props.onStartCamera}>{t("cameraStart")}</button>
        ) : (
          <button className="button button-primary" onClick={props.onCapture}
            disabled={props.busy || !props.modelsReady || !props.pack}>
            {props.busy ? t("assessing") : t("capture")}
          </button>
        )}
        {props.passport?.disposition === "NeedMorePhotos" && (
          <button className="button button-secondary" onClick={props.onCapture} disabled={props.busy}>
            {t("retry")}
          </button>
        )}
      </div>
    </>
  );
}

/** Collect manual condition and region choices as typed domain values. */
function DeviceOptions(props: CapturePanelProps): JSX.Element {
  const t = props.t;
  return (
    <div className="field-grid">
      <label className="field"><span>{t("condition")}</span>
        <select value={props.condition}
          onChange={(event) => props.onConditionChange(event.target.value as Condition)}>
          {(["PowersOn", "MinorFault", "Dead", "Damaged"] as const).map((value) => (
            <option value={value} key={value}>{t(value)}</option>
          ))}
        </select>
      </label>
      <label className="field"><span>{t("region")}</span>
        <select value={props.region}
          onChange={(event) => props.onRegionChange(event.target.value as RegionCode)}>
          <option value="KE">{t("regionKenya")}</option>
          <option value="DE">{t("regionGermany")}</option>
        </select>
      </label>
    </div>
  );
}

/** Keep model, pack, and browser errors close to the controls they block. */
function CaptureMessages(props: CapturePanelProps): JSX.Element {
  return (
    <>
      {props.error && <p className="error-message" role="alert">{props.error}</p>}
      {!props.modelsReady && <p className="notice">{props.t("modelMissing")}</p>}
      {!props.pack && <p className="error-message" role="alert">{props.t("noPack")}</p>}
    </>
  );
}

interface ResultPanelProps {
  passport: Passport | null;
  pack: RegionPack | null;
  language: Language;
  t: Translator;
  onIssueSigned: () => void;
  signingBusy: boolean;
  signingError: string | null;
  signedPassportText: string | null;
  signedPassportQr: string | null;
}

/** Show the generated passport, its signed QR export, and pack provenance. */
export function ResultPanel({
  passport, pack, language, t, onIssueSigned, signingBusy, signingError,
  signedPassportText, signedPassportQr,
}: ResultPanelProps): JSX.Element {
  return (
    <div className="result-column">
      {passport && pack ? (
        <PassportView
          passport={passport}
          pack={pack}
          language={language}
          onIssueSigned={onIssueSigned}
          signingBusy={signingBusy}
          signingError={signingError}
          signedPassportText={signedPassportText}
          signedPassportQr={signedPassportQr}
        />
      ) : (
        <section className="empty-result panel">
          <span className="empty-icon">↗</span>
          <span className="eyebrow">02 / {t("dispositionStep")}</span>
          <h2>{t("emptyPassportTitle")}</h2>
          <p>{t("emptyPassportDescription")}</p>
          <div className="privacy-note">
            <span>◉</span><span><strong>{t("privacyTitle")}</strong><small>{t("privacyDescription")}</small></span>
          </div>
        </section>
      )}
      {pack && <div className="pack-status">
        <span>{t("packVersion")} v{pack.version}</span>
        <span>{pack.data_status === "illustrative" ? t("illustrative") : t("verified")}</span>
      </div>}
    </div>
  );
}

/** Close the page with the project identity and safety limitation. */
export function Footer({ t }: { t: Translator }): JSX.Element {
  return <footer className="footer"><span>{t("footerTitle")}</span><span>{t("footerDisclaimer")}</span></footer>;
}

export interface FundiPageProps {
  language: Language;
  onLanguageChange: (language: Language) => void;
  online: boolean;
  region: RegionCode;
  condition: Condition;
  pack: RegionPack | null;
  modelsReady: boolean;
  error: string | null;
  cameraReady: boolean;
  videoRef: RefObject<HTMLVideoElement>;
  captureCanvasRef: RefObject<HTMLCanvasElement>;
  modelCanvasRef: RefObject<HTMLCanvasElement>;
  busy: boolean;
  passport: Passport | null;
  onIssueSigned: () => void;
  signingBusy: boolean;
  signingError: string | null;
  signedPassportText: string | null;
  signedPassportQr: string | null;
  locationAdded: boolean;
  onRegionChange: (region: RegionCode) => void;
  onConditionChange: (condition: Condition) => void;
  onStartCamera: () => void;
  onCapture: () => void;
  onRequestLocation: () => void;
}

/** Compose the page from its typed state and the accessible presentation components. */
export function FundiPage(props: FundiPageProps): JSX.Element {
  const t = translator(props.language);
  return (
    <main className="app-shell">
      <Header
        language={props.language}
        onLanguageChange={props.onLanguageChange}
        online={props.online}
        t={t}
      />
      <Hero t={t} />
      <section className="workspace">
        <CapturePanel
          videoRef={props.videoRef}
          captureCanvasRef={props.captureCanvasRef}
          modelCanvasRef={props.modelCanvasRef}
          cameraReady={props.cameraReady}
          busy={props.busy}
          modelsReady={props.modelsReady}
          pack={props.pack}
          passport={props.passport}
          condition={props.condition}
          region={props.region}
          locationAdded={props.locationAdded}
          error={props.error}
          onStartCamera={props.onStartCamera}
          onCapture={props.onCapture}
          onConditionChange={props.onConditionChange}
          onRegionChange={props.onRegionChange}
          onRequestLocation={props.onRequestLocation}
          t={t}
        />
        <ResultPanel
        passport={props.passport}
        pack={props.pack}
        language={props.language}
        t={t}
        onIssueSigned={props.onIssueSigned}
        signingBusy={props.signingBusy}
        signingError={props.signingError}
        signedPassportText={props.signedPassportText}
        signedPassportQr={props.signedPassportQr}
      />
      </section>
      <Footer t={t} />
    </main>
  );
}

/** Bind the translation dictionary to a selected UI language. */
export function translator(language: Language): Translator {
  return (key) => translate(language, key);
}
