import { db, stamp, write } from './db.ts'
import { dateKey, daysBetween, plusDays } from '../domain/dates.ts'
import { conflicts, occurs, validateRule, validateTask } from '../domain/schedule.ts'
import type { Rule, Task, TaskFields, Template } from '../domain/model.ts'
import {syncCountTask} from './activity.ts'

const occurrenceId = (seriesId:string, day:string) => seriesId + '@' + day
export async function materialize(start:string,end:string,database=db) {
  const days = daysBetween(start,end)
  await database.transaction('rw', ['tasks','series'], async ()=>{
    const [series,existing] = await Promise.all([
      database.data('series').toArray(),
      database.data('tasks').where('day').between(start,end,true,true).toArray(),
    ])
    const seen = new Set(existing.map(x=>x.id))
    const candidates = series.flatMap(s=>days.filter(day=>(!s.until || day<s.until) && occurs(s.rule,day))
      .map(day=>({s,day,id:occurrenceId(s.id,day)})).filter(x=>!seen.has(x.id)))
    const moved = await Promise.all(candidates.map(({s,day})=>database.data('tasks').where('[seriesId+originDay]').equals([s.id,day]).first()))
    const rows:Task[] = candidates.flatMap(({s,day,id},i)=>moved[i] ? [] : [
      stamp({...s.fields, day, seriesId:s.id, originDay:day, state:'todo', order:Date.now()},undefined,id),
    ])
    if (rows.length) await database.data('tasks').bulkAdd(rows)
  })
}
export async function saveTask(fields:TaskFields, rule:Rule|undefined, previous?:Task, scope='current', database=db) {
  validateTask(fields)
  if (rule) validateRule(rule)
  const tasks = database.data('tasks')
  const series = database.data('series')
  await database.transaction('rw',['tasks','series','sessions','counts','timer','drafts'],async ()=>{
    const existing = previous ? await tasks.get(previous.id) : undefined
    if (existing?.seriesId && existing.originDay && scope !== 'current') {
      const old = await series.get(existing.seriesId)
      if (!old) throw new Error('找不到重复系列')
      const from = scope === 'future' ? existing.originDay : old.rule.start
      const effectiveRule = rule ? {...rule,start:scope === 'future' ? from : rule.start} : undefined
      if (effectiveRule) validateRule(effectiveRule)
      const instances = (await tasks.where('seriesId').equals(old.id).toArray()).filter(x =>
        x.originDay && x.originDay >= from && x.day === x.originDay && x.day >= dateKey() && !x.deleted && !x.archived && ['todo','paused'].includes(x.state))
      const timer=await database.data('timer').get('active')
      const remaining = await Promise.all(instances.map(async x => {
        const hasActivity = timer?.taskId===x.id || (await database.data('drafts').get('task:'+x.id))?.total ||
          (await database.data('sessions').where('taskId').equals(x.id).count()) || (await database.data('counts').where('taskId').equals(x.id).count())
        return hasActivity ? null : x
      }))
      const removable = remaining.filter((x):x is Task=>x !== null)
      if (scope === 'future' || !effectiveRule) await series.put(stamp({...old,until:from},old))
      else await series.put(stamp({...old,fields,rule:effectiveRule},old))
      if (removable.length) await tasks.bulkDelete(removable.map(x=>x.id))
      if (effectiveRule && scope === 'future') {
        const next = stamp({fields,rule:effectiveRule})
        await series.add(next)
        const preserved = (await tasks.where('seriesId').equals(old.id).toArray()).filter(x=>x.originDay && x.originDay>=from)
        await tasks.bulkPut(preserved.map(x=>stamp({...x, seriesId:next.id},x)))
      }
      if (!effectiveRule && removable.some(x=>x.id===existing.id)) {
        await tasks.put(stamp({...fields,state:existing.state,order:existing.order},existing))
      }
      return
    }
    if (!existing?.seriesId && rule) {
      const s=stamp({fields,rule})
      await series.add(s)
      if (occurs(rule,fields.day)) {
        if (existing) await tasks.put(stamp({...existing,...fields,seriesId:s.id,originDay:fields.day},existing))
        else await tasks.add(stamp({...fields,state:'todo',order:Date.now(),seriesId:s.id,originDay:fields.day},undefined,occurrenceId(s.id,fields.day)))
        return
      }
    }
    if (existing || !rule) {
      const row=stamp({state:'todo' as const,order:Date.now(),...existing,...fields},existing)
      await tasks.put(row)
      if(existing?.kind==='count'||row.kind==='count') await syncCountTask(row.id,database)
    }
  })
}
export async function moveTasks(ids:string[], day:string, database=db) {
  if (!ids.length) throw new Error('请先选中任务')
  const tasks = database.data('tasks')
  return database.transaction('rw','tasks',async ()=>{
    const target = await tasks.where('day').equals(day).toArray()
    const moves:Task[] = []
    const origins = new Set(ids)
    for (const id of ids) {
      const task = await tasks.get(id)
      if (!task || task.deleted || ['done','cancelled','skipped'].includes(task.state) || task.day >= day) continue
      const equivalent = [...target,...moves].find(other=>other.id !== id && !origins.has(other.id) && !other.deleted &&
        (task.seriesId ? other.seriesId === task.seriesId : other.name === task.name && other.start===task.start && other.projectId===task.projectId))
      const duplicateMove = moves.some(other => task.seriesId ? other.seriesId===task.seriesId : other.name===task.name && other.start===task.start && other.projectId===task.projectId)
      if (!equivalent && !duplicateMove) moves.push(stamp({...task,day},task))
    }
    await tasks.bulkPut(moves)
    return moves.length
  })
}
export async function reorderTasks(id:string, before:string, database=db) {
  if (id===before) return
  const table = database.data('tasks')
  await database.transaction('rw','tasks',async ()=>{
    const a=await table.get(id)
    const b=await table.get(before)
    if (!a || !b || a.day!==b.day) return
    const ordered=(await table.where('day').equals(a.day).toArray()).filter(x=>x.id!==id).sort((x,y)=>x.order-y.order)
    ordered.splice(ordered.findIndex(x=>x.id===before),0,a)
    await table.bulkPut(ordered.map((x,order)=>stamp({...x,order},x)))
  })
}
export const updateTask = (id:string, values:Partial<Task>, database=db) => database.transaction('rw','tasks',async ()=>{
  const old=await database.data('tasks').get(id)
  if (old) await database.data('tasks').put(stamp({...old,...(values.state?{autoCompleted:false}:{}),...values},old))
})
export async function editSeriesRule(id:string,rule:Rule,database=db) {
  validateRule(rule)
  await database.transaction('rw',['series','tasks','sessions','counts','timer','drafts'],async()=>{
    const current=await database.data('series').get(id)
    if(!current)throw new Error('找不到重复系列')
    const today=dateKey()
    const candidates=(await database.data('tasks').where('seriesId').equals(id).toArray()).filter(x=>
      x.originDay&&x.originDay===x.day&&x.day>=today&&!x.deleted&&!x.archived&&['todo','paused'].includes(x.state)&&!occurs(rule,x.day))
    for (const task of candidates) {
      const [sessions,counts,timer,draft]=await Promise.all([
        database.data('sessions').where('taskId').equals(task.id).count(),database.data('counts').where('taskId').equals(task.id).count(),
        database.data('timer').get('active'),database.data('drafts').get('task:'+task.id),
      ])
      if (!sessions&&!counts&&timer?.taskId!==task.id&&!draft?.total) await database.data('tasks').delete(task.id)
    }
    await database.data('series').put(stamp({...current,rule},current))
  })
}
export async function applyTemplate(template:Template,start:string,end:string,strategy:'skip'|'merge'|'replace',database=db) {
  const days=daysBetween(start,end,366)
  await materialize(start,end,database)
  const tasks=database.data('tasks')
  return database.transaction('rw','tasks',async()=>{
    const all=await tasks.where('day').between(start,end,true,true).toArray()
    let added=0
    let skipped=0
    for (const day of days) {
      for (const {fields,rule} of template.items) {
        if (rule) {
          const shifted:Rule={...rule,start, end:rule.end ? plusDays(start,daysBetween(rule.start,rule.end).length-1) : end}
          if (!occurs(shifted,day)) continue
        }
        const item={...fields,day}
        validateTask(item)
        const clashes=conflicts(item,all)
        const nameMatch=clashes.find(x=>x.name===item.name && x.start===item.start)
        if (clashes.length && strategy==='skip') { skipped++; continue }
        if (nameMatch) {
          if (nameMatch.state==='done') { skipped++; continue }
          const subtasks=strategy==='merge' ? [...nameMatch.subtasks,...item.subtasks.filter(s=>!nameMatch.subtasks.some(x=>x.name===s.name))] : item.subtasks
          const next=stamp({...nameMatch,...item,subtasks,notes:strategy==='merge'?[...new Set([nameMatch.notes,item.notes].filter(Boolean))].join('\n'):item.notes},nameMatch)
          await tasks.put(next)
          all[all.indexOf(nameMatch)]=next
          added++
          continue
        }
        if (clashes.length && strategy==='replace') {
          if (clashes.some(x=>x.state==='done')) { skipped++; continue }
          for (const other of clashes) {
            const archived=stamp({...other,archived:true},other)
            await tasks.put(archived)
            all[all.indexOf(other)]=archived
          }
        }
        const next:Task=stamp({...item,state:'todo',order:Date.now()})
        await tasks.add(next)
        all.push(next)
        added++
      }
    }
    return {added,skipped}
  })
}
export function saveCheckin(habitId:string, day:string, amount:number, database=db) {
  const id=habitId+'@'+day
  if (!Number.isFinite(amount) || amount<0) throw new Error('打卡数量无效')
  return amount===0 ? database.data('checkins').delete(id) : write('checkins',{habitId,day,amount},id,database)
}
