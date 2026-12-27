import { NextResponse } from 'next/server'
import * as oidc from 'openid-client'
import { cookieOptions, getOrigin, getProvider, loginCookie, loginSeconds, opaqueToken, recordLogin, safeReturnTo } from '../../auth'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    const config = await getProvider()
    const verifier = oidc.randomPKCECodeVerifier()
    const attempt = {
      verifier,
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      return_to: safeReturnTo(new URL(req.url).searchParams.get('return_to')),
    }
    const location = oidc.buildAuthorizationUrl(config, {
      redirect_uri: getOrigin() + '/auth/callback',
      scope: attempt.return_to === '/?artist=1' ? 'openid' : 'openid profile',
      response_type: 'code',
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
      state: attempt.state,
      nonce: attempt.nonce,
    })
    const token = opaqueToken()
    recordLogin(token, attempt)
    const response = NextResponse.redirect(location, { headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
    response.cookies.set(loginCookie, token, { ...cookieOptions, maxAge: loginSeconds })
    return response
  } catch {
    return new Response('Avira sign-in is temporarily unavailable.', { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
