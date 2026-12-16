export const dynamic = 'force-dynamic'

export function GET() {
  const number = process.env.AVIRA_WHATSAPP_NUMBER ?? ''
  const works = (process.env.AVIRA_WHATSAPP_WORKS ?? '').split(',').map(value => value.trim())
  const links: Record<string, string> = {}
  if (/^[1-9]\d{7,14}$/.test(number)) {
    for (const id of works) {
      if (/^[0-8]$/.test(id)) links[id] = `https://wa.me/${number}?text=${encodeURIComponent(`AVIRA ART-${id}\n`)}`
    }
  }
  return Response.json(links, { headers: { 'Cache-Control': 'no-store' } })
}
