export const dynamic = 'force-dynamic'

export async function GET() {
  const key = process.env.AVIRA_ADMIN_BRIDGE
  const headers = { 'Cache-Control': 'no-store' }
  const unavailable = () => Response.json([], { headers, status: 503 })
  if (!key || key.length < 32) return unavailable()
  try {
    const response = await fetch(
      'http://127.0.0.1:' +
        (process.env.AVIRA_ARTIST_PORT || '3011') +
        '/internal/catalog',
      {
        headers: { authorization: 'Bearer ' + key },
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
      },
    )
    if (!response.ok) return unavailable()
    return Response.json(await response.json(), { headers })
  } catch {
    return unavailable()
  }
}
