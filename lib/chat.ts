export const chatModes = ['anonymous', 'open'] as const
export type ChatMode = typeof chatModes[number]
export type ChatRole = 'buyer' | 'artist'

export const chatPhrases = {
  available: 'Картина ещё доступна?|האם הציור עדיין זמין?|هل ما زالت اللوحة متاحة؟|Is the artwork still available?',
  dimensions: 'Уточните, пожалуйста, размер картины.|אפשר לדעת את מידות הציור?|ما أبعاد اللوحة من فضلك؟|Could you confirm the artwork dimensions?',
  frame: 'Есть ли рама?|האם יש מסגרת?|هل توجد إطارات؟|Does it come with a frame?',
  timeframe: 'Когда картина будет готова?|מתי הציור יהיה מוכן?|متى ستكون اللوحة جاهزة؟|When will the artwork be ready?',
  delivery: 'Можно оформить доставку через сайт?|אפשר להזמין משלוח דרך האתר?|هل يمكن طلب التوصيل عبر الموقع؟|Can I arrange delivery on the site?',
  yes: 'Да.|כן.|نعم.|Yes.',
  no: 'Нет.|לא.|لا.|No.',
  willCheck: 'Уточню и отвечу здесь.|אבדוק ואענה כאן.|سأتحقق وأجيب هنا.|I will check and reply here.',
  ready: 'Картина готова.|הציור מוכן.|اللوحة جاهزة.|The artwork is ready.',
  inProgress: 'Картина ещё в работе.|הציור עדיין בעבודה.|اللوحة قيد العمل.|The artwork is still in progress.',
  thanks: 'Спасибо!|תודה!|شكرًا!|Thank you!',
}

export type ChatPhrase = keyof typeof chatPhrases

export function isChatPhrase(value: string): value is ChatPhrase {
  return Object.hasOwn(chatPhrases, value)
}

export type ChatInvite = {
  id: string
  mode: ChatMode
  title: string
  artistName: string
  mine: boolean
  threadId?: string
}

export type ChatThread = {
  id: string
  mode: ChatMode
  title: string
  artistName: string
  viewerRole: ChatRole
  updated: number
}

export type ChatMessage = {
  id: string
  role: ChatRole
  body: string
  created: number
}
