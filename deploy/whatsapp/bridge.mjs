import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import whatsapp from 'whatsapp-web.js'
import qrcode from 'qrcode-terminal'
import { createRelay, readConfig } from './relay.mjs'

const { Client, LocalAuth } = whatsapp
const pairingOnly = process.env.AVIRA_WA_PAIR_ONLY === '1'
const supportOnly = !pairingOnly && !!process.env.AVIRA_WA_BRIDGE && process.env.AVIRA_WA_SUPPORT_ONLY==="1"
const configPath = process.env.AVIRA_WA_CONFIG
const statePath = process.env.AVIRA_WA_STATE
if (!statePath) throw new Error('Set AVIRA_WA_STATE to a private persistent directory')
if (!pairingOnly && !supportOnly && !configPath) throw new Error('Set AVIRA_WA_CONFIG before relaying messages')
if (pairingOnly && !process.stdout.isTTY) throw new Error('Run pairing in a private interactive terminal')
const config = pairingOnly || supportOnly ? null : readConfig(JSON.parse(readFileSync(configPath, 'utf8')))
const businessNumber = config?.businessNumber ?? process.env.AVIRA_WHATSAPP_NUMBER
if (!/^[1-9]\d{7,14}$/.test(businessNumber ?? '')) throw new Error('Set the Avira business number, digits only')
process.umask(0o077)
const state = resolve(statePath)
mkdirSync(state, { recursive: true, mode: 0o700 })

function pairingStatus(value){
 if(pairingOnly)writeFileSync(resolve(state,'pairing-status.json'),JSON.stringify({status:value,time:Date.now()}),{mode:0o600})
}
pairingStatus('starting')
const originalAttach = Client.prototype.attachEventListeners
Client.prototype.attachEventListeners = async function (...args) { for (let attempt = 0; ; attempt++) { try { return await originalAttach.apply(this, args) } catch (error) { if (attempt >= 2 || !/Target closed/.test(error.message)) { console.error('Avira: listener setup failed:', error.message); throw error } console.log('Avira: retrying listener setup after browser context changed.'); await new Promise(resolve => setTimeout(resolve, 1000)) } } }
const visibleQR=pairingOnly&&process.env.AVIRA_WA_PHONE_PAIR!=='1'
const client = new Client({
  ...(visibleQR?{puppeteer:{headless:false,defaultViewport:null,args:['--start-maximized']}}:{}),
  ...(process.env.AVIRA_WA_PHONE_PAIR === '1' ? { pairWithPhoneNumber: { phoneNumber: businessNumber, showNotification: true, intervalMs: 180000 } } : {}),
  authStrategy: new LocalAuth({ clientId: 'avira-pilot', dataPath: resolve(state, 'sessions') }),
})
const directChat = /^\d+@(c\.us|lid)$/
async function numberFor(id) {
  if (typeof id !== 'string' || !directChat.test(id)) return null
  if (id.endsWith('@c.us')) return id.split('@')[0]
  const [match] = await client.getContactLidAndPhone([id])
  if (typeof match?.pn !== 'string' || !/^\d+(?:@c\.us)?$/.test(match.pn)) return null
  return match.pn.split('@')[0]
}

const relay = config && createRelay({
  path: resolve(state, 'routing.sqlite'),
  config,
  async send(number, body) {
    const destination = await client.getNumberId(number)
    if (!destination?._serialized || !directChat.test(destination._serialized)) throw new Error('Missing destination')
    const sent = await client.sendMessage(destination._serialized, body, { linkPreview: false, parseVCards: false })
    return sent?.id?._serialized
  },
  onSendFailure: () => console.error('Avira: WhatsApp delivery or routing was not confirmed.'),
})

client.on('code', code => {
 if(!pairingOnly||!process.stdout.isTTY)return
 pairingStatus('waiting')
 console.log('AVIRA PHONE PAIRING CODE: ' + code)
})
client.on('authenticated', () => console.log('Avira: authenticated; preparing relay.'))
client.on('loading_screen', percent => console.log('Avira: loading ' + percent + '%'))
let ready = false
let queue = Promise.resolve()
client.on('qr', value => {
  if(visibleQR){pairingStatus('qr');return}
  if (pairingOnly || (process.env.AVIRA_WA_PAIR === '1' && process.stdout.isTTY)) qrcode.generate(value, { small: true })
  else console.error('Avira: link WhatsApp from a private terminal in pairing mode.')
})
client.on('ready', async () => {
  try {
    console.log('Avira: verifying linked number.');
    ready = await numberFor(client.info?.wid?._serialized) === businessNumber
    if (!ready) {pairingStatus('mismatch');console.error('Avira: linked number does not match the configuration.')}
    else if (pairingOnly) {pairingStatus('verified');console.log('Avira: linked number verified. Press Ctrl+C to close pairing.')}
    else {console.log('Avira: WhatsApp relay ready.');if(supportOnly)await exchange({op:'heartbeat'}).catch(()=>console.error('Avira: support unavailable'))}
  } catch {
    ready = false
    console.error('Avira: linked number could not be verified.')
  }
})
client.on('disconnected', () => { ready = false })
client.on('auth_failure', () => { ready = false; console.error('Avira: WhatsApp authorisation failed.') })
async function exchange(input){
 const r=await fetch('https://avira-art.com/api/launch',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'x-avira-business':'+'+businessNumber,Authorization:'Bearer '+process.env.AVIRA_WA_BRIDGE,'Content-Type':'application/json'},body:JSON.stringify(input)})
 if(!r.ok)throw Error('Exchange failed')
 return r.json()
}
async function deliver(number,body,notice=false){
 if(!ready)throw Error('Unavailable')
 if(notice && number!=='+'+businessNumber)throw Error('Wrong notice destination')
 // The linked account already knows its own chat ID. Directory lookup can fail for self.
 const destination=notice?client.info.wid:await client.getNumberId(number.slice(1))
 const chatId=destination?._serialized
 if(!ready||!chatId||!directChat.test(chatId))throw Error('Unavailable')
 if(notice){
   const chat=await client.getChatById(chatId).catch(()=>null)
   if(chat){
     const recent=await chat.fetchMessages({limit:40,fromMe:true}).catch(()=>[])
     const duplicate=recent.find(m=>m.fromMe && m.body===body)
     if(duplicate?.id?._serialized)return duplicate.id._serialized
   }
 }
 const sent=await client.sendMessage(chatId,body,{linkPreview:false,parseVCards:false,sendSeen:false})
 return sent?.id?._serialized||null
}
if(process.env.AVIRA_WA_BRIDGE&&!pairingOnly){
 client.on('message_ack',(m,ack)=>{if(ready&&ack>=2&&m.fromMe)exchange({op:'delivered',external:m.id._serialized}).catch(()=>{})})
 let polling=false
 setInterval(()=>{if(ready&&!polling){polling=true;queue=queue.then(async()=>{
 await exchange({op:'heartbeat'})
 const item=await exchange({op:'outbox'})
 if(!item.id)return
 const notice=item.id.startsWith('notice:')
 const ok=await deliver(item.address,item.reply,notice).catch((err)=>{
   const reason=String(err?.message||'')
   const category=['Unavailable','Wrong notice destination','getChat','sendMessage','markedUnread','No LID','not a function','Session closed','Cannot read','Target closed','timeout'].find(s=>reason.includes(s))||'unknown'
   console.error('Avira: delivery failed',notice?'notice':'reply',category)
   return null
 })
 if(notice)console.log('Avira: business notice',ok?'sent':'unconfirmed')
 await exchange({op:'receipt',id:item.id,ok:!!ok,external:ok})
 }).catch(()=>console.error('Avira: support unavailable')).finally(()=>{polling=false})}},8000).unref()
}
client.on('message', message => {
  if ((!relay && !supportOnly) || !ready || message.fromMe || message.isStatus || !directChat.test(message.from)) return
  queue = queue.then(async () => {
    if (!ready) return
    const sender = await numberFor(message.from)
    if (!sender) return
    const quoted = !supportOnly && message.hasQuotedMsg ? await message.getQuotedMessage() : null
    const event={
      id: message.id?._serialized,
      sender,
      quotedId: message.hasQuotedMsg ? quoted?.id?._serialized ?? 'unresolved' : null,
      type: message.hasMedia || message.isForwarded ? 'unsupported' : message.type,
      body: typeof message.body === 'string' ? message.body.replace(/\r\n?/g, '\n') : '',
    }
    if(!process.env.AVIRA_WA_BRIDGE)return relay.handle(event)
    const result=await exchange({...event,sender:'+'+sender})
    if(!result.number)return
    let external=null
    try{external=await deliver(result.number,result.text)}
    finally{await exchange({op:'ack',id:result.id,check:result.check,number:result.number,version:result.version,external})}
  }).catch(() => console.error('Avira: an incoming WhatsApp message could not be handled.'))
})
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    ready = false
    await queue
    relay?.close()
    try { await client.destroy() } finally { process.exit(0) }
  })
}
try {
  await client.initialize()
} catch (error) {
  pairingStatus('failed')
  console.error('Avira: WhatsApp client did not initialise.', error.message)
  relay?.close()
  process.exitCode = 1
}
