import { db, stamp, write } from './db.ts'
import { dateKey, isDay } from '../domain/dates.ts'
import { elapsed } from '../domain/activity.ts'
import type { Count, Session, Timer } from '../domain/model.ts'

export async function startTimer(values:Pick<Timer,'limit'|'rest'|'taskId'|'goalId'|'projectId'|'categoryId'|'mode'|'notes'>,database=db,now=Date.now()) {
  return database.transaction('rw',['timer','tasks'],async()=>{
    const t=database.data('timer')
    if (await t.get('active')) throw new Error('已有计时会话，请先结束或重置')
    const task=values.taskId ? await database.data('tasks').get(values.taskId) : undefined
    await t.add(stamp({...values,taskId:task?.id ?? '', projectId:task?.projectId ?? values.projectId, categoryId:task?.categoryId ?? values.categoryId,
      goalId:values.goalId || task?.goalId || '',day:dateKey(new Date(now)),startedAt:now,runningAt:now,elapsed:0},undefined,'active'))
    if (task && task.state==='todo') await database.data('tasks').put(stamp({...task,state:'doing'},task))
  })
}
export async function toggleTimer(database=db,now=Date.now()) {
  return database.transaction('rw','timer',async()=>{
    const t=database.data('timer')
    const current=await t.get('active')
    if (current) await t.put(stamp({...current,runningAt:current.runningAt===null?now:null,elapsed:elapsed(current,now)},current))
  })
}
export async function finishTimer(database=db,now=Date.now()) {
  return database.transaction('rw',['timer','sessions','tasks'],async()=>{
    const timer=await database.data('timer').get('active')
    if (!timer) return
    const spent=elapsed(timer,now)
    const ms=timer.limit ? Math.min(timer.limit,spent) : spent
    const {startedAt,taskId,goalId,projectId,categoryId,mode,notes}=timer
    if (ms>0 && mode!=='rest') await database.data('sessions').add(stamp({startedAt,taskId,goalId,projectId,categoryId,mode,notes,ms,day:timer.day ?? dateKey(new Date(startedAt))}))
    const task=taskId ? await database.data('tasks').get(taskId) : undefined
    if (task && task.state==='doing') await database.data('tasks').put(stamp({...task,state:'todo'},task))
    await database.data('timer').delete('active')
    return ms
  })
}
export async function resetTimer(database=db) {
  return database.transaction('rw',['timer','tasks'],async()=>{
    const timer=await database.data('timer').get('active')
    if (timer?.taskId) {
      const task=await database.data('tasks').get(timer.taskId)
      if (task?.state==='doing') await database.data('tasks').put(stamp({...task,state:'todo'},task))
    }
    await database.data('timer').delete('active')
  })
}
export function saveSession(values:Omit<Session,'id'|'createdAt'|'updatedAt'>,id?:string,database=db) {
  if (!isDay(values.day) || !Number.isFinite(values.ms) || values.ms<=0) throw new Error('请填写有效日期及正数时长')
  return write('sessions',values,id,database)
}
export async function changeCount(counterId:string,taskId:string,goalId:string,operation:number|'undo'|'reset',database=db) {
  const key=taskId ? 'task:'+taskId : 'counter:'+counterId
  await database.transaction('rw','drafts',async()=>{
    const old=await database.data('drafts').get(key)
    const row=old ?? stamp({counterId,taskId,goalId,total:0,changes:[] as number[],start:Date.now(),day:dateKey()},undefined,key)
    if (operation==='reset') {
      await database.data('drafts').delete(key)
      return
    }
    const changes=row.changes.slice()
    const delta=operation==='undo' ? -(changes.pop() ?? 0) : Math.max(-row.total,operation)
    const total=row.total+delta
    if (!Number.isSafeInteger(total) || total<0) throw new Error('计数超出范围')
    if (typeof operation==='number' && delta) changes.push(delta)
    await database.data('drafts').put(stamp({...row,total,changes},row))
  })
}
export async function saveCount(counterId:string,taskId:string,database=db) {
  const key=taskId ? 'task:'+taskId : 'counter:'+counterId
  return database.transaction('rw',['drafts','counts','tasks','counters'],async()=>{
    const draft=await database.data('drafts').get(key)
    if (!draft || !draft.total) return 0
    const task=taskId ? await database.data('tasks').get(taskId) : undefined
    const counter=counterId ? await database.data('counters').get(counterId) : undefined
    await database.data('counts').add(stamp({counterId,taskId,goalId:draft.goalId || task?.goalId || counter?.goalId || '',projectId:task?.projectId ?? '',
      day:task?.day ?? draft.day ?? dateKey(new Date(draft.start)), amount:draft.total,notes:'',purpose:task?.countPurpose||counter?.purpose||'general'}))
    if (task) await syncCountTask(task.id,database)
    await database.data('drafts').delete(key)
    return draft.total
  })
}
export async function saveCountEntry(values:Omit<Count,'id'|'createdAt'|'updatedAt'>,id?:string,database=db) {
  if (!isDay(values.day) || !Number.isSafeInteger(values.amount) || values.amount<1) throw new Error('请填写有效日期和正整数次数')
  return database.transaction('rw',['counts','tasks'],async()=>{
    const previous=id ? await database.data('counts').get(id) : undefined
    const row=await write('counts',values,id,database)
    if(previous?.taskId && previous.taskId!==row.taskId) await syncCountTask(previous.taskId,database)
    if(row.taskId) await syncCountTask(row.taskId,database)
    return row
  })
}
export async function deleteCountEntries(ids:string[],database=db) {
  await database.transaction('rw',['counts','tasks'],async()=>{
    const rows=await database.data('counts').bulkGet(ids)
    await database.data('counts').bulkDelete(ids)
    for(const taskId of new Set(rows.flatMap(row=>row?.taskId?[row.taskId]:[]))) await syncCountTask(taskId,database)
  })
}
export async function syncCountTask(taskId:string,database=db) {
  const task=await database.data('tasks').get(taskId)
  if(!task || task.deleted) return
  const relevant=task.kind==='count'&&task.auto
  const total=relevant?(await database.data('counts').where('taskId').equals(taskId).toArray()).reduce((s,x)=>s+x.amount,0):0
  if(relevant && total>=task.target && ['todo','doing','paused'].includes(task.state)) {
    await database.data('tasks').put(stamp({...task,state:'done',autoCompleted:true},task))
  } else if(task.autoCompleted && (!relevant || total<task.target)) {
    await database.data('tasks').put(stamp({...task,state:'todo',autoCompleted:false},task))
  }
}
