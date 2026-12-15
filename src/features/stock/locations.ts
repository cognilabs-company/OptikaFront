import type { Branch, Location } from '@/api/types'

/** The branch's main stock location first: it is the usual choice. */
export function defaultLocationId(branch: Branch, locations: Location[]): string {
  const main = branch.warehouses[0]?.stock_location_id
  return locations.find((l) => l.id === main)?.id ?? locations[0]?.id ?? ''
}
