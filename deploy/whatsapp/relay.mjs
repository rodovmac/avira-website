import { DatabaseSync } from 'node:sqlite'
import { chatPhrases } from '../../lib/chat.ts'

const acceptedPhrases = new Set(Object.values(chatPhrases).flatMap(phrase => phrase.split('|')))
const phoneNumber = /^[1-9]\d{7,14}$/
const artworkCode = /^ART-[0-8]$/
const firstLine = /^AVIRA (ART-[0-8])(?:\n|$)/
const contactCue = /(?:телефон|телега|телеграм|инстаграм|ватсап|вотсап|позвони|пиши(?:те)?\s+мне|меня зовут|мой адрес|мой номер|улица|квартира|WhatsApp|telegram|instagram|signal|e-mail|email|my name|my number|my address|call me|text me|טלפון|כתובת|וואטסאפ|טלגרם|אינסטגרם|קוראים לי|رقمي|هاتفي|عنواني|واتساب|تلغرام|انستغرام|اسمي)/iu
const contactPattern = /[@＠]|https?\s*[:：]|www\s*\.|(?:[\p{L}\p{N}-]+\s*[.。．]\s*)+(?:com|net|org|il|ru|me|link|io|co|info|app|dev)(?![\p{L}\p{N}])/iu

export function readConfig(input) {
  const { businessNumber, buyers, artistsByArtwork, textMode = 'phrases' } = input
  if (!phoneNumber.test(businessNumber) || !Array.isArray(buyers) ||
      buyers.length < 1 || new Set(buyers).size !== buyers.length ||
      buyers.some(number => typeof number !== 'string' || !phoneNumber.test(number) || number === businessNumber) ||
      !artistsByArtwork || typeof artistsByArtwork !== 'object' || Array.isArray(artistsByArtwork) ||
      !['phrases', 'screened'].includes(textMode)) throw new Error('Invalid pilot configuration')
  const parties = Object.entries(artistsByArtwork)
  if (!parties.length || parties.some(([code, artist]) => !artworkCode.test(code) ||
      typeof artist !== 'string' || !phoneNumber.test(artist) || artist === businessNumber ||
      buyers.includes(artist))) throw new Error('Invalid artwork routing')
  return { businessNumber, buyers: new Set(buyers), artists: new Map(parties), textMode }
}

export function safeText(raw, mode) {
  const body = raw.normalize('NFKC').replace(/[\p{Cf}\p{Cc}]/gu, character => character === '\n' ? ' ' : '').trim()
  if (!body || body.length > 500) return null
  if (acceptedPhrases.has(body)) return body
  if (mode !== 'screened') return null
  const compact = body.replace(/[\s\p{P}\p{S}]/gu, '')
  const contactText = body.replace(/[\[\](){}]/g, '').replace(/\s+(?:dot|точка)\s+/giu, '.')
  if (contactCue.test(body) || contactPattern.test(contactText) || contactCue.test(compact) ||
      (body.match(/\p{Nd}/gu) ?? []).length >= 7) return null
  return body
}

export function createRelay({ path, config, send, onSendFailure = () => {} }) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS inbound (id TEXT PRIMARY KEY, seen INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS replies (
      id TEXT PRIMARY KEY, recipient TEXT NOT NULL, buyer TEXT NOT NULL,
      artist TEXT NOT NULL, artwork TEXT NOT NULL, seen INTEGER NOT NULL
    );
  `)
  const receive = db.prepare('INSERT OR IGNORE INTO inbound VALUES (?, ?)')
  const replyTo = db.prepare('SELECT * FROM replies WHERE id = ? AND recipient = ? AND seen >= ?')
  const acceptReply = db.prepare('INSERT INTO replies VALUES (?, ?, ?, ?, ?, ?)')
  const pruneInbound = db.prepare('DELETE FROM inbound WHERE seen < ?')
  const pruneReplies = db.prepare('DELETE FROM replies WHERE seen < ?')
  const notice = {
    route: 'Avira: откройте WhatsApp с карточки картины или ответьте на конкретное сообщение Avira.',
    text: 'Avira: сообщение не отправлено. Используйте текст без личных данных и вложений.',
    phrases: 'Avira: выберите готовую фразу, например «Картина ещё доступна?» или «Уточню и отвечу здесь.»',
  }

  async function handle(message) {
    const { id, sender, type, quotedId, body } = message
    const now = Date.now()
    const cutoff = now - 14 * 24 * 60 * 60 * 1000
    if (!id || (!config.buyers.has(sender) && !Array.from(config.artists.values()).includes(sender))) return 'ignored'
    pruneInbound.run(cutoff)
    pruneReplies.run(cutoff)
    if (!receive.run(id, now).changes) return 'duplicate'

    const initial = !quotedId && type === 'chat' && config.buyers.has(sender) ? body.match(firstLine) : null
    const previous = quotedId ? replyTo.get(quotedId, sender, cutoff) : null
    const artwork = previous?.artwork ?? initial?.[1]
    const artist = artwork && config.artists.get(artwork)
    const buyer = previous?.buyer ?? (initial && sender)
    if (!artist || !buyer || (previous && (previous.artist !== artist || !config.buyers.has(buyer)))) {
      try { await send(sender, notice.route) } catch { onSendFailure() }
      return 'no-route'
    }
    const content = type === 'chat' ? safeText(initial ? body.slice(initial[0].length) : body, config.textMode) : null
    if (!content) {
      try { await send(sender, config.textMode === 'phrases' && type === 'chat' ? notice.phrases : notice.text) } catch { onSendFailure() }
      return 'blocked'
    }
    const recipient = sender === buyer ? artist : buyer
    try {
      const sentId = await send(recipient, `Avira · ${artwork}\n${content}`)
      if (!sentId) throw new Error('Missing outbound message ID')
      acceptReply.run(sentId, recipient, buyer, artist, artwork, now)
      return 'sent'
    } catch {
      onSendFailure()
      return 'unconfirmed'
    }
  }

  return { handle, close: () => db.close() }
}
