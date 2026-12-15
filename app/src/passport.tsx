/** Accessible passport summary with localized reason, hazards, value, and destinations. */

import type { Language } from "./i18n";
import { translate } from "./i18n";
import { DestinationMap } from "./map";
import type { Destination, Passport, RegionPack } from "./types";

interface PassportViewProps {
  passport: Passport;
  pack: RegionPack;
  language: Language;
}

/** Display a single passport with its localized reason, value, and verified destinations. */
export function PassportView({ passport, pack, language }: PassportViewProps): JSX.Element {
  const partnerNames = new Map(pack.partners.map((partner) => [partner.id, partner.name]));
  return (
    <section className="passport" aria-live="polite" aria-labelledby="passport-heading">
      <PassportHeader passport={passport} language={language} />
      <ValuePanel valueMinor={passport.value_minor} pack={pack} language={language} />
      {passport.hazards.length > 0 && (
        <HazardNotice passport={passport} language={language} />
      )}
      <DestinationSection
        destinations={passport.destinations}
        partnerNames={partnerNames}
        pack={pack}
        language={language}
      />
      <DestinationMap pack={pack} destinations={passport.destinations} language={language} />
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
