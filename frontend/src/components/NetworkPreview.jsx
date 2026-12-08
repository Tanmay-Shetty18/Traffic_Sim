import { useEffect, useState } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, GeoJSON, useMap } from 'react-leaflet';
import { getNetworkGeoJson } from '../api/clients';

function FitTo({ data }) {
  const map = useMap();
  useEffect(() => {
    const b = L.geoJSON(data).getBounds();
    if (b.isValid()) map.fitBounds(b, { padding: [20, 20] });
  }, [data, map]);
  return null;
}

export default function NetworkPreview({ jobId }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getNetworkGeoJson(jobId)
      .then((r) => { if (!cancelled) setData(r.data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [jobId]);

  if (!data) return null;

  return (
    <div style={{ height: 420, margin: '12px 0', borderRadius: 8, overflow: 'hidden' }}>
      <MapContainer center={[18.53, 73.86]} zoom={16} style={{ height: '100%' }}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <GeoJSON
          data={data}
          style={{ color: '#B0593F', weight: 3 }}
          onEachFeature={(f, layer) =>
            layer.bindTooltip(
              `${f.properties.name || f.properties.id} | ${f.properties.lanes} lane(s), ${f.properties.speedKmh} km/h`
            )
          }
        />
        <FitTo data={data} />
      </MapContainer>
    </div>
  );
}