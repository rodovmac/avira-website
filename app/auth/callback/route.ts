import { NextRequest, NextResponse } from 'next/server'
import * as oidc from 'openid-client'
import { getDb } from '../../../db'
import { rememberGoogle } from '../../../lib/account.mjs'
import { hash, consumeLogin, cookieOptions, getOrigin, getProvider, issueInteriorSession, issueSession, loginCookie, revokeSession, sessionCookie, sessionSeconds } from '../../auth'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }

export async function GET(req: NextRequest) {
  try {
    const supplied = new URL(req.url)
    const attempt = consumeLogin(req.cookies.get(loginCookie)?.value, supplied.searchParams.get('state'))
    if (!attempt) return new Response('Invalid or expired sign-in. Return to Avira and try again.', { status: 400, headers })

    const url = new URL('/auth/callback' + supplied.search, getOrigin())
    const config = await getProvider()
    const tokens = await oidc.authorizationCodeGrant(config, url, {
      expectedState: attempt.state, expectedNonce: attempt.nonce, pkceCodeVerifier: attempt.verifier,
    })
    const claims = tokens.claims()
    const allowVisitor = attempt.return_to === '/?resale=1' || attempt.return_to === '/?artist=1' || attempt.return_to === '/?interiors=account' || attempt.return_to === '/?interiors=return'
    const token = claims && (issueSession(claims.iss, claims.sub) ??
      (allowVisitor ? issueInteriorSession(claims.iss, claims.sub) : null))
    if (!claims || !token) return new Response('This account is not on the Avira pilot allowlist.', { status: 403, headers })
    const fullName = [claims.given_name,claims.family_name].filter(x=>typeof x==='string').join(' ')
    rememberGoogle(getDb(),hash(JSON.stringify([claims.iss,claims.sub])),hash(token),fullName || String(claims.name || ''))
    revokeSession(req.cookies.get(sessionCookie)?.value)
    const response = NextResponse.redirect(new URL(attempt.return_to, getOrigin()), { headers })
    response.cookies.set(sessionCookie, token, { ...cookieOptions, maxAge: sessionSeconds })
    response.cookies.set(loginCookie, '', { ...cookieOptions, maxAge: 0 })
    return response
  } catch {
    return new Response('Sign-in was rejected. Return to Avira and try again.', { status: 400, headers })
  }
}
