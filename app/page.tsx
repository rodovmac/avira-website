'use client'
import {Notice,Support,Mobile,Room,Contact,useLaunch,post} from './launch'
import {Studio,Published} from './studio'
import {useEffect,useRef,useState} from 'react'
import {Heart,UserRound,Globe,ChevronDown,ChevronLeft,ChevronRight,SlidersHorizontal,Search,X,Menu,Image as Pic,Frame,Check,Plus,ShoppingBag,Expand} from 'lucide-react'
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
import {price} from '../lib/pricing.mjs'
const cash=(n:number)=><bdi dir="ltr">₪{n.toLocaleString('en-US',{maximumFractionDigits:2})}</bdi>
const items=titles.map((title,id)=>{
 const type=[1,2,1,1,1,3,2,1,2][id],w=[80,50,70,60,120,0,50,90,50][id],p=[1200,700,1500,900,2000,200,800,1700,500][id]
 return {id,title,type,artist:artists[id%4],style:styles[[0,1,2,3,2,4,2,1,0][id]],tech:media[type===3?2:id%2],variants:(type===2?[w,70,100]:[w]).map((width,j)=>({width,height:id===4?70:width,net:(p+j*400)*100}))}
})
const frames=['Без рамы|ללא מסגרת|بلا إطار|Unframed','Дуб|אלון|بلوط|Oak','Чёрная|שחור|أسود|Black']
function read(key:string,def:any){try{return JSON.parse(localStorage[key]||'null')??def}catch{return def}}
export default function Gallery(){
 const [piece,setPiece]=useState<any>(null)
 const [profile,setProfile]=useState(''),launch:any=useLaunch(),[upload,setUpload]=useState('')
 const [l,L]=useState(0),[panel,P]=useState(''),[slide,S]=useState(0),[tab,T]=useState(0),[q,Q]=useState(''),[max,M]=useState(''),[wide,W]=useState(''),[tags,G]=useState<string[]>([]),[sort,B]=useState(0),[likes,H]=useState<number[]>([]),[basket,K]=useState<any[]>([]),[id,I]=useState(4),[v,V]=useState(0),[f,F]=useState(0),[artist,A]=useState(''),[data,D]=useState<any>({}),[records,R]=useState<any[]>([]),[error,E]=useState(false),[busy,U]=useState(false),[wall,Z]=useState(''),[pos,O]=useState([50,42]),[points,J]=useState<number[][]>([]),[measure,Y]=useState(''),[seed,N]=useState(0)
 const [addresses,setAddresses]=useState<Addresses>({})
 const [demoCity,setDemoCity]=useState('')
 const [chatInvite,setChatInvite]=useState('')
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
 const dialog=useRef<HTMLDialogElement>(null),file=useRef<HTMLInputElement>(null),stage=useRef<HTMLDivElement>(null)
 const t=(s:string)=>s.split('|')[l]||s.split('|')[0],rtl=l===1||l===2
 const lang=<label className="lang"><Globe size={18}/>{languages[l].toUpperCase()}<ChevronDown size={14}/><select aria-label="Language" value={l} onChange={e=>{L(+e.target.value);localStorage.lang=e.target.value}}>{names.map((x,i)=><option key={x} value={i}>{x}</option>)}</select></label>
 useEffect(()=>{const i=languages.indexOf(navigator.language.slice(0,2));L(+(localStorage.lang??(i<0?1:i)));H(read('likes',[]));K(read('basket',[]));D(read('forms',{}));N(+(sessionStorage.seed ||= String(Math.random())));const query=new URLSearchParams(location.search);if(location.hash.startsWith('#wall=')){setUpload(location.hash.slice(6));P('wall');return}if(query.has('work'))return;if(query.get('profile')){setProfile(query.get('profile')!);P('profile');return}const invite=query.get('chatInvite');if(invite||query.has('messages')){setChatInvite(invite||'');P('messages');history.replaceState(history.state,'',location.pathname);return}const state=read('view',{});if(state.panel){P(state.panel);I(state.id);V(state.v);F(state.f);A(state.artist||'')}} ,[])
 useEffect(()=>{document.documentElement.lang=languages[l];document.documentElement.dir=rtl?'rtl':'ltr'},[l])
 useEffect(()=>{if(seed)localStorage.view=JSON.stringify({panel:panel==='fit'||panel==='wall'?'detail':panel,id,v,f,artist})},[panel,id,v,f,artist,seed])
 useEffect(()=>{if(panel){dialog.current?.showModal();dialog.current?.scrollTo(0,0)}else dialog.current?.close();document.body.style.overflow=panel?'hidden':'';E(false);if(panel==='account')launch.reload();if(panel==='account')fetch('/api').then(r=>r.ok?r.json():Promise.reject()).then(rows=>{if(Array.isArray(rows))R(rows);else E(true)}).catch(()=>E(true))},[panel])
 function like(i:number){const a=likes.includes(i)?likes.filter(x=>x!==i):[...likes,i];H(a);localStorage.likes=JSON.stringify(a)}
 const heart=(i:number)=><button aria-label={t(fav)} aria-pressed={likes.includes(i)} className="heart" onClick={()=>like(i)}><Heart size={20} fill={likes.includes(i)?'#a7472b':'none'}/></button>
 const show=(i:number,j=0,k=0)=>{I(i);V(j);F(k);P('detail')}
 const work=items[id],variant=work.variants[v],physical=work.type!==3,total=price(variant.net+f*20000),width=(panel==='fit'&&piece?piece.width:variant.width)+(f?6:0),height=(panel==='fit'&&piece?piece.height:variant.height)+(f?6:0)
 const config=(i:number,j:number,k:number)=>{let x=items[i],a=x.variants[j];return t(x.title)+' · '+(a.width?a.width+' × '+a.height+' '+t(cm)+' · '+t(frames[k]):'JPEG · sRGB')}
 const reset=()=>{T(0);G([]);Q('');M('');W('');B(0)}
 const catalog=()=>{P('');document.getElementById('catalog')?.scrollIntoView({behavior:'smooth'})}
 const check=(a:string,b:string[])=>!b.some(x=>tags.includes(x))||tags.includes(a)
 const rank=items.map(x=>x.id)
 let state=Math.floor(seed*4294967296)
 for(let n=rank.length-1;n>0;n--){state=(Math.imul(state,1664525)+1013904223)>>>0;let k=Math.floor(state/4294967296*(n+1));[rank[n],rank[k]]=[rank[k],rank[n]]}
 const results=items.flatMap(x=>{let j=x.variants.findIndex(a=>(!max||price(a.net)<=+max)&&(!wide||a.width&&a.width<=+wide));return j<0||tab&&x.type!==tab||!check(x.style,styles)||!check(x.tech,media)||![x.title,x.artist,x.tech,x.style].join(' ').toLowerCase().includes(q.trim().toLowerCase())?[]:[{...x,j,cost:price(x.variants[j].net)}]}).sort((a,b)=>sort===1?a.cost-b.cost:sort===2?b.cost-a.cost:sort===3?b.id-a.id:rank[a.id]-rank[b.id])
 function grid(list:(typeof items[number]&{j?:number})[]){return list.length?<div className="grid">{list.map(x=>{let j=x.j||0,a=x.variants[j];return <article key={x.id}>{heart(x.id)}<button className="tile" onClick={()=>show(x.id,j)}><img src={'/'+x.id+'.webp'} alt={t(x.title)}/><strong>{t(x.title)}</strong><span>{x.artist} · {t(x.tech)} {a.width?<bdi>{a.width} × {a.height} {t(cm)}</bdi>:null}</span><div>{cash(price(a.net))} <small>{t(types[x.type])}</small></div></button></article>})}</div>:<p>{t('Пока нет работ|אין יצירות|لا توجد أعمال|No works here yet')}</p>}
 const nav=<><button onClick={()=>{reset();catalog()}}>{t(cat)}</button><button onClick={()=>{reset();T(2);catalog()}}>{t(types[2])}</button><button onClick={()=>{A('');P('artists')}}>{t(authors)}</button><button onClick={()=>{A('');P('order')}}>{t(order)}</button><button onClick={()=>P('idea')}>{t(idea)}</button></>
 const headings:Record<string,string>={listing:sell,order,idea,offer,cart,artists:authors,likes:fav,account,filter,fit,menu:'Меню|תפריט|القائمة|Menu',detail:types[work.type],zoom:work.title,buyerAddress:addressLabels.buyer,artistAddress:addressLabels.artist,messages:messagesLabel}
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
 try{let body=new FormData(),photo=file.current?.files?.[0]
 if(photo){let img=await createImageBitmap(photo),c=document.createElement('canvas'),scale=Math.min(1,1800/Math.max(img.width,img.height));c.width=img.width*scale;c.height=img.height*scale;c.getContext('2d')!.drawImage(img,0,0,c.width,c.height);img.close();body.append('file',await new Promise<Blob>((ok,no)=>c.toBlob(x=>x?ok(x):no(),'image/jpeg',.88)))}
 body.append('kind',panel==='cart'?'order':panel);body.append('payload',JSON.stringify([{...form,selection:panel==='offer'?{id,v,f}:null},panel==='cart'?basket.map(x=>config(x.id,x.v,x.f)).join(', ')+' · ₪'+sum:panel==='offer'?config(id,v,f):panel==='order'?artist:'',!!photo]))
 const r=await fetch('/api',{method:'POST',headers:{'x-avira':'1'},body});if(!r.ok)throw Error()
 const saved=await r.json() as {id:string};sessionStorage.justSaved=saved.id;
 if(panel==='listing'&&launch.auto&&launch.mobile&&photo){post('render',{id:saved.id,title:form.title,alias:form.author||'AVIRA',lang:languages[l],template:launch.templates[0],seconds:[15,10,7,5].find(n=>n<=launch.max),price:false,format:'portrait',volume:.45}).catch(()=>{}).finally(launch.reload)}
 const a={...data,[panel]:{}};D(a);localStorage.forms=JSON.stringify(a);if(panel==='cart')saveBasket([]);P('account')
 }catch{E(true)}finally{U(false)}}
 const saveButton=<><small>{t(privateNote)}</small><button className="primary" disabled={busy}>{busy?'…':t(draft)}</button></>
 const slideId=[4,0,2][slide],slideItem=items[slideId]
 const ratio=points.length===2&&+measure>0?Math.hypot((points[1][0]-points[0][0]),(points[1][1]-points[0][1])*(stage.current?.clientHeight||1)/(stage.current?.clientWidth||1))/+measure:0
 const coords=(e:any)=>{let r=stage.current!.getBoundingClientRect();return [(e.clientX-r.left)*100/r.width,(e.clientY-r.top)*100/r.height].map(n=>Math.min(100,Math.max(0,n)))}
 const artStyle={border:f?'8px solid '+(f===1?'#ae855d':'#222'):'none'}
 const chooser=<>{physical&&<div className="row"><label>{t(size)}<select value={v} onChange={e=>V(+e.target.value)}>{work.variants.map((a,j)=><option key={j} value={j}>{a.width} × {a.height}</option>)}</select></label><label>{t('Рама|מסגרת|إطار|Frame')}<select value={f} onChange={e=>F(+e.target.value)}>{frames.map((a,j)=><option key={a} value={j}>{t(a)}</option>)}</select></label></div>}<div className="between"><strong>{cash(total)}</strong>{physical?<bdi>{width} × {height} {t(cm)}</bdi>:'JPEG · 6000 × 6000 px · sRGB'}</div></>
 return <>
 <header><button className="mobile" aria-label={t(headings.menu)} onClick={()=>P('menu')}><Menu/></button><button className="logo" onClick={()=>{reset();window.scrollTo(0,0)}}>AVIRA</button><nav>{nav}</nav>
 <div className="actions"><button className="seller" onClick={()=>P('listing')}>{t(sell)}</button>{lang}<button aria-label={t(fav)} onClick={()=>P('likes')}><Heart/>{likes.length||null}</button><button aria-label={t(cart)} onClick={()=>P('cart')}><ShoppingBag/>{basket.length||null}</button><button aria-label={t(account)} onClick={()=>P('account')}><UserRound/></button></div></header>
 <main><section className="hero">
 <div className="copy"><div className="over">{t('Галерея искусства · Израиль|גלריה לאמנות · ישראל|معرض فني · إسرائيل|Art gallery · Israel')}</div>
 <h1>{t('Искусство|אמנות|فنّ|Art for')}<br/><em>{t('для вашего дома|לבית שלכם|لمنزلك|your home')}</em></h1>
 <p>{t('Выбирайте картины израильских художников, примеряйте на стене и заказывайте по своему эскизу.|גלו יצירות של אמנים ישראלים, נסו אותן על הקיר והזמינו ציור לפי סקיצה אישית.|اكتشف لوحات فنانين إسرائيليين، وجرّبها على جدارك أو اطلب لوحة حسب رسمك.|Discover Israeli artists, preview a painting on your wall or commission a piece from your own sketch.')}</p>
 <div className="buttons"><button className="primary" onClick={catalog}>{t('Смотреть каталог|לכל היצירות|تصفح الكتالوج|Explore art')}</button><button className="secondary" onClick={()=>{I(4);V(0);F(0);P('fit')}}><Frame size={19}/>{t(fit)}</button></div></div>
 <div className="scene"><img src={slide?'/'+slideId+'.webp':'/room.webp'} alt={t(slideItem.title)}/><button className="caption" onClick={()=>show(slideId)}>{t(slideItem.title)}<small>{slideItem.artist} · {cash(price(slideItem.variants[0].net))}</small></button><div className="arrows" dir="ltr"><button aria-label={t('Назад|הקודם|السابق|Previous')} onClick={()=>S((slide+2)%3)}><ChevronLeft/></button><button aria-label={t('Далее|הבא|التالي|Next')} onClick={()=>S((slide+1)%3)}><ChevronRight/></button></div></div></section>
 <section id="catalog"><Notice t={t} s={launch}/><Published t={t} s={launch} P={P} fit={(o:any)=>{setPiece(o);F(0);P('fit')}}/><div className="between"><h2>{t('Каталог работ|קטלוג יצירות|كتالوج الأعمال|Art collection')}</h2><label className="search"><Search size={19}/><input placeholder={t('Поиск по каталогу|חיפוש בקטלוג|ابحث في الكتالوج|Search collection')} value={q} onChange={e=>Q(e.target.value)}/></label></div>
 <div className="bar"><div className="tabs">{types.map((x,i)=><button key={x} className={tab===i?'active':''} onClick={()=>T(i)}>{t(x)}</button>)}</div><div className="tools"><button onClick={()=>P('filter')}><SlidersHorizontal size={17}/>{t(filter)}{(tags.length+Number(!!max)+Number(!!wide))||null}</button><label className="sort"><select aria-label={t('Сортировка|מיון|ترتيب|Sort')} value={sort} onChange={e=>B(+e.target.value)}>{['По умолчанию|ברירת מחדל|افتراضي|Default','Сначала дешевле|מחיר עולה|الأرخص|Lowest price','Сначала дороже|מחיר יורד|الأغلى|Highest price','Новинки|הכי חדש|الأحدث|Newest'].map((x,i)=><option key={x} value={i}>{t(x)}</option>)}</select><ChevronDown size={16}/></label></div></div>
 {(tags.length>0||max||wide||q)&&<p>{results.length} · {tags.map(t).join(', ')} {max&&'≤ ₪'+max} {wide&&'≤ '+wide+' '+t(cm)} <button onClick={reset}><X size={16}/>{t('Сбросить|איפוס|إعادة ضبط|Reset')}</button></p>}
 {grid(results)}</section></main>
 <footer><span className="logo">AVIRA</span><small>{t(demo)}</small><Support t={t} s={launch}/>{launch.wa&&<a href={'https://wa.me/'+launch.wa.slice(1)}>WhatsApp <bdi>{launch.wa}</bdi></a>}<button onClick={()=>P('listing')}>{t(sell)}</button><button onClick={()=>P('account')}>{t(account)}</button></footer>
 <dialog ref={dialog} onCancel={()=>P('')} onClick={e=>{if(e.target===dialog.current)P('')}} className={['zoom','fit','artists','likes'].includes(panel)?'big':''}>
 <section className="inside"><div className="top"><h3>{t(headings[panel]||'')}</h3>{lang}<button aria-label={t('Закрыть|סגירה|إغلاق|Close')} onClick={()=>P('')}><X/></button></div>
 {panel==='profile'&&<Contact s={launch} t={t} obj={{id:'profile-'+profile,title:'AVIRA'}} P={P}/>}
 {panel==='wall'&&<Room t={t} upload={upload} onPhoto={Z}/>}
 {panel==='menu'&&<div className="stack">{nav}<Support t={t} s={launch}/>{launch.wa&&<a href={'https://wa.me/'+launch.wa.slice(1)}>WhatsApp <bdi>{launch.wa}</bdi></a>}<button onClick={()=>P('listing')}>{t(sell)}</button></div>}
 {panel==='filter'&&<><div className="row"><label>{t('Цена до, ₪|מחיר עד ₪|أقصى سعر ₪|Max price ₪')}<input type="number" min="0" value={max} onChange={e=>M(e.target.value)}/></label><label>{t('Ширина до, см|רוחב עד ס״מ|أقصى عرض سم|Max width cm')}<input type="number" min="0" value={wide} onChange={e=>W(e.target.value)}/></label></div>{[styles,media].map((arr,i)=><div key={i}><h4>{t(i?tech:style)}</h4><div className="chips">{arr.map(x=><button key={x} className={tags.includes(x)?'active':''} onClick={()=>G(tags.includes(x)?tags.filter(y=>y!==x):[...tags,x])}>{t(x)}</button>)}</div></div>)}<button className="primary" onClick={catalog}>{t(cat)} · {results.length}</button><button onClick={reset}>{t('Сбросить|איפוס|إعادة ضبط|Reset')}</button></>}
 {panel==='likes'&&grid(items.filter(x=>likes.includes(x.id)))}
 {panel==='artists'&&<><div className="chips">{artists.map(x=><button key={x} className={artist===x?'active':''} onClick={()=>A(x===artist?'':x)}>{x}</button>)}</div>{grid(items.filter(x=>!artist||x.artist===artist))}{artist&&<button className="primary" onClick={()=>P('order')}>{t(order)} · {artist}</button>}<small>{t(demo)}</small></>}
 {panel==='zoom'&&<button onClick={()=>P('detail')}><img style={{width:'100%'}} src={'/'+id+'.webp'} alt={t(work.title)}/></button>}
 {panel==='detail'&&<><article>{heart(id)}<button className="display" onClick={()=>P('zoom')}><img style={artStyle} src={'/'+id+'.webp'} alt={t(work.title)}/><Expand size={20}/></button></article><h2>{t(work.title)}</h2><button className="link" onClick={()=>{A(work.artist);P('artists')}}>{work.artist}</button><span>{t(work.style)} · {t(work.tech)} · {t('Эскиз ИИ|סקיצת AI|رسم بالذكاء الاصطناعي|AI concept')}</span>{chooser}
 {physical&&<ParcelDimensions parcel={sampleParcel(variant.width,variant.height,Boolean(f))} t={t}/>}
 <Contact key={id} obj={{id:'demo-'+id,title:t(work.title)}} t={t} s={launch} P={P}/>
 <button className="primary" onClick={()=>{saveBasket([...basket.filter(x=>x.id!==id),{id,v,f}]);P('cart')}}><ShoppingBag size={18}/>{t('В корзину|הוספה לסל|أضف إلى السلة|Add to basket')}</button>
 {physical&&<button className="secondary" onClick={()=>{setPiece(null);P('fit')}}><Frame size={18}/>{t(fit)}</button>}<button onClick={()=>P('offer')}>{t(offer)}</button><small>{t(demo)}</small></>}
 {panel==='fit'&&<><div className="row"><select aria-label={t(cat)} value={piece?.id??id} onChange={e=>{const a=launch.objects?.find((o:any)=>o.id===e.target.value);setPiece(a);if(!a){I(+e.target.value);V(0)}}}>{launch.objects?.filter((o:any)=>o.width).map((o:any)=><option key={o.id} value={o.id}>{o.title}</option>)}{items.filter(x=>x.type!==3).map(x=><option key={x.id} value={x.id}>{t(x.title)}</option>)}</select></div><Room upload="" t={t} onPhoto={(url:string)=>{if(wall)URL.revokeObjectURL(wall);Z(url);J([]);O([50,42])}}/>
 <div dir="ltr" className="stage" ref={stage} onPointerDown={e=>{if(points.length===1||points.length===0&&measure)J([...points,coords(e)]);else O(coords(e))}}>{wall&&<img className="wall" alt="" src={wall}/>}<img draggable={false} alt={piece?.title||t(work.title)} src={piece?'/api/launch?art='+piece.id:'/'+id+'.webp'} tabIndex={0} onKeyDown={e=>{if(e.key.startsWith('Arrow')){e.preventDefault();O([Math.min(100,Math.max(0,pos[0]+Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))),Math.min(100,Math.max(0,pos[1]+Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')))])}}} style={{...artStyle,width:width*(ratio||1/300*100)+'%',aspectRatio:width+'/'+height,left:pos[0]+'%',top:pos[1]+'%'}} onPointerDown={e=>{if(!measure||points.length===2){e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId)}}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))O(coords(e))}}/>{points.map(([x,y],j)=><i key={j} style={{left:x+'%',top:y+'%'}}/>)}</div>
 <small>{t('Загрузите фото стены. Введите длину известного отрезка в см и отметьте две точки на фото. Перетаскивайте картину.|העלו תמונת קיר. הזינו אורך בס״מ וסמנו שתי נקודות בתמונה. גררו את הציור.|ارفع صورة الجدار وأدخل الطول بالسنتيمتر وحدد نقطتين ثم اسحب اللوحة.|Upload a wall photo. Enter a known length in cm and tap its two endpoints. Drag the artwork.')}</small>
 <div className="row"><input type="number" min="1" value={measure} placeholder={t(cm)} onChange={e=>{Y(e.target.value);J([])}}/><button onClick={()=>{J([]);Y('');O([50,42])}}>{t('Сбросить|איפוס|إعادة ضبط|Reset')}</button></div>
 {!ratio?<small>{t('Масштаб приблизительный|קנה מידה משוער|مقياس تقريبي|Approximate scale')}</small>:width*ratio/2>Math.min(pos[0],100-pos[0])||height*ratio*(stage.current?.clientWidth||1)/2>Math.min(pos[1],100-pos[1])*(stage.current?.clientHeight||1)?<strong>{t('Не помещается|גדול מדי|لا يتسع|Does not fit')}</strong>:<Check/>}{piece?<><label>{t('Рама|מסגרת|إطار|Frame')}<select value={f} onChange={e=>F(+e.target.value)}>{frames.map((a,j)=><option key={a} value={j}>{t(a)}</option>)}</select></label><button className="primary" onClick={()=>P('')}>{piece.title}</button></>:<>{chooser}<button className="primary" onClick={()=>P('detail')}>{t(work.title)}</button></>}</>}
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
 {panel==='listing'&&<>{field('type',cat,'',types.slice(1))}{field('author','Имя или псевдоним|שם או כינוי|اسم أو لقب|Name or alias')}{field('title','Название|שם היצירה|العنوان|Title')}<Notice t={t} s={launch}/></>}
 {panel==='idea'&&<small>{t('Локальный генератор ИИ не подключён. Можно сохранить идею.|מחולל AI לא מחובר. ניתן לשמור רעיון.|المولد غير متصل. يمكنك حفظ الفكرة.|Local AI offline. Save your idea for later.')}</small>}
 {panel==='order'&&artist&&<b>{artist}</b>}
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
 <label>{t('Изображение|תמונה|صورة|Image')}<input ref={file} required={panel==='listing'} type="file" accept="image/*"/></label></>}{saveButton}</form>}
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
 {panel==='account'&&<><Mobile s={launch} t={t}/>{launch.threads?.map((o:any)=><section key={o.code}><b>{o.title}</b><Contact s={launch} t={t} P={P} obj={{...o,id:o.code}}/></section>)}</>}
 {panel==='account'&&<><div className="chips">
 <a className="link" href="/auth/sign-in">{t('Войти|כניסה|تسجيل الدخول|Sign in')}</a>
 <form method="post" action="/auth/sign-out"><button className="link">{t('Выйти|יציאה|تسجيل الخروج|Sign out')}</button></form>
 <button onClick={()=>{setChatInvite('');P('messages')}}>{t(messagesLabel)}</button>
 <button onClick={()=>openAddress('buyer')}>{t(addressLabels.buyer)}</button>
 <button onClick={()=>openAddress('artist')}>{t(addressLabels.artist)}</button><button onClick={()=>P('listing')}>{t(sell)}</button><button onClick={()=>P('order')}>{t(order)}</button></div><h4>{t('Мои черновики|הטיוטות שלי|مسوداتي|My drafts')} · {records.length}</h4>{records.map(r=>{let [a,b,c]=JSON.parse(r.payload);return <details key={r.id} open={typeof window!=="undefined"&&sessionStorage.justSaved===r.id}><summary>{t(headings[r.kind])} · {a.title||a.description?.slice(0,28)||b} · {new Date(r.created).toLocaleDateString()}</summary><p>{b}</p><p>{[a.author,a.title,a.description,a.size,a.date,a.price&&'₪'+a.price,a.style&&t(styles[a.style]),a.medium&&t(media[a.medium])].filter(Boolean).join(' · ')}</p>{c&&<img width="190" src={'/api?id='+r.id} alt=""/>}{['listing','order'].includes(r.kind)&&<Studio t={t} r={r} s={launch} a={a} l={l} records={records}/>}
 {r.kind==='listing'&&<details><summary>{t('Пригласить покупателя в чат|הזמנת קונה לצ׳אט|ادعُ المشتري للدردشة|Invite buyer to chat')}</summary><ChatInviteCreator listingId={r.id} t={t}/></details>}
 {!!Object.keys(a).filter(k=>k!=='selection').length&&<button className="secondary" onClick={()=>{if(a.selection){I(a.selection.id);V(a.selection.v);F(a.selection.f)}if(r.kind==='order')A(b);const d={...data,[r.kind]:a};D(d);localStorage.forms=JSON.stringify(d);P(r.kind)}}>{t('Создать копию без фото|שכפול ללא תמונה|نسخ بدون صورة|Duplicate without image')}</button>}</details>})}<small>{t(privateNote)}</small></>}
 {error&&<p role="alert">{t('Хранилище недоступно. Повторите позже.|אין גישה לאחסון. נסו שוב.|التخزين غير متاح. حاول لاحقاً.|Storage unavailable. Try again later.')}</p>}</section></dialog></>
}
