export type GalleryArtwork = {
  id: number
  title: string
  artist: string
  medium: string
  dimensions: string | null
  aspect: number
  price: number
}

export type FloorPoint = { x: number; z: number }

export const room = { left: -10, right: 10, back: -3.6, front: 4.2, height: 4.45 }
export const arch = { center: 0.9, radius: 1.35, spring: 2.35, thickness: 0.44 }
export const bench = { x: -5.9, z: 1.35, width: 2.35, depth: 0.57 }
export const planters = [
  { x: -8.97, z: 2.8 }, { x: -1.13, z: -0.55 }, { x: 1.05, z: -2.55 },
  { x: 8.84, z: 2.9 },
]
export const pouf = { x: 6.75, z: 1.75, radius: 0.66 }

const wallPositions = [-8.45, -5.95, -3.55, -1.36, 1.75, 4.22, 6.64, 8.81]
export const windowCenters = [-8.05, -5.05, -2.05, 2.05, 5.05, 8.05]

export function paintingPosition(index: number) {
  const side = index >= wallPositions.length
  return {
    x: side ? room.right - 0.09 : wallPositions[index],
    y: 2.04,
    z: side ? -0.4 : room.back + 0.09,
    rotation: side ? -Math.PI / 2 : 0,
  }
}

export function paintingSize(aspect: number) {
  const width = Math.min(2.02, Math.max(1.43, 1.73 * Math.sqrt(aspect)))
  return { width, height: width / aspect }
}

export function turnBetween(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

export function galleryLook(position: FloorPoint & { y: number }, yaw: number, pitch: number, artworks: readonly GalleryArtwork[]) {
  const seesWindow = Math.cos(yaw) < -.14 && (() => {
    const depth = (room.front - position.z) / -Math.cos(yaw)
    const x = position.x - Math.sin(yaw) * depth
    const y = position.y + Math.tan(pitch) * depth
    return y > .8 && y < 3.7 && windowCenters.some(center => Math.abs(x - center) < 1.18)
  })()
  const options = artworks.flatMap((art, index) => {
    const painting = paintingPosition(index)
    const dx = painting.x - position.x, dz = painting.z - position.z
    const distance = Math.hypot(dx, dz)
    const front = -dx * Math.sin(painting.rotation) - dz * Math.cos(painting.rotation)
    if (front < .11) return []
    if (position.x * painting.x < 0) {
      const crossing = -position.x / dx
      const doorway = position.z + crossing * dz
      if (Math.abs(doorway - arch.center) > arch.radius - .10) return []
    }
    const heading = Math.atan2(-dx, -dz)
    const elevation = Math.atan2(painting.y - position.y, distance)
    const yawError = turnBetween(yaw, heading)
    const pitchError = elevation - pitch
    const { width, height } = paintingSize(art.aspect)
    const aligned = Math.abs(yawError) < Math.atan2(width / 2, distance) + .24 &&
      Math.abs(pitchError) < Math.atan2(height / 2, distance) + .17
    return [{ index, distance, yawError, pitchError, aligned }]
  })
  if (seesWindow || !options.length) return { nearby: null, adjustment: null }

  const score = (option: (typeof options)[number]) =>
    Math.abs(option.yawError) + Math.abs(option.pitchError) * .38 + option.distance * .033
  const closest = options.reduce((best, option) => score(option) < score(best) ? option : best)
  const framed = options.filter(option => option.aligned)
  const nearby = framed.filter(option => option.distance > .55 && option.distance < 3.75)
    .sort((a, b) => score(a) - score(b))[0]?.index ?? null
  if (framed.length && pitch < .43 && pitch > -.55) return { nearby, adjustment: null }

  // Leave a little offset so turning back feels like guidance rather than selecting a work.
  return {
    nearby: null,
    adjustment: {
      yaw: yaw + closest.yawError * .89,
      pitch: pitch + closest.pitchError * .90,
    },
  }
}

const clearance = 0.27
export function canWalk({ x, z }: FloorPoint) {
  if (x < room.left + clearance || x > room.right - clearance ||
      z < room.back + clearance || z > room.front - clearance) return false
  if (Math.abs(x) < arch.thickness / 2 + clearance &&
      Math.abs(z - arch.center) > arch.radius - clearance) return false
  if (Math.abs(x - bench.x) < bench.width / 2 + clearance &&
      Math.abs(z - bench.z) < bench.depth / 2 + clearance) return false
  if (Math.hypot(x - pouf.x, z - pouf.z) < pouf.radius + clearance) return false
  return !planters.some(pot => Math.hypot(x - pot.x, z - pot.z) < 0.61)
}

export function route(start: FloorPoint, end: FloorPoint, isWalkable = canWalk): FloorPoint[] {
  // The navigable floor is small. A grid route keeps click-to-walk and artwork focus
  // on the same collision map, including the doorway and the gallery furniture.
  const cell = 0.25
  const columns = 81, rows = 33
  const at = (key: number): FloorPoint => ({
    x: room.left + (key % columns) * cell,
    z: room.back + Math.floor(key / columns) * cell,
  })
  const keyFor = (point: FloorPoint) => {
    const col = Math.round((point.x - room.left) / cell)
    const row = Math.round((point.z - room.back) / cell)
    let best = -1, distance = Infinity
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (col + dx < 0 || col + dx >= columns || row + dz < 0 || row + dz >= rows) continue
        const key = (row + dz) * columns + col + dx
        const candidate = at(key)
        const gap = Math.hypot(candidate.x - point.x, candidate.z - point.z)
        if (gap < distance && isWalkable(candidate)) { best = key; distance = gap }
      }
    }
    return best
  }
  if (!isWalkable(end)) return []
  const origin = keyFor(start), target = keyFor(end)
  if (origin < 0 || target < 0) return []
  const parents = new Int32Array(columns * rows).fill(-1)
  const frontier = [origin]
  parents[origin] = origin
  for (let i = 0; i < frontier.length && parents[target] < 0; i++) {
    const key = frontier[i]
    const adjacent = [key - columns, key + columns]
    if (key % columns > 0) adjacent.push(key - 1)
    if (key % columns < columns - 1) adjacent.push(key + 1)
    for (const near of adjacent) {
      if (near < 0 || near >= parents.length || parents[near] >= 0 || !isWalkable(at(near))) continue
      parents[near] = key
      frontier.push(near)
    }
  }
  if (parents[target] < 0) return []
  const path = [end]
  for (let key = target; key !== origin; key = parents[key]) path.push(at(key))
  path.reverse()
  const clear = (a: FloorPoint, b: FloorPoint) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08)
    for (let i = 1; i <= steps; i++) {
      if (!isWalkable({ x: a.x + (b.x - a.x) * i / steps, z: a.z + (b.z - a.z) * i / steps })) return false
    }
    return true
  }
  const waypoints: FloorPoint[] = []
  let last = start
  for (let i = 0; i < path.length; i++) {
    while (i + 1 < path.length && clear(last, path[i + 1])) i++
    last = path[i]
    waypoints.push(last)
  }
  return waypoints
}
