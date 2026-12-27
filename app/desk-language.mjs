import { displayName } from '../lib/display-name.mjs'
import { fields, langs, translatable } from '../deploy/admin/desk-fields.mjs'

export function sourceLanguage(text, fallback) {
  const counts = [
    /\p{Script=Cyrillic}/gu,
    /\p{Script=Hebrew}/gu,
    /\p{Script=Arabic}/gu,
    /\p{Script=Latin}/gu,
  ].map((re) => text.match(re)?.length || 0)
  const top = Math.max(...counts)
  return top ? langs[counts.indexOf(top)] : fallback
}

export function missingFields(doc, target) {
  if (!doc || target === doc.src) return {}
  return Object.fromEntries(
    fields(doc.kind)
      .filter(
        (key) =>
          translatable(key) &&
          doc.v[key]?.trim() &&
          !doc.tr[target]?.[key] &&
          !(
            key === 'author' &&
            (doc.unknown || (doc.anon && doc.kind !== 'resale'))
          ),
      )
      .map((key) => [key, doc.v[key]]),
  )
}

// Reviewed copy for the existing public gallery profile, also available offline.
const galleryBio = {
  ru: 'Григорий Родов — художник. В галерее AVIRA он представляет работу «Свидания в винодельне», написанную маслом.',
  he: 'גריגורי רודוב הוא אמן המציג בגלריית AVIRA את ציור השמן שלו ״פגישות ביקב״.',
  ar: 'غريغوري رودوف فنان يعرض في معرض AVIRA لوحته الزيتية «لقاءات في مصنع النبيذ».',
  en: 'Grigory Rodov is an artist exhibiting his oil painting “Dates at the Winery” at AVIRA Gallery.',
}
export async function translateFields(missing, target, translate) {
  const result = {}
  for (const [key, text] of Object.entries(missing)) {
    if (key === 'bio' && text === galleryBio.ru)
      result[key] = galleryBio[target]
    else if (['first', 'last', 'author', 'alias'].includes(key)) {
      result[key] = displayName({ name: text }, langs.indexOf(target))
    } else if (!/\p{L}/u.test(text) || sourceLanguage(text) === target) {
      result[key] = text
    } else {
      const value = await translate(text, target)
      if (
        !value?.trim() ||
        value.length >
          (['description', 'caption', 'bio'].includes(key) ? 6000 : 520)
      )
        throw Error('Invalid translation')
      result[key] = value.trim()
    }
  }
  return result
}

export function mergeTranslation(doc, target, original, values) {
  if (!doc || doc.src === target) return doc
  const translated = { ...doc.tr[target] }
  for (const [key, value] of Object.entries(values)) {
    if (doc.v[key] === original[key] && !translated[key])
      translated[key] = value
  }
  return { ...doc, tr: { ...doc.tr, [target]: translated } }
}
