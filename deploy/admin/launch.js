async function launchPanel(input = {}) {
  const root = document.getElementById('launch')
  if (!root) return
  try {
    const data = await api('/admin/api/launch', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    const { cfg: c, tickets, messages, objects, clips, health, history } = data
    const flag = (name, title) =>
      `<label><input type="checkbox" name="${name}" ${c[name] ? 'checked' : ''}> ${title}</label>`
    const field = (k, label, type = 'text') =>
      `<label class="field">${label}<input name="${k}" type="${type}" value="${e(c[k])}" ${type === 'number' ? 'min="0" step="any"' : ''}></label>`
    const review = (
      o,
      v,
    ) => `<article class="card"><div class="card-body">${v ? (['rendering', 'error'].includes(o.state) ? '' : `<video controls preload="none" src="/admin/api/launch?id=${e(o.id)}"></video>`) : o.kind === 'listing' ? `<img loading="lazy" width="160" src="/admin/api/launch?art=${e(o.id)}" alt="">` : ''}
 <p>${e(o.title || o.work)} · ${e(o.alias || '')} · ${e(o.state)} ${v ? (o.rights ? ' · Реклама разрешена' : ' · Без рекламы') : e(o.price ?? '')}</p>
 ${['pending', 'approved'].includes(o.state) ? ['approved', 'rejected', 'hidden'].map((k) => `<button class="button" data-review-launch="${o.id}" data-video="${+v}" data-status="${k}">${{ approved: 'Одобрить', rejected: 'Отклонить', hidden: 'Снять' }[k]}</button>`).join('') : ''}</div></article>`
    root.innerHTML = `<h1>Запуск AVIRA</h1><p>Сегодня в Израиле ${c.today}. Сборы и списания отключены.</p>
 <h2>Три месяца с регистрации каждого художника</h2>
 ${data.periods.map((p) => `<form class="artist-period" data-owner="${e(p.artist)}"><b>${e(p.name)}</b> · ${p.artist.startsWith('profile:') ? 'Профиль' : 'Кабинет'} · ${!p.start ? 'Уточните дату' : p.days <= 0 ? 'Срок истёк, сборы остаются нулевыми' : p.days <= 7 ? 'Внимание, осталось дней ' + p.days : p.active ? 'Действует' : 'Ожидается'}<br><label>Начало <input required type="date" name="start" value="${e(p.start)}"></label><label> Первый день после льготы <input required type="date" name="end" value="${e(p.end)}"></label><button>Сохранить период</button></form>`).join('')}
 <details><summary>История изменений сроков</summary>${data.periodLog.map((p) => e(p.actor) + ' · ' + date(p.changed) + ' · ' + e(p.artist.slice(0, 16)) + ' · ' + p.start + ' — ' + p.end).join('<br>')}</details>
 <form class="form-grid" id="launch-options">
 ${flag('promo', 'Бесплатный период')}${flag('gateway', 'Разрешить шлюз в будущем (без включения оплаты)')}
 ${field('commission', 'Будущая комиссия, %', 'number')}${field('fee', 'Будущее размещение, ₪', 'number')}
 ${field('email', 'Подтверждённая почта', 'email')}${field('wa', 'Подтверждённый WhatsApp (+…)')}
 ${flag('auto', 'Создавать черновик видео автоматически')}${field('max', 'Лимит секунд', 'number')}
 <fieldset><legend>Шаблоны</legend>${['room', 'gallery', 'detail', 'story'].map((k) => `<label><input type="checkbox" name="templates" value="${k}" ${c.templates.includes(k) ? 'checked' : ''}>${k}</label>`).join('')}</fieldset>
 <button class="button">Сохранить настройки</button></form>
 <details><summary>Журнал настроек</summary>${history.map((r) => e(r.actor) + ' · ' + date(r.changed)).join('<br>')}</details>
 <h2>Интеграции</h2>${['wa', 'email']
   .map((k) => {
     const h = health.find((a) => a.channel === k)
     return (
       '<p>' +
       k +
       ' · последний обмен ' +
       (h?.success ? date(h.success) : 'не подтверждён') +
       '</p>'
     )
   })
   .join('')}
 <h2>Проверка телефона звонком</h2>
 <p>Позвоните на указанный номер. Продиктуйте код только ответившему пользователю. Код вводит сам пользователь в кабинете AVIRA.</p>
 ${data.calls.map((c) => `<p>${date(c.created)} · ${c.ready ? 'Код выдан' : 'Ожидает звонка'} <button class="button" data-call="${e(c.id)}">${c.ready ? 'Выдать новый код' : 'Начать звонок'}</button></p>`).join('') || 'Доступных заявок нет'}
 <h2>Споры и хранение</h2><p>90 дней после последнего сообщения. Пока спор открыт, удаление приостановлено. После решения старые сообщения могут быть удалены уже при следующей проверке.</p>
 ${data.conversations.map((c) => `<p>${e(c.kind)} · ${e(c.ref)} · ${date(c.updated)} <button class="button" data-dispute="${e(c.ref)}" data-kind="${e(c.kind)}" data-open="${c.opened ? 'no' : 'yes'}">${c.opened ? 'Завершить спор' : 'Открыть спор'}</button></p>`).join('')}
 <h2>Обращения и диалоги</h2><input id="ticket-search" placeholder="Поиск по тексту, каналу или коду">
 <select id="channel"><option value="">Все</option><option>web</option><option>wa</option><option>email</option><option>chat</option></select>
 <h3>Поддержка</h3>${tickets.map((r) => `<article data-channel="${r.channel}"><p>${date(r.created)} · ${r.channel} · № ${e(r.id)} · ${e(r.name)} · ${e(r.subject)} · ${e(r.status)}</p><p>${e(r.body)}</p><p>${e(r.reply)}</p>${r.closed ? 'Закрыто' : `<button data-reply="${r.id}">Ответить от AVIRA</button> <button data-close="${r.id}">Закрыть</button>`}</article>`).join('')}
 <h3>Диалоги участников</h3>${messages.map((m) => `<p data-channel="chat">${date(m.created)} · ${e(m.object)} · ${e(m.code)} · ${e(m.status)} · ${e(m.body)}</p>`).join('')}
 <h2>Работы и проекты</h2>${objects.map((o) => review(o, false)).join('')}<h2>AVIRA VIDEO STUDIO</h2>${clips.map((o) => review(o, true)).join('')}`
    const f = root.querySelector('#launch-options')
    root.querySelectorAll('.artist-period').forEach((form) => {
      form.onsubmit = (ev) => {
        ev.preventDefault()
        launchPanel({
          op: 'period',
          artist: form.dataset.owner,
          ...Object.fromEntries(new FormData(form)),
        })
      }
      form.elements.start.onchange = () => {
        const v = form.elements.start.value
        if (!v) {
          form.elements.end.value = ''
          return
        }
        const d = new Date(v),
          day = d.getUTCDate()
        d.setUTCMonth(d.getUTCMonth() + 3, 1)
        d.setUTCDate(
          Math.min(
            day,
            new Date(
              Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
            ).getUTCDate(),
          ),
        )
        form.elements.end.value = d.toISOString().slice(0, 10)
      }
    })
    f.onsubmit = (ev) => {
      ev.preventDefault()
      const d = new FormData(f)
      launchPanel({
        ...Object.fromEntries(d),
        templates: d.getAll('templates'),
        op: 'config',
      })
    }
    const search = root.querySelector('#ticket-search'),
      channel = root.querySelector('#channel')
    search.oninput = channel.onchange = () =>
      root
        .querySelectorAll('[data-channel]')
        .forEach(
          (el) =>
            (el.hidden =
              !!(channel.value && el.dataset.channel !== channel.value) ||
              !el.textContent
                .toLowerCase()
                .includes(search.value.toLowerCase())),
        )
    root.onclick = async (ev) => {
      const d = ev.target.dataset
      if (d.call) {
        ev.target.disabled = true
        try {
          const result = await api('/admin/api/launch', {
            method: 'POST',
            body: JSON.stringify({ op: 'startCall', id: d.call }),
          })
          alert(
            'Телефон ' +
              result.phone +
              '\nПродиктуйте код ' +
              result.pin +
              '\nСрок действия 10 минут. Не запрашивайте другие коды.',
          )
          await launchPanel()
        } catch (error) {
          notify(error.message, true)
          ev.target.disabled = false
        }
      }
      if (d.dispute) {
        const open = d.open === 'yes'
        if (
          confirm(
            open
              ? 'Открыть спор и приостановить удаление?'
              : 'Завершить спор? Если прошло 90 дней с последнего сообщения, переписка будет удалена.',
          )
        )
          launchPanel({ op: 'dispute', kind: d.kind, id: d.dispute, open })
      }
      if (d.close) launchPanel({ op: 'close', id: d.close })
      if (d.reply) {
        const reply = prompt('Текст ответа для очереди отправки')
        if (reply) launchPanel({ op: 'reply', id: d.reply, reply })
      }
      if (d.reviewLaunch) {
        const reason = d.status === 'approved' ? '' : prompt('Причина решения')
        if (reason !== null)
          launchPanel({
            op: 'review',
            id: d.reviewLaunch,
            state: d.status,
            reason,
            video: d.video === '1',
          })
      }
    }
  } catch (error) {
    notify(error.message, true)
    if (!root.querySelector('form')) root.textContent = error.message
  }
}
