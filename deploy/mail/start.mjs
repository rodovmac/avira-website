import { PublicClientApplication } from '@azure/msal-node'
import { setTimeout as wait } from 'node:timers/promises'
import { mailbox, sync } from './support.mjs'
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { join, isAbsolute } from 'node:path'

const clientId = process.env.AVIRA_MS_CLIENT_ID
const key = process.env.AVIRA_MAIL_BRIDGE
const dir = process.env.AVIRA_MAIL_STATE
const allowSend = process.env.AVIRA_MAIL_REPLIES === '1'
if (
  !process.stdout.isTTY ||
  !dir ||
  !isAbsolute(dir) ||
  !clientId ||
  !(key?.length >= 32)
)
  throw Error(
    'Run in a private console with AVIRA_MS_CLIENT_ID, AVIRA_MAIL_STATE and AVIRA_MAIL_BRIDGE configured',
  )
await mkdir(dir, { recursive: true, mode: 0o700 })
const file = join(dir, 'cursor.json')
let since
try {
  since = JSON.parse(await readFile(file, 'utf8')).since
} catch (e) {
  if (e.code !== 'ENOENT') throw e
  since = new Date().toISOString()
  await writeFile(file, JSON.stringify({ since }), { flag: 'wx', mode: 0o600 })
}
const app = new PublicClientApplication({
  auth: { clientId, authority: 'https://login.microsoftonline.com/consumers' },
})
const scopes = ['User.Read', 'Mail.Read', ...(allowSend ? ['Mail.Send'] : [])]
async function run() {
  console.log('AVIRA · ' + mailbox)
  const login = await app.acquireTokenByDeviceCode({
    scopes,
    deviceCodeCallback: (r) => console.log(r.message),
  })
  if (!login?.account) throw Error('Authorization missing')
  async function request(url, data) {
    const { accessToken } = await app.acquireTokenSilent({
      account: login.account,
      scopes,
    })
    const response = await fetch(url, {
      method: data ? 'POST' : 'GET',
      redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + accessToken,
        Prefer: 'outlook.body-content-type="text", IdType="ImmutableId"',
        'Content-Type': 'application/json',
      },
      body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) throw Error('Mailbox unavailable')
    if (!data) return response.json()
  }
  async function exchange(input) {
    const response = await fetch('http://127.0.0.1:3010/api/launch', {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) throw Error('AVIRA unavailable')
    return response.json()
  }
  let failures = 0
  while (true) {
    try {
      const end = await sync({ request, exchange, since, allowSend })
      since =
        new Date(Date.parse(end) - 60000).toISOString() > since
          ? new Date(Date.parse(end) - 60000).toISOString()
          : since
      await writeFile(file + '.tmp', JSON.stringify({ since }), { mode: 0o600 })
      await rename(file + '.tmp', file)
      console.log('AVIRA · Outlook synchronized', end)
      failures = 0
    } catch {
      console.error('AVIRA · mail exchange failed')
      if (++failures >= 5) throw Error('Stopped')
    }
    await wait(60000)
  }
}
run().catch(() => {
  console.error('AVIRA · check the selected account, server and consent.')
  process.exitCode = 1
})
