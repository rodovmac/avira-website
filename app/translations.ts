export const languages = ['ru', 'he', 'ar', 'en'] as const
export const languageNames = ['Русский', 'עברית', 'العربية', 'English'] as const

export const interiorLabel = "Увидеть в интерьере|לראות בחלל שלך|شاهدها في مساحتك|View in your interior|Подивитись в інтер'єрі"

export function selectTranslation(label: string, index: number) {
  const options = label.split('|')
  return (languages[index] && options[index]) || options[0]
}

export function getInitialLanguage(saved: string | undefined, browser: string) {
  const index = languages.findIndex(code => code === saved)
  if (index >= 0) return index
  // Earlier releases persisted numeric indexes in the same order.
  if (saved && /^[0-3]$/.test(saved)) return Number(saved)
  const detected = languages.findIndex(code => code === browser.split('-')[0].toLowerCase())
  return detected >= 0 ? detected : 1
}
