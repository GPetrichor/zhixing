export function dateKey(d = new Date()): string {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}
export function localDate(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export function plusDays(day: string, offset: number) {
  const d = localDate(day)
  d.setDate(d.getDate() + offset)
  return dateKey(d)
}
export function dayDiff(start: string, end: string) {
  const utc = (s: string) => Date.parse(s + 'T00:00:00Z')
  return Math.round((utc(end) - utc(start)) / 86400000)
}
export function weekStart(day: string) {
  return plusDays(day, -((localDate(day).getDay() + 6) % 7))
}
export const monthKey = (d = dateKey()) => d.slice(0, 7)
export function plusMonths(month: string, offset: number) {
  const d = localDate(month.slice(0, 7) + '-01')
  d.setMonth(d.getMonth() + offset)
  return monthKey(dateKey(d))
}
export function daysBetween(start: string, end: string, limit = 3700) {
  const count = dayDiff(start, end) + 1
  if (!Number.isInteger(count) || count < 1 || count > limit) throw new Error('日期范围无效或超出上限')
  return Array.from({length: count}, (_, i) => plusDays(start, i))
}
export function duration(minutes: number) {
  const m = Math.max(0, Math.round(minutes))
  return m >= 60 ? Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分' : m + ' 分钟'
}
export function clockText(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].slice(s >= 3600 ? 0 : 1).map(n => String(n).padStart(2, '0')).join(':')
}
export const weekday = (day: string) => ['日','一','二','三','四','五','六'][localDate(day).getDay()]
export const timeMinutes = (s: string) => s.split(':').map(Number).reduce((h, m) => h * 60 + m)
export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && dateKey(localDate(s)) === s
export const isMonth = (s: unknown): s is string => typeof s === 'string' && isDay(s + '-01')

