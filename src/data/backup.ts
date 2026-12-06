import {z} from 'zod'
import {db,snapshot,stores} from './db.ts'
import {isDay,isMonth} from '../domain/dates.ts'
import type {Snapshot,Store} from '../domain/model.ts'

const t=z.string()
const b=z.boolean()
const n=z.number().finite()
const i=z.number().int().nonnegative()
const positive=i.min(1)
const key=t.min(1).max(200)
const day=t.refine(isDay)
const maybeDay=z.union([z.literal(''),day])
const month=t.refine(isMonth)
const money=i.nullable()
const time=t.regex(/^(?:[01]\d|2[0-3]):[0-5]\d$|^$/)
const countPurpose=z.enum(['general','recitation']).optional()
const base={id:key,createdAt:i,updatedAt:i}
const rule=z.object({kind:z.enum(['daily','weekdays','weekly','monthly','interval']),start:day,end:day.optional().or(z.literal('')),days:z.array(i.max(6)).optional(),every:positive.optional()})
  .refine(r=>(!r.end || r.end>=r.start) && (r.kind!=='interval' || !!r.every))
const task={name:t.min(1),categoryId:t,projectId:t,goalId:t,day,start:time,end:time,estimate:i.max(1440),priority:t,
  kind:z.enum(['check','timer','count']),target:i,countPurpose,auto:b,optional:b,notes:t,subtasks:z.array(z.object({id:key,name:t,done:b}))}
const session={startedAt:i,taskId:t,goalId:t,projectId:t,categoryId:t,mode:t,notes:t}
const row=<T extends z.ZodRawShape>(fields:T)=>z.object({...base,...fields})
const schemas={
  settings:row({name:t.optional(),theme:z.enum(['light','dark','system']).optional(),modes:z.record(day,z.enum(['normal','low','rest'])).optional(),backupAt:i.optional(),pomo:i.optional(),breakMinutes:i.optional()}),
  tasks:row({...task,state:z.enum(['todo','doing','done','paused','skipped','cancelled']),order:n,seriesId:key.optional(),originDay:day.optional(),archived:b.optional(),deleted:b.optional(),autoCompleted:b.optional()}),
  series:row({fields:z.object(task),rule,until:day.optional()}),
  templates:row({name:t,items:z.array(z.object({fields:z.object(task),rule:rule.optional()}))}),
  categories:row({name:t,color:t}),projects:row({name:t,categoryId:t,icon:t,goal:t,notes:t,mastery:n.min(0).max(100),result:t,archived:b}),
  goals:row({name:t,categoryId:t,start:day,end:maybeDay,target:n.positive(),unit:t,method:z.enum(['time','count','tasks','manual']),notes:t,complete:b,archived:b}),
  goalEntries:row({goalId:key,day,amount:n,notes:t}),
  sessions:row({...session,ms:n.positive(),day}),
  timer:row({...session,day:day.optional(),runningAt:i.nullable(),elapsed:n.nonnegative(),limit:n.nonnegative(),rest:n.nonnegative()}).refine(x=>x.id==='active'),
  counters:row({name:t,step:positive,target:i,goalId:t,purpose:countPurpose}),drafts:row({counterId:t,taskId:t,goalId:t,total:i,changes:z.array(z.number().int()),start:i,day:day.optional()}),
  counts:row({counterId:t,taskId:t,goalId:t,projectId:t,day,amount:positive,notes:t,purpose:countPurpose}),
  habits:row({name:t,rule,unit:t,target:n.positive(),archived:b}),checkins:row({habitId:key,day,amount:n.positive()}),
  journals:row({day,done:t,gains:t,pending:t,feelings:t,tomorrow:t,text:t}),
  wellness:row({day,sleep:n.min(0).max(24),bedtime:time,wake:time,mood:i.max(5),energy:i.max(5),body:t,notes:t}),
  loans:row({name:t,direction:z.enum(['out','in']),amount:positive,day,due:maybeDay,notes:t}),
  repayments:row({loanId:key,amount:positive,day,notes:t}),
  members:row({name:t,note:t,defaultAmount:money,periods:z.array(z.object({start:month,end:month.optional()}).refine(p=>!p.end || p.end>=p.start)),order:n,deleted:b}),
  months:row({month,generatedOn:day}).refine(x=>x.id===x.month),
  fees:row({month,memberId:key,name:t,memberNote:t,order:n,status:z.enum(['paid','partial','unpaid','exempt']),due:money,amount:money,day:maybeDay,note:t}),
  attachments:row({ownerType:z.enum(['loans','repayments','fees']),ownerId:key,name:t,mime:t.regex(/^image\//),base64:t.regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/)}),
}
const format=z.object({app:z.literal('Zhixing'),version:z.union([z.literal(1),z.literal(2)]),exportedAt:t,tables:z.object(
  Object.fromEntries(stores.map(name=>[name,z.array(schemas[name])])) as {[K in Store]: z.ZodArray<(typeof schemas)[K]>},
)})
const bytesToBase64=(bytes:Uint8Array)=> {
  let encoded=''
  for(let i=0;i<bytes.length;i+=32768) encoded+=String.fromCharCode(...bytes.subarray(i,i+32768))
  return btoa(encoded)
}
export async function exportBackup(database=db) {
  const data=await snapshot(database)
  const attachments=await Promise.all(data.attachments.map(async ({file,...row})=>({...row,mime:file.type,base64:bytesToBase64(new Uint8Array(await file.arrayBuffer()))})))
  return JSON.stringify({app:'Zhixing',version:2,exportedAt:new Date().toISOString(),tables:{...data,attachments}})
}
const uniqueKey:Partial<Record<Store,(row:any)=>string>>={
  tasks:r=>r.seriesId&&r.originDay?r.seriesId+'@'+r.originDay:r.id,
  checkins:r=>r.habitId+'@'+r.day,journals:r=>r.day,wellness:r=>r.day,months:r=>r.month,fees:r=>r.month+'@'+r.memberId,
}
function verify(data:Snapshot) {
  for(const store of stores) {
    const rows=data[store]
    const unique=uniqueKey[store]
    if (new Set(rows.map(r=>r.id)).size!==rows.length || (unique && new Set(rows.map(unique)).size!==rows.length)) throw new Error('存在重复记录：'+store)
  }
  const loans=new Map(data.loans.map(l=>[l.id,l]))
  const paid=new Map<string,number>()
  for(const entry of data.repayments) {
    const loan=loans.get(entry.loanId)
    const total=(paid.get(entry.loanId)??0)+entry.amount
    if (!loan || entry.day<loan.day || total>loan.amount) throw new Error('借款与还款记录不一致：'+entry.id)
    paid.set(entry.loanId,total)
  }
  const monthIds=new Set(data.months.map(m=>m.month))
  const members=new Set(data.members.map(m=>m.id))
  if (data.fees.some(x=>!monthIds.has(x.month) || !members.has(x.memberId))) throw new Error('会费记录缺少月份或成员名册')
}
export function parseBackup(raw:string):Snapshot {
  let json
  try {json=JSON.parse(raw)} catch {throw new Error('备份不是有效的 JSON 文件')}
  if (json?.app!=='Zhixing' || ![1,2].includes(json.version)) throw new Error('无法识别备份或版本不兼容')
  if (json.version===1 && Array.isArray(json.tables?.fees)) {
    json.tables.fees=json.tables.fees.map((x:any)=>({...x,amount:x.amount??null,due:x.due??null,memberNote:x.memberNote??''}))
  }
  const result=format.safeParse(json)
  if (!result.success) throw new Error('备份字段无效：'+result.error.issues.slice(0,3).map(x=>x.path.join('.')).join('、'))
  const {tables}=result.data
  const data={...tables,attachments:tables.attachments.map(({base64,mime,...row})=>({
    ...row,file:new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:mime}),
  }))} as Snapshot
  verify(data)
  return data
}
export function backupPreview(incoming:Snapshot,existing:Snapshot) {
  return stores.flatMap(name=>{
    const unique=uniqueKey[name]??((r:{id:string})=>r.id)
    const old=new Set(existing[name].map(unique))
    const ids=new Set(existing[name].map(r=>r.id))
    const overlaps=incoming[name].filter(r=>ids.has(r.id)||old.has(unique(r))).length
    return incoming[name].length ? [{name,total:incoming[name].length,overlaps}] : []
  })
}
export async function restoreBackup(incoming:Snapshot,mode:'merge'|'replace',preference:'local'|'newest'='local',database=db) {
  verify(incoming)
  await database.transaction('rw',stores,async()=>{
    const merged=mode==='merge' ? await snapshot(database) : incoming
    if (mode==='merge') {
      for(const name of stores) {
        const unique=uniqueKey[name]??((r:{id:string})=>r.id)
        const list=merged[name] as {id:string;updatedAt:number}[]
        const byId=new Map(list.map((r,i)=>[r.id,i]))
        const byKey=new Map(list.map((r,i)=>[unique(r),i]))
        for(const row of incoming[name]) {
          const key=unique(row)
          const index=byId.get(row.id) ?? byKey.get(key)
          if (index===undefined) {byKey.set(key,list.length);byId.set(row.id,list.length);list.push(row)}
          else if (preference==='newest' && row.updatedAt>list[index].updatedAt && row.id===list[index].id) {
            byKey.delete(unique(list[index]))
            byKey.set(key,index)
            list[index]=row
          }
        }
      }
      verify(merged)
    }
    for(const name of stores) {
      const table=database.data(name)
      if (mode==='replace') await table.clear()
      await table.bulkPut(merged[name])
    }
  })
}
export async function clearAll(database=db) {
  await database.transaction('rw',stores,async()=>{
    for(const name of stores) await database.data(name).clear()
  })
}
