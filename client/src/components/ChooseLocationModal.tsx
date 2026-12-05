import L from 'leaflet'
import { LocateFixed, MapPin, Search, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { useAppStore } from '../store/useAppStore'

const centerPinIcon = L.divIcon({
  className: 'wechews-location-pin',
  html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#F15763;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 4px 12px rgba(0,0,0,0.35);"></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28],
})

interface NominatimResult {
  place_id: number
  display_name: string
  lat: string
  lon: string
  address?: {
    city?: string
    town?: string
    village?: string
    suburb?: string
    county?: string
    state?: string
    postcode?: string
  }
}

function formatShortLabel(res: NominatimResult): string {
  const a = res.address
  if (a) {
    const place = a.city || a.town || a.village || a.suburb || a.county
    if (place && a.state) return `${place}, ${a.state}`
    if (place) return place
  }
  const parts = res.display_name.split(',').map((s) => s.trim())
  return parts.slice(0, 2).join(', ')
}

function MapViewportSync({
  lat,
  lng,
  radiusMiles,
}: {
  lat: number
  lng: number
  radiusMiles: number
}) {
  const map = useMap()

  useEffect(() => {
    const radiusMeters = radiusMiles * 1609.34
    const latDelta = radiusMeters / 111320
    const lngDelta = radiusMeters / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)))
    const bounds = L.latLngBounds(
      [lat - latDelta * 1.15, lng - lngDelta * 1.15],
      [lat + latDelta * 1.15, lng + lngDelta * 1.15],
    )
    map.fitBounds(bounds, { animate: true, padding: [24, 24] })
  }, [map, lat, lng, radiusMiles])

  return null
}

function MapClickPicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

interface ChooseLocationModalProps {
  open: boolean
  initialLat: number
  initialLng: number
  initialRadiusMiles: number
  initialLabel: string
  onClose: () => void
  onSave: (value: {
    latitude: number
    longitude: number
    radiusMiles: number
    locationLabel: string
  }) => void
}

export function ChooseLocationModal({
  open,
  initialLat,
  initialLng,
  initialRadiusMiles,
  initialLabel,
  onClose,
  onSave,
}: ChooseLocationModalProps) {
  const addToast = useAppStore((s) => s.addToast)

  const [lat, setLat] = useState(initialLat)
  const [lng, setLng] = useState(initialLng)
  const [radiusMiles, setRadiusMiles] = useState(initialRadiusMiles)
  const [label, setLabel] = useState(initialLabel)

  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<NominatimResult[]>([])
  const [locating, setLocating] = useState(false)

  useEffect(() => {
    if (!open) return
    setLat(initialLat)
    setLng(initialLng)
    setRadiusMiles(initialRadiusMiles)
    setLabel(initialLabel)
    setQuery('')
    setResults([])
  }, [open, initialLat, initialLng, initialRadiusMiles, initialLabel])

  if (!open) return null

  const reverseGeocode = async (targetLat: number, targetLng: number) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${targetLat}&lon=${targetLng}`,
      )
      if (!res.ok) return
      const data = (await res.json()) as NominatimResult
      if (data?.display_name) {
        setLabel(formatShortLabel(data))
      }
    } catch {
      // Keep fallback coordinates label
    }
  }

  const handleMapPick = (newLat: number, newLng: number) => {
    setLat(newLat)
    setLng(newLng)
    setResults([])
    setLabel(`${newLat.toFixed(3)}, ${newLng.toFixed(3)}`)
    void reverseGeocode(newLat, newLng)
  }

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) return
    setSearching(true)
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(trimmed)}`,
      )
      if (!res.ok) throw new Error('Search failed')
      const data = (await res.json()) as NominatimResult[]
      if (data.length === 0) {
        addToast('No matching places found. Try a city name or ZIP code.', 'info')
        setResults([])
      } else if (data.length === 1) {
        selectResult(data[0])
      } else {
        setResults(data)
      }
    } catch {
      addToast('Location search unavailable right now — tap the map directly to pick a spot!', 'error')
    } finally {
      setSearching(false)
    }
  }

  const selectResult = (item: NominatimResult) => {
    const newLat = Number(item.lat)
    const newLng = Number(item.lon)
    setLat(newLat)
    setLng(newLng)
    setLabel(formatShortLabel(item))
    setResults([])
    setQuery('')
  }

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      addToast('Geolocation not supported in this browser.', 'error')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        handleMapPick(pos.coords.latitude, pos.coords.longitude)
      },
      () => {
        setLocating(false)
        addToast('Location permission denied. Search a city/ZIP or tap the map.', 'info')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:h-[680px] sm:max-w-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="h-5 w-5 shrink-0 text-[#F15763]" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-neutral-900">{label}</h2>
              <p className="text-xs text-neutral-500">
                Search a city/ZIP or tap anywhere on the map · {radiusMiles} mi radius
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & GPS Controls */}
        <div className="relative z-20 space-y-2.5 border-b border-neutral-100 bg-[#FFF7F5]/60 px-5 py-3">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter city, neighborhood, or ZIP code"
                className="w-full rounded-2xl border border-neutral-200 bg-white py-2.5 pl-10 pr-3 text-sm text-neutral-900 outline-none focus:border-[#F15763]"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="rounded-2xl bg-neutral-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {searching ? '...' : 'Search'}
            </button>
            <button
              type="button"
              disabled={locating}
              onClick={handleUseCurrentLocation}
              title="Use Current Location"
              className="flex items-center gap-1.5 rounded-2xl bg-white px-3.5 py-2.5 text-xs font-bold text-[#F15763] ring-1 ring-[#F15763]/25 hover:bg-[#FFF0EE] disabled:opacity-50"
            >
              <LocateFixed className="h-4 w-4" />
              <span className="hidden sm:inline">{locating ? 'Locating...' : 'Current'}</span>
            </button>
          </form>

          {results.length > 0 && (
            <div className="max-h-44 overflow-y-auto rounded-2xl border border-neutral-200 bg-white shadow-lg">
              {results.map((item) => (
                <button
                  key={item.place_id}
                  type="button"
                  onClick={() => selectResult(item)}
                  className="flex w-full items-center gap-2.5 border-b border-neutral-100 px-3.5 py-2.5 text-left text-xs text-neutral-700 last:border-b-0 hover:bg-[#FFF7F5]"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F15763]" />
                  <span className="truncate">{item.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Leaflet Map with Radius Circle */}
        <div className="relative flex-1">
          <MapContainer center={[lat, lng]} zoom={12} className="h-full w-full">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
            />
            <MapViewportSync lat={lat} lng={lng} radiusMiles={radiusMiles} />
            <MapClickPicker onPick={handleMapPick} />
            <Circle
              center={[lat, lng]}
              radius={radiusMiles * 1609.34}
              pathOptions={{
                color: '#F15763',
                weight: 2,
                fillColor: '#F15763',
                fillOpacity: 0.14,
              }}
            />
            <Marker position={[lat, lng]} icon={centerPinIcon} />
          </MapContainer>
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-[400] -translate-x-1/2 rounded-full bg-black/65 px-3.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
            Tap anywhere on the map to move pin
          </div>
        </div>

        {/* Radius Slider + Done Button */}
        <div className="space-y-3 border-t border-neutral-100 bg-white px-5 py-4">
          <label className="block">
            <div className="flex items-center justify-between text-xs font-semibold text-neutral-600">
              <span>Search Radius</span>
              <span className="font-bold text-[#F15763]">{radiusMiles} miles</span>
            </div>
            <input
              type="range"
              min={1}
              max={25}
              step={1}
              value={radiusMiles}
              onChange={(e) => setRadiusMiles(Number(e.target.value))}
              className="mt-1.5 w-full accent-[#F15763]"
            />
          </label>

          <button
            type="button"
            onClick={() => {
              onSave({
                latitude: lat,
                longitude: lng,
                radiusMiles,
                locationLabel: label,
              })
              onClose()
            }}
            className="w-full rounded-2xl bg-[#F15763] py-3.5 text-sm font-bold text-white shadow-md shadow-[#F15763]/30 hover:bg-[#D93E4A]"
          >
            Done — Use {label} ({radiusMiles} mi)
          </button>
        </div>
      </div>
    </div>
  )
}
