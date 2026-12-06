import { useEffect, useRef, useState } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

// Looks like "18.529841, 73.863278" (comma or space between the two numbers)
const COORD_PATTERN = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/

function parseCoords(text) {
  const m = COORD_PATTERN.exec(text)
  if (!m) return null
  const lat = parseFloat(m[1])
  const lon = parseFloat(m[2])
  const valid = lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180
  return { lat, lon, valid }
}

export default function PlaceSearch() {
  const map = useMap()
  const markerRef = useRef(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('') // '', 'loading', 'empty', 'error', 'badcoords'

  // remove the marker if this component goes away
  useEffect(() => {
    return () => {
      if (markerRef.current) markerRef.current.remove()
    }
  }, [])

  function showMarker(lat, lon) {
    if (markerRef.current) markerRef.current.remove()
    markerRef.current = L.circleMarker([lat, lon], {
      radius: 9,
      weight: 3,
      color: '#B0593F',
      fillColor: '#B0593F',
      fillOpacity: 0.35,
    }).addTo(map)
  }

  async function search(e) {
    e.preventDefault()
    const q = query.trim()
    if (q.length < 3) return

    // 1. Coordinates typed in directly
    const coords = parseCoords(q)
    if (coords) {
      if (!coords.valid) {
        setStatus('badcoords')
        setResults([])
        return
      }
      map.flyTo([coords.lat, coords.lon], 17)
      showMarker(coords.lat, coords.lon)
      setResults([])
      setStatus('')
      return
    }

    // 2. Place name, searched through the backend
    setStatus('loading')
    setResults([])
    try {
      const res = await fetch(`${API}/geocode?q=${encodeURIComponent(q)}`)
      if (!res.ok) throw new Error('bad response')
      const data = await res.json()
      setResults(data)
      setStatus(data.length ? '' : 'empty')
    } catch {
      setStatus('error')
    }
  }

  function pick(place) {
    const [south, north, west, east] = place.bbox
    map.flyToBounds([[south, west], [north, east]], { maxZoom: 17 })
    showMarker(place.lat, place.lon)
    setResults([])
  }

  const protect = (el) => {
    if (el) {
      L.DomEvent.disableClickPropagation(el)
      L.DomEvent.disableScrollPropagation(el)
    }
  }

  return (
    <div className="place-search" ref={protect}>
      <form onSubmit={search}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search a place, or enter lat, lon"
          aria-label="Search for a place or enter coordinates"
        />
        <button type="submit">Search</button>
      </form>
      {status === 'loading' && <p className="hint">Searching...</p>}
      {status === 'empty' && <p className="hint">No places found. Try a nearby landmark or coordinates.</p>}
      {status === 'error' && <p className="hint">Search is unavailable right now.</p>}
      {status === 'badcoords' && (
        <p className="hint">These coordinates look wrong. Enter latitude first, e.g. 18.529841, 73.863278</p>
      )}
      {results.length > 0 && (
        <ul>
          {results.map((p) => (
            <li key={`${p.lat},${p.lon}`}>
              <button type="button" onClick={() => pick(p)}>{p.name}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}