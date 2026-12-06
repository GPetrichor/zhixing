import {dateKey, dayDiff, daysBetween, isDay, localDate, plusDays, timeMinutes} from './dates.ts'
import type {Rule, Task, TaskFields} from './model.ts'

export function occurs(rule: Rule, day: string) {
  if (day < rule.start || (rule.end && day > rule.end)) return false
  const date = localDate(day)
  const start = localDate(rule.start)
  const weekday = date.getDay()
  switch (rule.kind) {
    case 'daily': return true
    case 'weekdays': return (rule.days?.length ? rule.days : [1,2,3,4,5]).includes(weekday)
    case 'weekly': return weekday === start.getDay()
    case 'monthly': {
      const last = new Date(date.getFullYear(), date.getMonth()+1, 0).getDate()
      return date.getDate() === Math.min(start.getDate(), last)
    }
    case 'interval': return dayDiff(rule.start, day) % Math.max(1, rule.every ?? 1) === 0
  }
}
export function validateRule(rule:Rule) {
  if (!isDay(rule.start) || (rule.end && (!isDay(rule.end) || rule.end < rule.start))) throw new Error('重复规则的日期范围无效')
  if (rule.kind === 'interval' && (!Number.isInteger(rule.every) || Number(rule.every) < 1)) throw new Error('间隔必须为正整数')
}
export function taskEnd(task:TaskFields) {
  if (!task.start) return 0
  return task.end ? timeMinutes(task.end) : Math.min(1440,timeMinutes(task.start) + task.estimate)
}
export function validateTask(task:TaskFields) {
  if (!task.name.trim() || !isDay(task.day)) throw new Error('请填写任务名称和有效日期')
  if (task.end && (!task.start || timeMinutes(task.end) <= timeMinutes(task.start))) throw new Error('结束时间必须晚于开始时间')
  if (!Number.isFinite(task.estimate) || task.estimate < 0 || task.estimate > 1440) throw new Error('预计时长应在 0–1440 分钟内')
  if (task.kind === 'count' && (!Number.isSafeInteger(task.target) || task.target < 1)) throw new Error('计数目标必须为正整数')
}
export function conflicts(task:TaskFields, tasks:Task[], except?:string) {
  return tasks.filter(x => x.id !== except && !x.deleted && !x.archived && !['cancelled','skipped'].includes(x.state) &&
    x.day === task.day && (x.name === task.name || (task.start && x.start && timeMinutes(task.start) < taskEnd(x) && timeMinutes(x.start) < taskEnd(task))))
}
export function visibleTasks(tasks:Task[], day:string) {
  return tasks.filter(x => x.day === day && !x.deleted && !x.archived)
    .sort((a,b) => (a.start || '99').localeCompare(b.start || '99') || a.order-b.order)
}
export function completion(tasks:Task[], mode?:string) {
  const active = tasks.filter(x => !x.deleted && !x.archived && !['cancelled','skipped'].includes(x.state) &&
    (x.state === 'done' || (mode !== 'rest' && (mode !== 'low' || !x.optional))))
  return {total:active.length, done:active.filter(x => x.state === 'done').length, doing:active.filter(x=>x.state === 'doing').length}
}
export function habitStats(rule:Rule, checkins:{day:string; amount:number}[], target:number, today=dateKey()) {
  const done = new Set(checkins.filter(x=>x.amount >= target).map(x=>x.day))
  let streak = 0
  const stop = rule.end && rule.end < today ? rule.end : today
  if (stop >= rule.start && dayDiff(rule.start, stop) < 37000) {
    const schedule = daysBetween(rule.start, stop, 37001).filter(d=>occurs(rule,d)).reverse()
    if (schedule[0] === today && !done.has(today)) schedule.shift()
    for (const day of schedule) {
      if (!done.has(day)) break
      streak++
    }
  }
  return {streak,total:done.size, yesterday:plusDays(today,-1)}
}
