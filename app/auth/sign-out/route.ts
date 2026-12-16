import { NextRequest, NextResponse } from 'next/server'
import { cookieOptions, getOrigin, isSameOriginWrite, revokeSession, sessionCookie } from '../../auth'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' }
  if (!isSameOriginWrite(req)) return new Response(null, { status: 403, headers })
  revokeSession(req.cookies.get(sessionCookie)?.value)
  const response = NextResponse.redirect(new URL('/', getOrigin()), { status: 303, headers })
  response.cookies.set(sessionCookie, '', { ...cookieOptions, maxAge: 0 })
  return response
}
