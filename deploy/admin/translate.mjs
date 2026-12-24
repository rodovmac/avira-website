const languages = ['ru', 'he', 'ar', 'en']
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
  if (!key) throw Error('Missing key')
  const url = new URL(
    'https://api.cognitive.microsofttranslator.com/translate?api-version=3.0',
  )
  url.searchParams.set('to', to)
  if (from) url.searchParams.set('from', from)
  const headers = {
    'Content-Type': 'application/json',
    'Ocp-Apim-Subscription-Key': key,
  }
  if (process.env.AVIRA_TRANSLATOR_REGION)
    headers['Ocp-Apim-Subscription-Region'] =
      process.env.AVIRA_TRANSLATOR_REGION
  const response = await request(url, {
    method: 'POST',
    headers,
    body: JSON.stringify([{ Text: text }]),
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
  })
  if (!response.ok) throw Error('Translation unavailable')
  const [item] = await response.json()
  const result = item?.translations?.[0]
  if (result?.to !== to || !result.text?.trim())
    throw Error('Missing translation')
  return { text: result.text, source: from || item.detectedLanguage?.language }
}
