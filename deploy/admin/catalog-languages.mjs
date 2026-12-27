import { translate } from './translate.mjs'
import { createHash } from 'node:crypto'
export const locales = ['ru', 'he', 'ar', 'en']
const known = [
  [
    '«Свидание у винной бочки»\r\n\r\nЖанровая сцена в духе европейской салонной живописи конца XIX века. У входа в погреб кавалер в кремовом камзоле и бордовых бриджах, со шпагой на перевязи, склонился над импровизированным столом, не сводя глаз с дамы. Она в пышной голубовато-белой юбке, с оплетённой бутылью в руке, отвечает лукавым взглядом, обращённым к зрителю. Тёплый колорит, выразительные фактуры тканей и керамики и лёгкая атмосфера флирта сделают картину украшением гостиной, столовой или винной комнаты.',
    '"מפגש ליד חבית היין"\r\n\r\nסצנת ז\'אנר ברוח ציור הסלון האירופי של סוף המאה ה-19. בכניסה למרתף, ג\'נטלמן בדובלט בצבע קרם ומכנסיים בצבע בורדו, חרב בגלימה, רוכן מעל שולחן מאולתר, עיניו נעוצות בגברתו. היא, בחצאית כחלחלה-לבנה מלאה, אוחזת בקבוק נצרים בידה, מחזירה לו מבט ערמומי, המכוון אל הצופה. הצבעים החמים, המרקמים האקספרסיביים של הבדים והקרמיקה, והאווירה הקלילה והפלרטטנית יהפכו את הציור הזה לתוספת מענגת לכל סלון, חדר אוכל או חדר יין.',
    '"لقاء عند برميل النبيذ"\r\n\r\nلوحة فنية تُصوّر مشهدًا من الحياة اليومية، على غرار لوحات الصالونات الأوروبية في أواخر القرن التاسع عشر. عند مدخل القبو، ينحني رجل يرتدي سترة بلون كريمي وسروالًا عنابيًا، سيفه معلق في حزامه، فوق طاولة مؤقتة، وعيناه مثبتتان على سيدته. هي، ترتدي تنورة واسعة بيضاء مزرقة، تحمل زجاجة من الخوص في يدها، تُبادله النظرة الخفية الموجهة نحو المشاهد. الألوان الدافئة، والملمس المعبّر للأقمشة والخزف، والجو المرح والودود، تجعل هذه اللوحة إضافة رائعة لأي غرفة معيشة أو غرفة طعام أو غرفة نبيذ.',
    '"Rendezvous by the Wine Barrel"\r\n\r\nA genre scene in the spirit of European salon painting of the late 19th century. At the entrance to the cellar, a gentleman in a cream-colored doublet and burgundy breeches, sword in a baldric, leans over a makeshift table, his eyes fixed on his lady. She, in a full bluish-white skirt, holding a wicker bottle in her hand, returns his sly gaze, directed at the viewer. The warm colors, expressive textures of the fabrics and ceramics, and a light, flirtatious atmosphere will make this painting a delightful addition to any living room, dining room, or wine room.',
  ],
  ['Родов Григорий', 'גריגורי רודוב', 'غريغوري رودوف', 'Grigory Rodov'],
  [
    'Свидания в винодельне',
    'פגישות ביקב',
    'لقاءات في مصنع النبيذ',
    'Dates at the Winery',
  ],
  ['масло', 'שמן', 'زيت', 'Oil'],
  ['акрил', 'אקריליק', 'أكريليك', 'Acrylic'],
]
const barrel = [
  'Свидание у винной бочки',
  'מפגש ליד חבית היין',
  'لقاء عند برميل النبيذ',
  'Rendezvous by the Wine Barrel',
]
const notes = [
  '• Техника: холст, масло\n• Подпись и дата внизу слева (предположительно 1890 г.), имя автора требует уточнения\n• Размер: ___ × ___ см\n• Состояние: кракелюр, потёртости по краям, без рамы',
  '• טכניקה: שמן על בד\n• חתימה ותאריך בצד שמאל למטה (ככל הנראה 1890). זהות האמן טעונה בירור.\n• מידות: ___ × ___ ס״מ\n• מצב: סדקים עדינים בשכבת הצבע, שחיקה בשוליים, ללא מסגרת',
  '• التقنية: زيت على قماش\n• التوقيع والتاريخ أسفل اليسار (على الأرجح عام 1890)، واسم الفنان يحتاج إلى تأكيد\n• الأبعاد: ___ × ___ سم\n• الحالة: تشققات دقيقة وتآكل عند الحواف، من دون إطار',
  '• Medium: oil on canvas\n• Signed and dated at the lower left (possibly 1890). The artist’s identity has yet to be confirmed.\n• Dimensions: ___ × ___ cm\n• Condition: craquelure and wear along the edges. Unframed.',
]
known.push(
  barrel,
  known[0].map((text, i) => text + '\n\n' + notes[i]),
)
const normalize = (value) => value.replace(/\r\n/g, '\n').trim()
const jobs = new Map()
let chain = Promise.resolve()
export function localize(db, work, lang) {
  const i = locales.indexOf(lang)
  if (i < 0) return work
  const result = { ...work }
  function field(value, kind) {
    if (!value || !/[\p{L}]/u.test(value)) return value
    const fixed = known.find((row) =>
      row.some((item) => normalize(item) === normalize(value)),
    )
    if (fixed) return fixed[i]
    const script = [
      /\p{Script=Cyrillic}/u,
      /\p{Script=Hebrew}/u,
      /\p{Script=Arabic}/u,
      /\p{Script=Latin}/u,
    ]
    if (
      script[i].test(value) &&
      !script.some((s, j) => i !== j && s.test(value))
    )
      return value
    db.exec(
      'CREATE TABLE IF NOT EXISTS catalog_translations (id TEXT PRIMARY KEY, value TEXT NOT NULL)',
    )
    const id = createHash('sha256')
      .update(JSON.stringify([lang, kind, value]))
      .digest('hex')
    const hit = db
      .prepare('SELECT value FROM catalog_translations WHERE id=?')
      .get(id)
    if (hit) return hit.value
    if (!process.env.AVIRA_GOOGLE_TRANSLATOR_URL) return value
    result.pending = true
    if (!jobs.has(id)) {
      jobs.set(id, true)
      chain = chain.then(async () => {
        try {
          const { text } = await translate({ text: value, to: lang })
          db.prepare(
            'INSERT OR REPLACE INTO catalog_translations VALUES(?,?)',
          ).run(id, text)
          jobs.delete(id)
        } catch {
          setTimeout(() => jobs.delete(id), 60000).unref()
        }
      })
    }
    return value
  }
  if (work.reason) result.reason = field(work.reason, 'reason')
  result.artist = field(work.artist, 'artist')
  result.title = field(work.title, 'title')
  const parts = (work.description || '').split(' · ')
  const structured = /^\d+[.,\d]*\s*[xX×хХчЧ*]\s*\d+/.test(parts[0])
  if (structured) parts[0] = parts[0].replace(/[xX×хХчЧ*]/, ' × ')
  result.description = parts
    .map((v, n) => {
      if (structured && n === 0)
        return v
          .replace(/\s*×\s*/, ' × ')
          .replace(/см\.?$/i, ['см', 'ס״מ', 'سم', 'cm'][i])
      return field(v, 'description')
    })
    .join(' · ')
  return result
}
