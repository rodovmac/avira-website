import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import ffmpeg from 'ffmpeg-static'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import sharp from 'sharp'
import {hash} from './store.mjs'

test('HTTP authorization, CSRF, private uploads, versioned moderation and revoked public access',async t=>{
  const root=mkdtempSync(join(tmpdir(),'avira-http-'))
  process.env.NODE_ENV='test';process.env.AVIRA_ADMIN_STATE=root;process.env.AVIRA_ADMIN_EMAILS='moderator@example.com';process.env.AVIRA_PUBLIC_ORIGIN='https://avira.invalid'
  process.env.AVIRA_INBOX_ONLY='secretary@example.com'
  const {server,store}=await import('./server.mjs')
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port
  const db=new DatabaseSync(join(root,'admin.sqlite'))
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));store.close();db.close();await new Promise(resolve=>setTimeout(resolve,50));rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:100})})
  assert.equal((await fetch(base+'/admin/api/bootstrap')).status,401)
  assert.equal((await fetch(base+'/admin/api/bootstrap',{headers:{'OAI-Authenticated-User-Email':'moderator@example.com'}})).status,401)
  const raw=randomBytes(32).toString('base64url'),csrf=randomBytes(32).toString('base64url')
  db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(hash(raw),'moderator@example.com','test-subject',Date.now()+600000,csrf)
  const auth={Cookie:'__Host-avira-admin='+raw},write={...auth,Origin:'https://avira.invalid','X-CSRF-Token':csrf}
  for(const op of ['startCall','dispute','inbox','reply','close']){
   const response=await fetch(base+'/admin/api/launch',{method:'POST',headers:{...write,'Content-Type':'application/json'},body:JSON.stringify({op,phones:true,support:true})})
   assert.equal(response.status,403)
  }
  assert.equal((await fetch(base+'/admin/api/translate',{method:'POST',headers:write,body:'{}'})).status,403)
  const secretary=randomBytes(32).toString('base64url')
  db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(hash(secretary),'secretary@example.com','secretary',Date.now()+600000,csrf)
  const restricted={...write,Cookie:'__Host-avira-admin='+secretary}
  const restrictedInfo=await (await fetch(base+'/admin/api/bootstrap',{headers:restricted})).json()
  assert.equal(restrictedInfo.user.inboxOnly,true)
  assert.deepEqual(restrictedInfo.artists,[])
  for(const path of ['/admin/api/launch','/admin/api/artists','/admin/api/media'])assert.equal((await fetch(base+path,{method:'POST',headers:restricted,body:JSON.stringify({op:'config'})})).status,403)
  assert.equal((await fetch(base+'/admin/api/launch',{headers:restricted})).status,403)
  const initial=await fetch(base+'/admin/api/bootstrap',{headers:auth});assert.equal(initial.status,200);assert.equal((await initial.json()).csrf,csrf)
  assert.equal((await fetch(base+'/admin/api/artists',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({name:'Test'})})).status,403)
  assert.equal((await fetch(base+'/admin/api/artists',{method:'POST',headers:{...write,Origin:'https://evil.invalid','Content-Type':'application/json'},body:JSON.stringify({name:'Test'})})).status,403)
  const a=await (await fetch(base+'/admin/api/artists',{method:'POST',headers:{...write,'Content-Type':'application/json'},body:JSON.stringify({name:'Test Artist',phone:'12025550101'})})).json()
  assert.equal(a.phone,undefined)
  const hidden=await (await fetch(base+'/admin/api/bootstrap',{headers:auth})).json()
  assert.equal(hidden.artists[0].phone,undefined)
  process.env.AVIRA_PHONE_ADMINS='moderator@example.com'
  const visible=await (await fetch(base+'/admin/api/bootstrap',{headers:auth})).json()
  assert.equal(visible.artists[0].phone,'12025550101')
  assert(!JSON.stringify(visible.audit).includes('12025550101'))
  delete process.env.AVIRA_PHONE_ADMINS

  assert.ok(a.id)
  const activation=await fetch(base+'/admin/api/artists/'+a.id,{method:'PATCH',headers:{...write,'Content-Type':'application/json'},body:JSON.stringify({version:1,status:'active'})});assert.equal(activation.status,200)
  const photo=await sharp({create:{width:100,height:80,channels:3,background:'#426750'}}).jpeg().withMetadata({exif:{IFD0:{Artist:'Private Artist Metadata'}}}).toBuffer()
  const form=new FormData();form.set('artist_id',a.id);form.set('kind','portfolio');form.set('title','Test artwork');form.set('file',new Blob([photo],{type:'image/jpeg'}),'test.jpg')
  const upload=await fetch(base+'/admin/api/media',{method:'POST',headers:write,body:form});assert.equal(upload.status,201);const m=await upload.json()
  assert.equal((await fetch(base+'/avira-media/'+m.id)).status,404)
  const fixtureVideo=join(root,'sample.mp4')
  execFileSync(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=green:s=160x120:d=0.3','-metadata','title=Private Input Metadata','-c:v','libx264','-threads','1','-y',fixtureVideo],{windowsHide:true})
  const videoForm=new FormData();videoForm.set('artist_id',a.id);videoForm.set('kind','artwork_video');videoForm.set('title','Video fixture');videoForm.set('file',new Blob([readFileSync(fixtureVideo)],{type:'video/mp4'}),'test.mp4')
  const videoResponse=await fetch(base+'/admin/api/media',{method:'POST',headers:write,body:videoForm});assert.equal(videoResponse.status,201);const video=await videoResponse.json();assert.equal((await fetch(base+'/avira-media/'+video.id)).status,404);assert.equal((await fetch(base+'/admin/media/'+video.id,{headers:{...auth,Range:'bytes=0-100'}})).status,206)
  assert.equal((await fetch(base+'/admin/media/'+m.id)).status,401)
  const privatePhoto=await fetch(base+'/admin/media/'+m.id,{headers:auth});assert.equal(privatePhoto.status,200);const metadata=await sharp(Buffer.from(await privatePhoto.arrayBuffer())).metadata();assert.equal(metadata.exif,undefined)
  const decision={version:1,status:'approved',rightsChecked:true,contentChecked:true}
  const approved=await fetch(base+'/admin/api/media/'+m.id,{method:'PATCH',headers:{...write,'Content-Type':'application/json'},body:JSON.stringify(decision)});assert.equal(approved.status,200)
  assert.equal((await fetch(base+'/avira-media/'+m.id)).status,200)
  assert.equal((await fetch(base+'/avira-media/'+m.id,{headers:{Range:'bytes=0-15'}})).status,206)
  assert.equal((await fetch(base+'/admin/api/media/'+m.id+'/history')).status,401)
  const revised=await fetch(base+'/admin/api/media/'+m.id+'/content',{method:'PATCH',headers:{...write,'Content-Type':'application/json'},body:JSON.stringify({version:2,title:'Revised title'})});assert.equal(revised.status,200);assert.equal((await revised.json()).status,'pending')
  assert.equal((await fetch(base+'/avira-media/'+m.id)).status,404)
  const history=await (await fetch(base+'/admin/api/media/'+m.id+'/history',{headers:auth})).json();assert.equal(history[0].title,'Test artwork');assert.equal(history[0].version,2)
  assert.equal((await fetch(base+'/admin/api/media/'+m.id,{method:'PATCH',headers:{...write,'Content-Type':'application/json'},body:JSON.stringify({...decision,version:3})})).status,200)
  assert.equal((await fetch(base+'/admin/api/media/'+m.id,{method:'PATCH',headers:{...write,'Content-Type':'application/json'},body:JSON.stringify(decision)})).status,409)
  assert.equal((await fetch(base+'/admin/api/media/'+m.id,{method:'PATCH',headers:{...write,'Content-Type':'application/json'},body:JSON.stringify({version:4,status:'unpublished',reason:'Privacy review'})})).status,200)
  assert.equal((await fetch(base+'/avira-media/'+m.id)).status,404)
  assert.equal((await fetch(base+'/admin/logout',{method:'POST',headers:write})).status,200)
  assert.equal((await fetch(base+'/admin/api/bootstrap',{headers:auth})).status,401)
})

test('translation detects Hebrew, uses explicit reply language and fails closed',async t=>{
 const {translate}=await import('./translate.mjs')
 const oldUrl=process.env.AVIRA_GOOGLE_TRANSLATOR_URL
 process.env.AVIRA_GOOGLE_TRANSLATOR_URL='https://script.google.com/macros/s/test/exec'
 t.after(()=>{if(oldUrl)process.env.AVIRA_GOOGLE_TRANSLATOR_URL=oldUrl;else delete process.env.AVIRA_GOOGLE_TRANSLATOR_URL})
 const previous=process.env.AVIRA_TRANSLATOR_KEY
 t.after(()=>{if(previous===undefined)delete process.env.AVIRA_TRANSLATOR_KEY;else process.env.AVIRA_TRANSLATOR_KEY=previous})
 process.env.AVIRA_TRANSLATOR_KEY='test'
 const request=async(url,options)=>{
  assert.equal(url.hostname,'script.google.com')
  const {text,from,to}=JSON.parse(options.body)
  assert.equal(from,to==='ru'?'':'ru')
  assert.equal(text,to==='ru'?'שלום':'Привет')
  return Response.json({text:to==='ru'?'Привет':'שלום'})
 }
 assert.deepEqual(await translate({text:'שלום',to:'ru'},request),{text:'Привет',source:'he'})
 assert.equal((await translate({text:'Привет',to:'he',from:'ru'},request)).text,'שלום')
 await assert.rejects(translate({text:'Привет',to:'he'},async()=>new Response('',{status:503})))
 await assert.rejects(translate({text:'Привет',to:'he'},async()=>Response.redirect('https://example.invalid/')))
 await assert.rejects(translate({text:'Привет',to:'he'},async()=>Response.json({})))
 await assert.rejects(translate({text:'Привет',to:'unknown'},request))
})
