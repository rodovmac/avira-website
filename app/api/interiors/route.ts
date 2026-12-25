import sharp from 'sharp'
import { getDb } from '../../../db'
import { interiorOwner, isSameOriginWrite } from '../../auth'

export const dynamic = 'force-dynamic'
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
}
const fail = (status: number) => new Response(null, { status, headers })
const valid = /^[a-f0-9-]{36}$/
const writable = (req: Request) =>
  isSameOriginWrite(req) && req.headers.get('x-avira') === '1'
let decoding = 0

export async function GET(req: Request) {
  const owner = await interiorOwner()
  if (!owner) return fail(401)
  const id = new URL(req.url).searchParams.get('id')
  if (id === null) {
    const rows = getDb()
      .prepare(
        'SELECT id,created FROM interiors WHERE owner=? ORDER BY created DESC',
      )
      .all(owner)
    return Response.json(rows, { headers })
  }
  if (!valid.test(id)) return fail(404)
  const row = getDb()
    .prepare('SELECT photo FROM interiors WHERE owner=? AND id=?')
    .get(owner, id)
  if (!row) return fail(404)
  return new Response(new Uint8Array(row.photo as Uint8Array), {
    headers: { ...headers, 'Content-Type': 'image/jpeg' },
  })
}

export async function POST(req: Request) {
  if (!writable(req)) return fail(403)
  const owner = await interiorOwner()
  if (!owner) return fail(401)
  const size = Number(req.headers.get('content-length'))
  if (
    !(size > 0 && size <= 5000000) ||
    req.headers.get('content-type') !== 'image/jpeg'
  )
    return fail(415)
  if (decoding >= 2) return fail(429)
  let photo: Buffer
  decoding++
  try {
    const image = sharp(Buffer.from(await req.arrayBuffer()), {
      limitInputPixels: 4000000,
    })
    if ((await image.metadata()).format !== 'jpeg') return fail(415)
    photo = await image
      .rotate()
      .resize(1800, 1800, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer()
  } catch {
    return fail(415)
  } finally {
    decoding--
  }
  const id = crypto.randomUUID()
  const saved = getDb()
    .prepare(
      'INSERT INTO interiors (id,owner,created,photo) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM interiors WHERE owner=?)<10',
    )
    .run(id, owner, Date.now(), photo, owner)
  return saved.changes
    ? Response.json({ id }, { headers, status: 201 })
    : fail(409)
}

export async function DELETE(req: Request) {
  if (!writable(req)) return fail(403)
  const owner = await interiorOwner()
  if (!owner) return fail(401)
  const id = new URL(req.url).searchParams.get('id')
  if (!id || !valid.test(id)) return fail(404)
  const removed = getDb()
    .prepare('DELETE FROM interiors WHERE id=? AND owner=?')
    .run(id, owner)
  return fail(removed.changes ? 204 : 404)
}
