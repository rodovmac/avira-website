'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { emptyAddress, type AddressRole, type DeliveryAddress, type Parcel } from '../lib/delivery'

export type Translate = (labels: string) => string
export type Addresses = Partial<Record<AddressRole, DeliveryAddress>>
export const addressLabels = {
  buyer: 'Адрес доставки|כתובת למשלוח|عنوان التوصيل|Delivery address',
  artist: 'Адрес забора картины|כתובת איסוף היצירה|عنوان استلام اللوحة|Artwork pickup address',
}
const fields: Record<keyof DeliveryAddress, string> = {
  city: 'Город|עיר|المدينة|City',
  street: 'Улица|רחוב|الشارع|Street',
  building: 'Дом|מספר בית|رقم المبنى|Building number',
  apartment: 'Квартира или офис|דירה או משרד|شقة أو مكتب|Apartment or office',
  postalCode: 'Почтовый индекс|מיקוד|الرمز البريدي|Postal code',
}
export const cities = [
  'Тель-Авив|תל אביב|تل أبيب|Tel Aviv',
  'Явне|יבנה|يفنه|Yavne',
  'Петах-Тиква|פתח תקווה|بيتاح تكفا|Petah Tikva',
  'Хайфа|חיפה|حيفا|Haifa',
]
export function cityKey(city: string) {
  const clean = (value: string) => value.toLowerCase().trim().replace(/[\s-]+/g, '')
  if (clean(city) === 'תלאביביפו') return cities[0]
  return cities.find(labels => labels.split('|').some(name => clean(name) === clean(city))) ?? city
}
export function ParcelDimensions({ parcel, t }: { parcel: Parcel; t: Translate }) {
  return <small>
    {t('Оценка упаковки|מידות אריזה משוערות|الأبعاد التقديرية للطرد|Estimated parcel')}
    {' · '}<bdi dir="ltr">{parcel.length} × {parcel.width} × {parcel.depth}</bdi>
    {' '}{t('см|ס״מ|سم|cm')}{' · '}{parcel.weight} {t('кг|ק״ג|كغ|kg')}
  </small>
}

const aliases: Record<string,string> = {
  'תל אביב - יפו':cities[0]+' Yafo Яффо יפו', 'יבנה':cities[1], 'פתח תקווה':cities[2], 'חיפה':cities[3],
  'ירושלים':'Иерусалим Jerusalem القدس', 'אשדוד':'Ашдод Ashdod أسدود', 'אשקלון':'Ашкелон Ashkelon عسقلان',
  'ראשון לציון':'Ришон-ле-Цион Rishon LeZion ريشون لتسيون', 'רחובות':'Реховот Rehovot رحوفوت',
  'נתניה':'Нетания Нетанья Netanya نتانيا', 'בת ים':'Бат-Ям Bat Yam بات يام', 'חולון':'Холон Holon حولون',
  'באר שבע':'Беэр-Шева Beer Sheva بئر السبع', 'רמת גן':'Рамат-Ган Ramat Gan رمات غان',
  'אילת':'Эйлат Eilat إيلات', 'הרצליה':'Герцлия Herzliya هرتسليا', 'מודיעין-מכבים-רעות':'Модиин Modiin موديعين',
}
type Registry = Record<string,string[]>
const normalize = (s:string) => s.toLowerCase().replace(/[\s'"־-]/g,'')
function Directory({t,address,update}:{t:Translate,address:DeliveryAddress,update:(city:string,street:string)=>void}) {
  const [index,setIndex]=useState<Registry|null>(null)
  const [failed,setFailed]=useState(false)
  const [cityQuery,searchCity]=useState('')
  const [streetQuery,searchStreet]=useState('')
  useEffect(()=>{
    const controller=new AbortController()
    fetch('/il-streets.json',{signal:controller.signal}).then(res=>{
      if(!res.ok) throw Error()
      return res.json() as Promise<Registry>
    }).then(setIndex).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
    return ()=>controller.abort()
  },[])
  if (!index) return <small>{t(failed?'Справочник недоступен. Введите адрес вручную.|המדריך לא זמין. הזינו ידנית.|الدليل غير متاح. أدخل العنوان يدوياً.|Directory unavailable. Enter the address manually.':'Загрузка справочника…|טוען רשימה…|تحميل الدليل…|Loading directory…')}</small>
  const towns=Object.keys(index)
  const city=towns.find(c=>normalize(c)===normalize(address.city) || aliases[c]?.split('|').some(x=>normalize(x)===normalize(address.city))) || ''
  const streets=index[city] || []
  const choose=(isCity:boolean,options:string[],query:string,search:(s:string)=>void,value:string)=>{
    const label=t(isCity?'Выберите населённый пункт|בחירת יישוב|اختر البلدة|Choose locality':'Выберите улицу|בחירת רחוב|اختر الشارع|Choose street')
    const matching=options.filter(x=>normalize(x+' '+(isCity?aliases[x]||'':'')).includes(normalize(query)))
    return <label>{label}
      <input type="search" dir="auto" aria-label={label} placeholder={t('Поиск|חיפוש|بحث|Search')} value={query} onChange={e=>search(e.target.value)}/>
      <select dir="auto" style={{width:'100%',padding:10}} aria-label={label} value={matching.includes(value)?value:''} onChange={e=>{
        const name=e.target.value
        if (!name) return
        if(isCity) {update(name,name===city?address.street:'');searchStreet('')}
        else update(city,name)
        search('')
      }}>
        <option value="">{matching.length ? label : t('Нет совпадений|אין תוצאות|لا توجد نتائج|No results')}</option>
        {matching.map(name=><option key={name} value={name}>{name}</option>)}
      </select>
    </label>
  }
  return <div style={{display:'grid',gap:10,padding:14,background:'#f6f3ed',borderRadius:12,minWidth:0}}>
    <strong>{t('Справочник адресов Израиля|מאגר כתובות ישראל|دليل عناوين إسرائيل|Israeli address directory')}</strong>
    <small>{t('Названия на иврите. Адрес можно также ввести вручную ниже.|שמות בעברית. אפשר גם להזין ידנית למטה.|الأسماء بالعبرية. يمكنك أيضاً إدخال العنوان يدوياً أدناه.|Names are in Hebrew. You can also type your address below.')}</small>
    {choose(true,towns,cityQuery,searchCity,city)}
    {!!streets.length && choose(false,streets,streetQuery,searchStreet,address.street)}
    <a href="https://data.gov.il/datasets/population_authority/321/9ad3862c-8391-4b2f-84a4-2d4c68625f4b" target="_blank" rel="noopener noreferrer">data.gov.il · רשות האוכלוסין וההגירה</a>
  </div>
}
export function AddressEditor({ role, t, onSaved }: {
  role: AddressRole
  t: Translate
  onSaved: (address: DeliveryAddress | null) => void
}) {
  const [address, setAddress] = useState(emptyAddress)
  const [state, setState] = useState<'loading' | 'ready' | 'guest' | 'error'>('loading')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/addresses', { signal: controller.signal }).then(async res => {
      if (res.status === 401) { setState('guest'); return }
      if (!res.ok) throw Error()
      const addresses: Addresses = await res.json()
      setAddress(addresses[role] ?? emptyAddress)
      setState('ready')
    }).catch(() => { if (!controller.signal.aborted) setState('error') })
    return () => controller.abort()
  }, [role])

  async function save(value: DeliveryAddress | null) {
    if (busy) return
    setBusy(true)
    setFeedback('')
    try {
      const res = await fetch('/api/addresses', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-avira': '1' },
        body: JSON.stringify({ role, address: value }),
      })
      if (res.status === 401) { setState('guest'); return }
      if (!res.ok) throw Error()
      const result = await res.json() as { address: DeliveryAddress | null }
      onSaved(result.address)
    } catch {
      setFeedback('Проверьте поля и повторите сохранение.|בדקו את השדות ונסו לשמור שוב.|تحقق من الحقول وحاول الحفظ مجددًا.|Check the fields and try saving again.')
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void save(address)
  }

  if (state === 'loading') return <p role="status">{t('Загрузка…|טוען…|جارٍ التحميل…|Loading…')}</p>
  if (state === 'guest') return <a className="link" href="/auth/sign-in?return_to=%2F">
    {t('Войдите, чтобы сохранить адрес|התחברו כדי לשמור כתובת|سجل الدخول لحفظ العنوان|Sign in to save your address')}
  </a>
  if (state === 'error') return <p role="alert">
    {t('Адрес временно недоступен.|הכתובת אינה זמינה זמנית.|العنوان غير متاح مؤقتًا.|Address temporarily unavailable.')}
  </p>
  return <form onSubmit={submit}>
    <small>{t('Адрес хранится в вашем кабинете и скрыт в каталоге.|הכתובת נשמרת בחשבון ואינה מוצגת בקטלוג.|يُحفظ العنوان في حسابك ولا يظهر في الكتالوج.|Your address is stored in your account and hidden from the catalogue.')}</small>
    <Directory t={t} address={address} update={(city,street)=>setAddress(prev=>({...prev,city,street}))}/>
    {(Object.keys(fields) as (keyof DeliveryAddress)[]).map(key => <label key={key}>
      {t(fields[key])}
      <input
        value={address[key]}
        required={key === 'city' || key === 'street' || key === 'building'}
        maxLength={120}
        onChange={event => {
          const value = event.target.value
          setAddress(previous => ({ ...previous, [key]: value }))
        }}
      />
    </label>)}
    {feedback && <p role="alert">{t(feedback)}</p>}
    <button className="primary" disabled={busy}>{t('Сохранить адрес|שמירת כתובת|احفظ العنوان|Save address')}</button>
    {address.city && <button type="button" disabled={busy} onClick={() => void save(null)}>
      {t('Удалить сохранённый адрес|מחיקת כתובת שמורה|احذف العنوان المحفوظ|Remove saved address')}
    </button>}
  </form>
}
