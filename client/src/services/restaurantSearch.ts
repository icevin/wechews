import {
  queryMockRestaurants,
  type CuisineCategory,
  type Restaurant,
  type SessionFilters,
} from '@wechews/shared'

interface OverpassElement {
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
]

export function isMockRestaurantsEnabled(): boolean {
  return import.meta.env.VITE_USE_MOCK_RESTAURANTS === 'true'
}

function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const R = 3958.8
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function hashId(seed: number): number {
  let x = (seed ^ 0x45d9f3b) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0
  return (x ^ (x >>> 16)) >>> 0
}

function classifyCuisine(
  rawCuisine: string | undefined,
  amenity: string | undefined,
  seed: number,
): { cuisineGroup: CuisineCategory; categories: string[]; imageKey: string } {
  const tokens = (rawCuisine || '')
    .toLowerCase()
    .split(/[;,]/)
    .map((t) => t.trim())
    .filter(Boolean)

  const match = (words: string[]) => tokens.some((t) => words.some((w) => t.includes(w)))

  if (match(['sushi', 'ramen', 'japanese', 'izakaya', 'udon', 'teriyaki'])) {
    return {
      cuisineGroup: 'East Asian',
      categories: match(['sushi']) ? ['Sushi Bars', 'Japanese'] : ['Japanese', 'Noodles'],
      imageKey: match(['sushi']) ? 'Sushi' : 'Japanese',
    }
  }
  if (match(['korean', 'kbbq', 'bbq_korean'])) {
    return { cuisineGroup: 'East Asian', categories: ['Korean', 'Barbeque'], imageKey: 'KBBQ' }
  }
  if (match(['chinese', 'dim_sum', 'hotpot', 'sichuan', 'cantonese', 'taiwanese', 'dumpling'])) {
    return {
      cuisineGroup: 'East Asian',
      categories: match(['hotpot']) ? ['Hot Pot', 'Chinese'] : ['Chinese', 'Asian'],
      imageKey: match(['hotpot']) ? 'Hotpot' : 'Chinese',
    }
  }
  if (match(['thai'])) {
    return { cuisineGroup: 'Southeast Asian', categories: ['Thai', 'Noodles'], imageKey: 'Thai' }
  }
  if (match(['vietnamese', 'pho', 'banh_mi'])) {
    return {
      cuisineGroup: 'Southeast Asian',
      categories: ['Vietnamese', 'Pho'],
      imageKey: 'Vietnamese',
    }
  }
  if (match(['burmese', 'filipino', 'indonesian', 'malaysian', 'cambodian', 'singaporean'])) {
    return {
      cuisineGroup: 'Southeast Asian',
      categories: ['Southeast Asian', 'Asian Fusion'],
      imageKey: match(['filipino']) ? 'Filipino' : match(['burmese']) ? 'Burmese' : 'Thai',
    }
  }
  if (match(['indian', 'curry', 'pakistani', 'nepalese', 'sri_lankan', 'bangladeshi'])) {
    return {
      cuisineGroup: 'South Asian',
      categories: ['Indian', 'Curry'],
      imageKey: 'Indian',
    }
  }
  if (
    match([
      'mexican',
      'taco',
      'burrito',
      'tex-mex',
      'latin',
      'peruvian',
      'cuban',
      'brazilian',
      'colombian',
      'salvadoran',
    ])
  ) {
    return {
      cuisineGroup: 'Latin American',
      categories: match(['peruvian'])
        ? ['Peruvian', 'Latin American']
        : match(['cuban'])
          ? ['Cuban', 'Caribbean']
          : ['Mexican', 'Tacos'],
      imageKey: match(['peruvian']) ? 'Peruvian' : match(['cuban']) ? 'Cuban' : 'Mexican',
    }
  }
  if (match(['pizza'])) {
    return { cuisineGroup: 'European', categories: ['Pizza', 'Italian'], imageKey: 'Pizza' }
  }
  if (match(['italian', 'pasta'])) {
    return { cuisineGroup: 'European', categories: ['Italian', 'Pasta'], imageKey: 'Italian' }
  }
  if (match(['french', 'crepe', 'bistro'])) {
    return { cuisineGroup: 'European', categories: ['French', 'Bistro'], imageKey: 'French' }
  }
  if (
    match([
      'german',
      'spanish',
      'tapas',
      'irish',
      'british',
      'polish',
      'russian',
      'swedish',
      'european',
    ])
  ) {
    return {
      cuisineGroup: 'European',
      categories: match(['spanish', 'tapas']) ? ['Spanish', 'Tapas'] : ['European', 'Pubs'],
      imageKey: match(['spanish', 'tapas'])
        ? 'Spanish_Tapas'
        : match(['german'])
          ? 'German'
          : 'Italian',
    }
  }
  if (match(['greek', 'mediterranean'])) {
    return {
      cuisineGroup: 'Mediterranean',
      categories: match(['greek']) ? ['Greek', 'Mediterranean'] : ['Mediterranean'],
      imageKey: match(['greek']) ? 'Greek' : 'Mediterranean',
    }
  }
  if (
    match([
      'middle_eastern',
      'lebanese',
      'persian',
      'turkish',
      'kebab',
      'falafel',
      'shawarma',
      'halal',
      'moroccan',
      'arab',
    ])
  ) {
    return {
      cuisineGroup: 'Middle Eastern',
      categories: ['Middle Eastern', 'Kebabs'],
      imageKey: match(['moroccan']) ? 'Moroccan' : 'Kebab_Middle_Eastern',
    }
  }
  if (match(['ethiopian', 'african', 'eritrean', 'nigerian', 'senegalese'])) {
    return {
      cuisineGroup: 'African',
      categories: match(['ethiopian']) ? ['Ethiopian', 'African'] : ['African'],
      imageKey: match(['ethiopian']) ? 'Ethiopian' : 'African',
    }
  }
  if (match(['hawaiian', 'poke', 'polynesian'])) {
    return {
      cuisineGroup: 'Pacific Islander',
      categories: ['Hawaiian', 'Poke'],
      imageKey: 'Hawaiian',
    }
  }
  if (
    match([
      'burger',
      'american',
      'bbq',
      'barbecue',
      'steak',
      'wings',
      'sandwich',
      'diner',
      'breakfast',
      'brunch',
      'soul_food',
      'seafood',
      'salad',
    ])
  ) {
    return {
      cuisineGroup: 'American',
      categories: match(['burger'])
        ? ['Burgers', 'American']
        : match(['steak'])
          ? ['Steakhouses', 'American']
          : match(['seafood'])
            ? ['Seafood', 'American']
            : match(['breakfast', 'brunch'])
              ? ['Breakfast & Brunch', 'American']
              : ['American', 'Comfort Food'],
      imageKey: match(['burger'])
        ? 'Hamburger'
        : match(['steak'])
          ? 'Steakhouse'
          : match(['wings'])
            ? 'ChickenWings'
            : match(['seafood'])
              ? 'Seafood'
              : match(['breakfast', 'brunch'])
                ? 'Pancake'
                : match(['sandwich'])
                  ? 'Sandwiches'
                  : 'Hamburger',
    }
  }

  if (amenity === 'cafe' || match(['coffee', 'bakery', 'pastry', 'dessert', 'donut'])) {
    return {
      cuisineGroup: 'American',
      categories: ['Cafes', 'Bakeries'],
      imageKey: match(['bakery', 'pastry']) ? 'Bakery' : 'Cafes',
    }
  }

  const generals = ['General1', 'General2', 'General3']
  const niceTag = tokens[0]
    ? tokens[0].replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : amenity === 'fast_food'
      ? 'Quick Bites'
      : 'Restaurant'
  return {
    cuisineGroup: 'American',
    categories: [niceTag],
    imageKey: generals[seed % generals.length],
  }
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

async function queryOverpassMirrors(query: string): Promise<OverpassElement[]> {
  let lastError: unknown = null

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 7000)

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      })
      clearTimeout(timer)

      if (!res.ok) {
        lastError = new Error(`Overpass HTTP ${res.status}`)
        continue
      }
      const data = (await res.json()) as { elements?: OverpassElement[] }
      return data.elements ?? []
    } catch (err) {
      lastError = err
    }
  }

  throw lastError ?? new Error('Unable to reach OpenStreetMap restaurant service.')
}

export async function fetchRestaurantsForFilters(filters: SessionFilters): Promise<Restaurant[]> {
  const limit = Math.max(3, Math.min(20, filters.deckSize || 10))

  // Only allow mock restaurant data when explicitly enabled for testing environments
  if (isMockRestaurantsEnabled()) {
    return queryMockRestaurants(filters)
  }

  const lat = filters.latitude
  const lng = filters.longitude
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    throw new Error('Please choose a location on the map before starting.')
  }

  const radiusMeters = Math.min(
    40000,
    Math.max(1200, Math.round((filters.radiusMiles || 5) * 1609.34)),
  )
  const query = `[out:json][timeout:8];(node["amenity"~"^(restaurant|cafe|fast_food)$"]["name"](around:${radiusMeters},${lat},${lng});way["amenity"~"^(restaurant|cafe|fast_food)$"]["name"](around:${radiusMeters},${lat},${lng}););out center 100;`

  let elements: OverpassElement[]
  try {
    elements = await queryOverpassMirrors(query)
  } catch {
    throw new Error(
      'Could not load nearby restaurants right now. Please wait a moment and try again.',
    )
  }

  const seenNames = new Set<string>()
  const fallbackCity =
    filters.locationLabel && !filters.locationLabel.startsWith('Near You')
      ? filters.locationLabel.split(',')[0].trim()
      : 'Nearby'

  const parsed: Restaurant[] = []
  for (const el of elements) {
    const tags = el.tags
    const name = tags?.name?.trim()
    if (!name || seenNames.has(name.toLowerCase())) continue

    const elLat = el.lat ?? el.center?.lat
    const elLng = el.lon ?? el.center?.lon
    if (typeof elLat !== 'number' || typeof elLng !== 'number') continue

    seenNames.add(name.toLowerCase())

    const h = hashId(el.id)
    const { cuisineGroup, categories, imageKey } = classifyCuisine(
      tags?.cuisine,
      tags?.amenity,
      h,
    )

    const city = tags?.['addr:city']?.trim() || fallbackCity
    const streetPart = [tags?.['addr:housenumber'], tags?.['addr:street']]
      .filter(Boolean)
      .join(' ')
    const address = streetPart ? `${streetPart}, ${city}` : filters.locationLabel || city
    const dist = haversineMiles(lat, lng, elLat, elLng)

    const transactions: Restaurant['transactions'] = []
    if (tags?.takeaway === 'yes' || tags?.takeaway === 'only') transactions.push('pickup')
    if (tags?.delivery === 'yes') transactions.push('delivery')
    if (tags?.reservation === 'yes' || tags?.reservation === 'recommended') {
      transactions.push('restaurant_reservation')
    }

    parsed.push({
      id: `osm_${el.id}`,
      name,
      distance: Math.max(0.1, dist).toFixed(1),
      phone: tags?.phone || tags?.['contact:phone'] || '',
      city,
      address,
      latitude: elLat,
      longitude: elLng,
      url: `https://www.yelp.com/search?find_desc=${encodeURIComponent(name)}&find_loc=${encodeURIComponent(city)}`,
      ...(tags?.website || tags?.['contact:website']
        ? { website: tags.website || tags['contact:website'] }
        : {}),
      ...(tags?.opening_hours ? { openingHours: tags.opening_hours } : {}),
      transactions,
      categories,
      cuisineGroup,
      imageKey,
    })
  }

  let filtered = parsed
  if (filters.categories.length > 0) {
    const allowed = new Set(filters.categories)
    filtered = filtered.filter((r) => allowed.has(r.cuisineGroup))
  }

  if (filtered.length === 0) {
    throw new Error(
      filters.categories.length > 0
        ? `No matching restaurants found near ${filters.locationLabel}. Try clearing cuisine filters or increasing your search radius.`
        : `No restaurants found near ${filters.locationLabel}. Try increasing your search radius on the map.`,
    )
  }

  return shuffle(filtered).slice(0, limit)
}
