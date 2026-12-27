import { randomBytes, randomInt } from 'node:crypto'
import sharp from 'sharp'
import { interiorOwner, isSameOriginWrite } from '../../auth'

// One Node service. Keep photos out of persistent storage, logs and backups.
const rooms = new Map()
const delivered = new Set()
let pairUntil = 0,
  pairs = 0
const ttl = 600000
const token = () => randomBytes(32).toString('hex')
const headers = { 'Cache-Control': 'private, no-store' }
const reply = (data = {}, status = 200) =>
  Response.json(data, { status, headers })
let windowEnd = 0,
  starts = 0,
  decoding = 0
function close(room) {
  clearTimeout(room.timer)
  rooms.delete(room.reader)
  room.photo = null
}
export async function POST(req) {
  if (!isSameOriginWrite(req) || req.headers.get('x-avira') !== '1')
    return reply({}, 403)
  const op = req.headers.get('x-wall-action')
  const key = req.headers.get('x-wall-key')
  if (op === 'startArtwork' && !(await interiorOwner())) return reply({}, 401)
  if (op === 'start' || op === 'startArtwork') {
    if (Date.now() >= windowEnd) {
      windowEnd = Date.now() + 60000
      starts = 0
    }
    if (++starts > 60 || rooms.size >= 120) return reply({}, 429)
    let pin
    do {
      pin = String(randomInt(1000000000, 10000000000))
    } while ([...rooms.values()].some((r) => r.pin === pin))
    const room = {
      pin,
      writer: token(),
      reader: token(),
      until: Date.now() + ttl,
    }
    room.timer = setTimeout(() => close(room), ttl)
    room.timer.unref()
    rooms.set(room.reader, room)
    return reply({ pin, writer: room.writer, reader: room.reader })
  }
  if (op === 'pair') {
    if (Date.now() >= pairUntil) {
      pairs = 0
      pairUntil = Date.now() + 60000
    }
    if (++pairs > 60) return reply({}, 429)
    if (!key || !/^\d{10}$/.test(key)) return reply({}, 400)
    const r = [...rooms.values()].find((r) => r.pin === key)
    if (!r || r.photo || r.busy || Date.now() >= r.until) return reply({}, 410)
    r.connected = true
    return reply({ writer: r.writer, pin: r.pin })
  }
  if (!key || !/^[a-f0-9]{64}$/.test(key)) return reply({}, 400)
  if (op === 'connect' || op === 'status') {
    if (op === 'status' && delivered.has(key)) return reply({ received: true })
    const r = [...rooms.values()].find((r) => r.writer === key)
    if (!r || Date.now() >= r.until) return reply({}, 410)
    r.connected = true
    return reply({ pin: r.pin, pending: !!r.photo })
  }
  if (op === 'upload') {
    const room = Array.from(rooms.values()).find((r) => r.writer === key)
    if (!room || room.busy || room.photo || Date.now() >= room.until)
      return reply({}, 410)
    const size = Number(req.headers.get('content-length'))
    if (
      req.headers.get('content-type') !== 'image/jpeg' ||
      !(size > 0 && size <= 5000000)
    )
      return reply({}, 415)
    if (
      decoding >= 2 ||
      Array.from(rooms.values()).filter((r) => r.photo).length >= 16
    )
      return reply({}, 429)
    room.busy = true
    decoding++
    try {
      const bytes = Buffer.from(await req.arrayBuffer())
      if (bytes.length !== size || bytes[0] !== 255 || bytes[1] !== 216)
        return reply({}, 415)
      const photo = await sharp(bytes, { limitInputPixels: 4000000 })
        .rotate()
        .resize(1800, 1800, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 88 })
        .toBuffer()
      if (!rooms.has(room.reader) || Date.now() >= room.until)
        return reply({}, 410)
      room.photo = photo
      return reply()
    } catch {
      return reply({}, 415)
    } finally {
      room.busy = false
      decoding--
    }
  }
  const room = rooms.get(key)
  if (!room || Date.now() >= room.until) return reply({}, 410)
  if (op === 'received' && room.photo) {
    const writer = room.writer
    delivered.add(writer)
    setTimeout(() => delivered.delete(writer), 120000).unref()
    close(room)
    return reply()
  }
  if (op === 'close') {
    close(room)
    return reply()
  }
  if (op !== 'poll') return reply({}, 400)
  return room.photo
    ? new Response(room.photo, {
        headers: { ...headers, 'Content-Type': 'image/jpeg' },
      })
    : reply({ connected: !!room.connected })
}
