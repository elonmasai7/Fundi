# Region packs

A region pack is the only source of region-specific prices, currency, locale,
thresholds, hazard classes, and destination partners. See
`schemas/region_pack.schema.json` for the wire format. `region` is a region key;
`currency` is a three-letter uppercase ISO 4217 code; `locale` follows a
BCP 47-compatible tag shape; prices are integer minor currency units; and
thresholds are integer basis points from 0 to 10000.

Every partner has a stable ID, name, service kind, WGS84 coordinates, and
explicitly accepted class IDs. Do not add a partner until its existence,
service scope, coordinates, and permission to be listed have been verified.

## Adding a pack

1. Copy a pack and choose a unique region code and increasing version.
2. Replace illustrative values with sourced, dated data. Do not infer purchase
   or resale prices from asking prices.
3. Add verified collection and repair partners with explicit class coverage.
4. Validate with `python scripts/validate_packs.py` and run parity tests.
5. Review local battery, WEEE/e-waste, transport, and hazardous-waste rules
   with qualified local authorities or compliance counsel.
6. Publish atomically with an ETag and increment `version` after any content or
   policy change.

The included `KE.json` and `DE.json` are marked `data_status: illustrative`.
They contain no operational destinations and must not be represented as
market quotations or legal guidance.
