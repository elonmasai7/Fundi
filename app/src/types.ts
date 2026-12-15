/** Shared browser-side domain types mirroring the engine JSON contract. */

export type Condition = "PowersOn" | "MinorFault" | "Dead" | "Damaged";
export type Disposition = "Repair" | "HarvestParts" | "MetalRecovery" | "Hazardous" | "NeedMorePhotos";
export type HazardCode = "SwollenLithiumBattery";
export type ReasonCode =
  | "BatterySwelling"
  | "RegionalHazardClass"
  | "LowConfidence"
  | "UnknownClass"
  | "RepairBeatsParts"
  | "PartsBeatScrap"
  | "SafeMetalRecovery";

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface AssessRequest {
  class_id: string;
  confidence_bp: number;
  swollen_battery_bp: number | null;
  condition: Condition;
  location: Coordinates | null;
}

export interface RegionPrice {
  class_id: string;
  resale_minor: number;
  parts_minor: number;
  scrap_minor: number;
}

export interface RegionPartner {
  id: string;
  name: string;
  kind: "Repair" | "Refurbish" | "Recycler" | "Hazardous";
  lat: number;
  lng: number;
  accepts: string[];
}

export interface RegionPack {
  region: string;
  version: number;
  currency: string;
  locale: string;
  data_status: "illustrative" | "verified";
  prices: RegionPrice[];
  partners: RegionPartner[];
  rules: {
    min_confidence_bp: number;
    swell_threshold_bp: number;
    repair_value_factor_bp: number;
    extra_hazard_classes: string[];
  };
}

export interface Destination {
  partner_id: string;
  distance_m: number;
}

export interface Passport {
  disposition: Disposition;
  value_minor: number;
  currency: string;
  hazards: HazardCode[];
  reason: ReasonCode;
  destinations: Destination[];
  engine_version: string;
}

export interface Detection {
  classId: number;
  confidence: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
