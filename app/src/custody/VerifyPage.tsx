/** Offline verifier UI; positive states require a Rust `Verified` result. */

import { useCallback, useState } from "react";

import { translate, type Language } from "../i18n";
import type { VerifiedPassport } from "./verify";
import { useIdentityReset } from "./useIdentityReset";
import { useVerification } from "./useVerification";
import { useVerifyCamera } from "./useVerifyCamera";

/** Render paste, camera-scan, identity-reset, and fail-closed result flows. */
export function VerifyPage(): JSX.Element {
  const [language, setLanguage] = useState<Language>("en");
  const [text, setText] = useState("");
  const t = useCallback((key: string) => translate(language, key), [language]);
  const verification = useVerification();
  const camera = useVerifyCamera(t, setText, verification.verifyText);
  const identity = useIdentityReset(t);
  return (
    <main className="verify-shell">
      <VerifyHeader language={language} onLanguageChange={setLanguage} t={t} />
      <section className="verify-main">
        <VerifyIntroduction t={t} />
        <VerifyInputPanel text={text} onTextChange={setText} verification={verification} camera={camera} t={t} />
        <VerificationFeedback result={verification.result} errorCode={verification.errorCode} t={t} />
        <NonGoals t={t} />
        <IdentityPanel message={identity.message} onReset={() => void identity.reset()} t={t} />
      </section>
    </main>
  );
}

interface TranslatedProps { t: (key: string) => string; }

interface VerifyHeaderProps extends TranslatedProps {
  language: Language;
  onLanguageChange: (language: Language) => void;
}

function VerifyHeader({ language, onLanguageChange, t }: VerifyHeaderProps): JSX.Element {
  return (
    <header className="verify-topbar">
      <a className="brand" href="/"><img className="brand-logo" src="/fundi-logo.png" alt="" /><span>Fundi</span></a>
      <div className="verify-controls">
        <label className="language-select"><span className="sr-only">{t("languageLabel")}</span>
          <select value={language} onChange={(event) => onLanguageChange(event.target.value as Language)}>
            <option value="en">English</option><option value="sw">Kiswahili</option>
          </select>
        </label>
        <a className="verify-link" href="/">{t("backToFundi")}</a>
      </div>
    </header>
  );
}

function VerifyIntroduction({ t }: TranslatedProps): JSX.Element {
  return (
    <>
      <span className="eyebrow">FUNDI / CUSTODY FORMAT V1</span>
      <h1>{t("verifyTitle")}</h1>
      <p className="verify-intro">{t("verifyDescription")}</p>
    </>
  );
}

interface VerifyInputPanelProps extends TranslatedProps {
  text: string;
  onTextChange: (value: string) => void;
  verification: ReturnType<typeof useVerification>;
  camera: ReturnType<typeof useVerifyCamera>;
}

function VerifyInputPanel(props: VerifyInputPanelProps): JSX.Element {
  const { text, onTextChange, verification, camera, t } = props;
  return (
    <section className="panel verify-input-panel" aria-labelledby="paste-title">
      <h2 id="paste-title">{t("pasteSignedPassport")}</h2>
      <textarea value={text} onChange={(event) => onTextChange(event.target.value)} rows={5}
        aria-label={t("pasteSignedPassport")} spellCheck={false} />
      <div className="verify-actions">
        <button className="button button-primary" onClick={() => void verification.verifyText(text)}
          disabled={verification.busy || text.trim().length === 0}>
          {verification.busy ? t("assessing") : t("verifyNow")}
        </button>
        <CameraButton camera={camera} t={t} />
      </div>
      {camera.active && <CameraPreview camera={camera} t={t} />}
      {camera.error && <p className="error-message" role="alert">{camera.error}</p>}
    </section>
  );
}

function CameraButton({ camera, t }: { camera: VerifyInputPanelProps["camera"]; t: TranslatedProps["t"] }): JSX.Element {
  return camera.active
    ? <button className="button button-secondary" onClick={camera.stop}>{t("stopCamera")}</button>
    : <button className="button button-secondary" onClick={() => void camera.start()}>{t("scanUsingCamera")}</button>;
}

function CameraPreview({ camera, t }: { camera: VerifyInputPanelProps["camera"]; t: TranslatedProps["t"] }): JSX.Element {
  return (
    <div className="verify-camera">
      <video ref={camera.videoRef} playsInline muted aria-label={t("scanUsingCamera")} />
      <button className="button button-secondary" onClick={() => void camera.read()}>{t("readCameraFrame")}</button>
    </div>
  );
}

interface FeedbackProps extends TranslatedProps {
  result: VerifiedPassport | null;
  errorCode: string | null;
}

function VerificationFeedback({ result, errorCode, t }: FeedbackProps): JSX.Element | null {
  if (errorCode) return <NotVerified code={errorCode} t={t} />;
  return result ? <VerifiedResult result={result} t={t} /> : null;
}

function NotVerified({ code, t }: { code: string; t: TranslatedProps["t"] }): JSX.Element {
  return (
    <section className="verify-result verify-failed" role="alert" aria-live="assertive">
      <strong>{t("notVerified")}</strong><h2>{t(code)}</h2><p>{t("verificationError")}</p>
    </section>
  );
}

function VerifiedResult({ result, t }: { result: VerifiedPassport; t: TranslatedProps["t"] }): JSX.Element {
  const { record, assurance } = result;
  const key = assurance.kind === "IntegrityAndDecision" ? "verifiedIntegrityAndDecision" : "verifiedIntegrityOnly";
  const reason = assurance.kind === "IntegrityOnly" ? assurance.reason : null;
  const reasonKey = reason === "PackNotAvailable" ? "packNotAvailable" : "engineVersionDiffers";
  return (
    <section className="verify-result verify-success" role="status" aria-live="polite">
      <span className="eyebrow">{t("signedPassport")}</span>
      <strong>{t(key)}</strong>
      {reason && <p className="assurance-reason"><b>{t("assuranceReason")}:</b> {t(reasonKey)}</p>}
      <dl>
        <RecordRow label={t("recordClass")} value={record.class_id} />
        <RecordRow label={t("recordDisposition")} value={t(record.disposition)} />
        <RecordRow label={t("recordValue")} value={`${record.currency} ${record.value_minor.toString()}`} />
        <RecordRow label={t("recordRegion")} value={`${record.region} · ${record.pack_version}`} />
        <RecordRow label={t("recordIssuedDay")} value={String(record.issued_day)} />
      </dl>
    </section>
  );
}

function RecordRow({ label, value }: { label: string; value: string }): JSX.Element {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}

function NonGoals({ t }: TranslatedProps): JSX.Element {
  return (
    <section className="panel verify-nongoals">
      <h2>{t("nonGoalsTitle")}</h2>
      <ul>
        <li>{t("deviceMatchNotProven")}</li>
        <li>{t("signerIdentityNotProven")}</li>
        <li>{t("issueDateNotProven")}</li>
        <li>{t("copyNotPrevented")}</li>
      </ul>
    </section>
  );
}

function IdentityPanel({ message, onReset, t }: {
  message: string | null;
  onReset: () => void;
  t: TranslatedProps["t"];
}): JSX.Element {
  return (
    <section className="panel identity-reset">
      <div><h2>{t("resetIdentity")}</h2><p>{t("identityResetWarning")}</p></div>
      <button className="button button-secondary" onClick={onReset}>{t("resetIdentity")}</button>
      {message && <p className="identity-message" role="status">{message}</p>}
    </section>
  );
}
