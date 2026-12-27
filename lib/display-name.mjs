// Private, offline approximation. Owner-entered spellings always take priority.
const langs = ['ru', 'he', 'ar', 'en']
const known = [
  ['Григорий', 'גריגורי', 'غريغوري', 'Grigory'],
  ['Родов', 'רודוב', 'رودوف', 'Rodov'],
  ['Лариса', 'לריסה', 'لاريسا', 'Larisa'],
  ['Михаэль', 'מיכאל', 'ميخائيل', 'Michael'],
]
const translit = {
  ru: [
    'а б в г д е ё ж з и й к л м н о п р с т у ф х ц ч ш щ ъ ы ь э ю я',
    'a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya',
  ],
  he: [
    'א ב ג ד ה ו ז ח ט י כ ך ל מ ם נ ן ס ע פ ף צ ץ ק ר ש ת',
    'a b g d h o z kh t i k k l m m n n s a p f ts ts k r sh t',
  ],
  ar: [
    'ا أ إ آ ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي ة ى ء ئ ؤ',
    'a a i a b t th j h kh d dh r z s sh s d t z a gh f q k l m n h w y a a _ i o',
  ],
}
const latin =
  'shch sh ch zh kh ts th dh gh ph ya yu yo a b c d e f g h i j k l m n o p q r s t u v w x y z'
const targets = {
  ru: 'щ ш ч ж х ц т д г ф я ю ё а б к д е ф г х и дж к л м н о п к р с т у в в кс й з',
  he: 'ש ש צ׳ ז׳ ח צ ת ד ג פ יה יו יו א ב ק ד _ פ ג ה י ג׳ ק ל מ נ ו פ ק ר ס ט ו ו ו קס י ז',
  ar: 'ش ش تش ج خ تس ث ذ غ ف يا يو يو ا ب ك د ي ف غ ه ي ج ك ل م ن و ب ق ر س ت و ف و كس ي ز',
}
function convert(s, keys, values) {
  const map = Object.fromEntries(
    keys.split(' ').map((k, i) => [k, values.split(' ')[i]]),
  )
  return s.replace(new RegExp(keys.split(' ').join('|'), 'gu'), (k) =>
    map[k] === '_' ? '' : map[k],
  )
}
export function displayName(person, l) {
  const lang = langs[l]
  if (person.names?.[lang]) return person.names[lang]
  return person.name.replace(/[\p{L}\p{M}]+/gu, (word) => {
    const low = word.toLowerCase()
    const match =
      known.find((row) => row.some((v) => v.toLowerCase() === low)) ||
      (low === 'grigoriy' || low === 'grigori' ? known[0] : null)
    if (match) return match[l]
    if (
      [
        /\p{Script=Cyrillic}/u,
        /\p{Script=Hebrew}/u,
        /\p{Script=Arabic}/u,
        /\p{Script=Latin}/u,
      ][l].test(word)
    )
      return word
    let v = low.normalize('NFD').replace(/\p{M}/gu, '')
    for (const table of Object.values(translit)) v = convert(v, ...table)
    if (lang !== 'en') v = convert(v, latin, targets[lang])
    if (lang === 'he')
      v = v.replace(/[כמנפצ]$/, (ch) => 'ךםןףץ'['כמנפצ'.indexOf(ch)])
    return v ? v[0].toUpperCase() + v.slice(1) : word
  })
}
