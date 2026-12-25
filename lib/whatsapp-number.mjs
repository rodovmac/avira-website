// Local Israeli mobile format or an international WhatsApp number.
export const business = '+972552988733'
export function whatsappNumber(raw) {
  if (typeof raw !== 'string' || raw.length > 36) return ''
  let n = raw.normalize('NFKC').replace(/[\s().-]/g, '')
  if (/^05\d{8}$/.test(n)) n = '+972' + n.slice(1)
  if (n.startsWith('00')) n = '+' + n.slice(2)
  if (/^972\d+$/.test(n)) n = '+' + n
  if (n.startsWith('+972') && !/^\+972[1-9]\d{7,8}$/.test(n)) return ''
  if (n.startsWith('+9725') && n.length !== 13) return ''
  return /^\+[1-9]\d{7,14}$/.test(n) && n !== business ? n : ''
}
