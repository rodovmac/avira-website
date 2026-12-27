import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '../../../db'
import { accounts } from '../../../lib/account.mjs'
import { hash, loginCookie, cookieOptions, getOrigin, isSameOriginWrite, revokeSession, sessionCookie } from '../../auth'

export const dynamic = 'force-dynamic'

// A restored browser tab may revisit this URL via GET. Never sign out on GET.
export function GET(){
  return NextResponse.redirect(new URL('/?interiors=account',getOrigin()),{headers:{'Cache-Control':'no-store'}})
}

export async function POST(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' }
  if (!isSameOriginWrite(req)) return new Response(null, { status: 403, headers })
  revokeSession(req.cookies.get(sessionCookie)?.value)
  const db=accounts(getDb())
  db.prepare('DELETE FROM account_recent WHERE token=?').run(hash(req.cookies.get(sessionCookie)?.value||''))
  db.prepare('DELETE FROM avira_login_attempt WHERE browser_hash=?').run(hash(req.cookies.get(loginCookie)?.value||''))
  const response = req.headers.get('x-avira')==='1' ? NextResponse.json({ok:true},{headers}) : NextResponse.redirect(new URL('/', getOrigin()), { status: 303, headers })
  response.cookies.set(loginCookie, '', { ...cookieOptions, maxAge: 0 })
  response.cookies.set(sessionCookie, '', { ...cookieOptions, maxAge: 0 })
  return response
}
