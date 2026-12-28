import { randomBytes } from 'node:crypto'
import { after } from 'next/server'
import { interiorOwner, isSameOriginWrite } from '../../auth'

// The phone can only write to a single media slot. Only the signed-in
// desktop can retrieve a file reference and add it to a private draft.
const rooms = new Map()
const ttl = 10 * 60 * 1000
const token = () => randomBytes(32).toString('hex')
const reply = (data = {}, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  })
const expired = () => reply({}, 410)
function close(room) {
  clearTimeout(room.timer)
  rooms.delete(room.writer)
}
function renew(room) {
  clearTimeout(room.timer)
  room.until = Date.now() + ttl
  room.timer = setTimeout(() => close(room), ttl)
  room.timer.unref()
}
function desk(owner, body) {
  const bridge = process.env.AVIRA_ADMIN_BRIDGE
  if (!bridge || bridge.length < 32) throw Error()
  return fetch(
    'http://127.0.0.1:' +
      (process.env.AVIRA_ARTIST_PORT || '3011') +
      '/internal/desk' +
      (body ? '' : '?identity=1'),
    {
      method: body ? 'POST' : 'GET',
      headers: { authorization: 'Bearer ' + bridge, 'x-owner': owner },
      body,
      redirect: 'error',
      cache: 'no-store',
    },
  )
}
async function store(room, body, end) {
  try {
    const res = await desk(room.owner, body)
    if (!res.ok) {
      room.error = res.status
      return
    }
    const result = await res.json()
    if (end) {
      if (!result.file) throw Error()
      room.file = result.file
    } else {
      if (!result.token) throw Error()
      room.token = result.token
    }
  } catch {
    room.error = 503
  } finally {
    room.busy = false
  }
}
export async function POST(req) {
  if (!isSameOriginWrite(req) || req.headers.get('x-avira') !== '1')
    return reply({}, 403)
  const op = req.headers.get('x-transfer')
  const key = req.headers.get('x-key')
  if (op === 'portrait' || op === 'video') {
    const owner = await interiorOwner()
    if (!owner) return reply({}, 401)
    if (
      rooms.size >= 100 ||
      [...rooms.values()].filter((x) => x.owner === owner).length >= 6
    )
      return reply({}, 429)
    const response = await desk(owner)
    if (!response.ok || !(await response.json()).artist) return reply({}, 403)
    const room = {
      owner,
      writer: token(),
      reader: token(),
      kind: op,
      offset: 0,
      token: '',
    }
    rooms.set(room.writer, room)
    renew(room)
    return reply({ reader: room.reader, writer: room.writer })
  }
  if (!/^[a-f0-9]{64}$/.test(key || '')) return expired()
  const read = op === 'poll' || op === 'close'
  const room = read
    ? [...rooms.values()].find((x) => x.reader === key)
    : rooms.get(key)
  if (!room || room.until <= Date.now()) return expired()
  if (read) {
    if ((await interiorOwner()) !== room.owner) return reply({}, 403)
    if (op === 'close') {
      close(room)
      return reply()
    }
  }
  if (read || op === 'status') {
    if (!read) room.connected = true
    return reply({
      kind: room.kind,
      connected: !!room.connected,
      done: !!room.file,
      error: room.error,
      processing: room.busy && room.offset === room.size,
      offset: room.offset,
      size: room.size,
      ...(read ? { file: room.file } : {}),
    })
  }
  if (op !== 'part' || room.busy || room.error || room.file)
    return reply({}, 409)
  const video = room.kind === 'video'
  const length = Number(req.headers.get('content-length'))
  const size = Number(req.headers.get('x-size'))
  const offset = Number(req.headers.get('x-offset'))
  if (
    !Number.isInteger(length) ||
    length < 1 ||
    length > (video ? 3000000 : 5000000) ||
    !Number.isInteger(size) ||
    size > (video ? 104857600 : 5000000) ||
    offset !== room.offset ||
    offset + length > size ||
    (room.size && size !== room.size) ||
    (!video && size !== length) ||
    (video && length !== Math.min(3000000, size - offset))
  )
    return reply({}, 400)
  room.busy = true
  room.size = size
  try {
    const bytes = await req.arrayBuffer()
    if (bytes.byteLength !== length || !rooms.has(room.writer)) throw Error()
    const form = new FormData()
    form.set('op', video ? 'video' : 'image')
    form.set('id', 'profile')
    if (video) {
      form.set('offset', String(offset))
      form.set('size', String(size))
      form.set('token', room.token)
      form.set('part', new Blob([bytes]), 'part.bin')
    } else {
      const header = new Uint8Array(bytes)
      if (header[0] !== 255 || header[1] !== 216) throw Error()
      form.set(
        'file',
        new Blob([bytes], { type: 'image/jpeg' }),
        'portrait.jpg',
      )
    }
    room.offset += length
    renew(room)
    // Normalization can take longer than the public HTTP timeout.
    if (room.offset === size) after(() => store(room, form, true))
    else await store(room, form, false)
    return room.error ? reply({}, room.error) : reply({ offset: room.offset })
  } catch {
    room.busy = false
    room.error = 400
    return reply({}, 400)
  }
}
