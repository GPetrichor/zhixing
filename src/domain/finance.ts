import type {Fee, Loan, Member, Repayment} from './model.ts'
export const feeLabels = {paid:'已交',partial:'半交',unpaid:'未交',exempt:'免交'} as const
export function cents(raw:string, optional = false) {
  const s = raw.trim()
  if (optional && !s) return null
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(s)) throw new Error('请输入有效金额，最多两位小数')
  const [yuan, fraction=''] = s.split('.')
  return Number(yuan) * 100 + Number(fraction.padEnd(2,'0'))
}
export function money(cents:number) {
  return new Intl.NumberFormat('zh-CN',{style:'currency', currency:'CNY', minimumFractionDigits:0, maximumFractionDigits:2}).format(cents/100)
}
export function loanTotal(loan:Loan, repayments:Repayment[]) {
  const paid = repayments.filter(x=>x.loanId === loan.id).reduce((s,x)=>s+x.amount,0)
  return {paid, remaining:loan.amount-paid,status:paid === 0 ? '未归还' : paid === loan.amount ? '全部归还' : '部分归还'}
}
export const participates = (member:Member, month:string) => member.periods.some(p=>p.start <= month && (!p.end || month < p.end))
export function feeTotals(fees:Fee[]) {
  const counts = {paid:0,partial:0,unpaid:0,exempt:0}
  let amount = 0
  let unknown = 0
  for (const fee of fees) {
    counts[fee.status]++
    if (fee.amount !== null) amount += fee.amount
    else if (fee.status === 'paid' || fee.status === 'partial') unknown++
  }
  const due = fees.length - counts.exempt
  return {...counts, amount, unknown, due, total:fees.length, rate:due ? counts.paid/due : null}
}
