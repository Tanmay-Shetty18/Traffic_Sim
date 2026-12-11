import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import '@geoman-io/leaflet-geoman-free';
import PlaceSearch from './PlaceSearch';

function DrawControls({ onAreaSelected }) {
  const map = useMap();
  const callbackRef = useRef(onAreaSelected);
  callbackRef.current = onAreaSelected;

  useEffect(() => {
    map.pm.addControls({
      position: 'topright',
      drawMarker: false,
      drawCircleMarker: false,
      drawPolyline: false,
      drawCircle: false,
      drawText: false,
      drawRectangle: true,
      drawPolygon: true,
      editMode: true,
      dragMode: false,
      cutPolygon: true,
      rotateMode: false,
      removalMode: true,
    });

    const report = (layer) => {
      const b = layer.getBounds();
      callbackRef.current({
        north: b.getNorth(),
        south: b.getSouth(),
        east: b.getEast(),
        west: b.getWest(),
      });
    };

    const handleCreate = (e) => {
      // keep only one area on the map
      map.pm.getGeomanLayers().forEach((l) => {
        if (l !== e.layer) map.removeLayer(l);
      });
      report(e.layer);
      e.layer.on('pm:edit', () => report(e.layer));
    };

    const handleCut = (e) => {
      if (e.layer) {
        report(e.layer);
        e.layer.on('pm:edit', () => report(e.layer));
      }
    };

    const handleRemove = () => callbackRef.current(null);

    map.on('pm:create', handleCreate);
    map.on('pm:cut', handleCut);
    map.on('pm:remove', handleRemove);
    return () => {
      map.off('pm:create', handleCreate);
      map.off('pm:cut', handleCut);
      map.off('pm:remove', handleRemove);
      map.pm.removeControls();
    };
  }, [map]);

  return null;
}

export default function AreaSelectMap({ onAreaSelected }) {
  return (
    <div style={{ height: '80vh', width: '100%' }}>
      <MapContainer center={[19.076, 72.877]} zoom={12} style={{ height: '100%' }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; OpenStreetMap contributors'
        />
        <DrawControls onAreaSelected={onAreaSelected} />
        <PlaceSearch />
      </MapContainer>
    </div>
  );
}