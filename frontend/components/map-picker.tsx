"use client";

// Optional exact point for a report, chosen on an OpenStreetMap map (Leaflet). The point is private: only the owner and administrators
// ever receive it, and it is used for the location-compatibility score. Public pages show the approximate location text only.
import "leaflet/dist/leaflet.css";
import * as React from "react";
import type { Map as LeafletMap, CircleMarker } from "leaflet";
import { Button } from "@/components/ui";

const DEFAULT_CENTER: [number, number] = [31.4181, 73.0776]; // Faisalabad, the default campus area; users can pan anywhere

export function MapPicker({ value, onChange }: { value?: { lat: number; lng: number }; onChange: (v: { lat: number; lng: number } | undefined) => void }) {
  const el = React.useRef<HTMLDivElement>(null);
  const map = React.useRef<LeafletMap | null>(null);
  const marker = React.useRef<CircleMarker | null>(null);
  const cb = React.useRef(onChange);
  React.useEffect(() => { cb.current = onChange; });

  React.useEffect(() => {
    let dead = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (dead || !el.current || map.current) return;
      const m = L.map(el.current, { center: value ? [value.lat, value.lng] : DEFAULT_CENTER, zoom: value ? 16 : 14, scrollWheelZoom: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(m);
      m.on("click", (e) => {
        const p = { lat: Number(e.latlng.lat.toFixed(5)), lng: Number(e.latlng.lng.toFixed(5)) };
        if (marker.current) marker.current.setLatLng(e.latlng); else marker.current = L.circleMarker(e.latlng, { radius: 9, color: "#4f46e5", fillColor: "#4f46e5", fillOpacity: 0.7 }).addTo(m);
        cb.current(p);
      });
      if (value) marker.current = L.circleMarker([value.lat, value.lng], { radius: 9, color: "#4f46e5", fillColor: "#4f46e5", fillOpacity: 0.7 }).addTo(m);
      map.current = m;
    })();
    return () => { dead = true; map.current?.remove(); map.current = null; marker.current = null; };
    // The map is created once; later value changes come from its own clicks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-2">
      <div ref={el} className="h-64 w-full overflow-hidden rounded-xl border border-border" role="application" aria-label="Map: click to mark the place" />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{value ? `Marked: ${value.lat}, ${value.lng} (private, never shown publicly)` : "Optional. Click the map to mark the place. Leave empty if unsure."}</span>
        {value && <Button type="button" size="sm" variant="ghost" onClick={() => { marker.current?.remove(); marker.current = null; onChange(undefined); }}>Clear point</Button>}
      </div>
    </div>
  );
}
