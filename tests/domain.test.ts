import {test} from 'node:test'
import assert from 'node:assert/strict'
import {daysBetween,dateKey,weekStart,plusMonths} from '../src/domain/dates.ts'
import {cents,feeTotals,loanTotal} from '../src/domain/finance.ts'
import {csv} from '../src/domain/files.ts'
import {matrixValue} from '../src/domain/reports.ts'
import {stamp,emptySnapshot} from '../src/data/db.ts'
import {completion,conflicts,habitStats,occurs} from '../src/domain/schedule.ts'
import {elapsed,goalProgress} from '../src/domain/activity.ts'
import type {Fee,Goal,Member,Task,TaskFields} from '../src/domain/model.ts'

export const taskFields=(day=dateKey()):TaskFields=>({day,name:'虚构事项',categoryId:'',projectId:'',goalId:'',start:'09:00',
  end:'',estimate:30,priority:'normal',kind:'check',target:1,auto:true,optional:false,notes:'',subtasks:[]})
test('本地日期跨年，周起点与跨月范围',()=>{
  assert.deepEqual(daysBetween('2025-12-30','2026-01-02'),['2025-12-30','2025-12-31','2026-01-01','2026-01-02'])
  assert.equal(weekStart('2026-01-04'),'2025-12-29')
  assert.equal(plusMonths('2026-12',1),'2027-01')
  assert.equal(daysBetween('2024-02-27','2024-03-01').length,4)
})
test('重复规则支持月底与闰年，星期与间隔遵守边界',()=>{
  assert.equal(occurs({kind:'monthly',start:'2024-01-31'},'2024-02-29'),true)
  assert.equal(occurs({kind:'monthly',start:'2025-01-31'},'2025-02-28'),true)
  assert.equal(occurs({kind:'weekdays',start:'2025-01-01',days:[0]},'2025-01-05'),true)
  assert.equal(occurs({kind:'weekly',start:'2025-01-01'},'2025-01-09'),false)
  assert.equal(occurs({kind:'interval',start:'2025-01-01',every:2,end:'2025-01-03'},'2025-01-03'),true)
  assert.equal(occurs({kind:'interval',start:'2025-01-01',every:2,end:'2025-01-03'},'2025-01-05'),false)
})
test('时间范围检测与精力模式完成率',()=>{
  const task=(changes:Partial<Task>):Task=>stamp({state:'todo',order:1,...taskFields(),...changes})
  assert.equal(conflicts(taskFields(),[task({name:'另一项',start:'09:20'})]).length,1)
  assert.equal(conflicts(taskFields(),[task({name:'另一项',start:'09:30'})]).length,0)
  const rows=[task({state:'done'}),task({optional:true}),task({state:'cancelled'}),task({state:'doing'})]
  assert.deepEqual(completion(rows,'low'),{done:1,doing:1,total:2})
  assert.deepEqual(completion(rows,'rest'),{done:1,doing:0,total:1})
})
test('打卡按计划日计算连续天数',()=>{
  const rows=['2025-01-03','2025-01-06'].map(day=>({day,amount:1}))
  assert.deepEqual(habitStats({kind:'weekdays',start:'2025-01-01'},rows,1,'2025-01-07'),{streak:2,total:2,yesterday:'2025-01-06'})
})
test('金额以分计，CSV 防止公式解析',()=>{
  assert.equal(cents('0.1')!+cents('0.20')!,30)
  assert.equal(cents('',true),null)
  assert.throws(()=>cents('1.001'))
  assert.match(csv(['列'],[['=SUM(A1)'],['-10'],[-10],['a,"b"']]),/"'=SUM\(A1\)"\r\n"'-10"\r\n"-10"\r\n"a,""b"""/)
  const loan=stamp({name:'虚构甲',direction:'out' as const,amount:801,day:'2025-01-01',due:'',notes:''})
  assert.deepEqual(loanTotal(loan,[stamp({loanId:loan.id,amount:301,day:loan.day,notes:''})]),{paid:301,remaining:500,status:'部分归还'})
})
test('会费应交人数、未知金额和未来单元格',()=>{
  const row=(status:Fee['status'], amount:number|null):Fee=>stamp({month:'2025-12',memberId:'a',name:'虚构甲',memberNote:'',order:0,status,due:null,amount,day:'',note:''})
  assert.deepEqual(feeTotals([row('paid',null),row('partial',125),row('unpaid',null),row('exempt',null)]),
    {paid:1,partial:1,unpaid:1,exempt:1,amount:125,unknown:1,total:4,due:3,rate:1/3})
  assert.equal(feeTotals([row('exempt',null)]).rate,null)
  const m:Member=stamp({name:'虚构甲',note:'',order:1,defaultAmount:null,deleted:false,periods:[{start:'2025-12',end:'2026-02'}]})
  assert.equal(matrixValue('2027-01',m,undefined,'2026-06'),'')
  assert.equal(matrixValue('2026-02',m,undefined,'2026-06'),'不适用')
  assert.equal(matrixValue('2025-12',m,row('paid',100),'2026-06'),'已交')
})
test('真实时间戳与目标归集避免重复来源，评估只读手动数值',()=>{
  assert.equal(elapsed({elapsed:123,runningAt:1000},4000),3123)
  assert.equal(elapsed({elapsed:123,runningAt:null},4000),123)
  const day='2026-01-01'
  const goal:Goal=stamp({name:'虚构目标',categoryId:'',method:'time',start:day,end:'2026-01-10',target:10,unit:'小时',notes:'',archived:false,complete:false})
  const task:Task=stamp({...taskFields(day),goalId:goal.id,state:'done',order:1})
  const data={...emptySnapshot,tasks:[task],sessions:[stamp({taskId:task.id,goalId:goal.id,day,ms:3600000,startedAt:1,projectId:'',categoryId:'',mode:'up',notes:''})]}
  assert.equal(goalProgress(goal,data,day).current,1)
  assert.equal(goalProgress({...goal,method:'manual'},data,day).current,0)
  assert.equal(goalProgress({...goal,method:'manual'},{...data,goalEntries:[stamp({goalId:goal.id,day,amount:7.5,notes:''})]},day).current,7.5)
})

