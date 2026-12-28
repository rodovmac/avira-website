import {createDesk} from './desk.mjs'
import {createPortal} from './artist-portal.mjs'
import {localize,locales} from './catalog-languages.mjs'
import {translate} from './translate.mjs'
import { createServer } from 'node:http'
import { readFile,writeFile,mkdir,rm,stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { join,resolve } from 'node:path'
import { randomBytes,randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import * as oidc from 'openid-client'
import sharp from 'sharp'
import ffmpeg from 'ffmpeg-static'
import { createStore,Problem,hash } from './store.mjs'

const state=resolve(process.env.AVIRA_ADMIN_STATE??'./state')
await mkdir(join(state,'media'),{recursive:true,mode:0o700})
export const store=createStore(join(state,'admin.sqlite'))
if(process.env.AVIRA_SEED_TEST_ARTIST==='1'&&!store.db.prepare('SELECT slug FROM public_profiles WHERE slug=?').get('rodov-grigory')){
  const initial=store.addArtist({name:'Родов Григорий',phone:'972523980167',mode:'named',bio:'Тестовый профиль художника AVIRA'},'system:existing-test-profile')
  store.updateArtist(initial.id,{version:initial.version,status:'active'},'system:existing-test-profile')
  store.db.prepare('INSERT INTO public_profiles VALUES(?,?)').run('rodov-grigory',initial.id)
}
const origin=new URL(process.env.AVIRA_PUBLIC_ORIGIN??'https://avira-test.dynv6.net').origin
const allowed=new Set((process.env.AVIRA_ADMIN_EMAILS??'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean))
const inboxOnly=new Set((process.env.AVIRA_INBOX_ONLY??'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean))
for(const email of inboxOnly)allowed.add(email)
const cookieName='__Host-avira-admin',loginCookie='__Host-avira-admin-login'
const token=()=>randomBytes(32).toString('base64url')
const secureCookie=(name,value,age)=>`${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`
const cookies=req=>Object.fromEntries((req.headers.cookie??'').split(';').map(x=>{const i=x.indexOf('=');return i<0?['','']:[x.slice(0,i).trim(),x.slice(i+1).trim()]}))
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}
function json(res,status,data){res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
function redirect(res,path,extra={}){res.writeHead(303,{...headers,...extra,Location:path});res.end()}
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function publicProfile(slug,lang){
const i=Math.max(0,locales.indexOf(lang)),t=s=>s.split('|')[i]
lang=locales[i]
const mapping=store.db.prepare('SELECT artist_id FROM public_profiles WHERE slug=?').get(slug);if(!mapping)throw new Problem(404,'Профиль не найден');const a=store.artist(mapping.artist_id);if(a.status!=='active')throw new Problem(404,'Профиль не опубликован');const localized=localize(store.db,{artist:a.mode==='anonymous'?a.pseudonym:a.name,description:a.mode==='named'?a.bio:''},lang),updated=desk.profile(a.id,lang),title=updated?[updated.v.first,updated.v.last].join(' '):localized.artist;const demo=!!store.db.prepare('SELECT slug FROM public_profiles WHERE slug=? AND artist_id=?').get('rodov-grigory',a.id);const rows=store.db.prepare("SELECT id FROM media WHERE artist_id=? AND status='approved' ORDER BY created DESC").all(a.id).map(row=>store.publicMedia(row.id)).filter(Boolean).map(m=>localize(store.db,m,lang));return `<!doctype html><html lang="${lang}" dir="${i===1||i===2?'rtl':'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escape(title)} — AVIRA</title><link rel="stylesheet" href="/admin/admin.css"></head><body><main class="public-profile"><header class="public-header"><a href="/">AVIRA</a><a href="/">${t('В каталог|לקטלוג|إلى الكتالوج|Catalog')}</a></header><p class="kicker">${t('Профиль художника|פרופיל האמן|ملف الفنان|Artist profile')}</p><h1>${escape(title)}</h1><div style="display:flex;gap:10px;flex-wrap:wrap"><a class="button" href="/?contactSite=1">${t('Написать в AVIRA|כתבו ל-AVIRA|راسل AVIRA|Message AVIRA')}</a><a class="button" href="/?contactArtist=${encodeURIComponent(slug)}">${t('Написать художнику|כתבו לאמן|راسل الفنان|Message the artist')}</a></div>${updated?`<section class="card-body">${updated.photos.map(src=>'<img width="240" alt="" src="'+escape(src)+'">').join('')}<p>${escape([updated.v.age,updated.v.city,updated.v.country,updated.v.languages].filter(Boolean).join(' · '))}</p><p>${escape(updated.v.bio)}</p>${updated.portfolio?.length ? '<h2>'+t('Портфолио|תיק עבודות|معرض الأعمال|Portfolio')+'</h2><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(160px,100%),1fr));gap:12px">'+updated.portfolio.map((src,i)=>'<a href="'+escape(src)+'" target="_blank" rel="noopener"><img loading="lazy" style="width:100%;height:180px;object-fit:contain" alt="'+(i+1)+'" src="'+escape(src)+'"></a>').join('')+'</div>':''}${updated.video?'<video controls playsinline width="280" src="'+escape(updated.video)+'"></video>':''}</section>`:a.mode==='named'?`<p>${escape(localized.description)}</p>`:''}${desk.catalog(lang).filter(w=>w.slug===a.id&&!w.card.anon).map(w=>'<p><a class="button" href="/?painting='+escape(w.id)+'">'+escape(w.title)+'</a></p>').join('')}${demo?`<article class="card demo-art"><img src="/4.webp" alt="Берег солнца — демонстрационная работа"><div class="card-body"><h2>Берег солнца</h2><p>ART-4 · Демонстрационная работа</p><p class="sub">Изображение из тестового каталога. Используется для проверки сервиса и не заявлено как авторская работа художника.</p><small>Закрытый тест для приглашённых участников. Не указывайте личные контакты в сообщениях.</small></div></article>`:''}${rows.length?`<h2>${t('Портфолио и видео|תיק עבודות וסרטונים|الأعمال والفيديو|Portfolio and video')}</h2><section class="media-grid">${rows.map(m=>`<article class="card" id="painting-${escape(m.id)}"><div class="cover">${m.kind==='artwork_video'?`<video src="/avira-media/${m.id}" controls preload="metadata" playsinline aria-label="${escape(m.title)}"></video>`:`<img src="/avira-media/${m.id}" alt="${escape(m.title)}" loading="lazy">`}</div><div class="card-body"><h3>${escape(m.title)}</h3><p>${escape(m.description)}</p>${m.kind==='artwork_photo'?`<a class="button" href="/?painting=${escape(m.id)}">${t('Открыть картину|צפייה ביצירה|عرض اللوحة|View painting')}</a>`:''}</div></article>`).join('')}</section>`:''}<footer class="note">${t('AVIRA · Тестовая площадка · Покупка и оплата отключены.|AVIRA · אתר בדיקה · רכישה ותשלום אינם פעילים.|AVIRA · موقع تجريبي · الشراء والدفع غير متاحين.|AVIRA · Test site · Purchases and payments disabled.')}</footer></main></body></html>`}
function session(req){const raw=cookies(req)[cookieName];if(!/^[A-Za-z0-9_-]{43}$/.test(raw??''))return null;const row=store.db.prepare('SELECT * FROM sessions WHERE token_hash=? AND expires>?').get(hash(raw),Date.now());return row&&allowed.has(row.email)?row:null}
function permission(user,name){
 if(inboxOnly.has(user.email))return name==='AVIRA_SUPPORT_ADMINS'
 const list=process.env[name]
 return (list??'').split(',').map(v=>v.trim().toLowerCase()).includes(user.email)
}
function publicAdminArtist(user,artist){
 const {phone,...other}=artist
 return permission(user,'AVIRA_PHONE_ADMINS')?artist:other
}
function admin(req){const user=session(req);if(!user)throw new Problem(401,'Войдите с Google-почтой администратора');return user}
function writeAccess(req){const user=admin(req);if(req.headers.origin!==origin||req.headers['x-csrf-token']!==user.csrf)throw new Problem(403,'Проверка запроса не пройдена. Обновите страницу');return user}
async function body(req,max=32000){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>max)throw new Problem(413,'Файл или запрос слишком большой');chunks.push(chunk)}return Buffer.concat(chunks)}
async function data(req){try{return JSON.parse((await body(req)).toString('utf8'))}catch(e){if(e instanceof Problem)throw e;throw new Problem(400,'Некорректный запрос')}}
let provider
async function getProvider(){if(!provider){const issuer=process.env.AVIRA_OIDC_ISSUER,id=process.env.AVIRA_OIDC_CLIENT_ID,secret=process.env.AVIRA_OIDC_CLIENT_SECRET;if(!issuer||!id||!secret)throw new Problem(503,'Вход Google ещё не настроен');const method=process.env.AVIRA_OIDC_TOKEN_AUTH==='client_secret_post'?oidc.ClientSecretPost(secret):oidc.ClientSecretBasic(secret);provider=oidc.discovery(new URL(issuer),id,{client_secret:secret},method,{execute:[oidc.enableNonRepudiationChecks]}).catch(e=>{provider=undefined;throw e})}return provider}
async function login(req,res){if(!allowed.size)throw new Problem(503,'Администратор ещё не назначен. Доступ закрыт');const config=await getProvider();const browser=token(),verifier=oidc.randomPKCECodeVerifier(),nonce=oidc.randomNonce(),stateValue='admin_'+token();store.db.prepare('DELETE FROM login_attempts WHERE expires<?').run(Date.now());store.db.prepare('INSERT INTO login_attempts VALUES(?,?,?,?,?)').run(hash(browser),stateValue,nonce,verifier,Date.now()+600000);const url=oidc.buildAuthorizationUrl(config,{redirect_uri:origin+'/auth/callback',scope:'openid email',code_challenge:await oidc.calculatePKCECodeChallenge(verifier),code_challenge_method:'S256',state:stateValue,nonce,prompt:'select_account'});redirect(res,url.href,{'Set-Cookie':secureCookie(loginCookie,browser,600)})}
async function callback(req,res,url){const browser=cookies(req)[loginCookie];const attempt=typeof browser==='string'&&store.db.prepare('DELETE FROM login_attempts WHERE browser_hash=? AND state=? AND expires>? RETURNING *').get(hash(browser),url.searchParams.get('state')??'',Date.now());const clear=secureCookie(loginCookie,'',0);if(!attempt)throw new Problem(400,'Срок входа истёк. Начните вход заново');const config=await getProvider();const tokens=await oidc.authorizationCodeGrant(config,new URL('/auth/callback'+url.search,origin),{expectedState:attempt.state,expectedNonce:attempt.nonce,pkceCodeVerifier:attempt.verifier});const claims=tokens.claims(),email=claims?.email?.toLowerCase();if(!claims||claims.email_verified!==true||!allowed.has(email)){res.setHeader('Set-Cookie',clear);throw new Problem(403,'Эта Google-почта не имеет доступа администратора')}
const raw=token(),csrf=token();store.db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());store.db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(hash(raw),email,claims.sub,Date.now()+4*3600000,csrf);redirect(res,'/admin/',{'Set-Cookie':[clear,secureCookie(cookieName,raw,14400)]})}
async function runFfmpeg(args){return await new Promise((ok,no)=>{const child=spawn(ffmpeg,args,{stdio:['ignore','ignore','pipe'],windowsHide:true});let error='';child.stderr.on('data',chunk=>{error=(error+chunk).slice(-8000)});const timer=setTimeout(()=>child.kill('SIGKILL'),180000);child.on('error',e=>{clearTimeout(timer);no(e)});child.on('close',code=>{clearTimeout(timer);code===0?ok(error):no(new Problem(400,'Не удалось обработать видео. Проверьте формат и длительность до 3 минут'))})})}
let processing=false
async function upload(req,user){if(processing)throw new Problem(429,'Другой материал обрабатывается. Повторите через минуту');processing=true;let temporary,output
try{const length=Number(req.headers['content-length']);if(!Number.isFinite(length)||length>53*1024*1024)throw new Problem(413,'Максимальный размер файла — 50 МБ');const bytes=await body(req,53*1024*1024);const form=await new Request(origin,{method:'POST',headers:{'content-type':req.headers['content-type']??''},body:bytes}).formData();const file=form.get('file');if(!(file instanceof File)||!file.size||file.size>50*1024*1024)throw new Problem(400,'Выберите файл до 50 МБ');const artist=store.artist(String(form.get('artist_id')));const kind=String(form.get('kind'));const video=kind==='artwork_video',key=randomUUID()+(video?'.mp4':'.jpg');output=join(state,'media',key);temporary=join(state,'media',randomUUID()+'.tmp');const buffer=Buffer.from(await file.arrayBuffer())
if(video){const validContainer=(buffer.length>12&&buffer.toString('ascii',4,8)==='ftyp')||(buffer.length>4&&buffer.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])));if(!validContainer)throw new Problem(400,'Файл не является MP4 или WebM');if(!['video/mp4','video/webm'].includes(file.type))throw new Problem(400,'Для видео выберите MP4 или WebM');await writeFile(temporary,buffer,{mode:0o600,flag:'wx'});const probe=await new Promise(resolve=>{const p=spawn(ffmpeg,['-hide_banner','-protocol_whitelist','file,pipe','-i',temporary],{stdio:['ignore','ignore','pipe'],windowsHide:true});let s='';const timer=setTimeout(()=>p.kill('SIGKILL'),10000);p.once('close',()=>clearTimeout(timer));p.stderr.on('data',x=>s=(s+x).slice(-10000));p.on('close',()=>resolve(s));p.on('error',()=>resolve(''))});const duration=String(probe).match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);if(!duration||Number(duration[1])*3600+Number(duration[2])*60+Number(duration[3])>180)throw new Problem(400,'Видео должно иметь длительность до 3 минут');await runFfmpeg(['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','file,pipe','-i',temporary,'-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-map_metadata:s','-1','-map_chapters','-1','-vf','scale=w=1280:h=1280:force_original_aspect_ratio=decrease:force_divisible_by=2','-c:v','libx264','-preset','veryfast','-crf','25','-threads','1','-c:a','aac','-movflags','+faststart','-y',output])}
else{if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Problem(400,'Для фото выберите JPEG, PNG или WebP');await sharp(buffer,{limitInputPixels:40000000}).rotate().resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true}).jpeg({quality:88}).toFile(output)}
const row=store.addMedia({artist_id:artist.id,kind,title:String(form.get('title')??''),artwork_code:String(form.get('artwork_code')??''),description:String(form.get('description')??''),mime:video?'video/mp4':'image/jpeg',file_key:key},user.email);output=null;return row
}finally{processing=false;if(temporary)await rm(temporary,{force:true});if(output)await rm(output,{force:true})}}
async function stream(req,res,row){const path=join(state,'media',row.file_key),info=await stat(path);let start=0,end=info.size-1,status=200;const range=req.headers.range;if(range){const match=/^bytes=(\d+)-(\d*)$/.exec(range);if(!match||Number(match[1])>=info.size){res.writeHead(416,{...headers,'Content-Range':`bytes */${info.size}`});res.end();return}start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),end):end;if(end<start)throw new Problem(416,'Некорректный диапазон');status=206}res.writeHead(status,{...headers,'Content-Type':row.mime,'Content-Length':end-start+1,'Accept-Ranges':'bytes',...(status===206?{'Content-Range':`bytes ${start}-${end}/${info.size}`}:{})});createReadStream(path,{start,end}).pipe(res)}
const approvedUpload=store.db.prepare(`SELECT v.id,v.file_key,v.mime FROM uploaded_videos u JOIN media v ON v.id=u.video
JOIN media w ON w.id=u.work AND w.artist_id=v.artist_id JOIN artists a ON a.id=w.artist_id
WHERE w.id=? AND w.status='approved' AND v.status='approved' AND a.status='active' AND v.kind='artwork_video' AND w.kind='artwork_photo'
AND NOT EXISTS (SELECT 1 FROM video_locales l WHERE l.video=v.id AND l.parent IS NOT NULL)
ORDER BY v.reviewed DESC,v.rowid DESC LIMIT 1`)
const variants=store.db.prepare(`SELECT l.lang,m.file_key,m.mime FROM video_locales l JOIN uploaded_videos u ON u.video=l.video
JOIN media m ON m.id=l.video JOIN media w ON w.id=u.work AND w.artist_id=m.artist_id
WHERE l.parent=? AND u.work=? AND m.status='approved' AND m.kind='artwork_video' ORDER BY m.reviewed DESC,m.rowid DESC`)
const desk=createDesk({store,state,stream,body,json})
const portal=createPortal({store,state,stream,body,json})
export const server=createServer(async(req,res)=>{try{const url=new URL(req.url,origin),path=url.pathname
if(path==='/internal/artist-contact'&&req.method==='GET'){
  const key=process.env.AVIRA_ADMIN_BRIDGE
  if(!key||key.length<32||req.headers.authorization!=='Bearer '+key)throw new Problem(403,'Forbidden')
  const slug=url.searchParams.get('slug')||''
  const contact=slug.startsWith('resale-')
    ? store.db.prepare("SELECT r.phone,m.title AS artist FROM resales r JOIN media m ON m.id=r.work WHERE m.status='approved' AND r.work=?").get(slug.slice(7))
    : store.db.prepare("SELECT a.phone, CASE WHEN a.mode='anonymous' THEN a.pseudonym ELSE a.name END AS artist FROM public_profiles p JOIN artists a ON a.id=p.artist_id WHERE p.slug=? AND a.status='active'").get(url.searchParams.get('slug'))
  if(!contact?.phone)throw new Problem(404,'Unavailable')
  return json(res,200,contact)
}
if(path==='/internal/catalog'&&req.method==='GET'){
  const key=process.env.AVIRA_ADMIN_BRIDGE
  if(!key||key.length<32||req.headers.authorization!=='Bearer '+key)throw new Problem(403,'Forbidden')
  if(url.searchParams.get('profiles')==='1'){
    const lang=url.searchParams.get('lang')
    const artists=store.db.prepare(`SELECT a.id,a.mode,a.name,a.bio,a.pseudonym,p.slug
      FROM artists a JOIN public_profiles p ON p.artist_id=a.id
      WHERE a.status='active' AND (EXISTS(
        SELECT 1 FROM media m WHERE m.artist_id=a.id AND m.kind='artwork_photo' AND m.status='approved'
      ) OR EXISTS(SELECT 1 FROM desk d WHERE d.artist=a.id AND d.kind='profile' AND d.status='approved'))
      ORDER BY a.created DESC`).all()
    return json(res,200,artists.map(a=>{
      const anonymous=a.mode==='anonymous'
      const profile=anonymous?null:desk.profile(a.id,lang)
      const legacy=localize(store.db,{artist:anonymous?a.pseudonym:a.name,description:anonymous||profile?'':a.bio},lang)
      const v=profile?.v
      return {
        slug:a.slug,
        artist:[v?.first,v?.last].filter(Boolean).join(' ')||legacy.artist,
        bio:v?.bio||legacy.description,
        details:[v?.city,v?.country,v?.languages].filter(Boolean),
        photos:profile?.photos||[],portfolio:profile?.portfolio||[],video:profile?.video||'',
        pending:!!legacy.pending
      }
    }))
  }
  const watch=url.searchParams.get('watch')
  if(watch){
    const base=approvedUpload.get(watch)
    const file=(base&&variants.all(base.id,watch).find(v=>v.lang===url.searchParams.get('lang')))||base||store.db.prepare(`SELECT c.file_key,'video/mp4' mime FROM catalog_videos v
      JOIN media m ON m.id=v.work AND v.version=m.version JOIN artists a ON a.id=m.artist_id
      JOIN artist_clips c ON c.id=v.clip AND c.work=m.id AND c.artist_id=a.id
      WHERE m.id=? AND m.status='approved' AND a.status='active' AND m.kind='artwork_photo'`).get(watch)
    if(!file)throw new Problem(404,'Unavailable')
    return await stream(req,res,file)
  }
  const works=store.db.prepare(`SELECT m.id,m.title,m.description,p.slug,
    CASE WHEN a.mode='anonymous' THEN a.pseudonym ELSE a.name END AS artist
    FROM media m JOIN artists a ON a.id=m.artist_id JOIN public_profiles p ON p.artist_id=a.id
    WHERE m.kind='artwork_photo' AND m.status='approved' AND a.status='active'
    ORDER BY m.reviewed DESC,m.created DESC`).all()
  works.push(...store.db.prepare(`SELECT m.id,m.title,m.description,'resale-'||m.id AS slug,
    coalesce(r.author,'') AS artist,1 AS resale FROM resales r JOIN media m ON m.id=r.work
    WHERE m.status='approved' ORDER BY m.reviewed DESC`).all())
  const video=store.db.prepare(`SELECT s.subtitles FROM catalog_videos v
    JOIN media m ON m.id=v.work AND m.version=v.version
    JOIN artist_clips c ON c.id=v.clip AND c.work=m.id AND c.artist_id=m.artist_id
    LEFT JOIN clip_subtitles s ON s.clip=c.id WHERE v.work=?`)
  for(const work of works){
    const base=approvedUpload.get(work.id)
    if(base){
      work.video=true
      work.videoLocales=[...new Set(variants.all(base.id,work.id).map(v=>v.lang))]
      continue
    }
    const row=video.get(work.id)
    if(row){work.video=true;work.subtitles=JSON.parse(row.subtitles||'null')}
  }
  const cards=desk.catalog(url.searchParams.get('lang'))
  const linked=new Map(cards.map(card=>[card.id,card]))
  const remaining=works.filter(w=>{
    const card=linked.get(w.id)
    if(!card)return true
    if(w.video){
      card.video=true
      card.originalVideo={id:w.id,videoLocales:w.videoLocales,subtitles:w.subtitles}
    }
    return false
  })
  return json(res,200,[...cards,...remaining.map(w=>localize(store.db,w,url.searchParams.get('lang')))])
}
if(path==='/internal/desk')return await desk.handle(req,res,url)
if(path==='/internal/artist')return await portal(req,res,url)
if(req.method==='GET'&&path==='/admin/login')return await login(req,res)
if(req.method==='GET'&&path==='/auth/callback')return await callback(req,res,url)
const profileMatch=path.match(/^\/artists\/([a-z0-9-]+)\/$/)
if(req.method==='GET'&&profileMatch){const html=publicProfile(profileMatch[1],url.searchParams.get('lang'));res.writeHead(200,{...headers,'Content-Type':'text/html; charset=utf-8'});return res.end(html)}
if(req.method==='GET'&&['/admin','/admin/','/admin/admin.js','/admin/inbox.js','/admin/admin.css'].includes(path)){const file=path==='/admin/inbox.js'?'inbox.js':path.endsWith('.js')?'admin.js':path.endsWith('.css')?'admin.css':'index.html';res.writeHead(200,{...headers,'Content-Type':file.endsWith('.js')?'text/javascript; charset=utf-8':file.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8'});return res.end(await readFile(new URL(file,import.meta.url)))}
const operator=session(req)
if(operator&&inboxOnly.has(operator.email)&&path.startsWith('/admin/')){
 if(path==='/admin/api/bootstrap'&&req.method==='GET')return json(res,200,{user:{email:operator.email,inboxOnly:true,support:true,translator:!!process.env.AVIRA_TRANSLATOR_KEY},csrf:operator.csrf,media:[],artists:[],audit:[]})
 if(req.method!=='POST'||!['/admin/api/translate','/admin/api/launch','/admin/logout'].includes(path))throw new Problem(403,'Только переписка')
}
if(path==='/admin/api/desk'){
 if(req.method==='GET'){admin(req);return await desk.handle(req,res,url,true)}
 const user=writeAccess(req)
 return json(res,200,desk.review(await data(req),user.email))
}
if(path==='/admin/api/translate'&&req.method==='POST'){
 const user=writeAccess(req)
 if(!permission(user,'AVIRA_SUPPORT_ADMINS'))throw new Problem(403,'Недостаточно прав')
 const input=await data(req)
 try{return json(res,200,await translate(input))}
 catch{throw new Problem(503,process.env.AVIRA_TRANSLATOR_KEY?'Перевод временно недоступен':'Переводчик не подключён')}
}
if(path==='/admin/api/launch'){
 const user=writeAccess(req)
 if(req.method!=='POST'||!permission(user,'AVIRA_SUPPORT_ADMINS'))throw new Problem(403,'Только переписка')
 const input=await data(req)
 if(!['inbox','reply'].includes(input.op))throw new Problem(403,'Нет доступа')
 const target='http://127.0.0.1:3010/api/launch'
 const key=process.env.AVIRA_ADMIN_BRIDGE
 const options={method:'POST',headers:{authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({...input,actor:user.email,support:true})}
 if(!key||key.length<32)throw new Problem(503,'Не настроен защищённый канал к сайту')
 const result=await fetch(target,options)
 if(!result.ok)throw new Problem(400,'Проверьте данные и статус материала')
 res.writeHead(200,{...headers,'Content-Type':result.headers.get('content-type')})
 return res.end(Buffer.from(await result.arrayBuffer()))
}
if(req.method==='GET'&&path==='/admin/api/bootstrap'){const user=admin(req);const result=store.bootstrap()
 const phones=permission(user,'AVIRA_PHONE_ADMINS')
 if(phones)store.db.prepare("INSERT INTO audit VALUES(?,?,?,?,?,?)").run(randomUUID(),user.email,'artist.directory_read','artists','',Date.now())
 return json(res,200,{...result,artists:result.artists.map(a=>publicAdminArtist(user,a)),user:{email:user.email,phones,support:permission(user,'AVIRA_SUPPORT_ADMINS'),translator:!!process.env.AVIRA_TRANSLATOR_KEY},csrf:user.csrf})}

if(req.method==='POST'&&path==='/admin/logout'){const user=writeAccess(req);store.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(user.token_hash);res.setHeader('Set-Cookie',secureCookie(cookieName,'',0));return json(res,200,{ok:true})}
if(req.method==='POST'&&path==='/admin/api/artists'){const user=writeAccess(req);return json(res,201,publicAdminArtist(user,store.addArtist(await data(req),user.email)))}
const artistMatch=path.match(/^\/admin\/api\/artists\/([a-f0-9-]{36})$/)
if(req.method==='PATCH'&&artistMatch){const user=writeAccess(req);const input=await data(req);if(!permission(user,'AVIRA_PHONE_ADMINS'))delete input.phone;return json(res,200,publicAdminArtist(user,store.updateArtist(artistMatch[1],input,user.email)))}
if(req.method==='POST'&&path==='/admin/api/media'){const user=writeAccess(req);return json(res,201,await upload(req,user))}
const reviewMatch=path.match(/^\/admin\/api\/media\/([a-f0-9-]{36})$/)
if(req.method==='PATCH'&&reviewMatch){const user=writeAccess(req);return json(res,200,store.review(reviewMatch[1],await data(req),user.email))}
const editMatch=path.match(/^\/admin\/api\/media\/([a-f0-9-]{36})\/content$/)
if(req.method==='PATCH'&&editMatch){const user=writeAccess(req);return json(res,200,store.editMedia(editMatch[1],await data(req),user.email))}
const historyMatch=path.match(/^\/admin\/api\/media\/([a-f0-9-]{36})\/history$/)
if(req.method==='GET'&&historyMatch){admin(req);return json(res,200,store.history(historyMatch[1]))}
const preview=path.match(/^\/admin\/media\/([a-f0-9-]{36})$/)
if(req.method==='GET'&&preview){admin(req);return await stream(req,res,store.media(preview[1]))}
const publicFile=path.match(/^\/avira-media\/([a-f0-9-]{36})$/)
if(req.method==='GET'&&publicFile){const safe=store.publicMedia(publicFile[1]);if(!safe)throw new Problem(404,'Материал не найден');return await stream(req,res,store.media(publicFile[1]))}
throw new Problem(404,'Страница не найдена')
}catch(e){if(res.headersSent){res.destroy();return}if(!(e instanceof Problem))console.error('Avira admin request failed:',e?.name);json(res,e instanceof Problem?e.status:500,{error:e instanceof Problem?e.message:'Не удалось выполнить действие. Повторите позже'})}})
server.headersTimeout=15000;server.requestTimeout=240000
if(process.env.NODE_ENV!=='test')server.listen(Number(process.env.PORT??3011),'127.0.0.1',()=>console.log('Avira admin listening on loopback'))
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>{store.close();process.exit(0)}))
