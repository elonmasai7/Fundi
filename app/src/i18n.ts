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
};

const dictionaries: Record<Language, Translation> = { en, sw };

/** Resolve a localized UI or engine code using the selected language. */
export function translate(language: Language, key: string): string {
  return dictionaries[language][key as keyof Translation] ?? dictionaries.en[key as keyof Translation] ?? key;
}

/** Expose the canonical enum keys so tests can detect untranslated engine outputs. */
export const ENGINE_TRANSLATION_KEYS: readonly string[] = [
  "Repair", "HarvestParts", "MetalRecovery", "Hazardous", "NeedMorePhotos",
  "SwollenLithiumBattery", "BatterySwelling", "RegionalHazardClass", "LowConfidence",
  "UnknownClass", "RepairBeatsParts", "PartsBeatScrap", "SafeMetalRecovery",
];
