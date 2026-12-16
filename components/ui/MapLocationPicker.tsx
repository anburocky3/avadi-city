"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import "leaflet/dist/leaflet.css";
import { Crosshair, Loader2, MapPin } from "lucide-react";

const COORD_EPSILON = 0.00001;

const MapLocationPicker = ({
  defaultLat = 13.1169,
  defaultLng = 80.0972,
  zoom,
  notifyOnMount = true,
  mapHeightClassName = "h-64",
  currentLocationLabel = "Use My Current Location",
  locationButtonIcon = "crosshair",
  onLocationSelect,
  onError,
  onReverseGeocode,
}: {
  defaultLat?: number;
  defaultLng?: number;
  zoom?: number;
  notifyOnMount?: boolean;
  mapHeightClassName?: string;
  currentLocationLabel?: string;
  locationButtonIcon?: "crosshair" | "pin";
  onLocationSelect: (lat: number, lng: number) => void;
  onError: (msg: string | null) => void;
  onReverseGeocode?: (lat: number, lng: number) => void;
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapInstance = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markerInstance = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const avadiBoundsRef = useRef<any>(null);
  const lastEmittedCoordsRef = useRef<{ lat: number; lng: number } | null>(
    null,
  );
  const lastValidCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const isMountedRef = useRef(true);
  const [isLocating, setIsLocating] = useState(false);

  // Always keep latest props/callbacks accessible to Leaflet event handlers
  const latestPropsRef = useRef({
    defaultLat,
    defaultLng,
    zoom,
    notifyOnMount,
    onLocationSelect,
    onError,
    onReverseGeocode,
  });
  useEffect(() => {
    latestPropsRef.current = {
      defaultLat,
      defaultLng,
      zoom,
      notifyOnMount,
      onLocationSelect,
      onError,
      onReverseGeocode,
    };
  });

  // Move marker and map center deterministically without mid-flight animation cancellation on resize
  const moveMapAndMarker = useCallback(
    (lat: number, lng: number, targetZoom?: number) => {
      const map = mapInstance.current;
      const marker = markerInstance.current;
      if (!map || !marker || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return;
      }

      if (typeof map.stop === "function") {
        map.stop();
      }
      map.invalidateSize({ pan: false });
      marker.setLatLng([lat, lng]);
      const z = targetZoom ?? map.getZoom() ?? 16;
      map.setView([lat, lng], z, { animate: false });
    },
    [],
  );

  const handleUseCurrentLocation = useCallback(() => {
    const {
      onError: currentOnError,
      onLocationSelect: currentOnSelect,
      onReverseGeocode: currentOnReverseGeocode,
    } = latestPropsRef.current;

    if (!navigator.geolocation) {
      currentOnError(
        "Location access is not supported by your browser. Please select your location manually on the map.",
      );
      return;
    }

    setIsLocating(true);
    currentOnError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!isMountedRef.current) return;
        const { latitude, longitude } = position.coords;

        // Validate coordinates are within Avadi bounds
        if (avadiBoundsRef.current) {
          const L = require("leaflet");
          const latlng = L.latLng(latitude, longitude);
          if (!avadiBoundsRef.current.contains(latlng)) {
            latestPropsRef.current.onError(
              "Your current location appears to be outside Avadi Corporation limits. Please select your location manually on the map.",
            );
            setIsLocating(false);
            return;
          }
        }

        lastEmittedCoordsRef.current = { lat: latitude, lng: longitude };
        lastValidCoordsRef.current = { lat: latitude, lng: longitude };
        moveMapAndMarker(latitude, longitude, 17);
        currentOnSelect(latitude, longitude);
        currentOnReverseGeocode?.(latitude, longitude);
        latestPropsRef.current.onError(null);
        setIsLocating(false);
      },
      (error) => {
        if (!isMountedRef.current) return;
        setIsLocating(false);
        switch (error.code) {
          case error.PERMISSION_DENIED:
            latestPropsRef.current.onError(
              "Location access is denied. Please enable location permissions in your browser settings or select your location manually.",
            );
            break;
          case error.POSITION_UNAVAILABLE:
            latestPropsRef.current.onError(
              "Unable to detect your location. Please select it manually on the map.",
            );
            break;
          case error.TIMEOUT:
            latestPropsRef.current.onError(
              "Location detection timed out. Please try again or select your location manually on the map.",
            );
            break;
          default:
            latestPropsRef.current.onError(
              "Unable to detect your location. Please select your location manually on the map.",
            );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      },
    );
  }, [moveMapAndMarker]);

  useEffect(() => {
    isMountedRef.current = true;
    if (
      typeof window === "undefined" ||
      !mapRef.current ||
      mapInstance.current
    ) {
      return;
    }

    try {
      const L = require("leaflet");
      const containerEl = mapRef.current;

      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl:
          "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl:
          "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });

      // Define Avadi Bounding Box (~20km radius equivalent)
      const avadiBounds = L.latLngBounds(
        L.latLng(13.01, 79.99), // South-West Limit
        L.latLng(13.22, 80.2), // North-East Limit
      );
      avadiBoundsRef.current = avadiBounds;

      const {
        defaultLat: initLat,
        defaultLng: initLng,
        zoom: initZoomProp,
        notifyOnMount: shouldNotifyOnMount,
        onLocationSelect: initOnSelect,
      } = latestPropsRef.current;
      const safeLat = Number.isFinite(initLat) ? initLat : 13.1169;
      const safeLng = Number.isFinite(initLng) ? initLng : 80.0972;
      const initialZoom = initZoomProp ?? 14;

      const map = L.map(containerEl, {
        maxBounds: avadiBounds, // Restricts panning outside Avadi
        maxBoundsViscosity: 1.0,
        minZoom: 11,
        maxZoom: 18,
      }).setView([safeLat, safeLng], initialZoom);

      let loadedTileCount = 0;
      let failedTileCount = 0;
      const tileLayer = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: "© OpenStreetMap contributors",
        },
      );
      tileLayer.on("tileload", () => {
        loadedTileCount += 1;
      });
      tileLayer.on("tileerror", () => {
        failedTileCount += 1;
        if (loadedTileCount === 0 && failedTileCount >= 4) {
          latestPropsRef.current.onError(
            "Map tiles could not load cleanly. Check your connection or search your street above.",
          );
        }
      });
      tileLayer.addTo(map);

      const marker = L.marker([safeLat, safeLng], {
        draggable: true,
      }).addTo(map);

      // Validation Function using latestPropsRef so callbacks/fallback never go stale
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const validateAndSetLocation = (latlng: any) => {
        const {
          defaultLat: curDefaultLat,
          defaultLng: curDefaultLng,
          zoom: curZoom,
          notifyOnMount: curNotifyOnMount,
          onLocationSelect: currentOnSelect,
          onError: currentOnError,
          onReverseGeocode: currentOnReverseGeocode,
        } = latestPropsRef.current;

        if (avadiBounds.contains(latlng)) {
          lastEmittedCoordsRef.current = { lat: latlng.lat, lng: latlng.lng };
          lastValidCoordsRef.current = { lat: latlng.lat, lng: latlng.lng };
          marker.setLatLng(latlng);
          currentOnSelect(latlng.lat, latlng.lng);
          currentOnError(null);
          currentOnReverseGeocode?.(latlng.lat, latlng.lng);
        } else {
          const fallbackLat =
            lastValidCoordsRef.current?.lat ??
            (Number.isFinite(curDefaultLat) ? curDefaultLat : 13.1169);
          const fallbackLng =
            lastValidCoordsRef.current?.lng ??
            (Number.isFinite(curDefaultLng) ? curDefaultLng : 80.0972);
          lastEmittedCoordsRef.current = { lat: fallbackLat, lng: fallbackLng };
          if (typeof map.stop === "function") {
            map.stop();
          }
          marker.setLatLng([fallbackLat, fallbackLng]);
          map.setView([fallbackLat, fallbackLng], curZoom ?? initialZoom, {
            animate: false,
          });
          if (curNotifyOnMount || lastValidCoordsRef.current) {
            currentOnSelect(fallbackLat, fallbackLng);
          }
          currentOnError(
            "Selected location is outside Avadi Corporation limits. Please place the pin inside Avadi.",
          );
        }
      };

      marker.on("dragend", () => validateAndSetLocation(marker.getLatLng()));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      map.on("click", (e: any) => validateAndSetLocation(e.latlng));

      mapInstance.current = map;
      markerInstance.current = marker;
      if (shouldNotifyOnMount) {
        lastValidCoordsRef.current = { lat: safeLat, lng: safeLng };
        initOnSelect(safeLat, safeLng);
      }

      // Recalculate tiles cleanly when container settles or resizes (modals, step transitions, responsive changes)
      let rafId: number | null = null;
      const scheduleInvalidate = () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          rafId = null;
          if (mapInstance.current) {
            mapInstance.current.invalidateSize({ pan: false });
          }
        });
      };

      const resizeObserver =
        typeof ResizeObserver !== "undefined"
          ? new ResizeObserver(scheduleInvalidate)
          : null;
      resizeObserver?.observe(containerEl);

      const mountTimer = setTimeout(() => {
        if (!isMountedRef.current || !mapInstance.current || !markerInstance.current) {
          return;
        }
        mapInstance.current.invalidateSize({ pan: false });

        // Ensure dynamically mounted maps pick up any coordinate update that arrived during chunk load
        if (!lastEmittedCoordsRef.current) {
          const { defaultLat: latestLat, defaultLng: latestLng, zoom: latestZoom } =
            latestPropsRef.current;
          if (Number.isFinite(latestLat) && Number.isFinite(latestLng)) {
            const curPos = markerInstance.current.getLatLng();
            const hasChanged =
              Math.abs(curPos.lat - latestLat) > COORD_EPSILON ||
              Math.abs(curPos.lng - latestLng) > COORD_EPSILON;
            if (hasChanged) {
              const z =
                latestZoom ?? Math.max(mapInstance.current.getZoom() || 15, 16);
              moveMapAndMarker(latestLat, latestLng, z);
            }
          }
        }
      }, 250);

      return () => {
        isMountedRef.current = false;
        clearTimeout(mountTimer);
        if (rafId !== null) cancelAnimationFrame(rafId);
        resizeObserver?.disconnect();
        if (mapInstance.current) {
          mapInstance.current.off();
          mapInstance.current.remove();
          mapInstance.current = null;
          markerInstance.current = null;
          avadiBoundsRef.current = null;
          lastEmittedCoordsRef.current = null;
        }
      };
    } catch {
      latestPropsRef.current.onError(
        "Interactive map failed to initialize. Please use street search above to select your location.",
      );
      return;
    }
  }, [moveMapAndMarker]);

  // Sync marker position and map center when coordinates change externally
  useEffect(() => {
    if (!Number.isFinite(defaultLat) || !Number.isFinite(defaultLng)) {
      return;
    }

    const lastEmitted = lastEmittedCoordsRef.current;
    if (
      lastEmitted &&
      Math.abs(lastEmitted.lat - defaultLat) <= COORD_EPSILON &&
      Math.abs(lastEmitted.lng - defaultLng) <= COORD_EPSILON
    ) {
      lastEmittedCoordsRef.current = null;
      return;
    }
    lastEmittedCoordsRef.current = null;

    if (mapInstance.current && markerInstance.current) {
      const currentPos = markerInstance.current.getLatLng();
      const currentZoom = mapInstance.current.getZoom();
      const hasMoved =
        Math.abs(currentPos.lat - defaultLat) > COORD_EPSILON ||
        Math.abs(currentPos.lng - defaultLng) > COORD_EPSILON;
      const targetZoom =
        zoom ?? (hasMoved ? Math.max(currentZoom || 15, 16) : currentZoom || 14);
      const zoomChanged = zoom !== undefined && currentZoom !== zoom;

      if (hasMoved || zoomChanged) {
        moveMapAndMarker(defaultLat, defaultLng, targetZoom);
      }
    }
  }, [defaultLat, defaultLng, zoom, moveMapAndMarker]);

  return (
    <div className="space-y-2">
      {/* Use My Current Location Button */}
      <button
        type="button"
        onClick={handleUseCurrentLocation}
        disabled={isLocating}
        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-sm font-bold hover:bg-blue-100 dark:hover:bg-blue-900/40 hover:border-blue-300 dark:hover:border-blue-600 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-wait"
      >
        {isLocating ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            <span>Detecting your location...</span>
          </>
        ) : (
          <>
            {locationButtonIcon === "pin" ? (
              <MapPin size={16} className="shrink-0 text-primary" />
            ) : (
              <Crosshair size={16} className="shrink-0" />
            )}
            <span>{currentLocationLabel}</span>
          </>
        )}
      </button>

      {/* Map Container */}
      <div
        ref={mapRef}
        className={`w-full ${mapHeightClassName} rounded-2xl z-0 relative border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden`}
      />

      {/* Map Instructions */}
      <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium flex items-center gap-1">
        <MapPin size={11} />
        Click on the map or drag the marker to pinpoint the exact location
      </p>
    </div>
  );
};

export default MapLocationPicker;
