'use client'
import {DeskMessages} from './desk-messages'
import {Cabinet,HeaderAccount} from './account'
import {ArtistShowcase,useProfiles} from './artist-showcase'
import {usePublished,PublicTile} from './published'
import {ArtistPortal,PaintingDetail,Resale,resaleLabel} from './artist-portal'
import {Interiors} from './interiors'
import {SendProfile} from './profile-transfer'
import {ReceiveWall,SendWall,ArtworkPhoto} from './wall'
import {SiteChat} from './site-chat'
import {useEffect,useRef,useState} from 'react'
import {Heart,Globe,ChevronDown,ChevronLeft,ChevronRight,SlidersHorizontal,Search,X,Menu,Image as Pic,Frame,Check,Plus,ShoppingBag,Expand,Maximize2,Minimize2} from 'lucide-react'
import { AddressEditor, addressLabels, cities, cityKey, ParcelDimensions, type Addresses } from './delivery-controls'
import { ChatConsole, ChatInviteCreator, messagesLabel } from './chat-controls'
import { estimatePilotDelivery, sampleParcel } from '../lib/delivery'

const languages=['ru','he','ar','en'],names=['Русский','עברית','العربية','English']
const titles=['Морская пена|קצף ים|زبد البحر|Sea foam','Равновесие|איזון|توازن|Balance','Улицы Яффо|רחובות יפו|شوارع يافا|Jaffa streets','Ромашки|חרציות|الأقحوان|Daisies','Берег солнца|חוף השמש|ساحل الشمس|Sunlit shore','Силуэт|צללית|ظل|Silhouette','Тихие холмы|גבעות שקטות|تلال هادئة|Quiet hills','Движение|תנועה|حركة|Motion','Вечер в порту|ערב בנמל|المساء في الميناء|Evening harbour']
const artists=['Maya Levi','Alma Ben-Ari','Daniel Ron','Noa Katz']
const styles=['Импрессионизм|אימפרסיוניזם|انطباعية|Impressionism','Абстракция|מופשט|تجريد|Abstract','Пейзаж|נוף|منظر طبيعي|Landscape','Натюрморт|טבע דומם|طبيعة صامتة|Still life','Портрет|דיוקן|بورتريه|Portrait']
const types=['Все работы|כל היצירות|كل الأعمال|All works','Готовые картины|ציורים מוכנים|لوحات جاهزة|Paintings','Эскизы|סקיצות|رسومات أولية|Sketches','Цифровые работы|אמנות דיגיטלית|فن رقمي|Digital art']
const cat='Каталог|קטלוג|الكتالوج|Catalogue',authors='Художники|אמנים|الفنانون|Artists',order='Заказать картину|הזמנת ציור|اطلب لوحة|Commission art',sell='Я художник|אני אמן|أنا فنان|Sell art',idea='Создать эскиз|יצירת סקיצה|صمم رسماً|Design a sketch',fav='Избранное|מועדפים|المفضلة|Favourites',account='Личный кабинет|אזור אישי|حسابي|My account',fit='Примерить на стене|תצוגה על הקיר|جرب على الحائط|View on wall',filter='Фильтры|מסננים|الفلاتر|Filters',cart='Корзина|סל הקניות|السلة|Basket',offer='Предложить цену|הצעת מחיר|اقترح سعراً|Make an offer',money='Цена, ₪|מחיר, ₪|السعر ₪|Price, ₪',desc='Описание|תיאור|الوصف|Description',size='Размер, см|מידות בס״מ|المقاس، سم|Size, cm',tech='Техника|טכניקה|تقنية|Medium',style='Стиль|סגנון|النمط|Style',cm='см|ס״מ|سم|cm',demo='Пилот · Демонстрационные работы и авторы|פיילוט · יצירות ואמנים לדוגמה|تجريبي · أعمال وفنانون للعرض|Pilot · Sample works and artists',draft='Сохранить черновик|שמירת טיוטה|حفظ المسودة|Save draft',privateNote='Черновик виден только вам. Отправка и оплата отключены.|טיוטה פרטית. השליחה והתשלום אינם פעילים.|مسودة خاصة. الإرسال والدفع معطلان.|Private draft. Sending and payments are disabled.'
const media=['Масло|שמן|زيت|Oil','Акрил|אקריליק|أكريليك|Acrylic','Цифровой файл|קובץ דיגיטלי|ملف رقمي|Digital file']
const price=(n:number)=>(n+Math.floor((n*(n<=50000?20:n<=150000?15:n<=300000?12:10)+50)/100))/100
const cash=(n:number)=><bdi dir="ltr">₪{n.toLocaleString('en-US',{maximumFractionDigits:2})}</bdi>
const items=titles.map((title,id)=>{
 const type=[1,2,1,1,1,3,2,1,2][id],w=[80,50,70,60,120,0,50,90,50][id],p=[1200,700,1500,900,2000,200,800,1700,500][id]
 return {id,title,type,artist:artists[id%4],style:styles[[0,1,2,3,2,4,2,1,0][id]],tech:media[type===3?2:id%2],variants:(type===2?[w,70,100]:[w]).map((width,j)=>({width,height:id===4?70:width,net:(p+j*400)*100}))}
})
const frames=['Без рамы|ללא מסגרת|بلا إطار|Unframed','Дуб|אלון|بلوط|Oak','Чёрная|שחור|أسود|Black']
function read(key:string,def:any){try{return JSON.parse(localStorage[key]||'null')??def}catch{return def}}
export default function Gallery(){
 const [l,L]=useState(0),[panel,P]=useState(''),[slide,S]=useState(0),[tab,T]=useState(0),[q,Q]=useState(''),[max,M]=useState(''),[wide,W]=useState(''),[tags,G]=useState<string[]>([]),[sort,B]=useState(0),[likes,H]=useState<number[]>([]),[basket,K]=useState<any[]>([]),[id,I]=useState(4),[v,V]=useState(0),[f,F]=useState(0),[artist,A]=useState(''),[data,D]=useState<any>({}),[records,R]=useState<any[]>([]),[error,E]=useState(false),[busy,U]=useState(false),[wall,Z]=useState(''),[pos,O]=useState([50,42]),[points,J]=useState<number[][]>([]),[measure,Y]=useState(''),[seed,N]=useState(0)
 const [addresses,setAddresses]=useState<Addresses>({})
 const [demoCity,setDemoCity]=useState('')
 const [chatInvite,setChatInvite]=useState('')
 const [maximized,setMaximized]=useState(false)
 const artistFull=panel==='portal' && maximized
 useEffect(()=>{if(panel!=='portal')setMaximized(false)},[panel])
 const cabinetHeading=useRef<HTMLSpanElement>(null)
 const addressReturn=useRef('account')
 useEffect(()=>{
  if(panel!=='cart')return
  const controller=new AbortController()
  fetch('/api/addresses',{signal:controller.signal})
   .then(res=>res.ok?res.json():{})
   .then(setAddresses)
   .catch(()=>{if(!controller.signal.aborted)setAddresses({})})
  return ()=>controller.abort()
 },[panel])
 function openAddress(role:'buyer'|'artist',returnTo='account'){
  addressReturn.current=returnTo
  P(role==='buyer'?'buyerAddress':'artistAddress')
 }
 const [directUpload,setDirectUpload]=useState(false)
 function openArtistHome(){setDirectUpload(false);P('portal')}
 const [artPhoto,setArtPhoto]=useState<File|null>(null)
 useEffect(()=>{if(panel!=='listing'&&panel!=='artistAddress')setArtPhoto(null)},[panel])
 const [phoneCode,setPhoneCode]=useState('')
 useEffect(()=>()=>{if(wall.startsWith('blob:'))URL.revokeObjectURL(wall)},[wall])
 const dialog=useRef<HTMLDialogElement>(null),file=useRef<HTMLInputElement>(null),stage=useRef<HTMLDivElement>(null)
 const t=(s:string)=>s.split('|')[l]||s.split('|')[0],rtl=l===1||l===2
 const lang=<label className="lang"><Globe size={18}/>{languages[l].toUpperCase()}<ChevronDown size={14}/><select aria-label="Language" value={l} onChange={e=>{L(+e.target.value);localStorage.lang=e.target.value}}>{names.map((x,i)=><option key={x} value={i}>{x}</option>)}</select></label>
 useEffect(()=>{const i=languages.indexOf(navigator.language.slice(0,2));L(+(localStorage.lang??(i<0?1:i)));if(/^#(wall|art|profile)=[a-f0-9]{64}$/.test(location.hash)){setPhoneCode(location.hash.slice(1));return}H(read('likes',[]));K(read('basket',[]));D(read('forms',{}));N(+(sessionStorage.seed ||= String(Math.random())));const query=new URLSearchParams(location.search);if(query.has('contactArtist')||query.has('contactSite')||location.hash==='#support')return;if(query.has('portfolio')){A(query.get('portfolio')||'');P('artists');return}if(query.has('resale')){P('resale');history.replaceState(history.state,'',location.pathname);return}if(query.has('painting')){P('painting');return}if(query.get('artist')==='1'){setDirectUpload(query.has('upload'));P('portal');history.replaceState(history.state,'',location.pathname);return}if(query.has('interiors')){P('account');setReturnNote(query.get('interiors')==='return');history.replaceState(history.state,'',location.pathname);return}const invite=query.get('chatInvite');if(invite||query.has('messages')){setChatInvite(invite||'');P('messages');history.replaceState(history.state,'',location.pathname);return}const state=read('view',{});if(state.panel&&!['account','portal','resale','listing'].includes(state.panel)){P(state.panel);I(state.id);V(state.v);F(state.f);A(state.artist||'')}} ,[])
 useEffect(()=>{document.documentElement.lang=languages[l];document.documentElement.dir=rtl?'rtl':'ltr'},[l])
 useEffect(()=>{if(seed)localStorage.view=JSON.stringify({panel:['painting','account','portal','resale','listing'].includes(panel)?'':panel==='fit'?'detail':panel,id,v,f,artist})},[panel,id,v,f,artist,seed])
 useEffect(()=>{if(panel){dialog.current?.showModal();dialog.current?.scrollTo(0,0)}else dialog.current?.close();document.body.style.overflow=panel?'hidden':'';E(false);if(panel==='account')R([]);if(panel==='account')fetch('/api').then(r=>r.status===401?[]:r.ok?r.json():Promise.reject()).then(rows=>{if(Array.isArray(rows))R(rows);else E(true)}).catch(()=>E(true))},[panel])
 function like(i:number){const a=likes.includes(i)?likes.filter(x=>x!==i):[...likes,i];H(a);localStorage.likes=JSON.stringify(a)}
 const heart=(i:number)=><button aria-label={t(fav)} aria-pressed={likes.includes(i)} className="heart" onClick={()=>like(i)}><Heart size={20} fill={likes.includes(i)?'#a7472b':'none'}/></button>
 const show=(i:number,j=0,k=0)=>{I(i);V(j);F(k);P('detail')}
 const work=items[id],variant=work.variants[v],physical=work.type!==3,total=price(variant.net+f*20000),width=variant.width+(f?6:0),height=variant.height+(f?6:0)
 const config=(i:number,j:number,k:number)=>{let x=items[i],a=x.variants[j];return t(x.title)+' · '+(a.width?a.width+' × '+a.height+' '+t(cm)+' · '+t(frames[k]):'JPEG · sRGB')}
 const reset=()=>{T(0);G([]);Q('');M('');W('');B(0)}
 const catalog=()=>{P('');document.getElementById('catalog')?.scrollIntoView({behavior:'smooth'})}
 const check=(a:string,b:string[])=>!b.some(x=>tags.includes(x))||tags.includes(a)
 const rank=items.map(x=>x.id)
 let state=Math.floor(seed*4294967296)
 for(let n=rank.length-1;n>0;n--){state=(Math.imul(state,1664525)+1013904223)>>>0;let k=Math.floor(state/4294967296*(n+1));[rank[n],rank[k]]=[rank[k],rank[n]]}
 const published=usePublished(l)
 const directory=useProfiles(l,panel==='artists')
 const selected=directory.rows.find(x=>x.slug===artist)
 const displayArtist=(s:string)=>['Майя Леви|מאיה לוי|مايا ليفي|Maya Levi','Альма Бен-Ари|עלמה בן ארי|ألما بن آري|Alma Ben-Ari','Даниэль Рон|דניאל רון|دانيال رون|Daniel Ron','Ноа Кац|נועה כץ|نوعا كاتس|Noa Katz'].map(t)[artists.indexOf(s)]||directory.rows.find(x=>x.slug===s)?.artist||published.find(x=>x.slug===s)?.artist||s
 const results=items.flatMap(x=>{let j=x.variants.findIndex(a=>(!max||price(a.net)<=+max)&&(!wide||a.width&&a.width<=+wide));return j<0||tab&&x.type!==tab||!check(x.style,styles)||!check(x.tech,media)||![x.title,x.artist,displayArtist(x.artist),x.tech,x.style].join(' ').toLowerCase().includes(q.trim().toLowerCase())?[]:[{...x,j,cost:price(x.variants[j].net)}]}).sort((a,b)=>sort===1?a.cost-b.cost:sort===2?b.cost-a.cost:sort===3?b.id-a.id:rank[a.id]-rank[b.id])
 const matchesQuery=(value:string)=>q.trim().toLowerCase().split(/\s+/).every(word=>value.toLowerCase().includes(word))
 const publicResults=published.filter(x=>{
   const tech=media.find(m=>m.split('|').some(name=>x.medium.toLowerCase().includes(name.toLowerCase())))
   return (!tab||tab===(x.card?.kind==="project"?2:1))&&(!max||(x.cost!==null&&x.cost<=+max))&&(!wide||(x.width>0&&x.width<=+wide))&&check(tech||'',media)&&check('',styles)&&matchesQuery([x.title,x.artist,x.medium,tech].join(' '))
 })
 function grid(list:(typeof items[number]&{j?:number})[],extra:typeof published=[]){
   const cards=[...extra.map(x=>({cost:x.cost,card:<PublicTile key={x.id} work={x} cm={t(cm)} t={t}/>})),...list.map(x=>({cost:price(x.variants[x.j||0].net),card:sample(x)}))]
   if(extra.length&&(sort===1||sort===2))cards.sort((a,b)=>a.cost===null?1:b.cost===null?-1:(a.cost-b.cost)*(sort===1?1:-1))
   function sample(x:typeof items[number]&{j?:number}){let j=x.j||0,a=x.variants[j];return <article key={x.id}>{heart(x.id)}<button className="tile" onClick={()=>show(x.id,j)}><img src={'/'+x.id+'.webp'} alt={t(x.title)}/><strong>{t(x.title)}</strong><span>{displayArtist(x.artist)} · {t(x.tech)} {a.width?<bdi>{a.width} × {a.height} {t(cm)}</bdi>:null}</span><div>{cash(price(a.net))} <small>{t(types[x.type])}</small></div></button></article>}
   return cards.length?<div className="grid">{cards.map(x=>x.card)}</div>:<p>{t('Пока нет работ|אין יצירות|لا توجد أعمال|No works here yet')}</p>
 }
 const nav=<><button onClick={()=>{reset();catalog()}}>{t(cat)}</button><button onClick={()=>{reset();T(2);catalog()}}>{t(types[2])}</button><button onClick={()=>{A('');P('artists')}}>{t(authors)}</button><button onClick={()=>{A('');P('order')}}>{t(order)}</button><button onClick={()=>P('idea')}>{t(idea)}</button></>
 const headings:Record<string,string>={resale:account,painting:cat,portal:'Кабинет художника|אזור האמן|حساب الفنان|Artist workspace',listing:sell,order,idea,offer,cart,artists:authors,likes:fav,account,filter,fit,menu:'Меню|תפריט|القائمة|Menu',detail:types[work.type],zoom:work.title,buyerAddress:addressLabels.buyer,artistAddress:addressLabels.artist,messages:messagesLabel}
 const resizeLabel=t(artistFull?'Вернуть обычный размер|חזרה לגודל רגיל|استعادة الحجم العادي|Restore window size':'Развернуть на весь экран|הגדלה למסך מלא|تكبير إلى ملء الشاشة|Expand workspace')
 const form=data[panel]||{}
 function update(key:string,value:string){let a={...data,[panel]:{...form,[key]:value}};D(a);localStorage.forms=JSON.stringify(a)}
 const field=(key:string,label:string,type='text',options?:string[])=><label>{t(label)}{options?<select value={form[key]||0} onChange={e=>update(key,e.target.value)}>{options.map((x,i)=><option key={x} value={i}>{t(x)}</option>)}</select>:type==='area'?<textarea required maxLength={2000} value={form[key]||''} onChange={e=>update(key,e.target.value)}/>:<input required maxLength={200} type={type} min={type==='number'?(key==='packageWeight'?0.01:1):undefined} step={type==='number'?0.01:undefined} value={form[key]||''} onChange={e=>update(key,e.target.value)}/>}</label>
 function saveBasket(a:any[]){K(a);localStorage.basket=JSON.stringify(a)}
 const sum=basket.reduce((n,x)=>n+price(items[x.id].variants[x.v].net+x.f*20000),0)
 const savedCity = cityKey(addresses.buyer?.city ?? '')
 const destination = demoCity || savedCity
 const deliveries = basket.filter(x=>items[x.id].type!==3).map(x=>{
  const item=items[x.id], choice=item.variants[x.v]
  const parcel=sampleParcel(choice.width,choice.height,Boolean(x.f))
  const pickupCity=cities[artists.indexOf(item.artist)]
  return {...x,parcel,pickupCity,estimate:estimatePilotDelivery(parcel,pickupCity,destination)}
 })
 const requiresQuote=deliveries.some(x=>x.estimate?.mode==='manual')
 const shipping=destination&&!requiresQuote?deliveries.reduce((total,x)=>total+(x.estimate?.mode==='manual'?0:x.estimate?.price??0),0):null
 async function save(e:any){
 e.preventDefault();if(busy)return;U(true);E(false)
 try{let body=new FormData(),photo=panel==='listing'?artPhoto:file.current?.files?.[0]
 if(panel==='listing'&&!photo)throw Error()
 if(photo){let img=await createImageBitmap(photo),c=document.createElement('canvas'),scale=Math.min(1,1800/Math.max(img.width,img.height));c.width=img.width*scale;c.height=img.height*scale;c.getContext('2d')!.drawImage(img,0,0,c.width,c.height);img.close();body.append('file',await new Promise<Blob>((ok,no)=>c.toBlob(x=>x?ok(x):no(),'image/jpeg',.88)))}
 body.append('kind',panel==='cart'?'order':panel);body.append('payload',JSON.stringify([{...form,selection:panel==='offer'?{id,v,f}:null},panel==='cart'?basket.map(x=>config(x.id,x.v,x.f)).join(', ')+' · ₪'+sum:panel==='offer'?config(id,v,f):panel==='order'?artist:'',!!photo]))
 const r=await fetch('/api',{method:'POST',headers:{'x-avira':'1'},body});if(!r.ok)throw Error()
 const a={...data,[panel]:{}};D(a);localStorage.forms=JSON.stringify(a);if(panel==='cart')saveBasket([]);P('account')
 }catch{E(true)}finally{U(false)}}
 const saveButton=<><small>{t(privateNote)}</small><button className="primary" disabled={busy}>{busy?'…':t(draft)}</button></>
 const slideId=[4,0,2][slide],slideItem=items[slideId]
 const [wallAspect,setWallAspect]=useState(0.5)
 const ratio=points.length===2&&+measure>0?Math.hypot((points[1][0]-points[0][0]),(points[1][1]-points[0][1])*wallAspect)/+measure:0
 const filterFields=(wallOnly=false)=><><div className="row"><label>{t('Цена до, ₪|מחיר עד ₪|أقصى سعر ₪|Max price ₪')}<input type="number" min="0" value={max} onChange={e=>M(e.target.value)}/></label><label>{t('Ширина до, см|רוחב עד ס״מ|أقصى عرض سم|Max width cm')}<input type="number" min="0" value={wide} onChange={e=>W(e.target.value)}/></label></div>{[styles,wallOnly?media.slice(0,2):media].map((arr,i)=><div key={i}><h4>{t(i?tech:style)}</h4><div className="chips">{arr.map(x=><button key={x} className={tags.includes(x)?'active':''} onClick={()=>G(tags.includes(x)?tags.filter(y=>y!==x):[...tags,x])}>{t(x)}</button>)}</div></div>)}</>
 const [wallCleared,setWallCleared]=useState(false)
 const [picking,setPicking]=useState(false)
 const [chosen,setChosen]=useState<number[]>([])
 const [queue,setQueue]=useState<{id:number,j:number}[]>([])
 const matches=results.filter(x=>x.type!==3)
 const picked=matches.filter(x=>chosen.includes(x.id))
 const selection=picked.length?picked:matches
 const tour=queue.length&&queue.some(x=>x.id===id)?queue:items.filter(x=>x.type!==3).map(x=>({id:x.id,j:0}))
 const current=tour.findIndex(x=>x.id===id)
 function tryWork(x:{id:number,j:number}){
  setWallCleared(false);I(x.id);V(x.j);F(0)
 }
 function togglePicker(open:boolean){
  if(open&&tab===3)T(0)
  if(open&&tags.includes(media[2]))G(tags.filter(x=>x!==media[2]))
  setPicking(open)
  dialog.current?.scrollTo(0,0)
 }
 useEffect(()=>{if(panel!=='fit'){setPicking(false);setWallCleared(false)}},[panel])
 const [savedWall,setSavedWall]=useState('')
 const [returnNote,setReturnNote]=useState(false)
 const wallRef=useRef(wall)
 function loadWall(url:string,key=''){
  setWallCleared(false);wallRef.current=url;Z(url);setSavedWall(key);setWallScale(100);J([]);Y('');O([50,42])
 }
 const interiors=(account:boolean)=><Interiors t={t} account={account} wall={wall} current={savedWall}
  onSaved={(key:string,url:string)=>{if(wallRef.current===url)setSavedWall(key)}}
  onRemove={(key:string)=>{if(savedWall===key)loadWall('')}}
  onSelect={(url:string,key:string)=>{if(!physical)tryWork({id:4,j:0});loadWall(url,key);P('fit');dialog.current?.scrollTo(0,0)}}/>
 const [wallScale,setWallScale]=useState(100)
 const dragOffset=useRef([0,0])
 const scaleTitle=t('Размер картины на фото|גודל הציור בתמונה|حجم اللوحة في الصورة|Artwork size in photo')
 const coords=(e:any)=>{let r=stage.current!.getBoundingClientRect();return [(e.clientX-r.left)*100/r.width,(e.clientY-r.top)*100/r.height].map(n=>Math.min(100,Math.max(0,n)))}
 const artStyle={border:f?'8px solid '+(f===1?'#ae855d':'#222'):'none'}
 const chooser=<>{physical&&<div className="row"><label>{t(size)}<select value={v} onChange={e=>V(+e.target.value)}>{work.variants.map((a,j)=><option key={j} value={j}>{a.width} × {a.height}</option>)}</select></label><label>{t('Рама|מסגרת|إطار|Frame')}<select value={f} onChange={e=>F(+e.target.value)}>{frames.map((a,j)=><option key={a} value={j}>{t(a)}</option>)}</select></label></div>}<div className="between"><strong>{cash(total)}</strong>{physical?<bdi>{width} × {height} {t(cm)}</bdi>:'JPEG · 6000 × 6000 px · sRGB'}</div></>
 if(phoneCode.startsWith('profile='))return <SendProfile t={t} code={phoneCode.slice(8)} lang={lang}/>
 if(phoneCode)return <SendWall t={t} code={phoneCode.split('=')[1]} artwork={phoneCode.startsWith('art=')} lang={lang}/>
 return <>
 <header><button className="mobile" aria-label={t(headings.menu)} onClick={()=>P('menu')}><Menu/></button><button className="logo" onClick={()=>{reset();window.scrollTo(0,0)}}>AVIRA</button><nav>{nav}</nav>
 <div className="actions"><button className="seller" onClick={openArtistHome}>{t(sell)}</button>{lang}<button aria-label={t(fav)} onClick={()=>P('likes')}><Heart/>{likes.length||null}</button><button aria-label={t(cart)} onClick={()=>P('cart')}><ShoppingBag/>{basket.length||null}</button><HeaderAccount label={t(account)} l={l} t={t} inCabinet={['portal','account','resale'].includes(panel)} onClick={(artist:boolean)=>artist?openArtistHome():P('account')}/></div></header>
 <main><section className="hero">
 <div className="copy"><div className="over">{t('Галерея искусства · Израиль|גלריה לאמנות · ישראל|معرض فني · إسرائيل|Art gallery · Israel')}</div>
 <h1>{t('Искусство|אמנות|فنّ|Art for')}<br/><em>{t('для вашего дома|לבית שלכם|لمنزلك|your home')}</em></h1>
 <p>{t('Выбирайте картины израильских художников, примеряйте на стене и заказывайте по своему эскизу.|גלו יצירות של אמנים ישראלים, נסו אותן על הקיר והזמינו ציור לפי סקיצה אישית.|اكتشف لوحات فنانين إسرائيليين، وجرّبها على جدارك أو اطلب لوحة حسب رسمك.|Discover Israeli artists, preview a painting on your wall or commission a piece from your own sketch.')}</p>
 <div className="buttons"><button className="primary" onClick={catalog}>{t('Смотреть каталог|לכל היצירות|تصفح الكتالوج|Explore art')}</button><button className="secondary" onClick={()=>{I(4);V(0);F(0);P('fit')}}><Frame size={19}/>{t(fit)}</button></div></div>
 <div className="scene"><img src={slide?'/'+slideId+'.webp':'/room.webp'} alt={t(slideItem.title)}/><button className="caption" onClick={()=>show(slideId)}>{t(slideItem.title)}<small>{displayArtist(slideItem.artist)} · {cash(price(slideItem.variants[0].net))}</small></button><div className="arrows" dir="ltr"><button aria-label={t('Назад|הקודם|السابق|Previous')} onClick={()=>S((slide+2)%3)}><ChevronLeft/></button><button aria-label={t('Далее|הבא|التالي|Next')} onClick={()=>S((slide+1)%3)}><ChevronRight/></button></div></div></section>
 <section id="catalog"><div className="between"><h2>{t('Каталог работ|קטלוג יצירות|كتالوج الأعمال|Art collection')}</h2><label className="search"><Search size={19}/><input placeholder={t('Поиск по каталогу|חיפוש בקטלוג|ابحث في الكتالوج|Search collection')} value={q} onChange={e=>Q(e.target.value)}/></label></div>
 <div className="bar"><div className="tabs">{types.map((x,i)=><button key={x} className={tab===i?'active':''} onClick={()=>T(i)}>{t(x)}</button>)}</div><div className="tools"><button onClick={()=>P('filter')}><SlidersHorizontal size={17}/>{t(filter)}{(tags.length+Number(!!max)+Number(!!wide))||null}</button><label className="sort"><select aria-label={t('Сортировка|מיון|ترتيب|Sort')} value={sort} onChange={e=>B(+e.target.value)}>{['По умолчанию|ברירת מחדל|افتراضي|Default','Сначала дешевле|מחיר עולה|الأرخص|Lowest price','Сначала дороже|מחיר יורד|الأغلى|Highest price','Новинки|הכי חדש|الأحدث|Newest'].map((x,i)=><option key={x} value={i}>{t(x)}</option>)}</select><ChevronDown size={16}/></label></div></div>
 {(tags.length>0||max||wide||q)&&<p>{results.length+publicResults.length} · {tags.map(t).join(', ')} {max&&'≤ ₪'+max} {wide&&'≤ '+wide+' '+t(cm)} <button onClick={reset}><X size={16}/>{t('Сбросить|איפוס|إعادة ضبط|Reset')}</button></p>}
 {grid(results,publicResults)}</section></main>
 <footer><span className="logo">AVIRA</span><small>{t(demo)}</small><SiteChat t={t} wa="+972552988733" auto/><button onClick={openArtistHome}>{t(sell)}</button><button onClick={()=>P('account')}>{t(account)}</button></footer>
 <dialog ref={dialog} onCancel={e=>{if(artistFull){e.preventDefault();setMaximized(false)}else P('')}} onClick={e=>{if(!artistFull&&e.target===dialog.current)P('')}} className={panel==='portal'?(artistFull?'big artistWindow artistFull':'big artistWindow'):['zoom','fit','artists','likes','resale','painting'].includes(panel)?'big':''}>
 <section className="inside"><div className="top"><h3>{t(headings[panel]||'')}<span ref={cabinetHeading}/></h3>{panel==='fit'&&!picking&&<button type="button" className="primary wallClear" onClick={()=>setWallCleared(!wallCleared)}>
  {t(wallCleared?'Вернуть картину|החזרת הציור|إعادة اللوحة|Restore painting':'Очистить|ניקוי|مسح|Clear')}
 </button>}{lang}
 {panel==='portal'&&<button type="button" className="artistResize" aria-label={resizeLabel} title={resizeLabel} onClick={()=>setMaximized(v=>!v)}>
   {artistFull?<Minimize2 size={19} aria-hidden="true"/>:<Maximize2 size={19} aria-hidden="true"/>}
 </button>}
 <button aria-label={t('Закрыть|סגירה|إغلاق|Close')} onClick={()=>P('')}><X/></button></div>
 {panel==='painting'&&<PaintingDetail work={published.find(x=>x.id===new URLSearchParams(location.search).get('painting'))} t={t} l={l}/>}
 {panel==='resale'&&<Cabinet switchCabinet={null} heading={cabinetHeading} panel={panel} t={t} l={l}><Resale t={t} back={()=>P('account')}/></Cabinet>}
 {panel==='portal'&&<Cabinet switchCabinet={null} heading={cabinetHeading} panel={panel} t={t} l={l}><ArtistPortal resale={()=>P('resale')} directUpload={directUpload} t={t} l={l} legacy={()=>P('listing')}/></Cabinet>}
 {panel==='menu'&&<div className="stack">{nav}<SiteChat t={t} wa="+972552988733"/><button onClick={openArtistHome}>{t(sell)}</button></div>}
 {panel==='filter'&&<>{filterFields()}<button className="primary" onClick={catalog}>{t(cat)} · {results.length+publicResults.length}</button><button onClick={reset}>{t('Сбросить|איפוס|إعادة ضبط|Reset')}</button></>}
 {panel==='likes'&&grid(items.filter(x=>likes.includes(x.id)))}
 {panel==='artists'&&<><div className="chips">{Array.from(new Set([...directory.rows.map(x=>x.slug),...published.filter(x=>!x.resale&&!x.card?.anon&&x.slug).map(x=>x.slug),...artists])).map(x=><button key={x} className={artist===x?'active':''} onClick={()=>A(x===artist?'':x)}>{displayArtist(x)}</button>)}</div>{artist&&<ArtistShowcase key={artist} profile={selected} name={displayArtist(artist)} demo={artists.includes(artist)} status={directory.status} slug={artist} t={t} l={l}/>}{grid(items.filter(x=>!artist||x.artist===artist),published.filter(x=>!x.resale&&!x.card?.anon&&(!artist||x.slug===artist)))}{artist&&<button className="primary" onClick={()=>P('order')}>{t(order)} · {displayArtist(artist)}</button>}{(!artist||artists.includes(artist))&&<small>{t(demo)}</small>}</>}
 {panel==='zoom'&&<button onClick={()=>P('detail')}><img style={{width:'100%'}} src={'/'+id+'.webp'} alt={t(work.title)}/></button>}
 {panel==='detail'&&<><article>{heart(id)}<button className="display" onClick={()=>P('zoom')}><img style={artStyle} src={'/'+id+'.webp'} alt={t(work.title)}/><Expand size={20}/></button></article><h2>{t(work.title)}</h2><button className="link" onClick={()=>{A(work.artist);P('artists')}}>{displayArtist(work.artist)}</button><span>{t(work.style)} · {t(work.tech)} · {t('Эскиз ИИ|סקיצת AI|رسم بالذكاء الاصطناعي|AI concept')}</span>{chooser}
 {physical&&<ParcelDimensions parcel={sampleParcel(variant.width,variant.height,Boolean(f))} t={t}/>}
 <button className="primary" onClick={()=>{saveBasket([...basket.filter(x=>x.id!==id),{id,v,f}]);P('cart')}}><ShoppingBag size={18}/>{t('В корзину|הוספה לסל|أضف إلى السلة|Add to basket')}</button>
 {physical&&<button className="secondary" onClick={()=>P('fit')}><Frame size={18}/>{t(fit)}</button>}<button onClick={()=>P('offer')}>{t(offer)}</button><small>{t(demo)}</small></>}
 {panel==='fit'&&<>
 <div className="wallNav">
  <button className="secondary wallBrowse" onClick={()=>togglePicker(!picking)}><SlidersHorizontal size={17}/>{t(picking?'Назад к фото|חזרה לתמונה|العودة للصورة|Back to photo':'Выбрать из каталога|בחירה מהקטלוג|اختر من الكتالوج|Choose from catalog')}</button>
  {!picking&&<div className="wallSteps" dir="ltr">
   <button aria-label={t('Предыдущая картина|ציור קודם|اللوحة السابقة|Previous painting')} disabled={tour.length<2} onClick={()=>tryWork(tour[(current+tour.length-1)%tour.length])}>←</button>
   <bdi>{current+1} / {tour.length}</bdi>
   <button aria-label={t('Следующая картина|ציור הבא|اللوحة التالية|Next painting')} disabled={tour.length<2} onClick={()=>tryWork(tour[(current+1)%tour.length])}>→</button>
  </div>}
 </div>
 {picking&&<div className="stack wallCatalog">
  <span>{t('Отметьте картины или примерьте все найденные. Фото останется на месте.|בחרו ציורים או נסו את כל התוצאות. התמונה תישמר בתצוגה.|حدد لوحات أو جرّب كل النتائج. ستبقى الصورة في مكانها.|Pick paintings or try all matches. Your photo stays in place.')}</span>
  <input aria-label={t(cat)} placeholder={t('Название или художник|שם הציור או האמן|العنوان أو الفنان|Title or artist')} value={q} onChange={e=>Q(e.target.value)}/>
  <div className="chips">{types.slice(0,3).map((x,i)=><button key={x} className={tab===i?'active':''} onClick={()=>T(i)}>{t(x)}</button>)}</div>
  {filterFields(true)}
  <button onClick={()=>{reset();setChosen([])}}>{t('Сбросить фильтры и выбор|איפוס סינון ובחירה|مسح الفلاتر والاختيار|Reset filters and selection')}</button>
  {!matches.length&&<p>{t('Нет совпадений. Измените фильтры.|אין תוצאות. שנו את המסננים.|لا نتائج. غيّر الفلاتر.|No matches. Adjust filters.')}</p>}
  <div className="grid">{matches.map(x=>{
   const a=x.variants[x.j],selected=chosen.includes(x.id)
   return <button key={x.id} className="tile" aria-pressed={selected} onClick={()=>setChosen(selected?chosen.filter(n=>n!==x.id):[...chosen,x.id])}>
    <img alt="" src={'/'+x.id+'.webp'}/><strong>{selected?'✓ ':''}{t(x.title)}</strong>
    <span>{displayArtist(x.artist)}</span><div><bdi>{a.width} × {a.height} {t(cm)}</bdi> · {cash(x.cost)}</div>
   </button>
  })}</div>
  <div className="wallApply">
   {chosen.length>0&&<button onClick={()=>setChosen([])}>{t('Снять выбор|ניקוי בחירה|إلغاء التحديد|Clear selection')} ({chosen.length})</button>}
   <button className="primary" disabled={!selection.length} onClick={()=>{
    setQueue(selection.map(({id,j})=>({id,j})));tryWork(selection[0]);togglePicker(false)
   }}>{t(picked.length?'Примерить выбранные|נסו את הבחירה|جرّب المحددة|Try selected':'Примерить все найденные|נסו את כל התוצאות|جرّب كل النتائج|Try all matches')} · {selection.length}</button>
  </div>
 </div>}
 <div className="row" style={picking?{display:'none'}:undefined}><select aria-label={t(cat)} value={wallCleared?"":id} onChange={e=>{setWallCleared(false);setQueue([]);I(+e.target.value);V(0);F(0)}}>{wallCleared&&<option disabled value="">{t('Без картины|ללא ציור|بدون لوحة|No painting')}</option>}{items.filter(x=>x.type!==3).map(x=><option key={x.id} value={x.id}>{t(x.title)}</option>)}</select><input aria-label={t(fit)} type="file" accept="image/*" onChange={e=>{let a=e.target.files?.[0];if(a){loadWall(URL.createObjectURL(a));e.target.value=""}}}/></div>
 <ReceiveWall t={t} onPhoto={loadWall}/>
 {!picking&&<>
 {!wall&&interiors(false)}
 <div className="wallSizer" style={wallCleared?{display:"none"}:undefined}>
  <div className="between"><label htmlFor="wallScale">{scaleTitle}</label><output dir="ltr" htmlFor="wallScale">{wallScale}%</output></div>
  <div dir="ltr" className="wallControls">
   <button type="button" aria-label={t('Уменьшить|הקטנה|تصغير|Shrink')} disabled={wallScale<=10} onClick={()=>setWallScale(v=>Math.max(10,v-5))}>−</button>
   <input type="range" id="wallScale" min="10" max="200" step="1" value={wallScale} onChange={e=>setWallScale(e.target.valueAsNumber)}/>
   <button type="button" aria-label={t('Увеличить|הגדלה|تكبير|Enlarge')} disabled={wallScale>=200} onClick={()=>setWallScale(v=>Math.min(200,v+5))}>+</button>
   <button type="button" aria-label={t('Вернуть исходный масштаб|חזרה לגודל המקורי|استعادة الحجم الأصلي|Restore original scale')} onClick={()=>setWallScale(100)}>100%</button>
  </div>
  <small>{t('Меняется только вид на фото. Размер и цена картины прежние.|רק התצוגה משתנה. מידות הציור ומחירו נשארים זהים.|يتغير العرض فقط. أبعاد اللوحة وسعرها ثابتان.|Preview only. Artwork dimensions and price stay the same.')}</small>
 </div>
 <div dir="ltr" className="stage" ref={stage} style={wallCleared?{touchAction:"auto"}:undefined} onPointerDown={e=>{if(wallCleared)return;if(points.length===1||points.length===0&&measure){setWallScale(100);J([...points,coords(e)])}else O(coords(e))}}>{wall&&<img className="wall" alt="" src={wall} onLoad={e=>setWallAspect(e.currentTarget.naturalHeight/e.currentTarget.naturalWidth)}/>} {!wallCleared&&<><img draggable={false} alt={t(work.title)} src={'/'+id+'.webp'} style={{...artStyle,width:width*(ratio||1/3)*wallScale/100+'%',aspectRatio:width+'/'+height,left:pos[0]+'%',top:pos[1]+'%'}} onPointerDown={e=>{if(!measure||points.length===2){e.stopPropagation();dragOffset.current=coords(e).map((n,i)=>n-pos[i]);e.currentTarget.setPointerCapture(e.pointerId)}}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))O(coords(e).map((n,i)=>Math.min(100,Math.max(0,n-dragOffset.current[i]))))}}/>{points.map(([x,y],j)=><i key={j} style={{left:x+'%',top:y+'%'}}/>)}</>}</div>

 {wall&&interiors(false)}
 {!wallCleared&&<><small>{t('Загрузите фото стены. Введите длину известного отрезка в см и отметьте две точки на фото. Перетаскивайте картину.|העלו תמונת קיר. הזינו אורך בס״מ וסמנו שתי נקודות בתמונה. גררו את הציור.|ارفع صورة الجدار وأدخل الطول بالسنتيمتر وحدد نقطتين ثم اسحب اللوحة.|Upload a wall photo. Enter a known length in cm and tap its two endpoints. Drag the artwork.')}</small>
 <div className="row"><input type="number" min="1" value={measure} placeholder={t(cm)} onChange={e=>{Y(e.target.value);setWallScale(100);J([])}}/><button onClick={()=>{setWallScale(100);J([]);Y('');O([50,42])}}>{t('Сбросить замеры|איפוס מדידות|إعادة ضبط القياسات|Reset measurements')}</button></div>
 {wallScale!==100||!ratio?<small>{t('Масштаб приблизительный|קנה מידה משוער|مقياس تقريبي|Approximate scale')}</small>:width*ratio>100||height*ratio>100*wallAspect?<strong>{t('Не помещается|גדול מדי|لا يتسع|Does not fit')}</strong>:<Check/>}{chooser}<button className="primary" onClick={()=>P('detail')}>{t(work.title)}</button></>}</>}</>}
 {panel==='cart'&&<>
 {basket.map((x,i)=><div className="between" key={x.id}>
  <button className="line" onClick={()=>show(x.id,x.v,x.f)}><img src={'/'+x.id+'.webp'} alt=""/>{config(x.id,x.v,x.f)} {cash(price(items[x.id].variants[x.v].net+x.f*20000))}</button>
  <button aria-label="×" onClick={()=>saveBasket(basket.filter((_,j)=>i!==j))}><X/></button>
 </div>)}
 {deliveries.length>0&&<section className="stack delivery-preview">
  <h4>{t('Пробный расчёт доставки|חישוב משלוח לדוגמה|حساب تجريبي للتوصيل|Sample delivery estimate')}</h4>
  <small>{t('Тестовый тариф и города забора демонстрационные. Реальный перевозчик пока не подключён.|התעריפים וערי האיסוף להדגמה בלבד. טרם חובר מוביל.|الأسعار ومدن الاستلام للعرض فقط. لم يُربط ناقل فعلي بعد.|Sample rates and pickup cities. A live carrier is not connected yet.')}</small>
  <button className="secondary" type="button" onClick={()=>openAddress('buyer','cart')}>{t(addressLabels.buyer)}</button>
  <label>{t('Город для пробного расчёта|עיר לחישוב לדוגמה|مدينة للحساب التجريبي|Destination city for estimate')}
   <select value={destination} onChange={e=>setDemoCity(e.target.value)}>
    <option value="">{t('Выберите город|בחרו עיר|اختر مدينة|Choose a city')}</option>
    {savedCity&&!cities.includes(savedCity)&&<option value={savedCity}>{savedCity}</option>}
    {cities.map(city=><option key={city} value={city}>{t(city)}</option>)}
   </select>
  </label>
  {deliveries.map(x=><div className="delivery-line" key={x.id}>
   <span>{t(items[x.id].title)} · {t(x.pickupCity)}</span>
   <ParcelDimensions parcel={x.parcel} t={t}/>
   {x.estimate?.mode==='manual'?<p>{t('Нужен индивидуальный расчёт|נדרשת הצעת מחיר אישית|يلزم عرض سعر خاص|Custom quote required')}</p>:
    x.estimate&&<p>{t(x.estimate.mode==='bike'?'Байк|קטנוע|دراجة نارية|Motorbike':'Автомобиль|רכב|سيارة|Car')} · {cash(x.estimate.price)}</p>}
  </div>)}
  {shipping!==null&&<p>{t('Доставка|משלוח|الشحن|Delivery')} · {cash(shipping)}<br/>{t('Итого с доставкой|סה״כ כולל משלוח|الإجمالي مع الشحن|Total incl. delivery')} · {cash(sum+shipping)}</p>}
 </section>}
 {basket.length?<form onSubmit={save}>
  <strong>{t('Работы|יצירות|الأعمال|Artwork')} · {cash(sum)}</strong>{saveButton}
 </form>:<button className="primary" onClick={catalog}>{t(cat)}</button>}
 </>}
 {['offer','order','idea','listing'].includes(panel)&&<form onSubmit={save}>
 {panel==='offer'?<><span>{config(id,v,f)} · {cash(total)}</span>{field('price',money,'number')}</>:<>
 {panel==='listing'&&<><ArtworkPhoto t={t} photo={artPhoto} onChange={setArtPhoto} busy={busy}/>{field('type',cat,'',types.slice(1))}{field('author','Имя или псевдоним|שם או כינוי|اسم أو لقب|Name or alias')}{field('title','Название|שם היצירה|العنوان|Title')}<small>{t('Псевдоним — бесплатно. Имя — 20 ₪ за 90 дней после льгот.|כינוי חינם. שם אמיתי 20 ₪ ל-90 יום אחרי ההטבות.|الاسم المستعار مجاناً. الاسم الحقيقي 20 ₪ لكل 90 يوماً بعد المزايا.|Alias free. Real name ₪20 per 90 days after incentives.')}</small></>}
 {panel==='idea'&&<small>{t('Локальный генератор ИИ не подключён. Можно сохранить идею.|מחולל AI לא מחובר. ניתן לשמור רעיון.|المولد غير متصل. يمكنك حفظ الفكرة.|Local AI offline. Save your idea for later.')}</small>}
 {panel==='order'&&artist&&<b>{displayArtist(artist)}</b>}
 {field('description',desc,'area')}
 <div className="row">{field('style',style,'',styles)}{field('medium',tech,'',media)}</div>
 {field('size',panel==='listing'&&form.type==='2'?'Pixels · JPEG / PNG':size)}
 {panel==='listing'&&form.type!=='2'&&<fieldset className="parcel-fields">
  <legend>{t('Картина в упаковке|היצירה באריזה|اللوحة في التغليف|Packed artwork')}</legend>
  <div className="row">
   {field('packageLength','Длина, см|אורך בס״מ|الطول، سم|Length, cm','number')}
   {field('packageWidth','Ширина, см|רוחב בס״מ|العرض، سم|Width, cm','number')}
  </div>
  <div className="row">
   {field('packageDepth','Толщина, см|עובי בס״מ|السماكة، سم|Depth, cm','number')}
   {field('packageWeight','Вес, кг|משקל בק״ג|الوزن، كغ|Weight, kg','number')}
  </div>
  <label><input type="checkbox" checked={form.packageFragile==='yes'} onChange={e=>update('packageFragile',e.target.checked?'yes':'no')}/> {t('Стекло или хрупкая упаковка|זכוכית או אריזה שבירה|زجاج أو طرد قابل للكسر|Glass or fragile parcel')}</label>
  <button type="button" className="link" onClick={()=>openAddress('artist','listing')}>{t(addressLabels.artist)}</button>
 </fieldset>}
 {panel!=='idea'&&<div className="row">{field('price',panel==='listing'?'Сумма художнику, ₪|סכום לאמן ₪|مبلغ الفنان ₪|Artist net ₪':'Бюджет, ₪|תקציב ₪|الميزانية ₪|Budget ₪','number')}{field('date','Срок|תאריך יעד|الموعد|Deadline','date')}</div>}
 {panel==='listing'&&<><strong>{t(money)} · {cash(price(Math.round(+form.price*100)||0))}</strong><label><input required type="checkbox"/> {t('У меня есть права на публикацию|יש לי זכויות פרסום|لدي حقوق النشر|I have publishing rights')}</label></>}
 {panel!=='listing'&&<label>{t('Изображение|תמונה|صورة|Image')}<input ref={file} type="file" accept="image/*"/></label>}</>}{saveButton}</form>}
 {(panel==='buyerAddress'||panel==='artistAddress')&&<AddressEditor
  key={panel}
  role={panel==='buyerAddress'?'buyer':'artist'}
  t={t}
  onSaved={value=>{
   if(panel==='buyerAddress'){
    setAddresses(previous=>({...previous,buyer:value??undefined}))
    setDemoCity('')
   }
   P(addressReturn.current)
  }}
 />}
 {panel==='messages'&&<ChatConsole t={t} initialInvite={chatInvite}/>}
 {panel==='account'&&<Cabinet switchCabinet={openArtistHome} heading={cabinetHeading} panel={panel} t={t} l={l}><DeskMessages t={t} l={l}/>
 <button className="secondary" onClick={()=>P('resale')}>{t(resaleLabel)}</button>
 <button className="primary" onClick={()=>{setDirectUpload(true);P('portal')}}>{t('Я художник · Добавить картину|אזור האמן · הוספת יצירה|أنا فنان · إضافة لوحة|Artist · Add artwork')}</button>
 {returnNote&&<p>{t('Вернитесь во вкладку с фото и нажмите «Сохранить в личном кабинете».|חזרו ללשונית עם התמונה ולחצו על שמירה באזור האישי.|ارجع إلى تبويب الصورة واضغط حفظ في حسابي.|Return to the tab with your photo and click Save to my account.')}</p>}
 {interiors(true)}<div className="chips">
 <button onClick={()=>{setChatInvite('');P('messages')}}>{t('Прежние диалоги|שיחות קודמות|محادثات سابقة|Earlier chats')}</button>
 <button onClick={()=>openAddress('buyer')}>{t(addressLabels.buyer)}</button>
 <button onClick={()=>openAddress('artist')}>{t(addressLabels.artist)}</button><button onClick={openArtistHome}>{t(sell)}</button><button onClick={()=>P('order')}>{t(order)}</button></div><h4>{t('Мои черновики|הטיוטות שלי|مسوداتي|My drafts')} · {records.length}</h4>{records.map(r=>{let [a,b,c]=JSON.parse(r.payload);return <details key={r.id}><summary>{t(headings[r.kind])} · {a.title||a.description?.slice(0,28)||b} · {new Date(r.created).toLocaleDateString()}</summary><p>{b}</p><p>{[a.author,a.title,a.description,a.size,a.date,a.price&&'₪'+a.price,a.style&&t(styles[a.style]),a.medium&&t(media[a.medium])].filter(Boolean).join(' · ')}</p>{c&&<img width="190" src={'/api?id='+r.id} alt=""/>}
 {r.kind==='listing'&&<details><summary>{t('Пригласить покупателя в чат|הזמנת קונה לצ׳אט|ادعُ المشتري للدردشة|Invite buyer to chat')}</summary><ChatInviteCreator listingId={r.id} t={t}/></details>}
 {!!Object.keys(a).filter(k=>k!=='selection').length&&<button className="secondary" onClick={()=>{if(a.selection){I(a.selection.id);V(a.selection.v);F(a.selection.f)}if(r.kind==='order')A(b);const d={...data,[r.kind]:a};D(d);localStorage.forms=JSON.stringify(d);P(r.kind)}}>{t('Создать копию без фото|שכפול ללא תמונה|نسخ بدون صورة|Duplicate without image')}</button>}</details>})}<small>{t(privateNote)}</small></Cabinet>}
 {error&&<p role="alert">{t('Хранилище недоступно. Повторите позже.|אין גישה לאחסון. נסו שוב.|التخزين غير متاح. حاول لاحقاً.|Storage unavailable. Try again later.')}</p>}</section></dialog></>
}
