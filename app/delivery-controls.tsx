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
  return cities.find(labels => labels.split('|').some(name => clean(name) === clean(city))) ?? city
}
export function ParcelDimensions({ parcel, t }: { parcel: Parcel; t: Translate }) {
  return <small>
    {t('Оценка упаковки|מידות אריזה משוערות|الأبعاد التقديرية للطرد|Estimated parcel')}
    {' · '}<bdi dir="ltr">{parcel.length} × {parcel.width} × {parcel.depth}</bdi>
    {' '}{t('см|ס״מ|سم|cm')}{' · '}{parcel.weight} {t('кг|ק״ג|كغ|kg')}
  </small>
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
