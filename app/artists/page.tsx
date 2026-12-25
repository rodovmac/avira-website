'use client'

import { ArrowDown, ArrowLeft, ArrowUpRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { getInitialLanguage, languages, languageNames, selectTranslation } from '../translations'
import styles from './studio.module.css'

const copy = {
  gallery: 'В галерею|לגלריה|إلى المعرض|Back to the gallery|До галереї',
  language: 'Язык|שפה|اللغة|Language|Мова',
  audience: 'Для независимых художников|לאמנים עצמאיים|للفنانين المستقلين|For independent artists|Для незалежних художників',
  title: 'Ваше искусство заслуживает собственного мира.|לאמנות שלך מגיע עולם משלה.|فنّك يستحق عالمًا خاصًا به.|Your art deserves its own world.|Ваше мистецтво заслуговує на власний світ.',
  intro: 'AVIRA — место, где ваше воображение встречается с миром. Расскажите о себе, покажите свои работы и найдите тех, кому близко ваше искусство.|ב־AVIRA הדמיון שלך פוגש את העולם. ספרו על עצמכם, הציגו את היצירות שלכם ומצאו אנשים שהאמנות שלכם מדברת אליהם.|في AVIRA يلتقي خيالك بالعالم. عرّف الناس بتجربتك الفنية واعرض أعمالك وتواصل مع من يقدّر فنّك.|AVIRA is where your imagination meets the world. Create your artistic identity, showcase your masterpieces, and find people who truly appreciate your art.|AVIRA — місце, де ваша уява зустрічається зі світом. Розкажіть про себе, покажіть свої роботи й знайдіть тих, кому близьке ваше мистецтво.',
  create: 'Создать своё творческое пространство|ליצור מרחב אמנותי משלי|أنشئ مساحتك الفنية|Create my artistic space|Створити власний творчий простір',
  explore: 'Узнать о возможностях|לגלות מה אפשר לעשות|اكتشف الإمكانات|Explore the possibilities|Дізнатися про можливості',
  features: 'Всё, что нужно вашему искусству. В одном пространстве.|כל מה שהאמנות שלך צריכה. במקום אחד.|كل ما يحتاجه فنّك في مساحة واحدة.|Everything your art needs. One beautiful space.|Усе, що потрібно вашому мистецтву. В одному просторі.',
  exhibition: 'Больше, чем портфолио. Ваш собственный мир искусства.|יותר מתיק עבודות. עולם אמנות משלך.|أكثر من ملف أعمال. عالم فنّي خاص بك.|More than a portfolio. Your own art universe.|Більше, ніж портфоліо. Ваш власний світ мистецтва.',
  exhibitionText: 'Создавайте виртуальные выставки, собирайте коллекции и приглашайте зрителей увидеть ваши работы по-новому.|צרו תערוכות וירטואליות, אצרו אוספים והזמינו את הקהל לחוות את האמנות שלכם בדרך חדשה.|أنشئ معارض افتراضية، ونسّق مجموعاتك، وادع الزوّار لتجربة فنّك بطريقة جديدة.|Create immersive exhibitions, curate your collections, and invite visitors to experience your art in a completely new way.|Створюйте віртуальні виставки, укладайте добірки й запрошуйте відвідувачів побачити ваші роботи по-новому.',
  exhibitionCTA: 'Взглянуть на будущую галерею|לגלות את הגלריה העתידית שלי|اكتشف معرضك المستقبلي|Discover my future gallery|Поглянути на майбутню галерею',
  feeling: 'Каждый шедевр начинается с чувства.|כל יצירת מופת מתחילה ברגש.|كل تحفة تبدأ بشعور.|Every masterpiece begins with a feeling.|Кожен шедевр починається з почуття.',
  feelingText: 'У вашего воображения нет границ. Ваш творческий путь достоин внимания. Пусть AVIRA поможет вашим работам найти своих людей.|לדמיון שלך אין גבולות. המסע האמנותי שלך ראוי להיראות. AVIRA עוזרת ליצירות שלך למצוא את הקהל שלהן.|خيالك بلا حدود. رحلتك الفنية تستحق أن تُرى. دع AVIRA تساعد أعمالك في الوصول إلى من يقدّرها.|Your imagination has no boundaries. Your artistic journey deserves to be seen. Let AVIRA help your creations find their people.|Ваша уява не має меж. Ваш творчий шлях заслуговує на увагу. Нехай AVIRA допоможе вашим роботам знайти своїх людей.',
  ready: 'Готовы поделиться своим миром?|מוכנים לשתף את העולם שלכם?|هل أنت مستعدّ لمشاركة عالمك معنا؟|Ready to share your world with us?|Готові поділитися з нами своїм світом?',
  readyText: 'Возможно, ваша следующая картина станет чьей-то любимой.|היצירה הבאה שלך יכולה להפוך ליצירה האהובה על מישהו.|قد يصبح عملك القادم قطعة الفن المفضّلة لدى شخص ما.|Your next masterpiece could be someone’s favorite work of art.|Можливо, ваша наступна картина стане чиєюсь улюбленою.',
  join: 'Стать художником AVIRA|להצטרף לאמני AVIRA|انضم إلى فناني AVIRA|Become an AVIRA artist|Стати художником AVIRA',
  account: 'Уже есть аккаунт? Войти.|כבר יש לך חשבון? כניסה.|لديك حساب؟ سجّل الدخول.|Already have an account? Sign in.|Уже маєте обліковий запис? Увійти.',
  draft: 'На текущем этапе можно создать личный черновик работы.|בשלב זה אפשר ליצור טיוטה פרטית של יצירה.|يمكنك الآن إنشاء مسوّدة خاصة لعمل فني.|You can start with a private artwork draft today.|Зараз можна створити приватну чернетку роботи.',
  concept: 'Концепция будущей студии художника.|הדמיה של מרחב העבודה העתידי לאמנים.|تصوّر لمساحة العمل الفنية القادمة.|A preview of the planned artist workspace.|Концепція майбутньої майстерні художника.',
} as const

const features = [
  { image: '/4.webp', title: 'Мои работы|היצירות שלי|أعمالي|My artworks|Мої роботи', detail: 'Пусть каждая работа займёт своё место.|תנו לכל יצירה מקום לבלוט.|امنح كل عمل مكانًا يتألّق فيه.|Give every creation a place to shine.|Дайте кожній роботі місце, де вона засяє.' },
  { image: '/artist-exhibition.webp', title: 'Моя виртуальная галерея|הגלריה הווירטואלית שלי|معرضي الافتراضي|My virtual gallery|Моя віртуальна галерея', detail: 'Создайте мир вокруг своего искусства.|בנו עולם סביב האמנות שלכם.|ابنِ عالمًا حول فنّك.|Build a world around your art.|Створіть світ навколо свого мистецтва.' },
  { image: '/artist-atelier.webp', title: 'Моя история|הסיפור האמנותי שלי|حكايتي الفنية|My artistic story|Моя творча історія', detail: 'Позвольте зрителям познакомиться с автором.|תנו לקהל להכיר את האמן שמאחורי היצירה.|دع الجمهور يتعرّف إلى الفنّان وراء اللوحة.|Let people discover the artist behind the canvas.|Дайте глядачам познайомитися з художником за полотном.' },
  { image: '/room.webp', title: 'Мои ценители|האספנים שלי|جامعو أعمالي|My collectors|Мої поціновувачі', detail: 'Общайтесь с теми, кому близки ваши работы.|הכירו אנשים שמתאהבים ביצירות שלכם.|تواصل مع من يقع في حبّ أعمالك.|Connect with people who fall in love with your work.|Спілкуйтеся з тими, кому близькі ваші роботи.' },
] as const

const application = '/?artist=apply'
const signIn = '/auth/sign-in?return_to=%2Fartists'

export default function ArtistOnboarding() {
  const [language, setLanguage] = useState(3)
  const locale = languages[language]
  const rtl = locale === 'he' || locale === 'ar'
  const t = (label: string) => selectTranslation(label, language)

  useEffect(() => {
    setLanguage(getInitialLanguage(localStorage.lang, navigator.language))
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dir = rtl ? 'rtl' : 'ltr'
  }, [locale, rtl])

  return <main className={styles.page} lang={locale} dir={rtl ? 'rtl' : 'ltr'}>
    <header className={styles.nav}>
      <Link className={styles.wordmark} href="/" aria-label={t(copy.gallery)}>AVIRA</Link>
      <div className={styles.navActions}>
        <div className={styles.languages} role="group" aria-label={t(copy.language)} dir="ltr">
          {languages.map((code, index) => <button key={code} type="button" lang={code} aria-label={languageNames[index]}
            aria-pressed={language === index} onClick={() => { setLanguage(index); localStorage.lang = code }}>
            {code.toUpperCase()}
          </button>)}
        </div>
        <Link className={styles.back} href="/">
          <ArrowLeft size={17} aria-hidden="true" /><span>{t(copy.gallery)}</span>
        </Link>
      </div>
    </header>

    <section className={styles.hero} aria-labelledby="artist-title">
      <img className={styles.heroImage} src="/artist-atelier.webp" alt="" fetchPriority="high" />
      <div className={styles.heroCopy}>
        <p className={styles.label}>{t(copy.audience)}</p>
        <h1 id="artist-title">{t(copy.title)}</h1>
        <p className={styles.intro}>{t(copy.intro)}</p>
        <div className={styles.actions}>
          <a className={styles.primary} href={application}>{t(copy.create)}<ArrowUpRight size={18} aria-hidden="true" /></a>
          <a className={styles.secondary} href="#creative-space">{t(copy.explore)}<ArrowDown size={17} aria-hidden="true" /></a>
        </div>
      </div>
    </section>

    <section className={styles.features} id="creative-space" aria-labelledby="space-title">
      <div className={styles.sectionHeading}>
        <h2 id="space-title">{t(copy.features)}</h2>
        <p>{t(copy.concept)}</p>
      </div>
      <ul className={styles.featureGrid}>
        {features.map(feature => <li key={feature.title}>
          <img src={feature.image} alt="" loading="lazy" />
          <h3>{t(feature.title)}</h3>
          <p>{t(feature.detail)}</p>
        </li>)}
      </ul>
    </section>

    <section className={styles.exhibition} aria-labelledby="exhibition-title">
      <img src="/artist-exhibition.webp" alt="" loading="lazy" />
      <div>
        <h2 id="exhibition-title">{t(copy.exhibition)}</h2>
        <p>{t(copy.exhibitionText)}</p>
        <Link className={styles.secondary} href="/#exhibition">{t(copy.exhibitionCTA)}<ArrowUpRight size={18} aria-hidden="true" /></Link>
      </div>
    </section>

    <section className={styles.editorial} aria-labelledby="feeling-title">
      <h2 id="feeling-title">{t(copy.feeling)}</h2>
      <p>{t(copy.feelingText)}</p>
    </section>

    <section className={styles.join} id="join" aria-labelledby="join-title">
      <div>
        <h2 id="join-title">{t(copy.ready)}</h2>
        <p>{t(copy.readyText)}</p>
        <a className={styles.primary} href={application}>{t(copy.join)}<ArrowUpRight size={18} aria-hidden="true" /></a>
        <p className={styles.draft}>{t(copy.draft)}</p>
        <a className={styles.signIn} href={signIn}>{t(copy.account)}</a>
      </div>
    </section>
  </main>
}
