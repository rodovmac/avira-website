import { sql } from '../../../db'
import { getAviraUser, isSameOriginWrite } from '../../auth'
import { addressRoles, normalizeAddress } from '../../../lib/delivery'

export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'private, no-store' }
const response = (status: number) => new Response(null, { status, headers })
const json = (body: unknown) => Response.json(body, { headers })

export async function GET() {
  const user = await getAviraUser()
  if (!user) return response(401)

  const rows = await sql.prepare(
    "SELECT kind, payload FROM records WHERE owner = ? AND kind IN ('address:buyer', 'address:artist')",
  ).bind(user.userId).all<{ kind: string; payload: string }>()

  const addresses: Record<string, unknown> = {}
  for (const row of rows.results) {
    addresses[row.kind.slice('address:'.length)] = normalizeAddress(JSON.parse(row.payload))
  }
  return json(addresses)
}

export async function PUT(req: Request) {
  const user = await getAviraUser()
  if (!user) return response(401)
  if (req.headers.get('x-avira') !== '1' || !isSameOriginWrite(req)) return response(403)

  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  const role = addressRoles.find(value => value === body?.role)
  if (!role) return response(400)

  const address = body?.address === null ? null : normalizeAddress(body?.address)
  if (body?.address !== null && address === null) return response(400)

  const kind = 'address:' + role
  if (address === null) {
    await sql.prepare('DELETE FROM records WHERE owner = ? AND kind = ?').bind(user.userId, kind).run()
  } else {
    await sql.prepare(
      'INSERT INTO records (id, owner, kind, payload, created) VALUES (?, ?, ?, ?, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, created = excluded.created ' +
      'WHERE records.owner = excluded.owner AND records.kind = excluded.kind',
    ).bind(kind + ':' + user.userId, user.userId, kind, JSON.stringify(address), Date.now()).run()
  }
  return json({ address })
}
