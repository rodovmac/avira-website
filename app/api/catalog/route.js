export const dynamic = 'force-dynamic'

export async function GET(request) {
  const watch = new URL(request.url).searchParams.get('watch')
  if (
    watch &&
    (!/^[a-f0-9-]{36}$/.test(watch) ||
      request.headers.get('sec-fetch-dest') !== 'video' ||
      request.headers.get('sec-fetch-site') !== 'same-origin')
  )
    return new Response(null, { status: 403 })
  const key = process.env.AVIRA_ADMIN_BRIDGE
  const headers = { 'Cache-Control': 'no-store' }
  const unavailable = () => Response.json([], { headers, status: 503 })
  if (!key || key.length < 32) return unavailable()
  try {
    const response = await fetch(
      'http://127.0.0.1:' +
        (process.env.AVIRA_ARTIST_PORT || '3011') +
        '/internal/catalog' +
        (watch
          ? '?watch=' +
            watch +
            '&lang=' +
            encodeURIComponent(
              new URL(request.url).searchParams.get('lang') || '',
            )
          : (new URL(request.url).searchParams.get('profiles') === '1'
              ? '?profiles=1&lang='
              : '?lang=') +
            encodeURIComponent(
              new URL(request.url).searchParams.get('lang') || '',
            )),
      {
        headers: {
          authorization: 'Bearer ' + key,
          ...(watch && request.headers.has('range')
            ? { range: request.headers.get('range') }
            : {}),
        },
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
      },
    )
    if (watch) {
      const out = new Headers({
        ...headers,
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Content-Type-Options': 'nosniff',
      })
      for (const k of [
        'content-range',
        'accept-ranges',
        'content-length',
        'content-type',
      ])
        if (response.headers.has(k)) out.set(k, response.headers.get(k))
      return new Response(response.ok ? response.body : null, {
        status: response.status,
        headers: out,
      })
    }
    if (!response.ok) return unavailable()
    return Response.json(await response.json(), { headers })
  } catch {
    return unavailable()
  }
}
