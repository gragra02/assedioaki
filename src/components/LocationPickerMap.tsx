import React, { useEffect, useRef } from 'react';
import type LType from 'leaflet';

interface LocationPickerMapProps {
  /** Centro da cidade escolhida. */
  center: [number, number];
  /** Ponto que a pessoa tocou (onde aconteceu), ou null se ainda não marcou. */
  point: { lat: number; lng: number } | null;
  /** Chamado quando a pessoa toca no mapa. */
  onPick: (lat: number, lng: number) => void;
}

const CITY_ZOOM = 13;
const POINT_ZOOM = 15;

/**
 * Mapa pequeno para a pessoa tocar onde aconteceu.
 * Mostra apenas o ponto tocado; a escolha de aproximado/exato é aplicada fora daqui.
 */
export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({ center, point, onPick }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const markerRef = useRef<LType.CircleMarker | null>(null);
  const onPickRef = useRef(onPick);
  const centerRef = useRef(center);
  const pointRef = useRef(point);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    centerRef.current = center;
    pointRef.current = point;
  }, [center, point]);

  const syncMarker = (L: typeof LType, map: LType.Map, currentPoint: { lat: number; lng: number } | null) => {
    if (!currentPoint) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    if (markerRef.current) {
      markerRef.current.setLatLng([currentPoint.lat, currentPoint.lng]);
    } else {
      markerRef.current = L.circleMarker([currentPoint.lat, currentPoint.lng], {
        radius: 9,
        color: '#ffffff',
        weight: 3,
        fillColor: '#6d4c82',
        fillOpacity: 1
      }).addTo(map);
    }

    if (!map.getBounds().contains([currentPoint.lat, currentPoint.lng])) {
      map.setView([currentPoint.lat, currentPoint.lng], POINT_ZOOM);
    }
  };

  // Cria o mapa uma única vez (import dinâmico evita erro de SSR/Node quando `window` não existe).
  useEffect(() => {
    let cancelled = false;
    let resizeTimer: number | undefined;

    void import('leaflet').then((mod) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      const L = mod.default;
      leafletRef.current = L;

      const initialPoint = pointRef.current;
      const map = L.map(containerRef.current, {
        center: initialPoint ? [initialPoint.lat, initialPoint.lng] : centerRef.current,
        zoom: initialPoint ? POINT_ZOOM : CITY_ZOOM,
        zoomControl: true,
        attributionControl: true
      });

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
        maxZoom: 19
      }).addTo(map);

      map.on('click', (e: LType.LeafletMouseEvent) => {
        onPickRef.current(e.latlng.lat, e.latlng.lng);
      });

      mapRef.current = map;
      syncMarker(L, map, initialPoint);

      // O formulário abre dentro de um modal; recalcula o tamanho depois de exibido.
      resizeTimer = window.setTimeout(() => map.invalidateSize(), 150);
    });

    return () => {
      cancelled = true;
      if (resizeTimer !== undefined) {
        window.clearTimeout(resizeTimer);
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      markerRef.current = null;
    };
  }, []);

  // Recentraliza quando a cidade muda.
  const centerLat = center[0];
  const centerLng = center[1];
  useEffect(() => {
    const map = mapRef.current;
    if (!map || point) return;
    map.setView([centerLat, centerLng], CITY_ZOOM);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerLat, centerLng]);

  // Mostra, move ou remove o marcador.
  const pointLat = point?.lat;
  const pointLng = point?.lng;
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;

    syncMarker(
      L,
      map,
      typeof pointLat === 'number' && typeof pointLng === 'number'
        ? { lat: pointLat, lng: pointLng }
        : null
    );
  }, [pointLat, pointLng]);

  return (
    <div className="relative z-0 isolate w-full h-56 sm:h-64">
      <div
        ref={containerRef}
        role="application"
        aria-label="Mapa para marcar onde aconteceu. Toque no mapa para marcar o ponto."
        className="w-full h-full rounded-xl border border-[#e6dfee] overflow-hidden bg-[#faf8fb]"
      />
    </div>
  );
};
