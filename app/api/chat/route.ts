import {migrate} from '../../../lib/launch.mjs'
import {getDb} from '../../../db'
import { sql } from '../../../db'
import { getAviraUser, isSameOriginWrite } from '../../auth'
import { chatModes, isChatPhrase, type ChatMode, type ChatRole } from '../../../lib/chat'

export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'private, no-store' }
const json = (body: unknown, status = 200) => Response.json(body, { headers, status })
const notFound = () => json({ error: 'not_found' }, 404)

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
}

type InviteRow = {
  id: string
  mode: ChatMode
  title: string
  artist_name: string
  artist_id: string
  thread_id: string | null
  buyer_id: string | null
}
type ThreadRow = {
  id: string
  mode: ChatMode
  title: string
  artist_name: string
  artist_id: string
  buyer_id: string
  updated: number
}

const participants = 'FROM chat_threads t JOIN chat_invites i ON i.id=t.invite_id'
const summary = 'SELECT t.id,i.mode,i.title,i.artist_name,i.artist_id,t.buyer_id, ' +
  'COALESCE((SELECT MAX(m.created) FROM chat_messages m WHERE m.thread_id=t.id),t.created) AS updated '

function getThread(id: string, userId: string) {
  return sql.prepare(summary + participants + ' WHERE t.id=? AND (t.buyer_id=? OR i.artist_id=?)')
    .bind(id, userId, userId).first<ThreadRow>()
}

function publicThread(thread: ThreadRow, userId: string) {
  const viewerRole: ChatRole = thread.artist_id === userId ? 'artist' : 'buyer'
  return { id: thread.id, mode: thread.mode, title: thread.title, artistName: thread.artist_name, viewerRole, updated: thread.updated }
}

function getInvite(id: string) {
  return sql.prepare(
    'SELECT i.id,i.mode,i.title,i.artist_name,i.artist_id,t.id AS thread_id,t.buyer_id ' +
    'FROM chat_invites i LEFT JOIN chat_threads t ON t.invite_id=i.id WHERE i.id=?',
  ).bind(id).first<InviteRow>()
}

export async function GET(req: Request) {
  migrate(getDb())
  const user = await getAviraUser()
  if (!user) return json({ error: 'sign_in' }, 401)
  const params = new URL(req.url).searchParams
  const threadId = params.get('thread')
  const inviteId = params.get('invite')

  if (threadId !== null) {
    if (!isId(threadId)) return notFound()
    const thread = await getThread(threadId, user.userId)
    if (!thread) return notFound()
    const messages = await sql.prepare(
      'SELECT id,role,body,created FROM chat_messages WHERE thread_id=? ORDER BY created DESC,rowid DESC LIMIT 200',
    ).bind(threadId).all()
    return json({ thread: publicThread(thread, user.userId), messages: messages.results.reverse() })
  }

  if (inviteId !== null) {
    if (!isId(inviteId)) return notFound()
    const invite = await getInvite(inviteId)
    if (!invite) return notFound()
    const mine = invite.artist_id === user.userId
    const unavailable = invite.buyer_id !== null && invite.buyer_id !== user.userId && !mine
    if (unavailable) return notFound()
    return json({
      id: invite.id, mode: invite.mode, title: invite.title, artistName: invite.artist_name,
      mine, threadId: invite.thread_id ?? undefined,
    })
  }

  const rows = await sql.prepare(summary + participants + ' WHERE t.buyer_id=? OR i.artist_id=? ORDER BY updated DESC LIMIT 100')
    .bind(user.userId, user.userId).all<ThreadRow>()
  return json({ threads: rows.results.map(thread => publicThread(thread, user.userId)) })
}

export async function POST(req: Request) {
  const user = await getAviraUser()
  if (!user) return json({ error: 'sign_in' }, 401)
  if (req.headers.get('x-avira') !== '1' || !isSameOriginWrite(req)) return json({ error: 'forbidden' }, 403)
  if (!migrate(getDb()).prepare('SELECT 1 FROM mobiles WHERE owner=? AND verified=1').get(user.userId)) return json({error:'phone_required'},403)
  const body = await req.json().catch(() => null) as Record<string, unknown> | null

  if (body?.action === 'invite') {
    const mode = chatModes.find(value => value === body.mode)
    if (!isId(body.listingId) || !mode) return json({ error: 'invalid' }, 400)
    const listing = await sql.prepare("SELECT payload FROM records WHERE id=? AND owner=? AND kind='listing'")
      .bind(body.listingId, user.userId).first<{ payload: string }>()
    if (!listing) return notFound()
    const [record] = JSON.parse(listing.payload)
    if (!record || typeof record.title !== 'string' || typeof record.author !== 'string') {
      return json({ error: 'invalid' }, 400)
    }
    const title = mode === 'open' ? record.title.trim().slice(0, 200) : ''
    const artistName = mode === 'open' ? record.author.trim().slice(0, 120) : ''
    if (mode === 'open' && (!title || !artistName)) return json({ error: 'invalid' }, 400)
    const id = crypto.randomUUID()
    await sql.prepare('INSERT INTO chat_invites (id,listing_id,artist_id,mode,title,artist_name,created) VALUES(?,?,?,?,?,?,?)')
      .bind(id, body.listingId, user.userId, mode, title, artistName, Date.now()).run()
    return json({ id }, 201)
  }

  if (body?.action === 'join') {
    if (!isId(body.inviteId)) return notFound()
    const invite = await getInvite(body.inviteId)
    if (!invite || invite.artist_id === user.userId) return notFound()
    await sql.prepare('INSERT INTO chat_threads (id,invite_id,buyer_id,created) VALUES(?,?,?,?) ON CONFLICT(invite_id) DO NOTHING')
      .bind(crypto.randomUUID(), invite.id, user.userId, Date.now()).run()
    const thread = await sql.prepare('SELECT id FROM chat_threads WHERE invite_id=? AND buyer_id=?')
      .bind(invite.id, user.userId).first<{ id: string }>()
    return thread ? json({ id: thread.id }) : notFound()
  }

  if (body?.action === 'send') {
    if (!isId(body.threadId) || !isId(body.messageId)) return notFound()
    const thread = await getThread(body.threadId, user.userId)
    if (!thread) return notFound()
    const content = typeof body.content === 'string' ? body.content.trim() : ''
    if (!content || content.length > 2000) return json({ error: 'invalid' }, 400)
    if (thread.mode === 'anonymous' && !isChatPhrase(content)) return json({ error: 'blocked' }, 422)
    const role = thread.artist_id === user.userId ? 'artist' : 'buyer'
    await sql.prepare('INSERT INTO chat_messages (id,thread_id,role,body,created) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
      .bind(body.messageId, thread.id, role, content, Date.now()).run()
    return json({ id: body.messageId })
  }

  return json({ error: 'invalid' }, 400)
}
