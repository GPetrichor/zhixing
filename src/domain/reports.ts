import {dateKey,monthKey} from './dates.ts'
import {feeLabels,feeTotals,loanTotal,money,participates} from './finance.ts'
import {csv} from './files.ts'
import type {Fee, Loan, Member, Repayment, Snapshot} from './model.ts'

export function monthSummary(month:string, rows:Fee[]) {
  const s=feeTotals(rows)
  return month+' 会费汇总\n成员 '+s.total+' 人，应交 '+s.due+' 人\n已交 '+s.paid+'，半交 '+s.partial+'，未交 '+s.unpaid+'，免交 '+s.exempt+
    '\n全额缴纳率 '+(s.rate===null?'无需缴纳':(s.rate*100).toFixed(1)+'%')+'\n已登记金额 '+money(s.amount)+(s.unknown?'（'+s.unknown+' 人金额未登记）':'')
}
export function feesCsv(rows:Fee[]) {
  return csv(['月份','姓名','成员备注','状态','应交金额','实交金额','转账日期','备注'],rows.map(x=>[x.month,x.name,x.memberNote,feeLabels[x.status],x.due===null?null:x.due/100,x.amount===null?null:x.amount/100,x.day,x.note]))
}
export function loansCsv(rows:Loan[], repayments:Repayment[]) {
  return csv(['姓名','方向','金额','日期','预计归还','已归还','待归还','状态','备注'],rows.map(x=>{
    const amounts=loanTotal(x,repayments)
    return [x.name,x.direction==='out'?'借出':'借入',x.amount/100,x.day,x.due,amounts.paid/100,amounts.remaining/100,amounts.status,x.notes]
  }))
}
export function matrixValue(month:string, member:Member, fee?:Fee, current=monthKey()) {
  if(month>current)return ''
  if(fee)return feeLabels[fee.status]
  return participates(member,month)?'未生成':'不适用'
}
export function matrixCsv(year:string, members:Member[], fees:Fee[]) {
  const months=Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0'))
  const byKey=new Map(fees.map(f=>[f.month+'@'+f.memberId,f]))
  return csv(['成员',...months],members.map(m=>[m.name,...months.map(month=>matrixValue(month,m,byKey.get(month+'@'+m.id)))]))
}
export function activityCsv(type:string,data:Snapshot) {
  if(type==='tasks')return csv(['日期','任务','开始','结束','预计分钟','状态','备注'],data.tasks.filter(x=>!x.deleted).map(x=>[x.day,x.name,x.start,x.end,x.estimate,x.state,x.notes]))
  if(type==='sessions')return csv(['日期','分钟','项目','关联任务','备注'],data.sessions.map(x=>[x.day,x.ms/60000,data.projects.find(p=>p.id===x.projectId)?.name,data.tasks.find(t=>t.id===x.taskId)?.name,x.notes]))
  if(type==='counts')return csv(['日期','计数项目','次数','备注'],data.counts.map(x=>[x.day,data.counters.find(c=>c.id===x.counterId)?.name||data.tasks.find(t=>t.id===x.taskId)?.name,x.amount,x.notes]))
  if(type==='checkins')return csv(['日期','习惯','数量','单位'],data.checkins.map(x=>[x.day,data.habits.find(h=>h.id===x.habitId)?.name,x.amount,data.habits.find(h=>h.id===x.habitId)?.unit]))
  if(type==='loans')return loansCsv(data.loans,data.repayments)
  if(type==='matrix'){
    const year=dateKey().slice(0,4)
    return matrixCsv(year,data.members,data.fees)
  }
  return feesCsv(data.fees)
}
