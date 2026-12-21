import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { Link } from "react-router-dom";
import { formatPaise } from "@/lib/format";
import type { VenueCard } from "../../shared/types";

const TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function pin(active = false) {
  return L.divIcon({
    className: "",
    html: `<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${active ? "#c6f432" : "#0b5d55"};border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)"></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28],
  });
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) map.setView(points[0]!, 14);
    else map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

export function VenuesMap({ venues, activeId, date, className = "h-full w-full" }: { venues: VenueCard[]; activeId?: string | null; date?: string; className?: string }) {
  const located = venues.filter((v) => v.latitude !== null && v.longitude !== null);
  const points = located.map((v) => [v.latitude!, v.longitude!] as [number, number]);
  return (
    <MapContainer center={[18.5204, 73.8567]} zoom={12} scrollWheelZoom className={className}>
      <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
      <FitBounds points={points} />
      {located.map((v) => (
        <Marker key={v.id} position={[v.latitude!, v.longitude!]} icon={pin(v.id === activeId)} zIndexOffset={v.id === activeId ? 1000 : 0}>
          <Popup>
            <Link to={`/venues/${v.slug}${date ? `?date=${date}` : ""}`} className="font-semibold text-brand-800">
              {v.name}
            </Link>
            <br />
            {v.minPricePaise !== null && <span>From {formatPaise(v.minPricePaise)}</span>}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

export function SinglePointMap({ lat, lng, label, className = "h-64 w-full" }: { lat: number; lng: number; label: string; className?: string }) {
  return (
    <MapContainer center={[lat, lng]} zoom={15} scrollWheelZoom={false} className={className}>
      <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
      <Marker position={[lat, lng]} icon={pin()} title={label} />
    </MapContainer>
  );
}

function ClickToSet({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))) });
  return null;
}

/** Owner-facing map: click or drag the pin to set the venue location. */
export function LocationPicker({ lat, lng, onChange, className = "h-72 w-full" }: { lat: number | null; lng: number | null; onChange: (lat: number, lng: number) => void; className?: string }) {
  const center: [number, number] = lat !== null && lng !== null ? [lat, lng] : [18.5204, 73.8567];
  return (
    <MapContainer center={center} zoom={lat !== null ? 15 : 11} className={className}>
      <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
      <ClickToSet onPick={onChange} />
      {lat !== null && lng !== null && (
        <Marker
          position={[lat, lng]}
          icon={pin(true)}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const p = (e.target as L.Marker).getLatLng();
              onChange(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6)));
            },
          }}
        />
      )}
    </MapContainer>
  );
}
