import L from 'leaflet'
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'

const markerIcon = L.divIcon({
  className: 'wechews-map-pin',
  html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#F15763;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 4px 12px rgba(0,0,0,0.3);"></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28],
})

interface RestaurantMapProps {
  latitude: number
  longitude: number
  name: string
  address: string
  className?: string
}

export function RestaurantMap({
  latitude,
  longitude,
  name,
  address,
  className = 'h-48 rounded-2xl border border-neutral-200',
}: RestaurantMapProps) {
  return (
    <div className={`w-full overflow-hidden ${className}`}>
      <MapContainer
        center={[latitude, longitude]}
        zoom={15}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        />
        <Marker position={[latitude, longitude]} icon={markerIcon}>
          <Popup>
            <div className="font-semibold">{name}</div>
            <div className="text-xs text-neutral-600">{address}</div>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  )
}
