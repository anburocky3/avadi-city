"use client";

import React, { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

interface FeedStaticMapProps {
  lat: number;
  lng: number;
}

export default function FeedStaticMap({ lat, lng }: FeedStaticMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !mapRef.current ||
      mapInstance.current
    ) {
      return;
    }

    let rafId: number | null = null;
    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (mapInstance.current) mapInstance.current.invalidateSize();
          })
        : null;

    const L = require("leaflet");

    delete L.Icon.Default.prototype._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl:
        "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
      iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
      shadowUrl:
        "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
    });

    const map = L.map(mapRef.current, {
      zoomControl: false,
      dragging: false, // Keeps it from panning when scrolling down the feed
      scrollWheelZoom: false, // Keeps desktop scroll clean
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      touchZoom: true, // Enabled pinch-to-zoom for mobile
      attributionControl: false,
    }).setView([lat, lng], 15);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {}).addTo(
      map,
    );

    L.marker([lat, lng]).addTo(map);
    mapInstance.current = map;

    resizeObserver?.observe(mapRef.current);
    rafId = requestAnimationFrame(() => {
      rafId = null;
      if (mapInstance.current) mapInstance.current.invalidateSize();
    });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      if (mapInstance.current) {
        mapInstance.current.off();
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, [lat, lng]);

  return (
    <div className="absolute inset-0 w-full h-full bg-slate-100 dark:bg-slate-800">
      <div ref={mapRef} className="w-full h-full z-0" />
      {/* Read-only overlay to prevent scroll interference */}
      <div className="absolute inset-0 z-10 bg-transparent" />
    </div>
  );
}
