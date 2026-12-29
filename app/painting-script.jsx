'use client'
import { useState, useEffect } from 'react'
import { VoiceBrief } from './voice-brief'
import s from './video-slots.module.css'
const errors = {
  404: 'Сохраните картину с главным фото и откройте её снова.|שמרו את התמונה הראשית ופתחו שוב.|احفظ الصورة الرئيسية وافتح اللوحة مجددًا.|Save the main photo and reopen this painting.',
  409: 'Сценарий изменён в другой вкладке. Скопируйте правки и откройте картину снова.|התסריט השתנה. העתיקו את העריכות ופתחו שוב.|تغير النص. انسخ تعديلاتك وأعد فتح اللوحة.|Script changed elsewhere. Copy your edits and reopen the painting.',
  429: 'Лимит запросов исчерпан. Попробуйте позже.|המכסה הסתיימה. נסו שוב מאוחר יותר.|نفدت الحصة. حاول لاحقًا.|Request limit reached. Try again later.',
  502: 'Gemini не вернул сценарий. Попробуйте ещё раз.|לא התקבל תסריט. נסו שוב.|لم يصل النص. حاول مجددًا.|No script from Gemini. Try again.',
  503: 'Gemini пока не подключён. Можно написать и сохранить сценарий вручную.|Gemini עדיין לא מחובר. אפשר לכתוב ולשמור ידנית.|لم يتصل Gemini بعد. يمكنك كتابة النص وحفظه يدويًا.|Gemini is not connected yet. You can write and save a script manually.',
}
export function PaintingScript({ id, photo, lang, t }) {
  const [form, set] = useState({ mode: 'idea', idea: '', script: '', rev: 0 })
  const [dictating, voice] = useState(false)
  const [busy, wait] = useState('load'),
    [error, fail] = useState(0),
    [dirty, change] = useState(false)
  function edit(x) {
    set({ ...form, ...x, approved: 0 })
    change(true)
    fail(0)
  }
  async function action(op) {
    if (
      op === 'generate' &&
      form.script.trim() &&
      !window.confirm(
        t(
          'Заменить текущий сценарий новым черновиком? Его нужно будет одобрить заново.|להחליף את התסריט בטיוטה חדשה שתדרוש אישור מחדש?|هل تريد استبدال النص بمسودة تتطلب موافقة جديدة؟|Replace the script with a new draft requiring approval?',
        ),
      )
    )
      return
    wait(op)
    fail(0)
    try {
      const r = await fetch('/api/desk?script=1', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-avira': '1' },
        body: JSON.stringify({
          id,
          photo,
          lang,
          op,
          mode: form.mode,
          idea: form.idea,
          script: form.script,
          rev: form.rev,
        }),
      })
      if (!r.ok) throw r.status
      const data = await r.json()
      set((old) => ({ ...old, ...data }))
      change(false)
    } catch (e) {
      fail(typeof e === 'number' ? e : 500)
    } finally {
      wait('')
    }
  }
  useEffect(() => {
    if (id && photo) action('load')
  }, [id, photo, lang])
  if (!id || !photo) return <p>{t(errors[404])}</p>
  const ai = form.mode === 'auto'
  const locked = !!busy || dictating
  const prefix = form.idea.trimEnd() ? form.idea.trimEnd() + ' ' : ''
  return (
    <section className={s.script}>
      <h4>
        {t(
          'Шаг 1. Сценарий ролика|שלב 1. תסריט לסרטון|الخطوة ١. سيناريو الفيديو|Step 1. Video script',
        )}{' '}
        · {lang.toUpperCase()}
      </h4>
      <div className={s.brief}>
        <img
          src={'/api/desk?file=' + photo}
          alt={t(
            'Главное фото картины|תמונת היצירה|صورة اللوحة|Main painting photo',
          )}
        />
        <div>
          <div className={s.modes}>
            {['idea', 'auto'].map((mode, i) => (
              <button
                type="button"
                key={mode}
                disabled={locked}
                aria-pressed={form.mode === mode}
                onClick={() => form.mode !== mode && edit({ mode })}
              >
                {t(
                  i
                    ? 'По картине автоматически|לפי היצירה בלבד|من اللوحة تلقائيًا|From the painting alone'
                    : 'По моей идее|לפי הרעיון שלי|حسب فكرتي|Use my idea',
                )}
              </button>
            ))}
          </div>
          {!ai ? (
            <>
              <label>
                {t(
                  'Какой сюжет вы хотите увидеть?|איזה סיפור תרצו לראות?|ما القصة التي تريدها؟|What story do you have in mind?',
                )}
                <textarea
                  dir="auto"
                  rows={3}
                  maxLength={1500}
                  disabled={locked}
                  value={form.idea}
                  placeholder={t(
                    'Например, пусть герои картины оживут и встретятся у входа в винодельню…|למשל, הדמויות מתעוררות לחיים ונפגשות בכניסה ליקב…|مثلاً، تدب الحياة في الشخصيات وتلتقي عند مدخل مصنع النبيذ…|For example, the figures come to life and meet at the winery entrance…',
                  )}
                  onChange={(e) => edit({ idea: e.target.value })}
                />
              </label>
              <VoiceBrief
                id={id}
                photo={photo}
                lang={lang}
                t={t}
                disabled={locked || !form.ready}
                remaining={1500 - prefix.length}
                onBusy={voice}
                onText={(text) => edit({ idea: prefix + text })}
              />
            </>
          ) : (
            <p>
              {t(
                'Gemini сам придумает сюжет по деталям картины.|Gemini ייצור סיפור מפרטי היצירה.|سيبتكر Gemini قصة من تفاصيل اللوحة.|Gemini will invent a story from details in the painting.',
              )}
            </p>
          )}
          <small>
            {t(
              'При генерации Google Gemini получит фото и выбранную идею. В бесплатном тарифе Google может использовать их для улучшения моделей. Не указывайте личные данные.|התמונה והרעיון יישלחו ל-Gemini. במסלול החינמי Google עשויה להשתמש בהם לשיפור המודלים. אין לכלול מידע אישי.|ستُرسل الصورة والفكرة إلى Gemini. قد تستخدمهما Google لتحسين النماذج في الخطة المجانية. لا تضف بيانات شخصية.|Generation sends the photo and selected brief to Gemini. Google may use free-tier inputs to improve models. Omit personal information.',
            )}
          </small>
          <button
            type="button"
            className="primary"
            disabled={locked || !form.ready || (!ai && !form.idea.trim())}
            onClick={() => action('generate')}
          >
            {t(
              busy === 'generate'
                ? 'Пишем сценарий…|מכינים תסריט…|جارٍ إنشاء النص…|Writing…'
                : 'Создать сценарий с Gemini|יצירת תסריט עם Gemini|إنشاء نص مع Gemini|Generate script with Gemini',
            )}
          </button>
        </div>
      </div>
      {form.ready === false && <small>{t(errors[503])}</small>}
      <label>
        {t(
          'Сценарий · 30 секунд · можно редактировать|תסריט · 30 שניות · ניתן לעריכה|سيناريو · ٣٠ ثانية · قابل للتعديل|Script · 30 seconds · editable',
        )}
        <textarea
          dir="auto"
          rows={form.script ? 10 : 4}
          disabled={locked}
          maxLength={5000}
          value={form.script}
          onChange={(e) => edit({ script: e.target.value })}
        />
      </label>
      <div className={s.modes}>
        <button
          type="button"
          className="secondary"
          disabled={locked || !dirty}
          onClick={() => action('save')}
        >
          {t('Сохранить черновик|שמירת טיוטה|حفظ المسودة|Save draft')}
        </button>
        <button
          type="button"
          className="primary"
          disabled={locked || !!form.approved || !form.script.trim()}
          onClick={() => action('approve')}
        >
          {t('Одобрить сценарий|אישור התסריט|اعتماد النص|Approve script')}
        </button>
      </div>
      {error ? (
        <p role="alert">
          {t(
            errors[error] ||
              'Не удалось выполнить запрос. Проверьте соединение и повторите.|הפעולה נכשלה. נסו שוב.|تعذر تنفيذ الطلب. حاول مجددًا.|Request failed. Please retry.',
          )}
        </p>
      ) : (
        <strong role="status">
          {t(
            busy
              ? 'Подождите…|נא להמתין…|انتظر…|Please wait…'
              : dirty
                ? 'Есть правки. Сохраните сценарий отдельно.|שמרו את השינויים בתסריט בנפרד.|احفظ تعديلات النص بشكل منفصل.|Save script changes separately.'
                : form.approved
                  ? 'Сценарий одобрен и сохранён|התסריט אושר ונשמר|تم اعتماد النص وحفظه|Script approved and saved'
                  : form.rev
                    ? 'Черновик сохранён. Требуется одобрение.|טיוטה נשמרה. נדרש אישור.|حُفظت المسودة بانتظار الموافقة.|Draft saved. Approval required.'
                    : '',
          )}
        </strong>
      )}
    </section>
  )
}
