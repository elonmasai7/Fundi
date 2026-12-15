# ENGINE SPEC

Money is integer minor units (i64). Confidence and scores are integer basis
points (u16, 0..=10000), converted from model floats ONCE at the boundary by
round-half-away-from-zero of (x * 10000), clamped to 0..=10000. NaN or
out-of-range input is an error, not a clamp.

Input `AssessRequest`:
  class_id: String            (must be a known device class; unknown is allowed
                               and handled by rule 5)
  confidence_bp: u16
  swollen_battery_bp: Option<u16>
  condition: enum { PowersOn, MinorFault, Dead, Damaged }
  location: Option<{lat: f64, lng: f64}>   (validated: lat -90..90, lng -180..180)

Input `RegionPack` (schema in schemas/region_pack.schema.json):
  region, version, currency (ISO 4217), locale (BCP 47),
  prices[]: {class_id, resale_minor, parts_minor, scrap_minor}
  partners[]: {id, name, kind: enum{Repair,Refurbish,Recycler,Hazardous},
               lat, lng, accepts: [class_id]}
  rules: {min_confidence_bp, swell_threshold_bp, repair_value_factor_bp,
          extra_hazard_classes: [class_id]}

Output `Passport`:
  disposition: enum { Repair, HarvestParts, MetalRecovery, Hazardous,
                      NeedMorePhotos }
  value_minor: i64
  currency: String
  hazards: Vec<HazardCode>        (codes, NOT prose; the UI localizes them)
  reason: ReasonCode              (enum, NOT prose)
  destinations: Vec<Destination>  (max 3: {partner_id, distance_m})
  engine_version: String

Rule order (first match wins, evaluated top to bottom):
  1. Validate request and pack; return a typed error on invalid input.
  2. HAZARD: swollen_battery_bp >= rules.swell_threshold_bp
       -> Hazardous, value 0, hazards=[SwollenLithiumBattery],
          reason=BatterySwelling. Safety overrides price and confidence.
  3. HAZARD: class_id in rules.extra_hazard_classes
       -> Hazardous, value 0, reason=RegionalHazardClass.
  4. CONFIDENCE: confidence_bp < rules.min_confidence_bp
       -> NeedMorePhotos, value 0, reason=LowConfidence.
  5. UNKNOWN CLASS: no price entry
       -> MetalRecovery, value 0, reason=UnknownClass.
  6. CONDITION:
       PowersOn | MinorFault -> Repair; base = resale_minor *
         repair_value_factor_bp / 10000; reason=RepairBeatsParts
       Dead    -> HarvestParts; base = parts_minor; reason=PartsBeatScrap
       Damaged -> MetalRecovery; base = scrap_minor; reason=SafeMetalRecovery
  7. value_minor = round_half_up(base * confidence_bp / 10000), using i128
     intermediates to prevent overflow.
  8. DESTINATIONS: partners whose `accepts` contains class_id AND whose kind
     matches the disposition (Repair->Repair|Refurbish, HarvestParts->
     Refurbish|Repair, MetalRecovery->Recycler, Hazardous->Hazardous).
     Compute haversine distance in meters (f64, Earth radius 6_371_008.8 m),
     round to integer meters, sort by (distance_m, partner_id) ascending,
     take 3. If location is None, return the first 3 by partner_id.
