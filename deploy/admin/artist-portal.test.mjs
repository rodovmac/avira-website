import {execFileSync} from 'node:child_process'
import ffmpeg from 'ffmpeg-static'
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import sharp from 'sharp'

test('Artist signup, review, private video with audio and owner isolation',async t=>{
 const root=await mkdtemp(join(tmpdir(),'avira-portal-'))
 process.env.NODE_ENV='test'
 process.env.AVIRA_ADMIN_STATE=root
 process.env.AVIRA_ADMIN_BRIDGE=randomBytes(32).toString('hex')
 process.env.AVIRA_SEED_TEST_ARTIST='0'
 const {server,store}=await import('./server.mjs')
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));store.close();await rm(root,{recursive:true,force:true,maxRetries:4})})
 const base='http://127.0.0.1:'+server.address().port
 const url=base+'/internal/artist'
 const call=(form,who='a',id='',lang='')=>{
  const headers={authorization:'Bearer '+process.env.AVIRA_ADMIN_BRIDGE,'x-owner':who.repeat(64)}
  const body=new FormData()
  if(form)for(const [key,value] of Object.entries(form))body.append(key,value)
  return fetch(url+(id?'?media='+id:lang?'?lang='+lang:''),{headers,...(form?{method:'POST',body}:{})})
 }
 assert.equal((await fetch(url)).status,403)
 const input={op:'register',phone:'+972500000000',name:'Test artist',agree:'yes',mode:'anonymous',pseudonym:'Sea'}
 assert.equal((await call(input)).status,400)
 // Pre-existing anonymous accounts must remain private.
 store.addArtist({...input,phone:'972500000000'},'fixture','a'.repeat(64))
 const {artist}=await (await call(null)).json()
 assert.equal(artist.status,'pending')
 assert.equal(artist.name,'Sea')
 assert.equal((await call(input)).status,409)
 store.addArtist({...input,name:'Second',phone:'972500000000'},'fixture','b'.repeat(64))
 assert.equal((await call({...input,name:'Third',mode:'named'},'9')).status,201)
 const jpeg=await sharp({create:{width:240,height:160,channels:3,background:'blue'}}).jpeg().toBuffer()
 const data={op:'photo',file:new Blob([jpeg],{type:'image/jpeg'}),medium:'Oil',title:'Sea',size:'60x40',rights:'yes',artist_id:'other'}
 const {works:[work]}=await (await call(data)).json()
 assert.equal(work.status,'pending')
 for (const [lang,label] of Object.entries({ru:'масло',he:'שמן',ar:'زيت',en:'Oil'})) {
   const response=await (await call(null,'a','',lang)).json()
   assert.equal(response.works[0].description,'60 × 40 · '+label)
   assert.equal(response.works[0].status,'pending')
   assert.equal((await (await call(null,'b','',lang)).json()).works.length,0)
 }
 assert.equal(store.media(work.id).description,'60x40 · Oil')
 assert.equal(store.media(work.id).artist_id,artist.id)
 assert.equal((await call(null,'b',work.id)).status,404)
 assert.equal(store.publicMedia(work.id),null)
 const catalog=async()=> (await fetch(base+'/internal/catalog',{headers:{authorization:'Bearer '+process.env.AVIRA_ADMIN_BRIDGE}})).json()
 assert.equal((await fetch(base+'/internal/catalog')).status,403)
 assert.deepEqual(await catalog(),[])
 store.updateArtist(artist.id,{version:1,status:'active'},'test')
 assert.deepEqual(await catalog(),[])
 store.review(work.id,{version:1,status:'approved',rightsChecked:true,contentChecked:true,anonymityChecked:true},'test')
 const published=await catalog()
 assert.equal(published.length,1)
 assert.equal(published[0].artist,'Sea')
 assert.deepEqual(Object.keys(published[0]).sort(),['artist','description','id','slug','title'])
 store.review(work.id,{version:2,status:'unpublished',reason:'test'},'test')
 assert.deepEqual(await catalog(),[])
 // Buyers and artists share the resale flow without creating an artist identity.
 const sale={...data,op:'resale',phone:'972500000001',permission:'yes',price:'950'}
 assert.equal((await call(sale,'c')).status,400)
 assert.equal((await call({...sale,unknown:'yes',author:'Someone'},'c')).status,400)
 assert.equal((await call({...sale,permission:'',unknown:'yes'},'c')).status,400)
 const {resales:[item]}=await (await call({...sale,unknown:'yes'},'c')).json()
 assert.equal(item.author,null)
 assert.equal((await (await call(null,'c')).json()).artist,null)
 assert.equal((await (await call(null,'b')).json()).resales.length,0)
 assert.equal((await call({op:'withdrawResale',id:item.id},'b')).status,404)
 assert.deepEqual(await catalog(),[])
 const contact=()=>fetch(base+'/internal/artist-contact?slug=resale-'+item.id,{headers:{authorization:'Bearer '+process.env.AVIRA_ADMIN_BRIDGE}})
 assert.equal((await contact()).status,404)
 const approve=id=>store.review(id,{version:1,status:'approved',rightsChecked:true,contentChecked:true},'test')
 approve(item.id)
 const [listed]=await catalog()
 assert.equal(listed.artist,'')
 assert.equal(listed.resale,1)
 assert.ok(!JSON.stringify(listed).includes(sale.phone))
 assert.equal((await (await contact()).json()).phone,sale.phone)
 assert.equal((await fetch(base+'/avira-media/'+item.id)).status,200)
 assert.equal((await call({op:'withdrawResale',id:item.id},'c')).status,200)
 assert.throws(()=>store.review(item.id,{version:3,status:'approved',rightsChecked:true,contentChecked:true},'test'),/снял/)
 assert.equal((await contact()).status,404)
 assert.deepEqual(await catalog(),[])
 const {resales:[named]}=await (await call({...sale,author:'Another painter'})).json()
 approve(named.id)
 assert.equal((await catalog())[0].artist,'Another painter')
 assert.equal((await (await call()).json()).works.length,1)
 await call({op:'withdrawResale',id:named.id})
 const render={op:'render',id:work.id,lang:'ru',seconds:5,template:'room',format:'portrait',captions:'Пример',voice:new Blob([new Int16Array(22050*5)])}
 assert.equal((await call(render,'b')).status,404)
 assert.equal((await call({op:'speak',from:'he',text:''})).status,400)
 assert.equal((await call({op:'translateScript',from:'ru',text:' '})).status,400)
 assert.equal((await call({...render,lang:'he',captions:'',subtitleMode:'yes'})).status,400)
 const multi={...render}
 delete multi.voice
 for(const k of ['ru','he','ar','en'])multi['mix_'+k]=new Blob([new Uint8Array(22050*5).fill(255)])
 assert.equal((await call({...multi,mix_en:new Blob(['bad'])})).status,400)
 assert.equal((await call(multi)).status,200)
 let state
 for(let i=0;i<180;i++){
  await new Promise(done=>setTimeout(done,250))
  state=await (await call()).json()
  if(state.job?.status!=='rendering')break
 }
 assert.equal(state.clips.length,1)
 const {id}=state.clips[0]
 const versions=state.clips[0].versions
 assert.deepEqual(versions.map(v=>v.lang),['ru','he','ar','en'])
 for(const v of versions){
   assert.equal((await call(null,'b',v.id)).status,404)
   assert.ok(Buffer.from(await (await call(null,'a',v.id)).arrayBuffer()).includes('mp4a'))
 }
 const playback=await call(null,'a',id)
 assert.equal(playback.headers.get('content-type'),'video/mp4')
 assert.ok(Buffer.from(await playback.arrayBuffer()).includes('mp4a'))
 assert.equal((await call(null,'b',id)).status,404)
 assert.equal((await fetch(base+'/avira-media/'+id)).status,404)
 assert.equal((await call({op:'submit',id})).status,400)
 assert.equal(store.bootstrap().media.filter(m=>m.artist_id===artist.id).length,1)
 assert.equal((await call({op:'remove',id})).status,200)
 for(const v of versions)assert.equal((await call(null,'a',v.id)).status,404)
 const sub={he:'שלום',ru:'Привет',en:'Hello',ar:'مرحبا'}
 const silent={...render,lang:'ru',template:'full',format:'artwork'}
 delete silent.voice
 assert.equal((await call({...silent,captions:'',subtitleMode:'yes',...Object.fromEntries(Object.entries(sub).map(([k,v])=>['sub_'+k,v]))})).status,200)
 for(let i=0;i<100;i++){
  await new Promise(done=>setTimeout(done,250))
  state=await (await call()).json()
  if(state.job?.status!=='rendering')break
 }
 assert.deepEqual(state.clips[0].subtitles,sub)
 const watch=()=>fetch(base+'/internal/catalog?watch='+work.id,{headers:{authorization:'Bearer '+process.env.AVIRA_ADMIN_BRIDGE,range:'bytes=0-15'}})
 store.review(work.id,{version:3,status:'approved',rightsChecked:true,contentChecked:true,anonymityChecked:true},'test')
 assert.equal((await watch()).status,404)
 store.db.prepare('INSERT INTO catalog_videos VALUES(?,?,?,?)').run(work.id,state.clips[0].id,4,Date.now())
 assert.deepEqual((await catalog())[0].subtitles,sub)
 const stream=await watch()
 assert.equal(stream.status,206)
 assert.equal((await stream.arrayBuffer()).byteLength,16)
 const raw=new Blob([await (await call(null,'a',state.clips[0].id)).arrayBuffer()])
 const load={op:'readyVideo',videoLang:'ru',id:work.id,offset:0,size:raw.size,part:raw.slice(0,1000),rights:'yes'}
 assert.equal((await call(load,'b')).status,404)
 assert.equal((await call({...load,rights:'no'})).status,400)
 assert.equal((await call({...load,size:105000000})).status,400)
 const {token}=await (await call(load)).json()
 assert.ok(token)
 const end={...load,offset:1000,token,part:raw.slice(1000)}
 assert.equal((await call({...end,token:'x'})).status,409)
 assert.equal((await call(end)).status,200)
 let uploaded
 for(let i=0;i<80;i++){
  await new Promise(done=>setTimeout(done,150))
  uploaded=await (await call()).json()
  if(uploaded.job?.status!=='rendering')break
 }
 assert.equal(uploaded.uploads[0]?.status,'pending')
 assert.equal(uploaded.uploads[0].lang,'ru')
 assert.equal(uploaded.uploads[0].title,work.title)
 const vid=uploaded.uploads[0].id
 assert.equal((await call(null,'b',vid)).status,404)
 assert.equal((await call(null,'a',vid)).status,200)
 assert.deepEqual((await catalog())[0].subtitles,sub)
 store.review(vid,{version:1,status:'approved',rightsChecked:true,contentChecked:true,anonymityChecked:true},'test')
 assert.equal((await catalog())[0].subtitles,undefined)
 assert.equal((await catalog())[0].video,true)
 assert.equal((await watch()).status,206)
 assert.equal((await fetch(base+'/avira-media/'+vid)).status,404)
 const heKey='11111111-1111-1111-1111-111111111111.mp4'
 const he=store.addMedia({artist_id:artist.id,kind:'artwork_video',title:'HE',file_key:heKey,mime:'video/mp4',videoWork:work.id,videoParent:vid,videoLang:'he'},'test')
 await writeFile(join(root,'media',heKey),Buffer.from('test-localized-file'))
 const language=lang=>fetch(base+'/internal/catalog?watch='+work.id+'&lang='+lang,{headers:{authorization:'Bearer '+process.env.AVIRA_ADMIN_BRIDGE,range:'bytes=0-3'}}).then(r=>r.text())
 assert.deepEqual((await catalog())[0].videoLocales,['ru'])
 assert.notEqual(await language('he'),'test')
 store.review(he.id,{version:1,status:'approved',rightsChecked:true,contentChecked:true,anonymityChecked:true},'test')
 assert.deepEqual((await catalog())[0].videoLocales.sort(),['he','ru'])
 assert.equal(await language('he'),'test')
 for(const lang of ['ru','ar','en','invalid'])assert.notEqual(await language(lang),'test')
 assert.equal((await fetch(base+'/avira-media/'+he.id)).status,404)
 const setSlot=(slot,video='',owner='a')=>call({op:'setVideoSlot',id:work.id,slot,video},owner)
 const localized=async lang=>(await (await fetch(base+'/internal/catalog?lang='+lang,{headers:{authorization:'Bearer '+process.env.AVIRA_ADMIN_BRIDGE}})).json())[0]
 assert.equal((await localized('en')).video,false)
 assert.equal((await localized('he')).video,true)
 assert.equal((await setSlot('all',he.id,'b')).status,404)
 assert.equal((await setSlot('all',work.id)).status,404)
 assert.equal((await setSlot('all',he.id)).status,200)
 for(const code of ['ru','he','ar','en']){
  assert.equal((await localized(code)).video,true)
  assert.equal(await language(code),'test')
 }
 assert.equal((await setSlot('ar')).status,200)
 assert.equal((await localized('ar')).video,false)
 assert.notEqual(await language('ar'),'test')
 assert.equal(await language('he'),'test')
 assert.equal((await setSlot('ru',vid)).status,200)
 assert.equal((await setSlot('ar',vid)).status,200)
 assert.equal((await call({op:'withdrawVideo',id:vid},'b')).status,404)
 assert.equal((await call({op:'withdrawVideo',id:vid})).status,200)
 assert.notEqual(await language('he'),'test')
 assert.deepEqual((await catalog())[0].subtitles,sub)
 const phone={op:'readyVideo',id:work.id,videoLang:'en',phoneFile:'phone-clip',rights:'yes'}
 assert.equal((await call(phone)).status,404)
 const key='cd7fa069-fcb8-4c60-a71b-86403c21d2c9.mp4'
 await writeFile(join(root,'media',key),Buffer.from(await raw.arrayBuffer()))
 store.db.prepare('INSERT INTO desk_files VALUES(?,?,?,?,?)').run('phone-clip',artist.id,key,'video/mp4',Date.now())
 assert.equal((await call(phone,'b')).status,404)
 assert.equal((await call({...phone,rights:'no'})).status,400)
 const received=await (await call(phone)).json()
 assert.equal(received.uploads[0].status,'pending')
 assert.equal(received.works.find(w=>w.id===work.id).videoSlots.en,received.uploads[0].id)
 const createAll={...silent,lang:'ru',captions:'',destination:'all',subtitleMode:'yes',...Object.fromEntries(Object.entries(sub).map(([k,v])=>['sub_'+k,v]))}
 assert.equal((await call(createAll)).status,400)
 assert.equal((await call({...createAll,rights:'yes'})).status,200)
 let finished
 for(let i=0;i<100;i++){
   await new Promise(done=>setTimeout(done,250))
   finished=await (await call()).json()
   if(finished.job?.status!=='rendering')break
 }
 assert.equal(finished.job,null)
 const fresh=finished.uploads[0]
 assert.notEqual(fresh.id,received.uploads[0].id)
 const assigned=finished.works.find(w=>w.id===work.id).videoSlots
 for(const code of ['ru','en','he','ar'])assert.equal(assigned[code],fresh.id)
 store.review(fresh.id,{version:1,status:'approved',rightsChecked:true,contentChecked:true,anonymityChecked:true},'test')
 assert.deepEqual((await localized('en')).subtitles,sub)
 assert.equal((await call({op:'remove',id:finished.clips[0].id})).status,200)
 store.review(work.id,{version:4,status:'unpublished',reason:'test'},'test')
 assert.equal((await watch()).status,404)
 assert.deepEqual(await catalog(),[])
 assert.equal(Buffer.from(await (await call(null,'a',state.clips[0].id)).arrayBuffer()).includes('mp4a'),false)
 assert.equal((await (await call(null,'b')).json()).clips.length,0)
 assert.equal((await call({op:'remove',id:state.clips[0].id})).status,200)
 assert.equal(store.db.prepare('select count(*) n from clip_subtitles').get().n,0)
 const camera=new Blob([execFileSync(ffmpeg,['-loglevel','error','-f','lavfi','-i','color=red:s=160x120:r=20:d=1.5','-c:v','libvpx','-f','webm','pipe:1'],{windowsHide:true})])
 const part={op:'cameraPart',id:work.id,offset:0,size:camera.size,part:camera}
 assert.equal((await call(part)).status,403)
 store.updateArtist(artist.id,{version:store.artist(artist.id).version,mode:'named'},'test')
 assert.equal((await call(part,'b')).status,403)
 const {handle}=await (await call(part)).json()
 assert.ok(handle)
 const params={...render,format:'artwork',template:'full',camera:handle,cameraCorner:'tl',cameraSize:40,cameraStart:1}
 assert.equal((await call({...params,cameraStart:6})).status,400)
 assert.equal((await call(params)).status,200)
 for(let i=0;i<100;i++){
   await new Promise(done=>setTimeout(done,200))
   state=await (await call()).json()
   if(state.job?.status!=='rendering')break
 }
 assert.equal(state.clips.length,1)
 const result=Buffer.from(await (await call(null,'a',state.clips[0].id)).arrayBuffer())
 assert.ok(result.includes('mp4a'))
 await writeFile(join(root,'result.mp4'),result)
 for(const [at,red] of [[0.4,false],[1.75,true],[3.8,false]]){
  const pixel=execFileSync(ffmpeg,['-loglevel','error','-i',join(root,'result.mp4'),'-ss',String(at),'-frames:v','1','-vf','crop=10:10:100:100,scale=1:1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{windowsHide:true})
  assert.equal(pixel.length,3)
  assert.equal(pixel[0]>180,red,'overlay at '+at+' pixel '+pixel.toString('hex'))
 }
 assert.equal((await call(params)).status,403)
 const removeWork={op:'removeArtwork',id:work.id,version:store.media(work.id).version}
 assert.equal((await call(removeWork,'b')).status,404)
 assert.equal((await call({...removeWork,version:0})).status,409)
 const removed=await (await call(removeWork)).json()
 assert(!removed.works.some(w=>w.id===work.id))
 assert.equal(removed.clips.length,1)
 assert.equal(store.publicMedia(work.id),null)
 assert.equal((await call(removeWork)).status,404)
 assert.throws(()=>store.review(work.id,{version:store.media(work.id).version,status:'approved',rightsChecked:true,contentChecked:true},'test'),/удалена/)
})
