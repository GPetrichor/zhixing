import {db,stamp,write} from './db.ts'
import {dateKey,isDay,isMonth,monthKey} from '../domain/dates.ts'
import {feeLabels,loanTotal,participates} from '../domain/finance.ts'
import type {Attachment,Fee,Loan,Member,Repayment} from '../domain/model.ts'

type NewImage={name:string;file:Blob}
async function addImages(ownerType:Attachment['ownerType'],ownerId:string,images:NewImage[],database=db) {
  await database.data('attachments').bulkAdd(images.map(image=>stamp({...image,ownerType,ownerId})))
}
export async function saveLoan(values:Omit<Loan,'id'|'createdAt'|'updatedAt'>,id?:string,images:NewImage[]=[],database=db) {
  if (!values.name.trim() || !isDay(values.day) || (values.due && (!isDay(values.due) || values.due<values.day))) throw new Error('请检查姓名和借款日期')
  if (!Number.isSafeInteger(values.amount) || values.amount<1) throw new Error('借款金额必须大于零')
  return database.transaction('rw',['loans','repayments','attachments'],async()=>{
    const repayments=id ? await database.data('repayments').where('loanId').equals(id).toArray() : []
    const paid=repayments.reduce((s,x)=>s+x.amount,0)
    if (values.amount<paid) throw new Error('借款金额不能小于已归还金额')
    if (repayments.some(x=>x.day<values.day)) throw new Error('借款日期不能晚于已有的归还日期')
    const row=await write('loans',values,id,database)
    if (images.length) await addImages('loans',row.id,images,database)
    return row
  })
}
export async function saveRepayment(loanId:string, values:Omit<Repayment,'id'|'loanId'|'createdAt'|'updatedAt'|'amount'> & {amount:number|'rest'},id?:string,images:NewImage[]=[],database=db) {
  return database.transaction('rw',['loans','repayments','attachments'],async()=>{
    const loan=await database.data('loans').get(loanId)
    if (!loan) throw new Error('找不到借款记录')
    if (!isDay(values.day) || values.day<loan.day) throw new Error('归还日期不能早于借款日期')
    const records=await database.data('repayments').where('loanId').equals(loanId).toArray()
    if (id&&!records.some(x=>x.id===id)) throw new Error('找不到此借款的还款记录')
    const rest=loanTotal(loan,records.filter(x=>x.id!==id)).remaining
    const amount=values.amount==='rest'?rest:values.amount
    if (!Number.isSafeInteger(amount) || amount<1 || amount>rest) throw new Error('归还金额必须大于零且不超过待还金额')
    const row=await write('repayments',{...values,amount,loanId},id,database)
    if (images.length) await addImages('repayments',row.id,images,database)
    return row
  })
}
export async function deleteLoan(id:string,database=db) {
  await database.transaction('rw',['loans','repayments','attachments'],async()=>{
    const repayments=await database.data('repayments').where('loanId').equals(id).primaryKeys()
    await database.data('repayments').bulkDelete(repayments)
    await database.data('loans').delete(id)
  })
}
export async function ensureMonth(month:string,database=db) {
  if (!isMonth(month) || month>monthKey()) throw new Error('仅可建立当前或过去月份')
  const months=database.data('months')
  await database.transaction('rw',['months','fees','members'],async()=>{
    if (await months.get(month)) return
    const members=await database.data('members').toArray()
    const active=members.filter(x=>participates(x,month))
    await database.data('fees').bulkAdd(active.map(m=>newFee(m,month)))
    await months.add(stamp({month,generatedOn:dateKey()},undefined,month))
  })
}
function newFee(member:Member,month:string):Fee {
  return stamp({month,memberId:member.id,name:member.name,memberNote:member.note,order:member.order,status:'unpaid',
    due:month===monthKey()?member.defaultAmount:null,amount:null,day:'',note:''},undefined,month+'@'+member.id)
}
export async function addMembers(names:string[], start:string, note='', defaultAmount:number|null=null, database=db) {
  if (!isMonth(start)) throw new Error('请填写有效的生效月份')
  const clean=names.map(x=>x.trim()).filter(Boolean)
  if (!clean.length) throw new Error('请填写至少一个姓名')
  return database.transaction('rw',['members','months','fees'],async()=>{
    const existing=await database.data('members').toArray()
    const max=existing.reduce((s,x)=>Math.max(s,x.order),0)
    const rows=clean.map((name,i)=>stamp({name,note,defaultAmount,periods:[{start}],order:max+i+1,deleted:false}))
    await database.data('members').bulkAdd(rows)
    const current=monthKey()
    if (await database.data('months').get(current)) {
      await database.data('fees').bulkAdd(rows.filter(x=>participates(x,current)).map(x=>newFee(x,current)))
    }
    return rows
  })
}
export async function memberStatus(id:string, action:'stop'|'resume'|'delete',month:string,database=db) {
  if (!isMonth(month) || month<monthKey()) throw new Error('生效月份不能早于本月')
  await database.transaction('rw',['members','months','fees','attachments'],async()=>{
    const member=await database.data('members').get(id)
    if (!member) return
    const periods=member.periods.map(x=>({...x}))
    const last=periods.at(-1)
    if (action==='resume') {
      if (!last || (last.end && month>=last.end)) periods.push({start:month})
      else throw new Error('恢复月份无效')
    } else if (last && (!last.end || month<last.end)) {
      last.end=month<last.start?last.start:month
    }
    const next=stamp({...member,periods,deleted:action==='delete'?true:action==='resume'?false:member.deleted},member)
    await database.data('members').put(next)
    if (action==='resume' && month===monthKey() && await database.data('months').get(month)) {
      const fee=newFee(next,month)
      if (!await database.data('fees').get(fee.id)) await database.data('fees').add(fee)
    }
    if (action==='stop' && month===monthKey() && !participates(next,month)) {
      const fee=await database.data('fees').get(month+'@'+id)
      if (fee?.status==='unpaid' && fee.amount===null && !fee.day && !fee.note && fee.due===member.defaultAmount &&
        !await database.data('attachments').where('[ownerType+ownerId]').equals(['fees',fee.id]).count()) {
        await database.data('fees').delete(fee.id)
      }
    }
  })
}
export async function editMember(id:string,values:Pick<Member,'name'|'note'|'defaultAmount'>,database=db) {
  await database.transaction('rw',['members','fees'],async()=>{
    const old=await database.data('members').get(id)
    if (!old) throw new Error('找不到成员')
    await database.data('members').put(stamp({...old,...values},old))
    const fee=await database.data('fees').get(monthKey()+'@'+id)
    if (fee) await database.data('fees').put(stamp({...fee,name:values.name,memberNote:values.note},fee))
  })
}
export async function reorderMembers(id:string,before:string,database=db) {
  if (id===before) return
  await database.transaction('rw',['members','fees'],async()=>{
    const rows=await database.data('members').orderBy('order').toArray()
    const source=rows.find(x=>x.id===id)
    if (!source) return
    const sorted=rows.filter(x=>x.id!==id)
    const target=sorted.findIndex(x=>x.id===before)
    if (target<0) return
    sorted.splice(target,0,source)
    await database.data('members').bulkPut(sorted.map((x,order)=>stamp({...x,order},x)))
    const order=new Map(sorted.map((x,i)=>[x.id,i]))
    await database.data('fees').where('month').equals(monthKey()).modify(x=>{
      x.order=order.get(x.memberId) ?? x.order
      x.updatedAt=Date.now()
    })
  })
}
export async function updateFee(id:string, values:Partial<Pick<Fee,'status'|'due'|'amount'|'day'|'note'>>,images:NewImage[]=[],database=db) {
  return database.transaction('rw',['fees','attachments'],async()=>{
    const old=await database.data('fees').get(id)
    if (!old) throw new Error('该月尚未生成缴费记录')
    const next=stamp({...old,...values},old)
    if (!Object.hasOwn(feeLabels,next.status) || (next.day && !isDay(next.day)) ||
      [next.amount,next.due].some(x=>x!==null && (!Number.isSafeInteger(x) || x<0))) throw new Error('会费资料无效')
    await database.data('fees').put(next)
    if (images.length) await addImages('fees',id,images,database)
    return old
  })
}
export async function orphanImages(clean=false,database=db) {
  return database.transaction(clean?'rw':'r',['attachments','loans','repayments','fees'],async()=>{
    const attachments=await database.data('attachments').toArray()
    const missing=await Promise.all(attachments.map(async image=>await database.data(image.ownerType).get(image.ownerId)?null:image.id))
    const ids=missing.filter((x):x is string=>x!==null)
    if (clean) await database.data('attachments').bulkDelete(ids)
    return {ids,total:attachments.reduce((sum,x)=>sum+x.file.size,0)}
  })
}
