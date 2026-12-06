import {dateKey, dayDiff} from './dates.ts'
import type {Goal, Snapshot, Timer} from './model.ts'
export function elapsed(timer:Pick<Timer,'elapsed'|'runningAt'>, now=Date.now()) {
  return timer.elapsed + (timer.runningAt === null ? 0 : Math.max(0,now-timer.runningAt))
}
export function goalProgress(goal:Goal, data:Snapshot, today=dateKey()) {
  const inPeriod = (d:string) => d >= goal.start && (!goal.end || d <= goal.end)
  const manual = data.goalEntries.filter(x=>x.goalId === goal.id && inPeriod(x.day))
  const link = (row:{goalId:string;taskId:string}) => row.goalId || data.tasks.find(x=>x.id === row.taskId)?.goalId
  const automatic = goal.method === 'time'
    ? data.sessions.filter(x => link(x) === goal.id && inPeriod(x.day)).map(x=>({day:x.day,amount:x.ms/(goal.unit === '小时' ? 3600000 : 60000)}))
    : goal.method === 'count'
      ? data.counts.filter(x => link(x) === goal.id && inPeriod(x.day))
      : goal.method === 'tasks' ? data.tasks.filter(x=>x.goalId === goal.id && x.state === 'done' && !x.deleted && inPeriod(x.day)).map(x=>({day:x.day,amount:1}))
      : []
  const sorted = [...manual,...automatic].sort((a,b)=>a.day.localeCompare(b.day))
  const current = goal.method === 'manual' ? (manual.sort((a,b)=>a.day.localeCompare(b.day) || a.updatedAt-b.updatedAt).at(-1)?.amount ?? 0) : sorted.reduce((s,x)=>s+x.amount,0)
  const remaining = Math.max(0,goal.target-current)
  const days = goal.end ? Math.max(0,dayDiff(today < goal.start ? goal.start : today,goal.end)+1) : null
  return {current,remaining,days,average:days ? remaining/days : null,rate:goal.target ? current/goal.target : 0, trend:sorted}
}
