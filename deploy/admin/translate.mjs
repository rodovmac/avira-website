const languages = ['ru', 'he', 'ar', 'en']

// Google LanguageApp handles source detection, but does not return the detected
// language. Suggest a reply language from the dominant script, leaving ties blank.
function suggest(text) {
  const counts = [
    /\p{Script=Cyrillic}/gu,
    /\p{Script=Hebrew}/gu,
    /\p{Script=Arabic}/gu,
    /\p{Script=Latin}/gu,
  ].map((re) => text.match(re)?.length || 0)
  const top = Math.max(...counts)
  return top > counts.reduce((sum, n) => sum + n, 0) / 2
    ? languages[counts.indexOf(top)]
    : ''
}
export async function translate({ text, to, from }, request = fetch) {
  if (
    !languages.includes(to) ||
    (from && !languages.includes(from)) ||
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 4300
  )
    throw Error('Invalid translation')
  if (from === to) return { text, source: from }
  const key = process.env.AVIRA_TRANSLATOR_KEY
  const url = new URL(process.env.AVIRA_GOOGLE_TRANSLATOR_URL)
  if (
    !key ||
    url.origin !== 'https://script.google.com' ||
    !/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)
  )
    throw Error('Invalid configuration')
  const signal = AbortSignal.timeout(20000)
  let response = await request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, text, from: from || '', to }),
    signal,
    redirect: 'manual',
  })
  if ([302, 303].includes(response.status)) {
    const resultUrl = new URL(response.headers.get('location'))
    if (resultUrl.origin !== 'https://script.googleusercontent.com')
      throw Error('Unexpected redirect')
    response = await request(resultUrl, {
      method: 'GET',
      signal,
      redirect: 'error',
    })
  }
  if (!response.ok) throw Error('Translation unavailable')
  const data = await response.json()
  if (typeof data.text !== 'string' || !data.text.trim())
    throw Error('Missing translation')
  return { text: data.text, source: from || suggest(text) }
}
