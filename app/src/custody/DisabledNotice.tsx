/** Explain that custody controls remain unavailable until both engines and the PWA pass their gates. */

import { translate, type Language } from "../i18n";

interface DisabledNoticeProps {
  language: Language;
  onLanguageChange: (language: Language) => void;
}

/** Show the disabled state without exposing an unverified signing or verification path. */
export function DisabledNotice({ language, onLanguageChange }: DisabledNoticeProps): JSX.Element {
  const t = (key: string): string => translate(language, key);
  return (
    <main className="verify-shell">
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
      <section className="verify-main">
        <span className="eyebrow">FUNDI / CUSTODY FORMAT V1</span>
        <h1>{t("verifyTitle")}</h1>
        <section className="verify-result verify-failed" role="status">
          <strong>{t("custodyDisabled")}</strong>
          <p>{t("custodyDisabledDescription")}</p>
        </section>
        <section className="panel verify-nongoals">
          <h2>{t("nonGoalsTitle")}</h2>
          <ul>
            <li>{t("deviceMatchNotProven")}</li>
            <li>{t("signerIdentityNotProven")}</li>
            <li>{t("issueDateNotProven")}</li>
            <li>{t("copyNotPrevented")}</li>
          </ul>
        </section>
      </section>
    </main>
  );
}
