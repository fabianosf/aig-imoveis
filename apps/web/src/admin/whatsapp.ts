/** Brazilian local numbers or international numbers with explicit + prefix. */
export function whatsappUrl(phone: string | null | undefined): string | undefined {
  if (!phone) return undefined
  const digits = phone.replace(/\D/g, '')
  const number = phone.trim().startsWith('+') ? digits : digits.length === 10 || digits.length === 11 ? `55${digits}` : digits.startsWith('55') && [12, 13].includes(digits.length) ? digits : ''
  return /^[1-9]\d{7,14}$/.test(number) ? `https://wa.me/${number}` : undefined
}
