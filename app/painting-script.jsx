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
const outputs = {
  narration: [
    'Текст для озвучки|טקסט לקריינות|نص التعليق الصوتي|Narration',
    'Только слова, которые прозвучат в ролике|רק המילים שיישמעו בסרטון|الكلمات المنطوقة فقط|Spoken words only',
    'Утвердить текст|אישור הטקסט|اعتماد النص|Approve narration',
  ],
  script: [
    'Сценарий по кадрам|תסריט לפי שוטים|سيناريو المشاهد|Shot-by-shot script',
    'Время, действие и движение камеры|זמן, פעולה ותנועת מצלמה|التوقيت والحركة وحركة الكاميرا|Timing, action and camera movement',
    'Утвердить сценарий|אישור התסריט|اعتماد السيناريو|Approve script',
  ],
}
export function PaintingScript({ id, photo, lang, t, onBlock }) {
  const [targets, choose] = useState([])
  const [comment, note] = useState('')
  const addition = comment.trimEnd() ? comment.trimEnd() + ' ' : ''
  const [form, set] = useState({
    mode: 'idea',
    idea: '',
    script: '',
    narration: '',
    rev: 0,
  })
  const [dictating, voice] = useState(false)
  const [busy, wait] = useState('load'),
    [error, fail] = useState(0),
    [dirty, change] = useState(false)
  function edit(x) {
    const next = { ...form, ...x }
    for (const field of Object.keys(outputs))
      if (field in x) {
        next[field + 'Approved'] = 0
        next.approved = 0
      }
    set(next)
    change(true)
    fail(0)
  }
  async function action(op, target) {
    if (
      op === 'generate' &&
      (form.script.trim() || form.narration.trim()) &&
      !window.confirm(
        t(
          'Заменить текст и сценарий? Оба нужно будет утвердить заново.|להחליף את הטקסט והתסריט בטיוטה חדשה שתדרוש אישור מחדש?|هل تريد استبدال النص والسيناريو بمسودة تتطلب موافقة جديدة؟|Replace both narration and script with a new draft requiring approval?',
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
          narration: form.narration,
          target,
          ...(op === 'revise' ? { targets, comment } : {}),
          rev: form.rev,
        }),
      })
      if (!r.ok) throw r.status
      const data = await r.json()
      set((old) => ({ ...old, ...data }))
      if (op === 'generate' || op === 'revise') {
        note('')
        choose([])
      }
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
  const pending =
    !!(form.script.trim() || form.narration.trim()) && !form.approved
  const block = !!(
    id &&
    photo &&
    (busy || dictating || pending || (dirty && form.rev && !form.approved))
  )
  useEffect(() => {
    onBlock(block)
  }, [block, onBlock])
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
                ? 'Готовим текст и сценарий…|מכינים תסריט…|جارٍ إنشاء النص…|Writing…'
                : 'Создать текст и сценарий|יצירת טקסט ותסריט|إنشاء النص والسيناريو|Generate narration and script',
            )}
          </button>
        </div>
      </div>
      {form.ready === false && <small>{t(errors[503])}</small>}
      <div className={s.outputs}>
        {Object.entries(outputs).map(([name, [title, hint, approve]]) => {
          const ok = !!form[name + 'Approved']
          return (
            <div key={name} className={s.output}>
              <label>
                <strong>{t(title)}</strong>
                <small>{t(hint)}</small>
                <textarea
                  dir="auto"
                  rows={10}
                  maxLength={5000}
                  disabled={locked}
                  value={form[name]}
                  onChange={(e) => edit({ [name]: e.target.value })}
                />
              </label>
              <button
                type="button"
                className={ok ? 'secondary' : 'primary'}
                disabled={locked || ok || !form[name].trim()}
                onClick={() => action('approve', name)}
              >
                {ok ? t('✓ Утверждено|✓ אושר|✓ معتمد|✓ Approved') : t(approve)}
              </button>
              <label className={s.revise}>
                <input
                  type="checkbox"
                  checked={targets.includes(name)}
                  disabled={locked}
                  onChange={(e) =>
                    choose(
                      e.target.checked
                        ? [...targets, name]
                        : targets.filter((x) => x !== name),
                    )
                  }
                />
                {t(
                  'Доработать с Gemini|שיפור עם Gemini|تعديل مع Gemini|Revise with Gemini',
                )}
              </label>
            </div>
          )
        })}
      </div>
      {!!targets.length && (
        <div className={s.output}>
          <label>
            {t(
              'Что изменить?|מה לשנות?|ما الذي تريد تغييره؟|What should change?',
            )}
            <strong>
              {targets.map((name) => t(outputs[name][0])).join(' · ')}
            </strong>
            <textarea
              dir="auto"
              rows={3}
              disabled={locked}
              maxLength={1500}
              value={comment}
              onChange={(e) => note(e.target.value)}
              placeholder={t(
                'Например, сократи вступление и добавь крупный план картины.|למשל, לקצר את הפתיחה ולהוסיף תקריב.|مثلا اختصر المقدمة وأضف لقطة قريبة.|For example, shorten the opening and add a close-up.',
              )}
            />
          </label>
          <VoiceBrief
            id={id}
            photo={photo}
            lang={lang}
            t={t}
            label="Надиктовать комментарий|הכתבת הערה|إملاء ملاحظة|Dictate feedback"
            disabled={locked || !form.ready}
            remaining={1500 - addition.length}
            onBusy={voice}
            onText={(text) => note(addition + text)}
          />
          <small>
            {t(
              'Gemini получит фото, задание, обе части и комментарий. Заменятся только отмеченные части. Утвердите их заново.|Gemini יקבל תמונה, הנחיות, שני חלקים והערה. רק החלקים שסומנו יוחלפו וידרשו אישור מחדש.|سيتلقى Gemini الصورة والتعليمات والجزأين والتعليق. ستتغير الأجزاء المحددة فقط وستحتاج إلى موافقة جديدة.|Gemini will receive the image, brief, both parts and feedback. Only selected parts will change and need approval again.',
            )}
          </small>
          <button
            className="primary"
            type="button"
            disabled={
              locked ||
              !form.ready ||
              !comment.trim() ||
              !(form.script.trim() || form.narration.trim())
            }
            onClick={() => action('revise')}
          >
            {t('Изменить выбранное|עדכון הבחירה|تعديل المحدد|Revise selection')}
          </button>
        </div>
      )}
      <button
        type="button"
        className="secondary"
        disabled={locked || !dirty}
        onClick={() => action('save')}
      >
        {t('Сохранить черновик|שמירת טיוטה|حفظ المسودة|Save draft')}
      </button>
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
                ? 'Есть правки. Сохраните черновик или утвердите изменения.|שמרו את השינויים בתסריט בנפרד.|احفظ تعديلات النص بشكل منفصل.|Save script changes separately.'
                : form.approved
                  ? 'Текст и сценарий утверждены. Можно перейти к монтажу.|הטקסט והתסריט אושרו. אפשר לערוך.|تم اعتماد النص والسيناريو. يمكنك المونتاج.|Both approved. Ready to edit.'
                  : pending
                    ? 'Для монтажа утвердите обе части.|אשרו את שני החלקים לפני העריכה.|اعتمد الجزأين قبل المونتاج.|Approve both parts before editing.'
                    : form.rev
                      ? 'Черновик сохранён|הטיוטה נשמרה|حُفظت المسودة|Draft saved'
                      : '',
          )}
        </strong>
      )}
    </section>
  )
}
