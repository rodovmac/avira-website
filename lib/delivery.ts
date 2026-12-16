export const addressRoles = ['buyer', 'artist'] as const
export type AddressRole = typeof addressRoles[number]

export type DeliveryAddress = {
  city: string
  street: string
  building: string
  apartment: string
  postalCode: string
}

export const emptyAddress: DeliveryAddress = {
  city: '', street: '', building: '', apartment: '', postalCode: '',
}

export function normalizeAddress(value: unknown): DeliveryAddress | null {
  if (!value || typeof value !== 'object') return null
  const input = value as Record<string, unknown>
  const address = { ...emptyAddress }
  for (const key of Object.keys(address) as (keyof DeliveryAddress)[]) {
    const field = input[key]
    if (typeof field !== 'string' || field.length > 120) return null
    address[key] = field.trim()
  }
  if (!address.city || !address.street || !address.building) return null
  return address
}

export type Parcel = {
  length: number
  width: number
  depth: number
  weight: number
  fragile: boolean
}

export function sampleParcel(width: number, height: number, framed: boolean): Parcel {
  const allowance = framed ? 16 : 10
  return {
    length: Math.max(width, height) + allowance,
    width: Math.min(width, height) + allowance,
    depth: framed ? 12 : 10,
    weight: framed ? 4 : 2,
    fragile: framed,
  }
}

export function estimatePilotDelivery(parcel: Parcel, pickupCity: string, deliveryCity: string) {
  const origin = pickupCity.trim().toLowerCase()
  const destination = deliveryCity.trim().toLowerCase()
  if (!origin || !destination) return null

  const [short, middle, long] = [parcel.length, parcel.width, parcel.depth].sort((a, b) => a - b)
  const volumetricWeight = short * middle * long / 5000
  if (parcel.fragile || long > 100 || Math.max(parcel.weight, volumetricWeight) > 15) {
    return { mode: 'manual' } as const
  }
  if (origin === destination && short <= 40 && middle <= 40 && long <= 45 && parcel.weight <= 5) {
    return { mode: 'bike', price: 35 } as const
  }
  return { mode: 'car', price: origin === destination ? 80 : 120 } as const
}
