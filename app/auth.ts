import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import * as oidc from 'openid-client'
import { getDb } from '../db'

export const sessionCookie = '__Host-avira-session'
export const loginCookie = '__Host-avira-login'
export const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/' }
export const sessionSeconds = 8 * 60 * 60
export const loginSeconds = 10 * 60

export const opaqueToken = () => randomBytes(32).toString('base64url')
export const hash = (text: string) => createHash('sha256').update(text).digest('hex')
const tokenPattern = /^[A-Za-z0-9_-]{43}$/

export function getOrigin() {
  const value = new URL(process.env.AVIRA_PUBLIC_ORIGIN ?? '')
  if (value.protocol !== 'https:' || value.username || value.password || value.origin !== value.href.slice(0, -1)) {
    throw new Error('AVIRA_PUBLIC_ORIGIN must be an HTTPS origin')
  }
  return value.origin
}

export function safeReturnTo(value: string | null) {
  if (!value?.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/'
  const url = new URL(value, 'https://avira.invalid')
  if (url.origin !== 'https://avira.invalid' || url.pathname.startsWith('/auth/')) return '/'
  return url.pathname + url.search + url.hash
}

export function isSameOriginWrite(request: Request) {
  return request.headers.get('origin') === getOrigin()
}

function allowsIdentity(issuer: string, subject: string) {
  if (!issuer || issuer !== process.env.AVIRA_OIDC_ISSUER || !subject) return false
  const list: unknown = JSON.parse(process.env.AVIRA_OIDC_ALLOWED_SUBJECTS ?? '[]')
  return Array.isArray(list) && list.includes(subject)
}

let provider: Promise<oidc.Configuration> | undefined

export function getProvider() {
  if (provider) return provider
  const issuer = process.env.AVIRA_OIDC_ISSUER
  const id = process.env.AVIRA_OIDC_CLIENT_ID
  const secret = process.env.AVIRA_OIDC_CLIENT_SECRET
  if (!issuer || !id || !secret) throw new Error('OIDC credentials are missing')
  const issuerUrl = new URL(issuer)
  if (issuerUrl.protocol !== 'https:' || issuerUrl.username || issuerUrl.password || issuerUrl.search || issuerUrl.hash) {
    throw new Error('OIDC issuer must be an HTTPS issuer URL')
  }
  const method = process.env.AVIRA_OIDC_TOKEN_AUTH ?? 'client_secret_basic'
  if (method !== 'client_secret_basic' && method !== 'client_secret_post') throw new Error('Unsupported token auth method')
  const auth = method === 'client_secret_post' ? oidc.ClientSecretPost(secret) : oidc.ClientSecretBasic(secret)
  provider = oidc.discovery(issuerUrl, id, { client_secret: secret, token_endpoint_auth_method: method }, auth, {
    execute: [oidc.enableNonRepudiationChecks],
  }).then(config => {
    if (config.serverMetadata().issuer !== issuer) throw new Error('OIDC issuer mismatch')
    return config
  }).catch(error => {
    provider = undefined
    throw error
  })
  return provider
}

export async function getAviraUser() {
  const token = (await cookies()).get(sessionCookie)?.value
  if (!token || !tokenPattern.test(token)) return null
  const row = getDb().prepare('SELECT issuer,subject FROM avira_session WHERE token_hash=? AND expires>?')
    .get(hash(token), Date.now()) as { issuer: string; subject: string } | undefined
  if (!row || !allowsIdentity(row.issuer, row.subject)) return null
  return { userId: hash(JSON.stringify([row.issuer, row.subject])) }
}

export function issueSession(issuer: string, subject: string) {
  if (!allowsIdentity(issuer, subject)) return null
  const db = getDb()
  db.prepare('DELETE FROM avira_session WHERE expires<=?').run(Date.now())
  const token = opaqueToken()
  db.prepare('INSERT INTO avira_session VALUES (?,?,?,?)').run(hash(token), issuer, subject, Date.now() + sessionSeconds * 1000)
  return token
}

// Photo-only visitors never get a pilot session or access to pilot APIs.
export function issueInteriorSession(issuer: string, subject: string) {
  if (!issuer || issuer !== process.env.AVIRA_OIDC_ISSUER || !subject) return null
  const db = getDb()
  db.prepare('DELETE FROM interior_session WHERE expires<=?').run(Date.now())
  const token = opaqueToken()
  db.prepare('INSERT INTO interior_session VALUES (?,?,?)')
    .run(hash(token), hash(JSON.stringify([issuer, subject])), Date.now() + sessionSeconds * 1000)
  return token
}

export async function interiorOwner() {
  const user = await getAviraUser()
  if (user) return user.userId
  const token = (await cookies()).get(sessionCookie)?.value
  if (!token || !tokenPattern.test(token)) return null
  const row = getDb().prepare('SELECT owner FROM interior_session WHERE token_hash=? AND expires>?')
    .get(hash(token), Date.now()) as { owner: string } | undefined
  return row?.owner ?? null
}

export function revokeSession(token: string | undefined) {
  if (token && tokenPattern.test(token)) {
    getDb().prepare('DELETE FROM avira_session WHERE token_hash=?').run(hash(token))
    getDb().prepare('DELETE FROM interior_session WHERE token_hash=?').run(hash(token))
  }
}

export type LoginAttempt = { state: string; nonce: string; verifier: string; return_to: string }

export function recordLogin(browser: string, attempt: LoginAttempt) {
  const db = getDb()
  db.prepare('DELETE FROM avira_login_attempt WHERE expires<=?').run(Date.now())
  db.prepare('INSERT INTO avira_login_attempt VALUES (?,?,?,?,?,?)')
    .run(hash(browser), attempt.state, attempt.nonce, attempt.verifier, attempt.return_to, Date.now() + loginSeconds * 1000)
}

export function consumeLogin(browser: string | undefined, state: string | null) {
  if (!browser || !tokenPattern.test(browser) || !state) return null
  return (getDb().prepare('DELETE FROM avira_login_attempt WHERE browser_hash=? AND state=? AND expires>? RETURNING state,nonce,verifier,return_to')
    .get(hash(browser), state, Date.now()) as LoginAttempt | undefined) ?? null
}
