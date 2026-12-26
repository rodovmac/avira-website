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

export function artworkStop(index: number, artworkAspect: number, verticalFov: number, viewportAspect: number): FloorPoint {
  const painting = paintingPosition(index)
  const { width, height } = paintingSize(artworkAspect)
  const halfHeight = Math.tan(verticalFov * Math.PI / 360)
  const distance = Math.min(4.8, Math.max(.9, (height + .12) / (1.52 * halfHeight),
    (width + .12) / (1.64 * halfHeight * Math.max(.25, viewportAspect))))
  const at = (depth: number) => ({
    x: painting.x + Math.sin(painting.rotation) * depth,
    z: painting.z + Math.cos(painting.rotation) * depth,
  })
  return [distance, distance + .3, distance + .65, 2.1, 3.8].map(at).find(canWalk) ?? at(2.1)
}

export function turnBetween(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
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
