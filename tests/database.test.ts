import 'fake-indexeddb/auto'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import Dexie from 'dexie'
import {ZhixingDb,snapshot,stamp,write} from '../src/data/db.ts'
import {dateKey,monthKey,plusDays,plusMonths} from '../src/domain/dates.ts'
import {makeId,type TaskFields} from '../src/domain/model.ts'
import {applyTemplate,editSeriesRule,materialize,moveTasks,saveTask,updateTask,saveCheckin} from '../src/data/planning.ts'
import {changeCount,deleteCountEntries,finishTimer,saveCount,saveCountEntry,startTimer,toggleTimer} from '../src/data/activity.ts'
import {addMembers,deleteLoan,editMember,ensureMonth,memberStatus,orphanImages,saveLoan,saveRepayment,updateFee} from '../src/data/finance.ts'
import {backupPreview,exportBackup,parseBackup,restoreBackup} from '../src/data/backup.ts'
import {loanTotal} from '../src/domain/finance.ts'

const dbTest=(name:string,fn:(db:ZhixingDb)=>Promise<void>)=>test(name,async()=>{
  const db=new ZhixingDb('test-'+makeId())
  try{await db.open();await fn(db)}finally{db.close();await db.delete()}
})
const fields=(day=dateKey()):TaskFields=>({day,name:'虚构事项',categoryId:'',projectId:'',goalId:'goal',start:'09:00',end:'',
  estimate:30,priority:'normal',kind:'check',target:1,auto:true,optional:false,notes:'说明',subtasks:[{id:'sub',name:'虚构步骤',done:false}]})

dbTest('编辑、归档及删除任务保留已保存关联与子任务；刷新后持久化',async db=>{
  const day=plusDays(dateKey(),-20)
  await saveTask(fields(day),undefined,undefined,'current',db)
  const task=(await db.data('tasks').toArray())[0]
  await saveTask({...fields(day),name:'内容更新'},undefined,task,'current',db)
  await updateTask(task.id,{state:'done',archived:true},db)
  db.close();await db.open()
  const row=await db.data('tasks').get(task.id)
  assert.equal(row?.subtasks[0].name,'虚构步骤')
  assert.match(row?.name||'',/内容更新/)
  assert.equal(row?.goalId,'goal')
  await updateTask(task.id,{deleted:true},db)
  assert.equal((await db.data('tasks').get(task.id))?.deleted,true)
})
dbTest('重复实例幂等，未来变更保留历史，顺延后保持原始任务身份',async db=>{
  const today=dateKey()
  const oldDay=plusDays(today,-1)
  const tomorrow=plusDays(today,1)
  await saveTask(fields(oldDay),{kind:'daily',start:oldDay},undefined,'current',db)
  await Promise.all([materialize(oldDay,tomorrow,db),materialize(oldDay,tomorrow,db)])
  const [previous]=await db.data('tasks').where('day').equals(oldDay).toArray()
  const [current]=await db.data('tasks').where('day').equals(today).toArray()
  await updateTask(previous.id,{state:'done'},db)
  await saveTask({...fields(today),name:'规则更新'},{kind:'daily',start:today},current,'future',db)
  await materialize(oldDay,tomorrow,db)
  assert.equal((await db.data('tasks').get(previous.id))?.name,'虚构事项')
  assert.equal((await db.data('tasks').get(previous.id))?.state,'done')
  assert.equal(await db.data('tasks').count(),3)
  const row=(await db.data('tasks').where('day').equals(today).toArray())[0]
  assert.equal(row.name,'规则更新')
  assert.equal(await moveTasks([row.id],tomorrow,db),0)
  const later=plusDays(today,8)
  assert.equal(await moveTasks([row.id],later,db),1)
  await materialize(today,today,db)
  assert.equal(await db.data('tasks').where('day').equals(today).count(),0)
  assert.equal((await db.data('tasks').get(row.id))?.day,later)
})
dbTest('应用多个日期模板时避开冲突、合并与保留完成项',async db=>{
  const today=dateKey()
  const tpl=stamp({name:'虚构模板',items:[{fields:fields(today)}]})
  assert.deepEqual(await applyTemplate(tpl,today,plusDays(today,1),'skip',db),{added:2,skipped:0})
  assert.deepEqual(await applyTemplate(tpl,today,today,'skip',db),{added:0,skipped:1})
  assert.deepEqual(await applyTemplate(tpl,today,today,'merge',db),{added:1,skipped:0})
  const row=(await db.data('tasks').where('day').equals(today).toArray())[0]
  await updateTask(row.id,{state:'done'},db)
  assert.deepEqual(await applyTemplate(tpl,today,today,'replace',db),{added:0,skipped:1})
})
dbTest('重复规则保留已完成实例、活动与顺延实例',async db=>{
  const today=dateKey()
  const tomorrow=plusDays(today,1)
  const due=plusDays(today,2)
  await saveTask(fields(today),{kind:'daily',start:today},undefined,'current',db)
  await materialize(today,due,db)
  const byDay=await db.data('tasks').orderBy('day').toArray()
  await updateTask(byDay[1].id,{state:'done'},db)
  const moved=plusDays(today,8)
  await moveTasks([byDay[2].id],moved,db)
  const [series]=await db.data('series').toArray()
  await editSeriesRule(series.id,{kind:'weekly',start:today},db)
  assert.equal((await db.data('tasks').get(byDay[1].id))?.state,'done')
  assert.equal((await db.data('tasks').get(byDay[2].id))?.day,moved)
  assert.equal(await db.data('tasks').where('day').equals(tomorrow).count(),1)
})
dbTest('跨午夜计时暂停、重启恢复及并发保存',async db=>{
  const start=new Date(2025,11,31,23,59,0).getTime()
  await startTimer({mode:'up',limit:0,rest:0,taskId:'',goalId:'goal',projectId:'',categoryId:'',notes:''},db,start)
  await assert.rejects(startTimer({mode:'up',limit:0,rest:0,taskId:'',goalId:'',projectId:'',categoryId:'',notes:''},db,start))
  await toggleTimer(db,start+30000)
  db.close();await db.open()
  assert.equal((await db.data('timer').get('active'))?.elapsed,30000)
  await toggleTimer(db,start+90000)
  await Promise.all([finishTimer(db,start+120000),finishTimer(db,start+120000)])
  const [record]=await db.data('sessions').toArray()
  assert.equal(record.day,'2025-12-31')
  assert.equal(record.ms,60000)
  assert.equal(await db.data('sessions').count(),1)
})
dbTest('计数增量、撤销、重启、重复保存防护和超额任务完成',async db=>{
  await saveTask({...fields(),kind:'count',target:100},undefined,undefined,'current',db)
  const [task]=await db.data('tasks').toArray()
  await changeCount('',task.id,'goal',108,db)
  await changeCount('',task.id,'goal',9,db)
  await changeCount('',task.id,'goal','undo',db)
  db.close();await db.open()
  assert.equal((await db.data('drafts').toArray())[0].total,108)
  assert.equal((await Promise.all([saveCount('',task.id,db),saveCount('',task.id,db)])).reduce((s,x)=>s+x,0),108)
  assert.equal((await db.data('tasks').get(task.id))?.state,'done')
  assert.equal((await db.data('counts').toArray())[0].goalId,'goal')
  await saveCheckin('test-habit',dateKey(),1,db)
  await saveCheckin('test-habit',dateKey(),2,db)
  assert.equal(await db.data('checkins').count(),1)
  await saveCheckin('test-habit',dateKey(),0,db)
  assert.equal(await db.data('checkins').count(),0)
})
dbTest('修正和删除计数历史重新计算自动任务状态，手动完成保留',async db=>{
  await saveTask({...fields(),kind:'count',target:100},undefined,undefined,'current',db)
  const [task]=await db.data('tasks').toArray()
  const count={taskId:task.id,counterId:'',projectId:'',goalId:'goal',day:task.day,amount:108,notes:''}
  const record=await saveCountEntry(count,undefined,db)
  assert.equal((await db.data('tasks').get(task.id))?.autoCompleted,true)
  await saveCountEntry({...count,amount:90},record.id,db)
  assert.equal((await db.data('tasks').get(task.id))?.state,'todo')
  await updateTask(task.id,{state:'done'},db)
  await deleteCountEntries([record.id],db)
  assert.equal((await db.data('tasks').get(task.id))?.state,'done')
})
dbTest('借入、借出、整数分、多笔归还修改、撤销、超额防护与附件',async db=>{
  const day=dateKey()
  const image={name:'mock.png',file:new Blob([Uint8Array.of(1,2,3,4)],{type:'image/png'})}
  const loan=await saveLoan({name:'虚构对方',direction:'out',amount:10001,day,due:'',notes:''},undefined,[image],db)
  await saveLoan({name:'虚构另一方',direction:'in',amount:555,day,due:'',notes:''},undefined,[],db)
  const a=await saveRepayment(loan.id,{amount:3100,day,notes:''},undefined,[image],db)
  const b=await saveRepayment(loan.id,{amount:40,day,notes:''},undefined,[],db)
  await saveRepayment(loan.id,{amount:50,day,notes:'更正'},b.id,[],db)
  const rest=await saveRepayment(loan.id,{amount:'rest',day,notes:''},undefined,[],db)
  assert.equal(rest.amount,6851)
  await assert.rejects(saveRepayment(loan.id,{amount:1,day,notes:''},undefined,[],db))
  await db.data('repayments').delete(a.id)
  assert.equal(loanTotal(loan,await db.data('repayments').toArray()).remaining,3100)
  assert.equal((await orphanImages(false,db)).ids.length,1)
  await deleteLoan(loan.id,db)
  assert.equal(await db.data('loans').count(),1)
  assert.equal((await orphanImages(true,db)).ids.length,2)
})
dbTest('40名虚构成员、并发月生成、快照保护、停用和恢复、未知金额',async db=>{
  const month=monthKey()
  const old=plusMonths(month,-2)
  const last=plusMonths(month,-1)
  const [member]=await addMembers(Array.from({length:40},(_,i)=>'虚构-'+i),old,'',null,db)
  await Promise.all([ensureMonth(old,db),ensureMonth(old,db),ensureMonth(last,db)])
  const oldId=old+'@'+member.id
  await updateFee(oldId,{status:'exempt'},[],db)
  await memberStatus(member.id,'stop',month,db)
  await ensureMonth(month,db)
  assert.equal(await db.data('members').count(),40)
  assert.equal(await db.data('fees').where('month').equals(old).count(),40)
  assert.equal(await db.data('fees').where('month').equals(month).count(),39)
  assert.equal((await db.data('fees').get(oldId))?.status,'exempt')
  assert.equal((await db.data('fees').get(last+'@'+member.id))?.status,'unpaid')
  await memberStatus(member.id,'resume',month,db)
  assert.equal((await db.data('fees').get(month+'@'+member.id))?.amount,null)
})
dbTest('编辑成员仅更新当月快照，停用保留已有交易和过去月份',async db=>{
  const month=monthKey()
  const last=plusMonths(month,-1)
  const [a,b]=await addMembers(['虚构成员甲','虚构成员乙'],last,'',1000,db)
  await ensureMonth(last,db)
  await ensureMonth(month,db)
  await editMember(a.id,{name:'虚构新名',note:'示例备注',defaultAmount:1000},db)
  assert.equal((await db.data('fees').get(last+'@'+a.id))?.name,'虚构成员甲')
  assert.equal((await db.data('fees').get(month+'@'+a.id))?.name,'虚构新名')
  await updateFee(month+'@'+b.id,{status:'paid',amount:1000},[],db)
  await memberStatus(a.id,'stop',month,db)
  await memberStatus(b.id,'stop',month,db)
  assert.equal(await db.data('fees').get(month+'@'+a.id),undefined)
  assert.equal((await db.data('fees').get(month+'@'+b.id))?.status,'paid')
})
dbTest('备份可往返真实 Blob、检测损坏、合并幂等、覆盖与失败回滚',async db=>{
  const day=dateKey()
  const image={name:'fake.png',file:new Blob([Uint8Array.of(10,20,30)],{type:'image/png'})}
  const loan=await saveLoan({name:'虚构凭证',direction:'in',amount:1000,day,due:'',notes:''},undefined,[image],db)
  await saveRepayment(loan.id,{amount:700,day,notes:''},undefined,[],db)
  const text=await exportBackup(db)
  const imported=parseBackup(text)
  assert.equal((await imported.attachments[0].file.arrayBuffer()).byteLength,3)
  assert.throws(()=>parseBackup('['),/JSON/)
  assert.throws(()=>parseBackup(text.replace('"version":2','"version":8')),/版本/)
  assert.equal(backupPreview(imported,await snapshot(db)).find(r=>r.name==='loans')?.overlaps,1)
  await restoreBackup(imported,'merge','local',db)
  assert.equal(await db.data('attachments').count(),1)
  await saveLoan({name:'覆盖会删除的虚构条目',direction:'out',amount:90,day,due:'',notes:''},undefined,[],db)
  await restoreBackup(imported,'replace','local',db)
  assert.equal(await db.data('loans').count(),1)
  const bad={...imported,repayments:[stamp({...imported.repayments[0],amount:2000})]}
  await assert.rejects(restoreBackup(bad,'replace','local',db),/不一致/)
  assert.equal((await db.data('repayments').toArray())[0].amount,700)
  const conflicting={...imported,repayments:[stamp({loanId:loan.id,amount:500,day,notes:''})]}
  await assert.rejects(restoreBackup(conflicting,'merge','local',db),/不一致/)
  assert.equal(await db.data('repayments').count(),1)
})
test('v1 到 v2 数据迁移保留记录并填补旧版空值',async ()=>{
  const db=new ZhixingDb('migration-'+makeId())
  const schema:Record<string,string>={}
  for(const table of db.tables)schema[table.name]=[table.schema.primKey.src,...table.schema.indexes.map(x=>x.src)].join(',')
  schema.attachments='id,[ownerType+ownerId]'
  const old=new Dexie(db.name)
  old.version(1).stores(schema)
  await old.open()
  await old.table('fees').put({id:'legacy',month:'2024-12',memberId:'former',name:'虚构成员',status:'paid'})
  old.close()
  try{
    await db.open()
    const legacy=await db.data('fees').get('legacy')
    assert.equal(legacy?.name,'虚构成员')
    assert.equal(legacy?.amount,null)
    assert.equal(legacy?.memberNote,'')
  } finally {db.close();await db.delete()}
})

