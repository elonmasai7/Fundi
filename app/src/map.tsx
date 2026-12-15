/** Leaflet map showing only destinations supplied by the currently active region pack. */

import L from "leaflet";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

import { translate, type Language } from "./i18n";
import type { Destination, RegionPack } from "./types";

interface DestinationMapProps {
  pack: RegionPack;
  destinations: Destination[];
  language: Language;
}

/** Render an interactive map without inventing destination coordinates or partners. */
export function DestinationMap({ pack, destinations, language }: DestinationMapProps): JSX.Element {
  const elementRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = elementRef.current;
    if (!element || pack.partners.length === 0) return undefined;
    const map = L.map(element, { zoomControl: true, attributionControl: true });
    const locations = pack.partners.filter((partner) => destinations.some((item) => item.partner_id === partner.id));
    const bounds = L.latLngBounds(locations.map((partner) => [partner.lat, partner.lng] as [number, number]));
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.2), { maxZoom: 10 });
    else map.setView([0, 0], 2);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "© OpenStreetMap contributors",
    }).addTo(map);
    locations.forEach((partner) => {
      L.marker([partner.lat, partner.lng]).addTo(map).bindPopup(partner.name);
    });
    return () => map.remove();
  }, [destinations, pack.partners]);

  if (destinations.length === 0 || pack.partners.length === 0) {
    return <p className="map-empty">{translate(language, "noDestinationCoordinates")}</p>;
  }
  return <div ref={elementRef} className="destination-map" role="region" aria-label={translate(language, "destinationMapLabel")} />;
}
