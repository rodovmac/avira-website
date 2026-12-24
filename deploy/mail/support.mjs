import { createHash } from 'node:crypto'
export const mailbox = 'avira-art@outlook.com'
const graph = 'https://graph.microsoft.com/v1.0/'
export async function sync({ request, exchange, since, allowSend = false }) {
  const profile = await request(graph + 'me?$select=mail,userPrincipalName')
  if (
    (profile.mail || profile.userPrincipalName || '').toLowerCase() !== mailbox
  )
    throw Error('Wrong mailbox')
  const end = new Date().toISOString()
  const url = new URL('me/mailFolders/inbox/messages', graph)
  url.searchParams.set('$select', 'id,from,subject,body,receivedDateTime')
  url.searchParams.set(
    '$filter',
    'receivedDateTime ge ' + since + ' and receivedDateTime lt ' + end,
  )
  url.searchParams.set('$top', '25')
  let next = url.href
  while (next) {
    if (!next.startsWith(graph)) throw Error('Unexpected page')
    const page = await request(next)
    for (const m of page.value) {
      const sender = m.from?.emailAddress
      if (!sender?.address || !m.id || sender.address.toLowerCase() === mailbox)
        continue
      await exchange({
        op: 'incoming',
        id: createHash('sha256').update(m.id).digest('hex'),
        address: sender.address,
        name: (sender.name?.trim() || 'Outlook').slice(0, 100),
        subject: (m.subject?.trim() || 'AVIRA').slice(0, 150),
        body: (m.body?.content?.trim() || '…').slice(0, 4000),
      })
    }
    next = page['@odata.nextLink']
  }
  await exchange({ op: 'heartbeat' })
  if (allowSend) {
    const item = await exchange({ op: 'outbox' })
    if (item.id) {
      let ok = false
      try {
        await request(graph + 'me/sendMail', {
          message: {
            subject: item.subject ? 'Re: ' + item.subject : 'AVIRA · ' + item.id,
            body: { contentType: 'Text', content: item.reply },
            toRecipients: [{ emailAddress: { address: item.address } }],
          },
          saveToSentItems: true,
        })
        ok = true
      } finally {
        await exchange({ op: 'receipt', id: item.id, ok })
      }
    }
  }
  return end
}
