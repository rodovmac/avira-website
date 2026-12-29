'use client'
import { useState, useEffect } from 'react'
import { VoiceBrief } from './voice-brief'
import s from './video-slots.module.css'
const errors = {
  404: 'Сохраните картину с главным фото и откройте её снова.|שמרו את התמונה הראשית ופתחו שוב.|احفظ الصورة الرئيسية وافتح اللوحة مجددًا.|Save the main photo and reopen this painting.',
  409: 'Текст изменён в другой вкладке. Скопируйте правки и откройте картину снова.|התסריט השתנה. העתיקו את העריכות ופתחו שוב.|تغير النص. انسخ تعديلاتك وأعد فتح اللوحة.|Script changed elsewhere. Copy your edits and reopen the painting.',
  429: 'Лимит запросов исчерпан. Попробуйте позже.|המכסה הסתיימה. נסו שוב מאוחר יותר.|نفدت الحصة. حاول لاحقًا.|Request limit reached. Try again later.',
  502: 'Gemini не вернул текст. Попробуйте ещё раз.|לא התקבל תסריט. נסו שוב.|لم يصل النص. حاول مجددًا.|No script from Gemini. Try again.',
  503: 'Gemini пока не подключён. Можно написать и сохранить текст вручную.|Gemini עדיין לא מחובר. אפשר לכתוב ולשמור ידנית.|لم يتصل Gemini بعد. يمكنك كتابة النص وحفظه يدويًا.|Gemini is not connected yet. You can write and save a script manually.',
}
export function PaintingScript({
  id,
  photo,
  lang,
  t,
  disabled,
  onApproved,
  onWorking,
}) {
  const [form, set] = useState({ idea: '', script: '', narration: '', rev: 0 })
  const [busy, wait] = useState(!!id)
  const [dictating, voice] = useState(false)
  const [error, fail] = useState(0)
  const locked = busy || disabled || dictating
  useEffect(() => {
    onWorking(busy || dictating)
    return () => onWorking(false)
  }, [busy, dictating, onWorking])
  async function action(op) {
    if (
      op === 'narrate' &&
      form.narration.trim() &&
      !confirm(
        t(
          'Заменить текст новым вариантом?|להחליף את הטקסט?|استبدال النص؟|Replace the text?',
        ),
      )
    )
      return
    wait(true)
    fail(0)
    try {
      const r = await fetch('/api/desk?script=1', {
        method: 'POST',
        headers: { 'x-avira': '1', 'content-type': 'application/json' },
        body: JSON.stringify({
          id,
          photo,
          lang,
          op,
          idea: form.idea,
          mode: form.idea.trim() ? 'idea' : 'auto',
          narration: form.narration,
          script: form.script,
          rev: form.rev,
          target: 'narration',
        }),
      })
      if (!r.ok) throw r.status
      const data = await r.json()
      set((old) => ({ ...old, ...data }))
      onApproved(data.narrationApproved ? data.rev : 0)
    } catch (e) {
      fail(typeof e === 'number' ? e : 500)
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    if (id && photo) action('load')
  }, [id, photo, lang])
  if (!id || !photo) return <p>{t(errors[404])}</p>
  const prefix = form.idea.trimEnd() ? form.idea.trimEnd() + ' ' : ''
  function edit(changes) {
    set({ ...form, ...changes, narrationApproved: 0 })
    onApproved(0)
  }
  return (
    <div className={s.output}>
      <label>
        {t(
          'Что сказать о картине?|מה לספר על היצירה?|ماذا نقول عن اللوحة؟|What should we say about the painting?',
        )}
        <textarea
          dir="auto"
          disabled={locked}
          value={form.idea}
          rows={3}
          maxLength={1500}
          onChange={(e) => edit({ idea: e.target.value })}
          placeholder={t(
            'Напишите или надиктуйте пожелания. Если оставить поле пустым, Gemini изучит картину.|כתבו או הכתיבו. אפשר להשאיר ריק ליצירה לפי התמונה.|اكتب أو أملِ. اتركه فارغًا للتوليد من الصورة.|Type or dictate. Leave blank to use the painting alone.',
          )}
        />
      </label>
      <VoiceBrief
        {...{ id, photo, lang, t }}
        disabled={locked || !form.ready}
        remaining={1500 - prefix.length}
        onBusy={voice}
        onText={(text) => edit({ idea: prefix + text })}
      />
      <small>
        {t(
          'Для создания текста Gemini получит фото и пожелания, для перевода и озвучки — утверждённый текст. Google может использовать данные бесплатного тарифа для обучения. Не добавляйте личные данные.|Gemini יקבל תמונה והנחיות לכתיבה וטקסט מאושר לתרגום ולהקראה. Google עשויה להשתמש בנתונים לאימון. הימנעו ממידע אישי.|يتلقى Gemini الصورة والتوجيهات للكتابة والنص المعتمد للترجمة والصوت. قد تستخدم Google البيانات للتدريب. تجنب البيانات الشخصية.|Gemini receives the photo and brief to write, then approved text for translation and speech. Google may use free tier data for training. Avoid personal information.',
        )}
      </small>
      <button
        type="button"
        className="secondary"
        disabled={locked || !form.ready}
        onClick={() => action('narrate')}
      >
        {t(
          'Создать текст с Gemini|יצירת טקסט עם Gemini|إنشاء النص مع Gemini|Write with Gemini',
        )}
      </button>
      <label>
        {t('Текст для озвучки|טקסט לקריינות|نص التعليق|Narration')} ·{' '}
        {lang.toUpperCase()}
        <textarea
          dir="auto"
          rows={6}
          maxLength={1000}
          disabled={locked}
          value={form.narration}
          onChange={(e) => edit({ narration: e.target.value })}
          placeholder={t(
            'Отредактируйте результат или вставьте свой текст|ערכו או הדביקו טקסט משלכם|عدّل أو الصق نصك|Edit the result or paste your own text',
          )}
        />
      </label>
      <small>
        {form.narration.length}/1000 ·{' '}
        {t(
          'Рекомендуем 45–55 слов для 30 секунд|מומלץ 45–55 מילים ל-30 שניות|نوصي بـ45–55 كلمة لـ30 ثانية|Aim for 45–55 words for 30 seconds',
        )}
      </small>
      <div className={s.modes}>
        <button
          type="button"
          className="secondary"
          disabled={locked || !!form.narrationApproved}
          onClick={() => action('save')}
        >
          {t('Сохранить черновик|שמירת טיוטה|حفظ المسودة|Save draft')}
        </button>
        <button
          type="button"
          className="primary"
          disabled={
            locked ||
            !!form.narrationApproved ||
            !form.narration.trim() ||
            form.narration.length > 1000
          }
          onClick={() => action('approve')}
        >
          {form.narrationApproved
            ? t('✓ Текст утверждён|✓ הטקסט אושר|✓ تم الاعتماد|✓ Approved')
            : t('Утвердить текст|אישור הטקסט|اعتماد النص|Approve narration')}
        </button>
      </div>
      {busy && (
        <small role="status">
          {t('Подождите…|נא להמתין…|انتظر…|Please wait…')}
        </small>
      )}
      {error ? (
        <p role="alert">{t(errors[error] || errors[502])}</p>
      ) : form.ready === false ? (
        <p>{t(errors[503])}</p>
      ) : null}
    </div>
  )
}
