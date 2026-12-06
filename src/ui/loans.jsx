import {useState} from 'react'
import {ArrowDownLeft,ArrowUpRight,CalendarDays,CircleDollarSign,Clipboard,Download,Ellipsis,Search,SlidersHorizontal} from 'lucide-react'
import {useApp} from './app-state.jsx'
import {Add,Avatar,Button,Empty,Form,Gallery,IconButton,ImageInput,Input,LinkRow,PageTitle,Progress,Section,Segments,Select,TextArea,values} from './common.jsx'
import {AuroraArt} from './aurora.jsx'
import {cents,loanTotal,money} from '../domain/finance.ts'
import {loansCsv} from '../domain/reports.ts'
import {download} from '../domain/files.ts'
import {deleteLoan,saveLoan,saveRepayment} from '../data/finance.ts'
import {remove} from '../data/db.ts'

export const copyText=async (text,app)=>{
  try {await navigator.clipboard.writeText(text);app.toast('已复制')} catch {
    app.open('复制汇总',<TextArea label="长按选择并复制" readOnly value={text} rows={10}/>)
  }
}
export function Billing(){
  const {go,back}=useApp()
  return <><PageTitle title="账务管理" subtitle="手动记录借款、还款与每月会费。" back={back}/>
    <div className="aurora bill-launch"><AuroraArt/><h2>往来有记录</h2><p>凭证和账务数据保存在此设备。</p></div>
    <div className="glass list"><LinkRow title="借款账本" sub="借出、借入及归还历史" icon={CircleDollarSign} tone="mint" onClick={()=>go('loans')}/>
      <LinkRow title="月度会费" sub="成员名册、快捷登记和年度总览" icon={CalendarDays} tone="violet" onClick={()=>go('fees')}/></div>
  </>
}
function LoanForm({loan,direction='out'}) {
  const {close,toast,go,route,today}=useApp()
  const [images,setImages]=useState([])
  return <Form submit={async f=>{
    const r=values(f)
    const row=await saveLoan({...r,name:r.name.trim(),amount:cents(r.amount)},loan?.id,images)
    close();toast('借款已保存')
    if(!loan&&route.name==='loans')go('loan',{id:row.id})
  }}><div className="form-grid">
    <Input label="姓名" name="name" required wide defaultValue={loan?.name} placeholder="请输入姓名"/>
    <Select label="借款方向" name="direction" items={[[ 'out','借出'],['in','借入']]} defaultValue={loan?.direction||direction}/>
    <Input label="金额（元）" name="amount" inputMode="decimal" placeholder="0.00" defaultValue={loan?loan.amount/100:''} required/>
    <Input label="借款日期" name="day" type="date" defaultValue={loan?.day||today} required/>
    <Input label="预计归还日期（选填）" name="due" type="date" defaultValue={loan?.due||''}/>
    <TextArea label="备注" name="notes" placeholder="可填写借款用途、约定…" defaultValue={loan?.notes}/>
  </div><ImageInput onChange={setImages}/></Form>
}
export function Loans(){
  const app=useApp()
  const {data,back,open,go}=app
  const [direction,setDirection]=useState('out')
  const [search,setSearch]=useState('')
  const [status,setStatus]=useState('all')
  const [sort,setSort]=useState('date')
  const [from,setFrom]=useState('')
  const [to,setTo]=useState('')
  const [filters,setFilters]=useState(false)
  const all=data.loans.filter(x=>x.direction===direction)
  const items=all.map(loan=>({loan,...loanTotal(loan,data.repayments)}))
  const total=all.reduce((s,x)=>s+x.amount,0)
  const paid=items.reduce((s,x)=>s+x.paid,0)
  const received=direction==='out'
  const filtered=items.filter(x=>x.loan.name.includes(search.trim())&&(status==='all'||x.status===status)&&(!from||x.loan.day>=from)&&(!to||x.loan.day<=to))
    .sort((a,b)=>sort==='amount'?b.loan.amount-a.loan.amount:b.loan.day.localeCompare(a.loan.day)||b.loan.createdAt-a.loan.createdAt)
  return <>
    <PageTitle title="借款账本" subtitle="简单记录借与还，让账目更清晰。" back={back}
      action={<Add label="新增借款" onClick={()=>open('新增借款记录',<LoanForm direction={direction}/>)}/>}/>
    <div className="finance-hero au-loans aurora">
      <AuroraArt type="loan"/><span className="eyebrow">{received?'借出账本':'借入账本'}</span>
      <div className="metrics glass finance-metrics"><span>{received?'累计借出':'累计借入'}<b>{money(total)}</b></span>
      <span>{received?'累计归还':'已偿还'}<b>{money(paid)}</b></span><span>{received?'待收回':'待偿还'}<b className="teal">{money(total-paid)}</b></span></div>
    </div>
    <div className="toolbar"><Segments value={direction} onChange={setDirection} options={[[ 'out','借出'],['in','借入']]}/>
      <div className="inline"><IconButton label="借款筛选" icon={SlidersHorizontal} onClick={()=>setFilters(!filters)}/>
      <IconButton label="账本导出与复制" icon={Ellipsis} onClick={()=>open('借款账本导出',<div className="button-grid">
        <Button kind="soft" onClick={()=>download('借款账本.csv',loansCsv(filtered.map(x=>x.loan),data.repayments))}><Download size={17}/>导出 CSV</Button>
        <Button kind="soft" onClick={()=>copyText((received?'借出':'借入')+'账本汇总\n累计 '+money(total)+'\n已归还 '+money(paid)+'\n待归还 '+money(total-paid),app)}><Clipboard size={17}/>复制汇总</Button>
      </div>)}/></div>
    </div>
    <div className="search-box"><Search size={18}/><input aria-label="搜索借款姓名" placeholder="搜索借款姓名" value={search} onChange={e=>setSearch(e.target.value)}/></div>
    {filters&&<div className="glass panel form-grid"><Select label="归还状态" value={status} onChange={e=>setStatus(e.target.value)} items={[[ 'all','全部状态'],'未归还','部分归还','全部归还']}/>
      <Select label="排序" value={sort} onChange={e=>setSort(e.target.value)} items={[[ 'date','最近日期'],['amount','金额从高到低']]}/>
      <Input label="借款开始日期" type="date" value={from} onChange={e=>setFrom(e.target.value)}/><Input label="借款结束日期" type="date" value={to} onChange={e=>setTo(e.target.value)}/></div>}
    <Section title={received?'借出记录':'借入记录'} action={<small className="muted">共 {filtered.length} 笔</small>}>
      {filtered.length?<div className="finance-list">{filtered.map(({loan,status},i)=><button key={loan.id} className="glass finance-row" onClick={()=>go('loan',{id:loan.id})}>
        <Avatar name={loan.name} tone={i}/><span><strong>{loan.name}</strong><small>{received?'借出':'借入'} · {loan.day}</small></span>
        <span className="money-column"><strong>{money(loan.amount)}</strong><small className={'status-pill '+(['未归还','部分归还','全部归还'].indexOf(status)===0?'peach':'mint')}>{status}</small></span>
      </button>)}</div>:<Empty title={all.length?'没有符合筛选的借款':'还没有'+(received?'借出':'借入')+'记录'} icon={CircleDollarSign} action={!all.length&&<Button kind="soft" onClick={()=>open('新增借款记录',<LoanForm direction={direction}/>)}>新增借款</Button>}/>}
    </Section>
  </>
}
function RepayForm({loan,repayment,full=false,remaining}) {
  const {today,close,toast}=useApp()
  const [images,setImages]=useState([])
  return <Form label={full?'确认全部归还':'保存归还记录'} submit={async f=>{
    const r=values(f)
    await saveRepayment(loan.id,{day:r.day,notes:r.notes,amount:full?'rest':cents(r.amount)},repayment?.id,images)
    close();toast('归还记录已保存')
  }}>
    {full&&<p className="notice">本次登记剩余金额 {money(remaining)}。</p>}
    <div className="form-grid">{!full&&<Input label="本次归还金额（元）" name="amount" inputMode="decimal" defaultValue={repayment?repayment.amount/100:''} required/>}
      <Input label="归还日期" name="day" type="date" defaultValue={repayment?.day||today} min={loan.day} required/>
      <TextArea label="归还备注" name="notes" defaultValue={repayment?.notes}/>
    </div><ImageInput onChange={setImages}/></Form>
}
export function LoanDetail({id}) {
  const {data,back,open,confirmDelete}=useApp()
  const loan=data.loans.find(x=>x.id===id)
  if(!loan)return <><PageTitle title="借款详情" back={back}/><Empty title="找不到借款记录"/></>
  const {paid,remaining,status}=loanTotal(loan,data.repayments)
  const records=data.repayments.filter(x=>x.loanId===id).sort((a,b)=>b.day.localeCompare(a.day)||b.createdAt-a.createdAt)
  const erase=image=>confirmDelete('删除单张凭证','请核对要删除的图片。账务金额和记录会保留。',()=>remove('attachments',image.id))
  return <>
    <PageTitle title="借款详情" back={back} action={<IconButton label="编辑借款" icon={Ellipsis} onClick={()=>open('编辑借款',<LoanForm loan={loan}/>)}/>}/>
    <div className="person-head"><Avatar name={loan.name} tone={1}/><div><h2>{loan.name}</h2><p>{loan.direction==='out'?'借出':'借入'} · {loan.day}</p></div></div>
    <div className="aurora balance-card"><span>借款金额</span><strong>{money(loan.amount)}</strong><span className="status-pill mint">{status}</span></div>
    <div className="glass panel balance-progress"><div><span>已归还 <b className="teal">{money(paid)}</b></span><span>待归还 <b>{money(remaining)}</b></span></div><Progress rate={paid/loan.amount}/></div>
    <div className="glass list"><div className="static-row">借款日期 <b>{loan.day}</b></div><div className="static-row">预计归还日期 <b>{loan.due||'未设置'}</b></div>{loan.notes&&<p className="panel note-text">{loan.notes}</p>}</div>
    <Gallery items={data.attachments.filter(x=>x.ownerType==='loans'&&x.ownerId===id)} onDelete={erase}/>
    <Section title="还款记录" action={<small className="muted">{records.length} 笔 · {money(paid)}</small>}>
      {records.length?<div className="glass list repayment-list">{records.map(r=><div key={r.id}>
        <LinkRow title={r.day} sub={r.notes} right={<strong className="teal">{money(r.amount)}</strong>} onClick={()=>open('查看及编辑归还记录',<>
          <RepayForm loan={loan} repayment={r}/><Button kind="danger" onClick={()=>confirmDelete('撤销归还记录','该金额将重新计入待归还余额，凭证可在数据清理中处理。',async()=>{await remove('repayments',r.id)})}>撤销此笔归还</Button>
        </>)}/>
        <Gallery items={data.attachments.filter(a=>a.ownerType==='repayments'&&a.ownerId===r.id)} onDelete={erase}/></div>)}</div>:<p className="quiet">暂无归还记录。</p>}
    </Section>
    <div className="button-grid"><Button kind="soft" disabled={!remaining} onClick={()=>open('部分归还',<RepayForm loan={loan}/>)}>部分归还</Button>
      <Button disabled={!remaining} onClick={()=>open('全部归还',<RepayForm loan={loan} full remaining={remaining}/>)}>全部归还</Button>
      <Button kind="soft" onClick={()=>open('编辑借款',<LoanForm loan={loan}/>)}>编辑</Button>
      <Button kind="danger" onClick={()=>confirmDelete('删除借款记录','此借款及其还款历史将删除。图片保留在设备，直到主动清理。',async()=>{await deleteLoan(id);back()})}>删除</Button></div>
  </>
}
