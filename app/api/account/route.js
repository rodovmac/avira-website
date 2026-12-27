import { NextResponse } from 'next/server'
import { getDb } from '../../../db'
import {
  accounts,
  credentials,
  profile,
  recent,
  setName,
} from '../../../lib/account.mjs'
import {
  interiorOwner,
  sessionCookie,
  sessionSeconds,
  cookieOptions,
  isSameOriginWrite,
  hash,
  opaqueToken,
} from '../../auth'
export const dynamic = 'force-dynamic'
const reply = (value, status = 200) =>
  NextResponse.json(value, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  })
const key = (req) => hash(req.cookies.get(sessionCookie)?.value || '')
export async function GET(req) {
  const owner = await interiorOwner()
  if (!owner) return reply(null, 401)
  const db = accounts(getDb())
  const person = profile(db, owner)
  // Older logins used openid without profile. Reuse the named artist's own
  // record, but never treat a public alias as the account holder's name.
  const bridge = process.env.AVIRA_ADMIN_BRIDGE
  if (!person.name && bridge?.length >= 32) {
    try {
      const response = await fetch(
        'http://127.0.0.1:' +
          (process.env.AVIRA_ARTIST_PORT || '3011') +
          '/internal/artist',
        {
          headers: { authorization: 'Bearer ' + bridge, 'x-owner': owner },
          signal: AbortSignal.timeout(2500),
          cache: 'no-store',
          redirect: 'error',
        },
      )
      if (response.ok) {
        const { artist } = await response.json()
        if (artist?.mode === 'named') person.name = artist.name
      }
    } catch {
      // If the artist service is offline, the owner can enter their name.
    }
  }
  return reply({
    ...person,
    session: hash('display:' + key(req)).slice(0, 24),
    recent: recent(db, key(req), owner),
  })
}
export async function POST(req) {
  if (
    !isSameOriginWrite(req) ||
    req.headers.get('x-avira') !== '1' ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return reply(null, 403)
  if (
    !(
      Number(req.headers.get('content-length')) > 0 &&
      Number(req.headers.get('content-length')) <= 4096
    )
  )
    return reply(null, 413)
  const input = await req.json().catch(() => null)
  if (!input?.op) return reply(null, 400)
  const db = accounts(getDb()),
    owner = await interiorOwner()
  if (input.op === 'name') {
    if (!owner) return reply(null, 401)
    return setName(db, owner, input.lang, input.name)
      ? reply(profile(db, owner))
      : reply(null, 400)
  }
  const result = await credentials(
    db,
    input,
    owner,
    key(req),
    req.headers.get('x-forwarded-for')?.split(',').pop()?.trim() || 'local',
  )
  if (result.status !== 200) return reply(null, result.status)
  const response = reply({ ok: true })
  if (input.op !== 'setup') {
    // Password sessions have the same scope as regular gallery visitors, never pilot privileges.
    const token = opaqueToken()
    db.prepare('DELETE FROM interior_session WHERE expires<=?').run(Date.now())
    db.prepare('INSERT INTO interior_session VALUES(?,?,?)').run(
      hash(token),
      result.owner,
      Date.now() + sessionSeconds * 1000,
    )
    response.cookies.set(sessionCookie, token, {
      ...cookieOptions,
      maxAge: sessionSeconds,
    })
  }
  return response
}
