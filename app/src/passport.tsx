/** Accessible passport summary with localized reason, hazards, value, and custody export. */

import type { Language } from "./i18n";
import { translate } from "./i18n";
import { DestinationMap } from "./map";
import type { Destination, Passport, RegionPack } from "./types";
import { CUSTODY_ENABLED } from "./features";

interface PassportViewProps {
  passport: Passport;
  pack: RegionPack;
  language: Language;
  onIssueSigned: () => void;
  signingBusy: boolean;
  signingError: string | null;
  signedPassportText: string | null;
  signedPassportQr: string | null;
}

/** Display a decision passport and allow a deterministic Ed25519 QR export. */
export function PassportView(props: PassportViewProps): JSX.Element {
  const { passport, pack, language } = props;
  const partnerNames = new Map(pack.partners.map((partner) => [partner.id, partner.name]));
  return (
    <section className="passport" aria-live="polite" aria-labelledby="passport-heading">
      <PassportHeader passport={passport} language={language} />
      <ValuePanel valueMinor={passport.value_minor} pack={pack} language={language} />
      {passport.hazards.length > 0 && <HazardNotice passport={passport} language={language} />}
      <DestinationSection
        destinations={passport.destinations}
        partnerNames={partnerNames}
        pack={pack}
        language={language}
      />
      <DestinationMap pack={pack} destinations={passport.destinations} language={language} />
      {CUSTODY_ENABLED && <SignedExport {...props} />}
    </section>
  );
}

function SignedExport(props: PassportViewProps): JSX.Element {
  return (
    <section className="signed-export" aria-labelledby="signed-export-heading">
      <div className="destination-heading">
        <h3 id="signed-export-heading">{translate(props.language, "signedPassport")}</h3>
      </div>
      <p>{translate(props.language, "signedPassportDescription")}</p>
      {!props.signedPassportText && (
        <button className="button button-secondary" onClick={props.onIssueSigned} disabled={props.signingBusy}>
          {props.signingBusy ? translate(props.language, "creatingSignedPassport") : translate(props.language, "createSignedPassport")}
        </button>
      )}
      {props.signingError && <p className="error-message" role="alert">{props.signingError}</p>}
      {props.signedPassportQr && props.signedPassportText && (
        <div className="signed-passport-result">
          <img src={props.signedPassportQr} alt={translate(props.language, "signedQrAlt")} />
          <label>
            <span>{translate(props.language, "signedTextForm")}</span>
            <textarea readOnly value={props.signedPassportText} rows={4} />
          </label>
          <a className="verify-link" href="/verify">{translate(props.language, "verifyThisPassport")}</a>
        </div>
      )}
    </section>
  );
}

function PassportHeader({ passport, language }: { passport: Passport; language: Language }): JSX.Element {
  return (
    <>
      <div className="passport-topline">
        <span className="eyebrow">{translate(language, "dispositionPassport")}</span>
        <span className="engine-version">
          {translate(language, "engineLabel")} {passport.engine_version}
        </span>
      </div>
      <h2 id="passport-heading">{translate(language, passport.disposition)}</h2>
      <p className="passport-reason">{translate(language, passport.reason)}</p>
    </>
  );
}

function ValuePanel({
  valueMinor,
  pack,
  language,
}: {
  valueMinor: number;
  pack: RegionPack;
  language: Language;
}): JSX.Element {
  const formatted = formatMinorValue(valueMinor, pack.locale, pack.currency);
  return (
    <div className="value-panel">
      <span>{translate(language, "value")}</span>
      <strong>{formatted}</strong>
    </div>
  );
}

function HazardNotice({ passport, language }: { passport: Passport; language: Language }): JSX.Element {
  return (
    <div className="hazard-panel" role="alert">
      <strong>{passport.hazards.map((hazard) => translate(language, hazard)).join(" · ")}</strong>
      <p>{translate(language, "safety")}</p>
    </div>
  );
}

function DestinationSection({
  destinations,
  partnerNames,
  pack,
  language,
}: {
  destinations: Destination[];
  partnerNames: Map<string, string>;
  pack: RegionPack;
  language: Language;
}): JSX.Element {
  return (
    <>
      <div className="destination-heading">
        <h3>{translate(language, "destination")}</h3>
        <span>{destinations.length} {translate(language, "listed")}</span>
      </div>
      {destinations.length === 0 && <p>{translate(language, "noDestinations")}</p>}
      <ul className="destination-list">
        {destinations.map((destination) => (
          <DestinationRow
            key={destination.partner_id}
            destination={destination}
            partnerName={partnerNames.get(destination.partner_id)}
            locale={pack.locale}
            language={language}
          />
        ))}
      </ul>
    </>
  );
}

function DestinationRow({
  destination,
  partnerName,
  locale,
  language,
}: {
  destination: Destination;
  partnerName: string | undefined;
  locale: string;
  language: Language;
}): JSX.Element {
  const distance = destination.distance_m === 0
    ? translate(language, "distanceUnavailable")
    : `${new Intl.NumberFormat(locale).format(destination.distance_m)} m`;
  return (
    <li>
      <span>{partnerName ?? destination.partner_id}</span>
      <small>{distance}</small>
    </li>
  );
}

function formatMinorValue(valueMinor: number, locale: string, currency: string): string {
  const fractionDigits = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).resolvedOptions().maximumFractionDigits ?? 2;
  const amount = valueMinor / (10 ** fractionDigits);
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
}
