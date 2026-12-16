import { getDb } from '../../../db'

export const dynamic = 'force-dynamic'

export function GET() {
  const headers = { 'Cache-Control': 'no-store' }
  try {
    getDb().prepare('SELECT count(*) FROM records').get()
    getDb().prepare('SELECT count(*) FROM avira_session').get()
    return Response.json({ ok: true }, { headers })
  } catch {
    return Response.json({ ok: false }, { status: 503, headers })
  }
}
