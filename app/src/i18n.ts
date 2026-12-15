/** English and Swahili UI strings keyed by engine disposition, hazard, and reason codes. */

import type { Disposition, HazardCode, ReasonCode } from "./types";

export type Language = "en" | "sw";
type Translation = Record<string, string> & Record<Disposition | HazardCode | ReasonCode, string>;

const en: Translation = {
  appTitle: "Fundi", subtitle: "A safer next step for electronics", capture: "Capture device photo",
  appDescription: "Identify a device, check its safe next step, and find a suitable local route — even when you are offline.",
  heroEyebrow: "Electronic waste disposition", homeLabel: "Fundi home", engineLabel: "Engine", destinationMapLabel: "Suggested destination map", languageLabel: "Language",
  assessmentFailed: "The assessment could not be completed. Check the photo and local model files, then try again.",
  identify: "Capture a device", identifyStep: "IDENTIFY", dispositionStep: "DISPOSITION", cameraPreview: "Camera preview",
  cameraGuide: "Frame one electronic device clearly", noDestinationCoordinates: "No destination coordinates are available in this pack.",
  dispositionPassport: "Disposition passport", listed: "listed", distanceUnavailable: "Distance unavailable",
  emptyPassportTitle: "Your passport will appear here.", emptyPassportDescription: "Capture a clear photo. The detector, battery classifier, and Rust rules engine run locally in this browser.",
  privacyTitle: "Designed for offline use", privacyDescription: "Photos are not uploaded by the assessment flow.",
  localProcessing: "On-device", localProcessingDetails: "Photo · models · rules", regionKenya: "Kenya · KES", regionGermany: "Germany · EUR",
  locationAdded: "Location added", locationDenied: "Location permission was not granted. You can continue without it.",
  locationUnsupported: "Location is not available in this browser.", workerUnavailable: "Offline caching could not be enabled in this browser.",
  footerTitle: "Fundi · Local-first electronic waste guidance", footerDisclaimer: "Model output is guidance, not a safety inspection.",
  assessmentCount: "destinations listed",
  retry: "Take another photo", cameraStart: "Start camera", cameraDenied: "Camera access is unavailable. Check browser permission or use a secure connection.",
  cameraReady: "Camera ready", condition: "Device condition", location: "Use my location", assess: "Create disposition passport",
  assessing: "Assessing on this device…", offline: "Offline", online: "Online", noPack: "Region pack unavailable",
  packVersion: "Region pack", region: "Region", value: "Indicative local value", destination: "Suggested destination",
  distance: "Distance", noDestinations: "No matching destinations are listed in this region pack.",
  illustrative: "Illustrative data — not a market quotation", verified: "Region data marked verified",
  safety: "Do not charge, puncture, dismantle, or place a swollen lithium battery in ordinary waste. Use an approved hazardous-waste service.",
  modelMissing: "Local model files are missing. Add trained ONNX models and build the Rust WASM engine before assessing.",
  wasmMissing: "The Rust WASM engine failed to load. Assessment is stopped; no alternate decision logic is used.",
  PowersOn: "Powers on", MinorFault: "Minor fault", Dead: "Dead / not working", Damaged: "Physically damaged",
  Repair: "Repair or refurbish", HarvestParts: "Recover reusable parts", MetalRecovery: "Material recovery",
  Hazardous: "Hazardous handling required", NeedMorePhotos: "A clearer second photo is required",
  SwollenLithiumBattery: "Possible swollen lithium battery", BatterySwelling: "Battery swelling overrides value and confidence rules.",
  RegionalHazardClass: "This device class is designated hazardous in this region.", LowConfidence: "The device prediction is below the regional confidence threshold.",
  UnknownClass: "This device class has no regional value entry.", RepairBeatsParts: "Repair value is preferred to parts recovery.",
  PartsBeatScrap: "Reusable parts value is preferred to scrap recovery.", SafeMetalRecovery: "Material recovery is selected for the damaged device.",
  custodyDisabled: "Signed passport verification is disabled", custodyDisabledDescription: "The feature remains off until the Rust, Python, WASM and frontend custody checks all pass in CI.",
  verifyPassport: "Verify a signed passport", signedPassport: "Signed passport", signedPassportDescription: "Create a portable, tamper-evident record. Your signing identity stays in this browser.",
  createSignedPassport: "Create signed passport", creatingSignedPassport: "Signing passport…", signedQrAlt: "Signed passport QR code", signedTextForm: "Passport text form", verifyThisPassport: "Verify this passport",
  signingNotReady: "Create a disposition passport before signing it.", signingFailed: "The passport could not be signed. The identity was not exported.",
  verifyTitle: "Verify a Fundi passport", verifyDescription: "Check a FUNDI1 record offline with the Rust verification engine.", pasteSignedPassport: "Paste signed passport text", verifyNow: "Verify passport", scanUsingCamera: "Scan QR with camera", readCameraFrame: "Read current camera frame", stopCamera: "Stop camera", cameraUnavailable: "Camera access is unavailable. You can paste the passport text instead.", noQrFound: "No Fundi QR code was found in this frame.",
  notVerified: "NOT VERIFIED", verifiedIntegrityOnly: "UNALTERED — decision not re-derived", verifiedIntegrityAndDecision: "UNALTERED — decision re-derived", packNotAvailable: "The matching region pack is not available in this offline cache.", engineVersionDiffers: "The passport was signed by a different engine version; the decision was not re-derived.",
  verificationError: "Verification failed closed. No positive result can be shown.", VerifierUnavailable: "The local Rust verifier is not ready. This passport is NOT VERIFIED.", resetIdentity: "Reset signing identity", resetIdentityDone: "A new local signing identity has been created.", resetIdentityFailed: "The signing identity could not be reset.", identityResetWarning: "Resetting identity breaks the link to passports previously issued by this browser. Existing passports remain verifiable.",
  nonGoalsTitle: "What verification does not prove", deviceMatchNotProven: "It does not prove that the physical device matches the photo or claimed class.", signerIdentityNotProven: "It does not identify the signer. The public key is a pseudonymous per-installation identifier.", issueDateNotProven: "It does not prove the issue date. The date is supplied by the signer's device.", copyNotPrevented: "It does not prevent copying. A QR code can be shown for a different device.",
  recordClass: "Device class", recordDisposition: "Disposition", recordValue: "Recorded value (minor units)", recordIssuedDay: "Issue day (self-asserted)", recordRegion: "Region", assuranceReason: "Why the decision was not re-derived", backToFundi: "Back to Fundi", identityResetConfirm: "Reset this browser's signing identity? Previously issued passports remain verifiable.",
  MalformedEnvelope: "Malformed passport envelope", UnsupportedVersion: "Unsupported passport format version", FieldTooLong: "A passport field is too long", InvalidCharset: "A passport field has an invalid character set", UnknownEnumCode: "Unknown condition, disposition, hazard, or reason code", InvalidFlag: "Invalid optional-field flag", ValueOutOfRange: "A passport value is outside its allowed range", NegativeValue: "The recorded value is negative", HazardsNotCanonical: "Hazard codes are unsorted or duplicated", TrailingBytes: "Unexpected trailing data in the passport", NonCanonical: "The passport encoding is not canonical", BadSignature: "The Ed25519 signature is invalid", PackMismatch: "The supplied region pack does not match the signed pack digest", RecomputeMismatch: "The signed decision does not match the engine's recomputed decision",
};

const sw: Translation = {
  ...en,
  appTitle: "Fundi", subtitle: "Hatua salama inayofuata kwa vifaa vya kielektroniki", capture: "Piga picha ya kifaa",
  appDescription: "Tambua kifaa, angalia hatua salama inayofuata na upate njia inayofaa ya eneo lako hata bila mtandao.",
  heroEyebrow: "Uchambuzi wa taka za kielektroniki", homeLabel: "Mwanzo wa Fundi", engineLabel: "Injini", destinationMapLabel: "Ramani ya kituo kinachopendekezwa", languageLabel: "Lugha",
  assessmentFailed: "Tathmini haikukamilika. Angalia picha na faili za modeli kisha ujaribu tena.",
  identify: "Piga picha ya kifaa", identifyStep: "TAMBUA", dispositionStep: "HATUA INAYOFUATA", cameraPreview: "Muonekano wa kamera",
  cameraGuide: "Weka kifaa kimoja cha kielektroniki wazi ndani ya fremu", noDestinationCoordinates: "Hakuna viwianishi vya vituo kwenye kifurushi hiki.",
  dispositionPassport: "Pasipoti ya kifaa", listed: "vimeorodheshwa", distanceUnavailable: "Umbali haupatikani",
  emptyPassportTitle: "Pasipoti yako itaonekana hapa.", emptyPassportDescription: "Piga picha iliyo wazi. Kitambuzi, modeli ya betri na injini ya Rust hufanya kazi ndani ya kivinjari hiki.",
  privacyTitle: "Imeundwa kufanya kazi nje ya mtandao", privacyDescription: "Picha hazipakwi na mchakato wa tathmini.",
  localProcessing: "Kwenye kifaa", localProcessingDetails: "Picha · modeli · kanuni", regionKenya: "Kenya · KES", regionGermany: "Ujerumani · EUR",
  locationAdded: "Eneo limeongezwa", locationDenied: "Ruhusa ya eneo haijatolewa. Unaweza kuendelea bila eneo.",
  locationUnsupported: "Eneo halipatikani kwenye kivinjari hiki.", workerUnavailable: "Uhifadhi wa nje ya mtandao haukuwezeshwa kwenye kivinjari hiki.",
  footerTitle: "Fundi · Mwongozo wa taka za kielektroniki unaoanza kwenye kifaa", footerDisclaimer: "Matokeo ya modeli ni mwongozo, si ukaguzi wa usalama.",
  assessmentCount: "vituo vimeorodheshwa",
  retry: "Piga picha nyingine", cameraStart: "Washa kamera", cameraDenied: "Kamera haipatikani. Ruhusu matumizi ya kamera au tumia muunganisho salama.",
  cameraReady: "Kamera iko tayari", condition: "Hali ya kifaa", location: "Tumia eneo langu", assess: "Tengeneza pasipoti ya kifaa",
  assessing: "Inachanganua kwenye kifaa hiki…", offline: "Nje ya mtandao", online: "Mtandaoni", noPack: "Kifurushi cha eneo hakipatikani",
  packVersion: "Kifurushi cha eneo", region: "Eneo", value: "Thamani ya makadirio ya eneo", destination: "Mahali panapopendekezwa",
  distance: "Umbali", noDestinations: "Hakuna vituo vinavyolingana vilivyoorodheshwa kwenye kifurushi hiki cha eneo.",
  illustrative: "Data ya mfano — si bei ya soko", verified: "Data ya eneo imethibitishwa",
  safety: "Usichaji, kutoboa, kuvunja au kuweka betri ya lithiamu iliyovimba kwenye taka za kawaida. Tumia huduma iliyoidhinishwa ya taka hatari.",
  modelMissing: "Faili za modeli hazipo. Ongeza modeli za ONNX zilizofunzwa na utengeneze injini ya Rust WASM kabla ya kuchanganua.",
  wasmMissing: "Injini ya Rust WASM haikupakia. Uchunguzi umesimamishwa; hakuna mantiki mbadala inayotumika.",
  PowersOn: "Inawaka", MinorFault: "Hitilafu ndogo", Dead: "Haifanyi kazi", Damaged: "Imeharibika kimwili",
  Repair: "Rekebisha au boresha", HarvestParts: "Okoa vipuri vinavyoweza kutumika", MetalRecovery: "Urejeshaji wa malighafi",
  Hazardous: "Inahitaji ushughulikiaji wa taka hatari", NeedMorePhotos: "Picha ya pili iliyo wazi zaidi inahitajika",
  SwollenLithiumBattery: "Huenda betri ya lithiamu imevimba", BatterySwelling: "Kuvimba kwa betri kunatangulia thamani na kiwango cha uhakika.",
  RegionalHazardClass: "Aina hii ya kifaa imeainishwa kuwa hatari katika eneo hili.", LowConfidence: "Utabiri wa kifaa uko chini ya kiwango cha eneo.",
  UnknownClass: "Aina hii ya kifaa haina thamani iliyowekwa kwenye eneo hili.", RepairBeatsParts: "Thamani ya ukarabati inapendelewa kuliko vipuri.",
  PartsBeatScrap: "Thamani ya vipuri vinavyotumika inapendelewa kuliko chuma chakavu.", SafeMetalRecovery: "Urejeshaji wa malighafi umechaguliwa kwa kifaa kilichoharibika.",
  custodyDisabled: "Uthibitishaji wa pasipoti iliyosainiwa umezimwa", custodyDisabledDescription: "Kipengele hiki kitawezeshwa baada ya majaribio yote ya Rust, Python, WASM na kiolesura kufaulu kwenye CI.",
  verifyPassport: "Thibitisha pasipoti iliyosainiwa", signedPassport: "Pasipoti iliyosainiwa", signedPassportDescription: "Tengeneza rekodi inayoweza kubebwa na inayotambua mabadiliko. Utambulisho wako wa kusaini hubaki kwenye kivinjari hiki.",
  createSignedPassport: "Tengeneza pasipoti iliyosainiwa", creatingSignedPassport: "Inasaini pasipoti…", signedQrAlt: "Msimbo wa QR wa pasipoti iliyosainiwa", signedTextForm: "Maandishi ya pasipoti", verifyThisPassport: "Thibitisha pasipoti hii",
  signingNotReady: "Tengeneza pasipoti ya uchambuzi kabla ya kuisaini.", signingFailed: "Pasipoti haikuweza kusainiwa. Utambulisho haukutolewa.",
  verifyTitle: "Thibitisha pasipoti ya Fundi", verifyDescription: "Kagua rekodi ya FUNDI1 bila mtandao kwa injini ya Rust.", pasteSignedPassport: "Bandika maandishi ya pasipoti iliyosainiwa", verifyNow: "Thibitisha pasipoti", scanUsingCamera: "Changanua QR kwa kamera", readCameraFrame: "Soma fremu ya sasa ya kamera", stopCamera: "Zima kamera", cameraUnavailable: "Kamera haipatikani. Unaweza kubandika maandishi ya pasipoti.", noQrFound: "Hakuna msimbo wa QR wa Fundi uliopatikana kwenye fremu hii.",
  notVerified: "HAIJATHIBITISHWA", verifiedIntegrityOnly: "HAIJABADILISHWA — uamuzi haukuhesabiwa upya", verifiedIntegrityAndDecision: "HAIJABADILISHWA — uamuzi umehesabiwa upya", packNotAvailable: "Kifurushi cha eneo kinacholingana hakipatikani kwenye hifadhi ya nje ya mtandao.", engineVersionDiffers: "Pasipoti ilisainiwa na toleo tofauti la injini; uamuzi haukuhesabiwa upya.",
  verificationError: "Uthibitishaji umeshindwa kwa usalama. Hakuna matokeo chanya yanayoonyeshwa.", VerifierUnavailable: "Kithibitishaji cha Rust hakijawa tayari. Pasipoti hii HAIJATHIBITISHWA.", resetIdentity: "Badilisha utambulisho wa kusaini", resetIdentityDone: "Utambulisho mpya wa kusaini umeundwa kwenye kifaa hiki.", resetIdentityFailed: "Utambulisho wa kusaini haukuweza kubadilishwa.", identityResetWarning: "Kubadilisha utambulisho huvunja kiungo na pasipoti zilizotolewa awali na kivinjari hiki. Pasipoti za zamani bado zinaweza kuthibitishwa.",
  nonGoalsTitle: "Uthibitishaji huu hauthibitishi nini", deviceMatchNotProven: "Hauthibitishi kuwa kifaa halisi kinafanana na picha au aina iliyodaiwa.", signerIdentityNotProven: "Hautambui mtu aliyesaini. Ufunguo wa umma ni kitambulisho bandia cha kila usakinishaji.", issueDateNotProven: "Hauthibitishi tarehe ya kutolewa. Tarehe hutolewa na kifaa cha msainia.", copyNotPrevented: "Hauzuii kunakili. Msimbo wa QR unaweza kuonyeshwa kwa kifaa kingine.",
  recordClass: "Aina ya kifaa", recordDisposition: "Hatua iliyochaguliwa", recordValue: "Thamani iliyorekodiwa (vipande vidogo vya sarafu)", recordIssuedDay: "Siku ya kutolewa (imetolewa na kifaa)", recordRegion: "Eneo", assuranceReason: "Sababu ya kutohesabu uamuzi upya", backToFundi: "Rudi Fundi", identityResetConfirm: "Badilisha utambulisho wa kusaini wa kivinjari hiki? Pasipoti zilizotolewa awali bado zinaweza kuthibitishwa.",
  MalformedEnvelope: "Muundo wa pasipoti si sahihi", UnsupportedVersion: "Toleo la muundo wa pasipoti halitumiki", FieldTooLong: "Sehemu ya pasipoti ni ndefu mno", InvalidCharset: "Sehemu ya pasipoti ina herufi zisizokubalika", UnknownEnumCode: "Msimbo wa hali, hatua, hatari au sababu haujulikani", InvalidFlag: "Alama ya sehemu ya hiari si sahihi", ValueOutOfRange: "Thamani ya pasipoti iko nje ya kiwango kinachoruhusiwa", NegativeValue: "Thamani iliyorekodiwa ni hasi", HazardsNotCanonical: "Misimbo ya hatari haijapangwa au imerudiwa", TrailingBytes: "Kuna data ya ziada mwishoni mwa pasipoti", NonCanonical: "Usimbaji wa pasipoti si wa kawaida", BadSignature: "Sahihi ya Ed25519 si sahihi", PackMismatch: "Kifurushi cha eneo hakilingani na alama ya kifurushi iliyosainiwa", RecomputeMismatch: "Uamuzi uliosainiwa haulingani na uamuzi mpya wa injini",
};

const dictionaries: Record<Language, Translation> = { en, sw };

/** Resolve a localized UI or engine code using the selected language. */
export function translate(language: Language, key: string): string {
  return dictionaries[language][key as keyof Translation] ?? dictionaries.en[key as keyof Translation] ?? key;
}

/** Expose the canonical enum keys so tests can detect untranslated engine outputs. */
export const CUSTODY_TRANSLATION_KEYS: readonly string[] = [
  "custodyDisabled", "custodyDisabledDescription", "verifyPassport", "signedPassport", "signedPassportDescription", "createSignedPassport", "creatingSignedPassport",
  "signedQrAlt", "signedTextForm", "verifyThisPassport", "signingNotReady", "signingFailed", "verifyTitle",
  "verifyDescription", "pasteSignedPassport", "verifyNow", "scanUsingCamera", "readCameraFrame", "stopCamera",
  "cameraUnavailable", "noQrFound", "notVerified", "verifiedIntegrityOnly", "verifiedIntegrityAndDecision",
  "packNotAvailable", "engineVersionDiffers", "verificationError", "resetIdentity", "resetIdentityDone",
  "resetIdentityFailed", "identityResetWarning", "nonGoalsTitle", "deviceMatchNotProven", "signerIdentityNotProven",
  "issueDateNotProven", "copyNotPrevented", "recordClass", "recordDisposition", "recordValue", "recordIssuedDay",
  "recordRegion", "assuranceReason", "backToFundi", "identityResetConfirm", "MalformedEnvelope", "UnsupportedVersion",
  "FieldTooLong", "InvalidCharset", "UnknownEnumCode", "InvalidFlag", "ValueOutOfRange", "NegativeValue",
  "HazardsNotCanonical", "TrailingBytes", "NonCanonical", "BadSignature", "PackMismatch", "RecomputeMismatch", "VerifierUnavailable",
];

export const ENGINE_TRANSLATION_KEYS: readonly string[] = [
  "Repair", "HarvestParts", "MetalRecovery", "Hazardous", "NeedMorePhotos",
  "SwollenLithiumBattery", "BatterySwelling", "RegionalHazardClass", "LowConfidence",
  "UnknownClass", "RepairBeatsParts", "PartsBeatScrap", "SafeMetalRecovery",
];
