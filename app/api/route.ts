import { sql } from '../../db'
import { readPrivateFile, removePrivateFile, writePrivateFile } from '../../lib/private-files'
import { getAviraUser, isSameOriginWrite } from '../auth'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }
const fail = (status = 400) => new Response(null, { status, headers })

export async function GET(req: Request) {
  const user = await getAviraUser()
  if (!user) return fail(401)
  const id = new URL(req.url).searchParams.get('id')
  if (id !== null) {
    if (!/^[a-f0-9-]{36}$/i.test(id)) return fail(404)
    const ownsRecord = sql.prepare('SELECT id FROM records WHERE id=? AND owner=?').bind(id, user.userId).first()
    if (!ownsRecord) return fail(404)
    const bytes = await readPrivateFile(user.userId, id)
    return bytes ? new Response(new Uint8Array(bytes), {
      headers: { ...headers, 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' },
    }) : fail(404)
  }
  const rows = sql.prepare("SELECT id,kind,payload,created FROM records WHERE owner=? AND kind NOT LIKE 'address:%' ORDER BY created DESC LIMIT 300")
    .bind(user.userId).all()
  return Response.json(rows.results, { headers })
}

export async function POST(req: Request) {
  const user = await getAviraUser()
  if (!user) return fail(401)
  if (req.headers.get('x-avira') !== '1' || !isSameOriginWrite(req)) return fail(403)

  const form = await req.formData().catch(() => null)
  if (!form) return fail()
  const kind = String(form.get('kind'))
  const payload = String(form.get('payload'))
  const file = form.get('file')
  if (!['order', 'listing', 'offer', 'idea'].includes(kind) || payload.length > 16000) return fail()
  try {
    if (!Array.isArray(JSON.parse(payload))) return fail()
  } catch { return fail() }

  const id = crypto.randomUUID()
  if (file instanceof File) {
    if (file.size < 4 || file.size > 5_000_000 || file.type !== 'image/jpeg') return fail()
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (bytes[0] !== 255 || bytes[1] !== 216) return fail()
    await writePrivateFile(user.userId, id, bytes)
  }
  try {
    sql.prepare('INSERT INTO records VALUES (?,?,?,?,?)').bind(id, user.userId, kind, payload, Date.now()).run()
  } catch (error) {
    if (file instanceof File) await removePrivateFile(user.userId, id)
    throw error
  }
  return Response.json({ id }, { headers })
}
