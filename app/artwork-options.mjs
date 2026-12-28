// Each row follows the desk language order: Russian, Hebrew, Arabic, English.
const rows = (text) =>
  text
    .trim()
    .split('\n')
    .map((line) => line.trim().split('|'))
const yesNo = rows(`Есть|יש|موجود|Yes
Нет|אין|غير موجود|No`)
export const choices = {
  style: rows(`Реализм|ריאליזם|الواقعية|Realism
Гиперреализм|היפר־ריאליזם|الواقعية المفرطة|Hyperrealism
Классицизм|קלאסיציזם|الكلاسيكية|Classicism
Романтизм|רומנטיקה|الرومانسية|Romanticism
Импрессионизм|אימפרסיוניזם|الانطباعية|Impressionism
Постимпрессионизм|פוסט־אימפרסיוניזם|ما بعد الانطباعية|Post-Impressionism
Экспрессионизм|אקספרסיוניזם|التعبيرية|Expressionism
Абстракционизм|אמנות מופשטת|التجريدية|Abstract art
Сюрреализм|סוריאליזם|السريالية|Surrealism
Кубизм|קוביזם|التكعيبية|Cubism
Минимализм|מינימליזם|التبسيطية|Minimalism
Модерн|אר נובו|الفن الجديد|Art Nouveau
Арт-деко|אר דקו|آرت ديكو|Art Deco
Поп-арт|פופ ארט|فن البوب|Pop art
Наивное искусство|אמנות נאיבית|الفن الفطري|Naïve art
Современное искусство|אמנות עכשווית|الفن المعاصر|Contemporary art`),
  genre: rows(`Пейзаж|נוף|منظر طبيعي|Landscape
Городской пейзаж|נוף עירוני|منظر حضري|Cityscape
Марина|נוף ימי|منظر بحري|Seascape
Портрет|דיוקן|بورتريه|Portrait
Автопортрет|דיוקן עצמי|بورتريه ذاتي|Self-portrait
Натюрморт|טבע דומם|طبيعة صامتة|Still life
Бытовая сцена|סצנת יום־יום|مشهد من الحياة اليومية|Genre scene
Историческая живопись|ציור היסטורי|رسم تاريخي|History painting
Анималистика|ציור בעלי חיים|فن الحيوان|Animal painting
Абстракция|הפשטה|تجريد|Abstract`),
  theme: rows(`Природа|טבע|الطبيعة|Nature
Море|ים|البحر|Sea
Цветы|פרחים|الزهور|Flowers
Люди|אנשים|الناس|People
Животные|בעלי חיים|الحيوانات|Animals
Город|עיר|المدينة|City
Архитектура|אדריכלות|العمارة|Architecture
Израиль|ישראל|إسرائيل|Israel
Иудаика|יודאיקה|الفن اليهودي|Judaica
Религия|דת|الدين|Religion
Музыка|מוזיקה|الموسيقى|Music
Любовь|אהבה|الحب|Love
Фантазия|דמיון|الخيال|Fantasy
Геометрия|גאומטריה|الهندسة|Geometry`),
  technique: rows(`Живопись маслом|ציור שמן|رسم زيتي|Oil painting
Акриловая живопись|ציור באקריליק|رسم بالأكريليك|Acrylic painting
Акварель|ציור בצבעי מים|رسم بالألوان المائية|Watercolor painting
Мастихин|סכין פלטה|سكين الرسم|Palette knife
Импасто|אימפסטו|إمباستو|Impasto
Лессировка|גלזורה|التزجيج|Glazing
Алла прима|אלה פרימה|الرسم المباشر|Alla prima
Графика|רישום|رسم خطي|Drawing
Коллаж|קולאז׳|كولاج|Collage
Смешанная техника|טכניקה מעורבת|تقنية مختلطة|Mixed media
Цифровая живопись|ציור דיגיטלי|رسم رقمي|Digital painting
Флюид-арт|יציקת אקריליק|صب الأكريليك|Acrylic pouring`),
  materials: rows(`Масло|שמן|زيت|Oil
Акрил|אקריליק|أكريليك|Acrylic
Акварель|צבעי מים|ألوان مائية|Watercolor
Гуашь|גואש|غواش|Gouache
Темпера|טמפרה|تمبرا|Tempera
Пастель|פסטל|باستيل|Pastel
Масляная пастель|פסטל שמן|باستيل زيتي|Oil pastel
Уголь|פחם|فحم|Charcoal
Карандаш|עיפרון|قلم رصاص|Pencil
Тушь|דיו|حبر|Ink
Текстурная паста|משחת טקסטורה|معجون ملمس|Texture paste
Эпоксидная смола|שרף אפוקסי|راتنج إيبوكسي|Epoxy resin
Смешанные материалы|חומרים מעורבים|مواد مختلطة|Mixed materials`),
  base: rows(`Холст|בד ציור|قماش رسم|Canvas
Льняной холст|בד פשתן|قماش كتان|Linen canvas
Хлопковый холст|בד כותנה|قماش قطني|Cotton canvas
Синтетический холст|בד סינתטי|قماش صناعي|Synthetic canvas
Холст из смешанных волокон|בד מעורב|قماش بألياف مختلطة|Blended canvas
Холст на картоне|בד על קרטון|قماش على كرتون|Canvas board
Холст на подрамнике|בד מתוח על מסגרת|قماش مشدود على إطار|Stretched canvas
Холст в рулоне|בד בגליל|قماش ملفوف|Rolled canvas
Бумага|נייר|ورق|Paper
Акварельная бумага|נייר לצבעי מים|ورق ألوان مائية|Watercolor paper
Картон|קרטון|كرتون|Cardboard
Дерево|עץ|خشب|Wood
Фанера|דיקט|خشب رقائقي|Plywood
МДФ|MDF|ألياف خشبية مضغوطة|MDF
Стекло|זכוכית|زجاج|Glass
Металл|מתכת|معدن|Metal
Цифровой файл|קובץ דיגיטלי|ملف رقمي|Digital file`),
  orientation: rows(`Горизонтальная|אופקי|أفقي|Horizontal
Вертикальная|אנכי|عمودي|Vertical
Квадратная|ריבועי|مربع|Square
Панорамная|פנורמי|بانورامي|Panoramic
Круглая|עגול|دائري|Round
Овальная|סגלגל|بيضاوي|Oval`),
  colors: rows(`Тёплая|גוונים חמים|ألوان دافئة|Warm
Холодная|גוונים קרים|ألوان باردة|Cool
Нейтральная|גוונים ניטרליים|ألوان محايدة|Neutral
Пастельная|גווני פסטל|ألوان باستيلية|Pastel tones
Яркая|צבעים עזים|ألوان زاهية|Vibrant
Приглушённая|גוונים מעודנים|ألوان هادئة|Muted
Монохромная|מונוכרומטי|أحادية اللون|Monochrome
Чёрно-белая|שחור ולבן|أبيض وأسود|Black and white
Многоцветная|רב־צבעוני|متعددة الألوان|Multicolor`),
  stretcher: rows(`Без подрамника|ללא מסגרת מתיחה|بدون إطار شد|No stretcher
Деревянный|עץ|خشبي|Wooden
Модульный с клиньями|מתכוונן עם טריזים|قابل للتعديل بالأوتاد|Adjustable with wedges
Глухой|קבוע|ثابت|Fixed
Алюминиевый|אלומיניום|ألمنيوم|Aluminum`),
  frame: rows(`Без рамы|ללא מסגרת|بدون إطار|Unframed
В раме|עם מסגרת|مع إطار|Framed
Деревянная рама|מסגרת עץ|إطار خشبي|Wooden frame
Металлическая рама|מסגרת מתכת|إطار معدني|Metal frame
Флоатер|מסגרת מרחפת|إطار عائم|Floating frame
Под стеклом|עם זכוכית|خلف زجاج|Under glass`),
  signature: rows(`На лицевой стороне|בחזית|على الوجه|Signed on front
На обороте|בגב היצירה|على الخلف|Signed on back
С обеих сторон|משני הצדדים|على الوجهين|Signed on both sides
Без подписи|ללא חתימה|بدون توقيع|Unsigned`),
  certificate: yesNo,
  condition: rows(`Отличное|מצוין|ممتازة|Excellent
Хорошее|טוב|جيدة|Good
Есть следы времени|סימני גיל|آثار تقادم|Signs of age
Требуется реставрация|נדרש שיקום|تحتاج إلى ترميم|Needs restoration`),
  ready: rows(`Сразу|מיידית|فورًا|Immediately
Через 1–3 дня|תוך 1–3 ימים|خلال 1–3 أيام|In 1–3 days
Через неделю|בעוד שבוע|بعد أسبوع|In one week
Через две недели|בעוד שבועיים|بعد أسبوعين|In two weeks
По договорённости|בתיאום מראש|حسب الاتفاق|By arrangement`),
  duration: rows(`1 неделя|שבוע|أسبوع|1 week
2 недели|שבועיים|أسبوعان|2 weeks
1 месяц|חודש|شهر|1 month
2 месяца|חודשיים|شهران|2 months
По договорённости|בתיאום מראש|حسب الاتفاق|By arrangement`),
}

// Keep numeric values language-independent, including the decimal separator in storage.
const sequence = (count, value) =>
  Array.from({ length: count }, (_, i) => String(value(i)))
const sides = [
  ...sequence(200, (i) => i + 1),
  ...sequence(20, (i) => 205 + i * 5),
]
const currentYear = new Date().getFullYear()
export const numericChoices = {
  height: sides,
  width: sides,
  depth: [
    '0',
    '0.1',
    '0.2',
    '0.3',
    ...sequence(20, (i) => (i + 1) / 2),
    ...sequence(10, (i) => i + 11),
  ],
  year: sequence(currentYear - 1899, (i) => currentYear - i),
}
export function normalizeMeasurement(field, value) {
  const text = String(value ?? '')
    .trim()
    .replace(',', '.')
  if (!text) return ''
  if (field === 'year') return /^[1-9]\d{3}$/.test(text) ? text : null
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(text)) return null
  return String(Number(text))
}
