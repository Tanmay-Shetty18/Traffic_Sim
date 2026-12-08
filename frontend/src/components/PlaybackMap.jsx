import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, GeoJSON, useMap } from 'react-leaflet';
import { DeckOverlay } from '@deck.gl-community/leaflet';
import { TripsLayer } from '@deck.gl/geo-layers';
import { getNetworkGeoJson } from '../api/clients';

function TripsOverlay({ trips, currentTime }) {
  const map = useMap();
  const overlayRef = useRef(null);

  useEffect(() => {
    const overlay = new DeckOverlay({
      layers: [
        new TripsLayer({
          id: 'trips',
          data: trips,
          getPath: (d) => d.path,
          getTimestamps: (d) => d.timestamps,
          getColor: (d) => (d.vehicleType === 'twoWheeler' ? [255, 140, 0] : [30, 144, 255]),
          opacity: 0.9,
          widthMinPixels: 4,
          trailLength: 20,
          currentTime,
        }),
      ],
    });

    map.addLayer(overlay);
    overlayRef.current = overlay;

    return () => map.removeLayer(overlay);
  }, [map, trips, currentTime]);

  return null;
}

// Moves the map to the built network (or the selected box if the network is not loaded yet)
function FitToView({ network, bounds }) {
  const map = useMap();
  useEffect(() => {
    if (network) {
      const b = L.geoJSON(network).getBounds();
      if (b.isValid()) {
        map.fitBounds(b, { padding: [30, 30] });
        return;
      }
    }
    if (bounds) map.fitBounds([[bounds.south, bounds.west], [bounds.north, bounds.east]]);
  }, [map, network, bounds]);
  return null;
}

export default function PlaybackMap({ trips, bounds, jobId }) {
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [network, setNetwork] = useState(null);
  const maxTime = Math.max(...trips.flatMap((t) => t.timestamps), 100);

  // Load the built road network (skipped in demo mode)
  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    getNetworkGeoJson(jobId)
      .then((r) => { if (!cancelled) setNetwork(r.data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [jobId]);

  useEffect(() => {
    if (!playing) return;
    const interval = setInterval(() => {
      setCurrentTime((t) => (t + speed >= maxTime ? 0 : t + speed));
    }, 100);
    return () => clearInterval(interval);
  }, [playing, speed, maxTime]);

  return (
    <div>
      <div style={{ height: '60vh' }}>
        <MapContainer center={[19.076, 72.877]} zoom={13} style={{ height: '100%' }}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {network && (
            <GeoJSON
              data={network}
                            style={{ color: '#000000', weight: 3, opacity: 0.85 }}
              onEachFeature={(f, layer) =>
                layer.bindTooltip(
                  `${f.properties.name || f.properties.id} | ${f.properties.lanes} lane(s), ${f.properties.speedKmh} km/h`
                )
              }
            />
          )}
          <FitToView network={network} bounds={bounds} />
          <TripsOverlay trips={trips} currentTime={currentTime} />
        </MapContainer>
      </div>
      <div style={{ padding: 10 }}>
        <button onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <input
          type="range"
          min={0}
          max={maxTime}
          value={currentTime}
          onChange={(e) => setCurrentTime(Number(e.target.value))}
          style={{ width: '60%', marginLeft: 10 }}
        />
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} style={{ marginLeft: 10 }}>
          <option value={1}>1x</option>
          <option value={2}>2x</option>
          <option value={4}>4x</option>
        </select>
      </div>
    </div>
  );
}