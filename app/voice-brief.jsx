'use client'
import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'
import s from './video-slots.module.css'

function release(session) {
  clearInterval(session.timer)
  session.stream?.getTracks().forEach((track) => track.stop())
}

export function VoiceBrief({
  label,
  id,
  photo,
  lang,
  t,
  disabled,
  onText,
  onBusy,
  remaining,
}) {
  const session = useRef(null)
  const [phase, setPhase] = useState('')
  const [seconds, time] = useState(0)
  const [message, tell] = useState('')
  const [extra, keep] = useState('')
  useEffect(
    () => () => {
      const x = session.current
      session.current = null
      if (x) {
        x.abort.abort()
        release(x)
      }
    },
    [],
  )
  function end(x, msg = '') {
    if (session.current !== x) return
    session.current = null
    release(x)
    x.abort.abort()
    setPhase('')
    onBusy(false)
    tell(msg)
  }
  function stop(x) {
    if (session.current !== x || x.rec?.state !== 'recording') return
    setPhase('processing')
    x.rec.stop()
    release(x)
  }
  async function begin() {
    if (session.current) return
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder ||
      !window.OfflineAudioContext
    ) {
      tell(
        t(
          'Голосовой ввод недоступен в этом браузере. Можно набрать текст.|הכתבה אינה זמינה בדפדפן זה. אפשר להקליד.|الإملاء غير متاح في هذا المتصفح. يمكنك الكتابة.|Dictation is unavailable in this browser. You can type instead.',
        ),
      )
      return
    }
    const x = { abort: new AbortController() }
    session.current = x
    setPhase('waiting')
    time(0)
    onBusy(true)
    tell('')
    keep('')
    try {
      x.stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1 },
      })
      if (session.current !== x) {
        release(x)
        return
      }
      const chunks = []
      const rec = (x.rec = new MediaRecorder(x.stream))
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      rec.onerror = () =>
        end(
          x,
          t(
            'Ошибка записи. Попробуйте ещё раз.|שגיאת הקלטה. נסו שוב.|خطأ في التسجيل. حاول مجددًا.|Recording failed. Try again.',
          ),
        )
      rec.onstop = async () => {
        if (session.current !== x) return
        release(x)
        setPhase('processing')
        try {
          const encoded = await new Blob(chunks, {
            type: rec.mimeType,
          }).arrayBuffer()
          const decoded = await new OfflineAudioContext(
            1,
            1,
            16000,
          ).decodeAudioData(encoded)
          const samples = decoded.getChannelData(0).subarray(0, 960000)
          const pcm = new DataView(new ArrayBuffer(samples.length * 2))
          let peak = 0
          samples.forEach((v, i) => {
            peak = Math.max(peak, Math.abs(v))
            pcm.setInt16(
              i * 2,
              Math.round(Math.max(-1, Math.min(1, v)) * 32767),
              true,
            )
          })
          if (peak < 0.001 || samples.length < 4000) throw 422
          if (session.current !== x) return
          const params = new URLSearchParams({
            script: '1',
            dictate: '1',
            id,
            photo,
            lang,
          })
          const r = await fetch('/api/desk?' + params, {
            method: 'POST',
            headers: {
              'x-avira': '1',
              'content-type': 'application/octet-stream',
            },
            body: pcm.buffer,
            signal: x.abort.signal,
          })
          if (!r.ok) throw r.status
          const text = (await r.json()).transcript?.trim()
          if (session.current !== x) return
          if (!text) throw 422
          if (text.length > remaining) {
            keep(text)
            end(
              x,
              t(
                'Текст не помещается. Скопируйте нужную часть из поля ниже.|הטקסט ארוך מדי. העתיקו את החלק הנדרש למטה.|النص طويل. انسخ الجزء المطلوب أدناه.|Too long. Copy the part you need below.',
              ),
            )
          } else {
            onText(text)
            end(
              x,
              t(
                'Текст добавлен. Проверьте его перед созданием сценария.|הטקסט נוסף. בדקו לפני יצירת התסריט.|تمت إضافة النص. راجعه قبل إنشاء السيناريو.|Text added. Review it before generating the script.',
              ),
            )
          }
        } catch (e) {
          end(
            x,
            t(
              e === 429
                ? 'Лимит запросов исчерпан. Попробуйте позже.|המכסה הסתיימה. נסו מאוחר יותר.|نفدت الحصة. حاول لاحقًا.|Request limit reached. Try later.'
                : 'Не удалось распознать речь. Попробуйте ещё раз или напишите текст.|לא ניתן לזהות דיבור. נסו שוב או הקלידו.|تعذر التعرف على الكلام. حاول ثانية أو اكتب.|Could not transcribe. Try again or type.',
            ),
          )
        }
      }
      rec.start()
      setPhase('recording')
      const start = Date.now()
      x.timer = setInterval(() => {
        const elapsed = Math.floor((Date.now() - start) / 1000)
        time(elapsed)
        if (elapsed >= 60) stop(x)
      }, 250)
    } catch {
      end(
        x,
        t(
          'Проверьте микрофон и разрешение на запись в браузере.|בדקו את המיקרופון והרשאות ההקלטה בדפדפן.|تحقق من الميكروفون وإذن التسجيل.|Check your microphone and browser permission.',
        ),
      )
    }
  }
  return (
    <div className={s.dictation}>
      <div className={s.modes}>
        {!phase && (
          <button
            type="button"
            className={s.mic}
            disabled={disabled || remaining < 1}
            onClick={begin}
          >
            <Mic size={18} />
            {t(
              label || 'Надиктовать идею|הכתבת רעיון|إملاء الفكرة|Dictate idea',
            )}
          </button>
        )}
        {phase === 'recording' && (
          <button
            type="button"
            className={s.stopMic}
            onClick={() => stop(session.current)}
          >
            <Square size={14} fill="currentColor" />
            {t(
              'Остановить и распознать|עצירה ותמלול|إيقاف ونسخ|Stop and transcribe',
            )}{' '}
            <bdi>0:{String(seconds).padStart(2, '0')}</bdi>
          </button>
        )}
        {phase && (
          <button
            type="button"
            className="link"
            onClick={() => end(session.current)}
          >
            {t('Отмена|ביטול|إلغاء|Cancel')}
          </button>
        )}
      </div>
      <small role="status">
        {phase === 'processing'
          ? t('Распознаём речь…|מתמללים…|جارٍ النسخ…|Transcribing…')
          : phase === 'waiting'
            ? t(
                'Разрешите доступ к микрофону|אשרו גישה למיקרופון|اسمح بالوصول للميكروفون|Allow microphone access',
              )
            : message ||
              t(
                'До 60 секунд. При остановке или через минуту запись отправится в Google Gemini. Чтобы не отправлять, отмените запись.|עד 60 שניות. בעצירה או אחרי דקה ההקלטה תישלח ל-Google Gemini. בטלו לפני כן כדי לא לשלוח.|حتى ٦٠ ثانية. يُرسل التسجيل إلى Google Gemini عند الإيقاف أو بعد دقيقة. ألغِ قبل ذلك لمنع الإرسال.|Up to 60 seconds. Audio goes to Google Gemini on stop or after a minute. Cancel before then to discard.',
              )}
      </small>
      {extra && <textarea readOnly dir="auto" value={extra} />}
    </div>
  )
}
