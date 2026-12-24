"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Comparable, PropertyProfile } from "../../../server/property-data/rentcast";

type Coordinate = { latitude: number | null | undefined; longitude: number | null | undefined };
const valid = (point: Coordinate) =>
  typeof point.latitude === "number" && Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90 &&
  typeof point.longitude === "number" && Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180;
const date = (value: string | null) => value
  ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
  : "Unavailable";
const dollars = (value: number | null) => value == null ? "Price unavailable" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);

export default function CompMap({ address, location, comps }: { address: string; location: PropertyProfile["location"] | undefined; comps: Comparable[] }) {
  const element = useRef<HTMLDivElement>(null);
  const target = location && valid(location) ? location : null;
  const mappedComps = useMemo(() => comps.filter(valid), [comps]);

  useEffect(() => {
    if (!element.current || (!target && mappedComps.length === 0)) return;
    let disposed = false;
    let map: import("leaflet").Map | null = null;
    void import("leaflet").then(L => {
      if (disposed || !element.current) return;
      const points: [number, number][] = [];
      map = L.map(element.current, { scrollWheelZoom: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);
      const popup = (title: string, rows: string[]) => {
        const content = document.createElement("div");
        content.className = "comp-map-popup";
        const heading = document.createElement("strong");
        heading.textContent = title;
        content.appendChild(heading);
        for (const row of rows) {
          const line = document.createElement("span");
          line.textContent = row;
          content.appendChild(line);
        }
        return content;
      };
      if (target) {
        const point: [number, number] = [target.latitude!, target.longitude!];
        points.push(point);
        L.marker(point, { icon: L.divIcon({ className: "comp-map-pin comp-map-pin-target", html: "<span></span>", iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: 1000 })
          .bindPopup(popup("Target property", [address])).addTo(map);
      }
      mappedComps.forEach(comp => {
        const point: [number, number] = [comp.latitude!, comp.longitude!];
        points.push(point);
        const pin = L.divIcon({ className: "comp-map-pin comp-map-pin-comp", html: `<span>${comps.indexOf(comp) + 1}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] });
        L.marker(point, { icon: pin })
          .bindPopup(popup(comp.address, [comp.source || "RentCast", dollars(comp.price), `${comp.priceLabel === "Recorded sale" ? "Sale date" : "Listed date"}: ${date(comp.date)}`]))
          .addTo(map!);
      });
      if (points.length === 1) map.setView(points[0], 14);
      else map.fitBounds(L.latLngBounds(points), { padding: [42, 42], maxZoom: 15 });
    });
    return () => { disposed = true; map?.remove(); };
  }, [address, comps, mappedComps, target]);

  if (!target && mappedComps.length === 0) return <div className="comp-map-empty">Map coordinates are unavailable. Refresh property data to try again.</div>;
  return <div className="comp-map-wrap">
    <div ref={element} className="comp-map" role="region" aria-label={`Map showing ${target ? "the target property and " : ""}${mappedComps.length} comparable properties`} />
    <div className="comp-map-foot"><div className="comp-map-legend"><span><i className="map-legend-dot map-legend-target" /> Target property</span><span><i className="map-legend-dot map-legend-comp" /> Comparable property</span></div><span>{mappedComps.length} of {comps.length} comps mapped{!target ? "; target location unavailable" : ""}</span></div>
  </div>;
}
