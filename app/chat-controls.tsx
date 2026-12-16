'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { chatPhrases, isChatPhrase, type ChatInvite, type ChatMessage, type ChatMode, type ChatThread } from '../lib/chat'
import type { Translate } from './delivery-controls'

export const messagesLabel = 'Сообщения|הודעות|الرسائل|Messages'
const anonymousLabel = 'Анонимный|אנונימי|مجهول الهوية|Anonymous'
const openLabel = 'Открытый|גלוי|مفتوح|Open'
const loading = 'Загрузка…|טוען…|جارٍ التحميل…|Loading…'
const chatUnavailable = 'Чат недоступен. Проверьте ссылку или обновите список.|השיחה אינה זמינה. בדקו את הקישור או רעננו את הרשימה.|الدردشة غير متاحة. تحقق من الرابط أو حدّث القائمة.|Chat unavailable. Check the link or refresh the list.'
const pilotNote = 'Пробный чат по приглашению. Ссылку может принять один покупатель с доступом к сайту.|צ׳אט ניסיוני בהזמנה. קונה אחד עם גישה לאתר יכול להשתמש בקישור.|دردشة تجريبية بالدعوة. يمكن لمشترٍ واحد لديه وصول للموقع قبول الرابط.|Pilot chat by invitation. One buyer with site access can use the link.'

class ChatError extends Error {
  constructor(readonly status: number) { super(String(status)) }
}

async function chatRequest<T>(query = '', data?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/chat' + query, {
    ...(data ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-avira': '1' },
      body: JSON.stringify(data),
    } : {}),
    signal,
  })
  if (!response.ok) throw new ChatError(response.status)
  return response.json() as Promise<T>
}

export function ChatInviteCreator({ listingId, t }: { listingId: string; t: Translate }) {
  const [mode, setMode] = useState<ChatMode>('anonymous')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState(false)

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(false)
    setCopied(false)
    try {
      const result = await chatRequest<{ id: string }>('', { action: 'invite', listingId, mode })
      setLink(new URL('/?chatInvite=' + result.id, window.location.origin).href)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return <div className="chat-invite">
    <form onSubmit={create}>
      <label>{t('Режим чата|מצב שיחה|وضع الدردشة|Chat mode')}
        <select value={mode} onChange={event => {
          setMode(event.target.value as ChatMode)
          setLink('')
          setCopied(false)
        }} disabled={busy}>
          <option value="anonymous">{t(anonymousLabel)}</option>
          <option value="open">{t(openLabel)}</option>
        </select>
      </label>
      <small>{t(mode === 'anonymous'
        ? 'Имя и контакты скрыты. Для сообщений доступны готовые фразы.|השם ופרטי הקשר מוסתרים. אפשר לשלוח הודעות מוכנות.|الاسم وبيانات الاتصال مخفية. يمكن إرسال عبارات جاهزة.|Name and contacts are hidden. Use the preset messages.'
        : 'Покупатель увидит имя автора из черновика. В чате можно писать свои контакты.|הקונה יראה את שם האמן מהטיוטה. אפשר לשתף פרטי קשר בצ׳אט.|سيظهر اسم الفنان من المسودة للمشتري. يمكن مشاركة بيانات الاتصال في الدردشة.|The buyer can see the artist name from this draft. You can share your contact details in the chat.')}</small>
      <button className="secondary" disabled={busy}>{t('Создать ссылку для покупателя|יצירת קישור לקונה|أنشئ رابطًا للمشتري|Create buyer invite')}</button>
    </form>
    {link && <>
      <label>{t('Ссылка на чат|קישור לצ׳אט|رابط الدردشة|Chat link')}
        <input dir="ltr" readOnly value={link} onFocus={event => event.currentTarget.select()} />
      </label>
      <button className="link" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setCopied(true) } catch { setCopied(false) }
      }}>{t(copied ? 'Скопировано|הועתק|تم النسخ|Copied' : 'Скопировать ссылку|העתקת הקישור|انسخ الرابط|Copy link')}</button>
      <small>{t(pilotNote)}</small>
    </>}
    {error && <p role="alert">{t(chatUnavailable)}</p>}
  </div>
}

export function ChatConsole({ t, initialInvite }: { t: Translate; initialInvite: string }) {
  const [inviteId, setInviteId] = useState(initialInvite)
  const [threadId, setThreadId] = useState('')
  const [invite, setInvite] = useState<ChatInvite>()
  const [thread, setThread] = useState<ChatThread>()
  const [threads, setThreads] = useState<ChatThread[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [content, setContent] = useState('')
  const [loadingData, setLoadingData] = useState(true)
  const [guest, setGuest] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [actionFailed, setActionFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const outgoing = useRef<{ threadId: string; content: string; messageId: string } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const query = threadId ? '?thread=' + encodeURIComponent(threadId) : inviteId ? '?invite=' + encodeURIComponent(inviteId) : ''
    let inFlight = false
    setLoadingData(true)
    setLoadFailed(false)

    async function refresh() {
      if (inFlight) return
      inFlight = true
      try {
        if (threadId) {
          const result = await chatRequest<{ thread: ChatThread; messages: ChatMessage[] }>(query, undefined, controller.signal)
          if (controller.signal.aborted) return
          setThread(result.thread)
          setMessages(result.messages)
        } else if (inviteId) {
          const result = await chatRequest<ChatInvite>(query, undefined, controller.signal)
          if (controller.signal.aborted) return
          setInvite(result)
          if (result.threadId) setThreadId(result.threadId)
        } else {
          const result = await chatRequest<{ threads: ChatThread[] }>(query, undefined, controller.signal)
          if (controller.signal.aborted) return
          setThreads(result.threads)
        }
        setGuest(false)
        setLoadFailed(false)
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof ChatError && error.status === 401) {
          setGuest(true)
          setThread(undefined)
          setMessages([])
        } else {
          setLoadFailed(true)
        }
      } finally {
        inFlight = false
        if (!controller.signal.aborted) setLoadingData(false)
      }
    }

    void refresh()
    const timer = setInterval(() => { if (!document.hidden) void refresh() }, 5000)
    return () => { controller.abort(); clearInterval(timer) }
  }, [inviteId, threadId, reload])

  async function join() {
    if (busy) return
    setBusy(true)
    setActionFailed(false)
    try {
      const result = await chatRequest<{ id: string }>('', { action: 'join', inviteId })
      setThreadId(result.id)
    } catch {
      setActionFailed(true)
    } finally {
      setBusy(false)
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!content.trim() || busy) return
    setBusy(true)
    setActionFailed(false)
    try {
      if (outgoing.current?.threadId !== threadId || outgoing.current?.content !== content) {
        outgoing.current = { threadId, content, messageId: crypto.randomUUID() }
      }
      await chatRequest('', { action: 'send', ...outgoing.current })
      outgoing.current = null
      setContent('')
      setReload(value => value + 1)
    } catch {
      setActionFailed(true)
    } finally {
      setBusy(false)
    }
  }

  function showList() {
    setInviteId('')
    setThreadId('')
    setInvite(undefined)
    setThread(undefined)
    setMessages([])
    setContent('')
    setActionFailed(false)
  }

  function heading(item: Pick<ChatInvite, 'title' | 'artistName' | 'mode'>) {
    return item.mode === 'anonymous'
      ? t('Анонимный диалог|שיחה אנונימית|محادثة مجهولة|Anonymous conversation')
      : item.title + ' · ' + item.artistName
  }

  if (guest) {
    const returnTo = initialInvite ? '/?chatInvite=' + encodeURIComponent(initialInvite) : '/?messages=1'
    return <a className="link" href={'/auth/sign-in?return_to=' + encodeURIComponent(returnTo)}>
      {t('Войдите, чтобы открыть сообщения|התחברו כדי לפתוח הודעות|سجل الدخول لفتح الرسائل|Sign in to open messages')}
    </a>
  }

  return <div className="stack">
    {(threadId || inviteId) && <button className="link" type="button" onClick={showList} disabled={busy}>
      {t('Все диалоги|כל השיחות|كل المحادثات|All conversations')}
    </button>}
    {loadingData && !thread && <small role="status">{t(loading)}</small>}
    {!threadId && !inviteId && !loadingData && !loadFailed && <>
      {threads.length === 0 && <p>{t('Пока нет диалогов.|אין עדיין שיחות.|لا توجد محادثات بعد.|No conversations yet.')}</p>}
      {threads.map(item => <button className="chat-thread" key={item.id} onClick={() => {
        setThread(undefined)
        setMessages([])
        setContent('')
        setThreadId(item.id)
      }}>
        <span>{heading(item)}</span>
        <small>{t(item.viewerRole === 'artist' ? 'Покупатель|קונה|المشتري|Buyer' : 'Художник|אמן|الفنان|Artist')}</small>
      </button>)}
      <small>{t(pilotNote)}</small>
    </>}
    {inviteId && !threadId && invite && !loadFailed && <>
      <h4>{heading(invite)}</h4>
      {invite.mine ? <p>{t('Ждём, пока покупатель примет приглашение.|ממתינים לאישור ההזמנה מהקונה.|بانتظار قبول المشتري للدعوة.|Waiting for a buyer to accept the invite.')}</p>
        : <button className="primary" onClick={() => void join()} disabled={busy}>
          {t('Открыть диалог|פתיחת שיחה|افتح المحادثة|Open conversation')}
        </button>}
    </>}
    {threadId && thread?.id === threadId && <>
      <h4>{heading(thread)}</h4>
      <div className="chat-log" aria-label={t(messagesLabel)} role="region" tabIndex={0}>
        {messages.length === 0 && <small>{t('Напишите первое сообщение.|כתבו הודעה ראשונה.|اكتب الرسالة الأولى.|Send the first message.')}</small>}
        {messages.map(message => <div className={'chat-bubble ' + (message.role === thread.viewerRole ? 'chat-own' : '')} key={message.id}>
          <small>{t(message.role === thread.viewerRole ? 'Вы|אתם|أنت|You' : message.role === 'artist' ? 'Художник|אמן|الفنان|Artist' : 'Покупатель|קונה|المشتري|Buyer')}</small>
          <p>{thread.mode === 'anonymous' && isChatPhrase(message.body) ? t(chatPhrases[message.body]) : message.body}</p>
        </div>)}
      </div>
      <form onSubmit={send}>
        {thread.mode === 'anonymous' ? <label>
          {t('Выберите фразу|בחרו הודעה מוכנה|اختر عبارة|Choose a preset message')}
          <select required value={content} onChange={event => setContent(event.target.value)} disabled={busy}>
            <option value="">{t('Выбрать|בחירה|اختر|Choose')}</option>
            {Object.entries(chatPhrases).map(([key, phrase]) => <option value={key} key={key}>{t(phrase)}</option>)}
          </select>
        </label> : <label>
          {t('Ваше сообщение|ההודעה שלכם|رسالتك|Your message')}
          <textarea value={content} onChange={event => setContent(event.target.value)} maxLength={2000} required disabled={busy} />
        </label>}
        <button className="primary" disabled={busy || loadFailed || !content.trim()}>{t('Отправить|שליחה|إرسال|Send')}</button>
      </form>
    </>}
    {(loadFailed || actionFailed) && <p role="alert">{t(chatUnavailable)}</p>}
  </div>
}
