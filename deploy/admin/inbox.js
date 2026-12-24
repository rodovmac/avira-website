'use strict'
let openSupportTicket
function mountInbox() {
  const root = document.querySelector('#inbox'),
    $ = (s) => root.querySelector(s)
  const languages = {
    ru: 'Русский',
    he: 'Иврит',
    ar: 'Арабский',
    en: 'Английский',
  }
  const channels = {
    site: 'Чат сайта',
    web: 'Форма → почта',
    email: 'Почта',
    wa: 'WhatsApp',
  }
  const states = {
    queued: 'В очереди',
    sending: 'Отправляется',
    sent: 'Отправлено',
    error: 'Ошибка отправки',
  }
  const options = (obj) =>
    Object.entries(obj)
      .map(([key, v]) => `<option value="${key}">${v}</option>`)
      .join('')
  const send = (data, path = 'launch') =>
    api('/admin/api/' + path, { method: 'POST', body: JSON.stringify(data) })
  const translate = (text, to, from) => send({ text, to, from }, 'translate')
  const prefs = 'avira-language-' + state.user.email
  const rows = new Map(),
    cache = new Map(),
    drafts = new Map()
  let active,
    before,
    refreshing = false,
    working = false,
    preview,
    pending
  root.innerHTML = `<div class="ib-tools"><h1>Переписка</h1><label>Мой язык <select id="readLang">${options(languages)}</select></label></div>
 <p class="sub" id="health"></p><p role="status" id="ibError"></p>
 <div class="ib-grid"><section><select id="filterChannel" aria-label="Канал"><option value="">Все каналы</option>${options(channels)}</select>
 <input id="findThread" type="search" placeholder="Поиск по переписке"><div id="ibList"></div>
 <button class="quiet" id="older" hidden>Загрузить ещё</button></section>
 <section id="ibChat" hidden><h3 id="contact"></h3><div role="log" id="ibHistory"></div>
 <div id="ibWrite"><label>Язык ответа <select id="target"><option value="">Выберите язык</option>${options(languages)}</select></label>
 <textarea dir="auto" id="draft" maxlength="3000" placeholder="Напишите ответ на своём языке"></textarea>
 <div id="preview" hidden><b>Получатель увидит</b><p dir="auto"></p></div>
 <div class="ib-tools"><button class="quiet" id="prepare">Проверить перевод</button><button class="button" id="sendAnswer" disabled>Отправить</button></div></div></section></div>`
  const lang = $('#readLang'),
    target = $('#target'),
    draft = $('#draft'),
    log = $('#ibHistory')
  lang.value = localStorage.getItem(prefs) || 'ru'
  function clear() {
    preview = null
    $('#preview').hidden = true
    $('#sendAnswer').disabled = true
  }
  function remember() {
    if (active) drafts.set(active.id, { text: draft.value, to: target.value })
  }
  function choose(r) {
    if (working) return
    remember()
    clear()
    active = r
    draft.value = drafts.get(r.id)?.text || ''
    target.value = drafts.get(r.id)?.to || ''
    $('#ibChat').hidden = false
    $('#ibWrite').hidden = !!r.closed
    $('#contact').textContent =
      channels[r.channel] +
      (channels[r.channel] === r.name ? '' : ' · ' + r.name) +
      ' · № ' +
      r.id
    $('#sendAnswer').textContent = 'Отправить · ' + channels[r.channel]
    draw(true)
  }
  openSupportTicket = (id) => {
    pending = id
    if (rows.has(id)) {
      pending = null
      choose(rows.get(id))
    }
  }
  function draw(scroll = false) {
    const query = $('#findThread').value.toLowerCase(),
      filter = $('#filterChannel').value
    const sorted = [...rows.values()].sort((a, b) => b.created - a.created)
    const list = $('#ibList')
    list.innerHTML =
      sorted
        .filter(
          (r) =>
            (!filter || filter === r.channel) &&
            [r.name, r.subject, r.body, r.id, ...r.answers.map((a) => a.reply)]
              .join(' ')
              .toLowerCase()
              .includes(query),
        )
        .map(
          (r) =>
            `<button data-ticket="${e(r.id)}" aria-pressed="${r.id === active?.id}"><small>${channels[r.channel]} · ${date(r.created)}</small><strong dir="auto">${e(r.name)} · ${e(r.subject)}</strong><span dir="auto">${e(r.body.slice(0, 80))}</span><small>№ ${e(r.id)} · ${r.closed ? 'Закрыто' : states[r.answers.at(-1)?.status || r.status] || 'Новое'}</small></button>`,
        )
        .join('') || '<p>Нет обращений</p>'
    if (!active) return
    const history = sorted
      .filter((r) => r.thread === active.thread)
      .flatMap((r) => [
        r,
        ...r.answers.map((a) => ({ ...a, out: true })),
        ...(r.reply
          ? [
              {
                out: true,
                reply: r.reply,
                status: r.status,
                created: r.created,
              },
            ]
          : []),
      ])
      .sort((a, b) => a.created - b.created)
    const bottom =
      scroll || log.scrollHeight - log.scrollTop - log.clientHeight < 60
    log.innerHTML = history
      .map((m) =>
        m.out
          ? `<article class="ib-out"><small>AVIRA · ${date(m.created)} · ${states[m.status] || ''}</small>${m.draft && m.draft !== m.reply ? `<p dir="auto">${e(m.draft)}</p>` : ''}<p dir="auto">${e(m.reply)}</p></article>`
          : `<article class="${m.id === active.id ? 'ib-selected' : ''}"><small>${date(m.created)} · № ${e(m.id)} · Оригинал</small><p dir="auto">${e(m.body)}</p><div data-translation="${e(m.id)}"></div></article>`,
      )
      .join('')
    if (bottom) log.scrollTop = log.scrollHeight
    const selected = active.id,
      to = lang.value
    for (const el of log.querySelectorAll('[data-translation]')) {
      const id = el.dataset.translation,
        key = id + to
      if (!state.user.translator) {
        el.textContent = 'Переводчик не подключён'
        continue
      }
      if (!cache.has(key)) cache.set(key, translate(rows.get(id).body, to))
      cache
        .get(key)
        .then((result) => {
          if (!el.isConnected || active.id !== selected) return
          el.innerHTML = `<small>${languages[result.source] || 'Авто'} → ${languages[to]}</small><p dir="auto">${e(result.text)}</p>`
          if (
            id === selected &&
            !target.value &&
            Object.hasOwn(languages, result.source)
          )
            target.value = result.source
          if (bottom) log.scrollTop = log.scrollHeight
        })
        .catch(() => {
          cache.delete(key)
          el.textContent = 'Перевод недоступен'
        })
    }
  }
  $('#ibList').onclick = (ev) => {
    const id = ev.target.closest('[data-ticket]')?.dataset.ticket
    if (id) choose(rows.get(id))
  }
  $('#findThread').oninput = $('#filterChannel').onchange = () => draw()
  lang.onchange = () => {
    localStorage.setItem(prefs, lang.value)
    clear()
    draw()
  }
  target.onchange = draft.oninput = clear
  function lock(value) {
    working = value
    for (const el of [lang, target, draft, $('#prepare')]) el.disabled = value
    $('#sendAnswer').disabled = value || !preview
  }
  $('#prepare').onclick = async () => {
    clear()
    if (!draft.value.trim() || !target.value)
      return notify('Введите ответ и выберите язык получателя', true)
    lock(true)
    try {
      const text = draft.value.trim(),
        to = target.value
      const reply =
        to === lang.value ? text : (await translate(text, to, lang.value)).text
      if (reply.length > 3000) throw Error('Сократите ответ до 3000 символов')
      preview = {
        op: 'reply',
        id: active.id,
        nonce: crypto.randomUUID(),
        draft: text,
        lang: to,
        reply,
      }
      $('#preview p').textContent = reply
      $('#preview').hidden = false
    } catch (err) {
      notify(err.message, true)
    } finally {
      lock(false)
    }
  }
  $('#sendAnswer').onclick = async () => {
    if (!preview || working) return
    lock(true)
    try {
      const result = await send(preview)
      draft.value = ''
      clear()
      notify(states[result.status])
      await refresh()
    } catch (err) {
      notify(err.message, true)
    } finally {
      lock(false)
    }
  }
  async function refresh(older = false) {
    if (refreshing || !root.isConnected) return
    refreshing = true
    try {
      const data = await send({
        op: 'inbox',
        before: older ? before : undefined,
      })
      if (!root.isConnected) return
      $('#ibError').textContent = ''
      $('#health').textContent =
        ['wa', 'email']
          .map(
            (c) =>
              channels[c] +
              (Date.now() -
                (data.health.find((h) => h.channel === c)?.success || 0) <
              180000
                ? ' · на связи'
                : ' · нет связи'),
          )
          .join('   /   ') +
        '   /   ' +
        (state.user.translator
          ? 'Автоперевод включён'
          : 'Переводчик не подключён')
      if (older || before === undefined) before = data.before
      $('#older').hidden = !before
      let changed = false
      for (const r of data.tickets) {
        if (JSON.stringify(rows.get(r.id)) !== JSON.stringify(r)) changed = true
        rows.set(r.id, r)
      }
      if (pending && rows.has(pending)) {
        choose(rows.get(pending))
        pending = null
      } else if (pending && before) {
        refreshing = false
        return refresh(true)
      } else if (!active && rows.size) choose(rows.values().next().value)
      else if (changed || !rows.size) {
        if (active) {
          active = rows.get(active.id)
          $('#ibWrite').hidden = !!active.closed
        }
        draw()
      }
    } catch (err) {
      $('#ibError').textContent = err.message
    } finally {
      refreshing = false
    }
  }
  $('#older').onclick = () => refresh(true)
  refresh()
  const timer = setInterval(() => {
    if (!root.isConnected) clearInterval(timer)
    else if (!document.hidden) refresh()
  }, 8000)
}
