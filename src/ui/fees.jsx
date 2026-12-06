import {useEffect,useMemo,useState} from 'react'
import {CalendarDays,Check,Clipboard,Download,Ellipsis,History,ListFilter,Minus,Search,UserPlus,UsersRound,X} from 'lucide-react'
import {useApp} from './app-state.jsx'
import {Add,Avatar,Button,DragHandle,Empty,Form,Gallery,IconButton,ImageInput,Input,LinkRow,PageTitle,Progress,Ring,Section,Segments,Select,Stepper,TextArea,values} from './common.jsx'
import {AuroraArt} from './aurora.jsx'
import {copyText} from './loans.jsx'
import {monthKey,plusMonths} from '../domain/dates.ts'
import {cents,feeLabels,feeTotals,money,participates} from '../domain/finance.ts'
import {download} from '../domain/files.ts'
import {feesCsv,matrixCsv,matrixValue,monthSummary} from '../domain/reports.ts'
import {addMembers,editMember,ensureMonth,memberStatus,reorderMembers,updateFee} from '../data/finance.ts'
import {db,remove,write} from '../data/db.ts'

const statuses=Object.entries(feeLabels)
const statusIcons={paid:Check,partial:Minus,unpaid:X,exempt:Check}
const monthName=value=>value.slice(0,4)+'年'+Number(value.slice(5))+'月'
function FeeSummary({rows,withRing=false}){
  const s=feeTotals(rows)
  const pct=s.rate===null?'无需缴纳':(s.rate*100).toFixed(s.rate*100%1===0?0:1)+'%'
  if(withRing) return <div className="glass panel fee-ring">
    <Ring rate={s.rate||0}><strong>{pct}</strong><span>全额缴纳率</span></Ring>
    <div>{statuses.map(([key,name])=><div className="fee-ring-line" key={key}><i className={'fee-mark '+key}/>{name} <b>{s[key]} 人</b></div>)}</div>
  </div>
  return <div className="glass fee-summary">
    <div className="metrics five"><span>应交人数<b>{s.due}</b></span>{statuses.map(([key,label])=><span key={key}>{label}<b className={key}>{s[key]}</b></span>)}</div>
    <div className="fee-progress"><div><small>全额缴纳率</small><strong>{pct}</strong></div><Progress rate={s.rate||0}/></div>
    <p className="muted fee-foot">成员 {s.total} 人 · {rows.some(x=>x.amount!==null)?'已登记金额 '+money(s.amount):'暂无金额记录'}{s.unknown?' · '+s.unknown+' 人金额未登记':''}</p>
  </div>
}
function FeeForm({id}) {
  const {data,close,toast,confirmDelete}=useApp()
  const fee=data.fees.find(x=>x.id===id)
  const [images,setImages]=useState([])
  if(!fee)return <Empty title="找不到会费记录"/>
  return <>
    <div className="person-head"><Avatar name={fee.name}/><div><h3>{fee.name}</h3><p>{monthName(fee.month)}{fee.memberNote?' · '+fee.memberNote:''}</p></div></div>
    <Form submit={async f=>{
      const r=values(f)
      await updateFee(id,{...r,due:cents(r.due,true),amount:cents(r.amount,true)},images)
      close();toast('会费详情已保存')
    }}>
      <div className="form-grid"><Select label="缴纳状态" name="status" items={statuses} defaultValue={fee.status} wide/>
        <Input label="本月应交金额（元）" name="due" inputMode="decimal" defaultValue={fee.due===null?'':fee.due/100}/>
        <Input label="实际缴纳金额（元）" name="amount" inputMode="decimal" defaultValue={fee.amount===null?'':fee.amount/100}/>
        <Input label="转账日期" name="day" type="date" defaultValue={fee.day} wide/>
        <TextArea label="缴费备注" name="note" defaultValue={fee.note}/>
      </div><ImageInput onChange={setImages}/>
    </Form>
    <Gallery items={data.attachments.filter(x=>x.ownerType==='fees'&&x.ownerId===fee.id)} onDelete={x=>confirmDelete('删除会费凭证','确认删除这张图片。缴费记录会保留。',()=>remove('attachments',x.id))}/>
  </>
}
function FeeActions({month,rows}){
  const app=useApp()
  const {go}=app
  return <div className="stack">
    <LinkRow title="成员管理" sub="批量录入、搜索与排序" icon={UsersRound} onClick={()=>{app.close();go('members')}}/>
    <LinkRow title="年度总览" sub="查看 12 个月的缴费矩阵" icon={CalendarDays} onClick={()=>{app.close();go('annual',{year:month.slice(0,4)})}}/>
    <LinkRow title="导出月度名单 CSV" icon={Download} onClick={()=>download(month+'-会费.csv',feesCsv(rows))}/>
    <LinkRow title="复制月度汇总" icon={Clipboard} onClick={()=>copyText(monthSummary(month,rows),app)}/>
    <LinkRow title="复制未交名单" icon={Clipboard} onClick={()=>copyText(monthName(month)+'未交名单\n'+(rows.filter(x=>x.status==='unpaid').map(x=>x.name+(x.memberNote?'（'+x.memberNote+'）':'')).join('、')||'无'),app)}/>
  </div>
}
export function Fees({month:initialMonth}){
  const app=useApp()
  const {data,back,go,open,confirm,run,today,toast}=app
  const current=monthKey(today)
  const [selected,setSelected]=useState(initialMonth||'')
  const month=selected||current
  const [filter,setFilter]=useState('all')
  const [search,setSearch]=useState('')
  const [searchOpen,setSearchOpen]=useState(false)
  const generated=data.months.some(x=>x.month===month)
  useEffect(()=>{
    if(month===current)void ensureMonth(month).catch(err=>toast(err.message))
  },[month,current])
  const rows=data.fees.filter(x=>x.month===month).sort((a,b)=>a.order-b.order)
  const list=rows.filter(x=>(filter==='all'||x.status===filter)&&x.name.includes(search.trim()))
  function setStatus(fee,status){
    if(fee.status===status)return
    run(async()=>{
      const old=await updateFee(fee.id,{status})
      toast(fee.name+' · '+feeLabels[status],async()=>{
        const current=await db.data('fees').get(fee.id)
        if(current?.status===status)await updateFee(fee.id,{status:old.status})
      })
    })
  }
  return <>
    <PageTitle title="月度会费" subtitle="成员缴费登记与跟踪" back={back} action={<IconButton label="会费操作" icon={Ellipsis} onClick={()=>open('会费管理',<FeeActions month={month} rows={rows}/>)}/>}/>
    <div className="finance-hero au-fees aurora">
      <AuroraArt/>
      <div className="month-control"><Stepper label="个月" previous={()=>setSelected(plusMonths(month,-1))} next={()=>setSelected(plusMonths(month,1))}>
        <label className="month-picker"><span aria-hidden="true">{monthName(month)}</span><input type="month" aria-label="选择会费月份" value={month} onChange={e=>e.target.value&&setSelected(e.target.value)}/></label>
      </Stepper></div>
      <FeeSummary rows={rows}/>
    </div>
    <div className="toolbar fee-links"><Button kind="soft" onClick={()=>go('members')}><UsersRound size={17}/>成员管理</Button>
      <Button kind="soft" onClick={()=>go('annual',{year:month.slice(0,4)})}><CalendarDays size={17}/>年度总览</Button>
      <IconButton label="搜索会费成员" icon={Search} onClick={()=>setSearchOpen(!searchOpen)}/></div>
    {searchOpen&&<div className="search-box"><Search size={18}/><input aria-label="搜索缴费姓名" placeholder="搜索成员" value={search} onChange={e=>setSearch(e.target.value)}/></div>}
    <Section title="成员缴费登记" action={<small className="muted">共 {rows.length} 人</small>}>
      <Segments label="缴费状态筛选" options={[[ 'all','全部'],...statuses]} value={filter} onChange={setFilter}/>
      {!generated&&month!==current&&<Empty title={month>current?'该月份尚未到达':'历史月份尚未建立'} text={month>current?'未来月份会在到达后登记。':'可依据成员生效区间补建。请核对快照成员和金额。'} action={month<current&&<Button kind="soft" onClick={()=>confirm('补建历史月份','将按成员启用区间建立名册。未知金额留空，请核对历史姓名和金额。',()=>ensureMonth(month))}>补建历史月份</Button>}/>}
      {generated&&!list.length&&<Empty title={rows.length?'没有匹配的成员':'此月没有参与会费的成员'} icon={UsersRound}
        action={!rows.length&&<Button kind="soft" onClick={()=>go('members')}>管理成员</Button>}/>}
      {!!list.length&&<div className="glass fee-list">{list.map((fee,i)=><div className="fee-row" key={fee.id}>
        <button className="fee-person" onClick={()=>open('缴费详情',<FeeForm id={fee.id}/>)} aria-label={'查看 '+fee.name+' 缴费详情'}><Avatar name={fee.name} tone={i}/><span><strong>{fee.name}</strong>{fee.memberNote&&<small>{fee.memberNote}</small>}</span></button>
        <div className="fee-states">{statuses.map(([key,label])=>{
          const Icon=statusIcons[key];const chosen=fee.status===key
          return <button type="button" aria-label={fee.name+' '+label} key={key} aria-pressed={chosen} className={chosen?'selected '+key:''} onClick={()=>setStatus(fee,key)}>{chosen&&<Icon size={13}/>}<span>{label}</span></button>
        })}</div>
      </div>)}</div>}
    </Section>
  </>
}
function MemberForm({member,batch=false}){
  const {data,close,toast,today}=useApp()
  const [duplicate,setDuplicate]=useState('')
  return <Form submit={async f=>{
    const r=values(f)
    const names=r.names.split(batch?'\n':'\u0000').map(x=>x.trim()).filter(Boolean)
    if(!names.length)throw new Error('请输入姓名')
    const duplicateNames=names.filter((name,i)=>names.indexOf(name)!==i||data.members.some(x=>x.id!==member?.id&&x.name===name))
    if(duplicateNames.length&&duplicate!==r.names){setDuplicate(r.names);return}
    if(member)await editMember(member.id,{name:names[0],note:r.note||'',defaultAmount:cents(r.amount||'',true)})
    else await addMembers(names,r.start,r.note||'',cents(r.amount||'',true))
    close();toast(member?'成员已更新':'新增 '+names.length+' 名成员')
  }}><div className="form-grid">
    {batch?<TextArea label="每行输入一个姓名" name="names" rows={8} required placeholder={'示例成员一\n示例成员二'}/>:<Input label="姓名" name="names" defaultValue={member?.name} required wide/>}
    {!member&&<Input label="生效月份" type="month" name="start" defaultValue={monthKey(today)} required/>}
    <Input label="默认应交（元，选填）" name="amount" inputMode="decimal" defaultValue={member?.defaultAmount!=null?member.defaultAmount/100:''}/>
    {!batch&&<TextArea label="成员备注（选填）" name="note" defaultValue={member?.note}/>}
  </div>{duplicate&&<p className="notice">发现同名成员。可以填写备注区分，或再次保存继续。</p>}</Form>
}
function MemberStatusForm({member,action}){
  const {today,close}=useApp()
  const current=monthKey(today)
  const last=member.periods.at(-1)
  return <Form submit={async f=>{await memberStatus(member.id,action,String(f.get('month')));close()}}>
    <Input label={action==='stop'?'从哪个月起停用':'从哪个月起恢复'} type="month" name="month" min={current} defaultValue={last?.start>current?last.start:current} required/>
  </Form>
}
export function Members(){
  const {data,back,go,open,confirm,run,today}=useApp()
  const current=monthKey(today)
  const [filter,setFilter]=useState('all')
  const [search,setSearch]=useState('')
  const [sorting,setSorting]=useState(false)
  const list=data.members.filter(x=>!x.deleted).sort((a,b)=>a.order-b.order)
  const active=list.filter(x=>participates(x,current)).length
  const rows=list.filter(x=>x.name.includes(search.trim())&&(filter==='all'||(filter==='active')===participates(x,current)))
  return <>
    <PageTitle title="成员管理" subtitle={'成员共 '+list.length+' 人（启用 '+active+' 人 · 其他 '+(list.length-active)+' 人）'} back={back}
      action={<Add label="添加成员" onClick={()=>open('添加成员',<MemberForm/>)}/>}/>
    <div className="search-box"><Search size={18}/><input aria-label="搜索成员姓名" placeholder="搜索成员姓名" value={search} onChange={e=>setSearch(e.target.value)}/></div>
    <div className="quick-strip three">
      {[[UserPlus,'添加成员',()=>open('添加成员',<MemberForm/>)],[Download,'批量录入',()=>open('批量录入姓名',<MemberForm batch/>)],[ListFilter,sorting?'完成排序':'调整顺序',()=>setSorting(!sorting)]].map(([Icon,title,fn],i)=><button key={title} className={'quick-action glass tile-'+i} onClick={fn}><Icon size={24}/><span>{title}</span></button>)}
    </div>
    <Segments options={[[ 'all','全部 '+list.length],['active','启用 '+active],['inactive','其他 '+(list.length-active)]]} value={filter} onChange={setFilter}/>
    {sorting&&<p className="quiet">按住每行拖动柄排序，也可以使用上移、下移。</p>}
    {rows.length?<div className="finance-list">{rows.map((m,i)=>{
      const enabled=participates(m,current)
      const scheduled=m.periods.some(p=>p.start>current&&(!p.end||p.end>p.start))
      return <article className="glass member-card" data-sort-id={m.id} key={m.id}>
        <div className="inline"><Avatar name={m.name} tone={i}/><span className="member-name"><strong>{m.name}</strong><small>{m.note||'生效 '+m.periods[0]?.start}</small></span>
          <span className={'status-pill '+(enabled?'mint':'neutral')}>{enabled?'启用':scheduled?'待生效':'停用'}</span>
          {sorting&&<DragHandle label={m.name} id={m.id} onReorder={(a,b)=>run(()=>reorderMembers(a,b))}/>}</div>
        <div className="member-actions">
          {sorting?<><Button kind="soft" disabled={i===0} onClick={()=>run(()=>reorderMembers(m.id,rows[i-1].id))}>上移</Button>
            <Button kind="soft" disabled={i===rows.length-1} onClick={()=>run(()=>reorderMembers(rows[i+1].id,m.id))}>下移</Button></>:<>
          <Button kind="soft" onClick={()=>open(enabled||scheduled?'停用成员':'恢复成员',<MemberStatusForm member={m} action={enabled||scheduled?'stop':'resume'}/>)}>{enabled||scheduled?'停用':'恢复'}</Button>
          <Button kind="soft" onClick={()=>open('编辑成员',<><MemberForm member={m}/><Button kind="danger" onClick={()=>confirm('删除成员','成员从名册隐藏，已有月份和缴费记录仍会保留。',()=>memberStatus(m.id,'delete',current))}>删除成员</Button></>)}>编辑</Button>
          <Button kind="soft" onClick={()=>go('member',{id:m.id})}>查看历史</Button></>}
        </div>
      </article>
    })}</div>:<Empty title={list.length?'没有匹配的成员':'名册为空'} icon={UsersRound}/>}
  </>
}
export function MemberDetail({id,year}){
  const app=useApp()
  const {data,back,open}=app
  const [period,setPeriod]=useState(year||'')
  const person=data.members.find(x=>x.id===id)
  if(!person)return <><PageTitle title="成员详情" back={back}/><Empty title="找不到成员"/></>
  const rows=data.fees.filter(x=>x.memberId===id&&(!period||x.month.startsWith(period))).sort((a,b)=>b.month.localeCompare(a.month))
  const years=[...new Set(data.fees.filter(x=>x.memberId===id).map(x=>x.month.slice(0,4)))].sort().reverse()
  return <><PageTitle title={person.name} subtitle={person.note||'个人缴费历史'} back={back} action={<IconButton label="复制个人历史" icon={Clipboard} onClick={()=>copyText(person.name+' 缴费历史\n'+rows.map(x=>monthName(x.month)+' '+feeLabels[x.status]+(x.amount!==null?' '+money(x.amount):'')).join('\n'),app)}/>}/>
    <Select label="历史年份" items={[[ '','全部年份'],...years]} value={period} onChange={e=>setPeriod(e.target.value)}/>
    {rows.length?<><FeeSummary rows={rows} withRing/><div className="glass list">{rows.map(f=> <LinkRow key={f.id} title={monthName(f.month)} sub={feeLabels[f.status]+(f.amount!==null?' · '+money(f.amount):' · 金额未登记')} icon={CalendarDays} onClick={()=>open('缴费详情',<FeeForm id={f.id}/>)}/>)}</div></>:<Empty title="没有对应年份的缴费记录" icon={History}/>}
  </>
}
export function Annual({year:initialYear}){
  const {data,back,go,open,today}=useApp()
  const current=monthKey(today)
  const [year,setYear]=useState(initialYear||today.slice(0,4))
  const [selected,setSelected]=useState(current)
  const months=Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0'))
  const fees=data.fees.filter(x=>x.month.startsWith(year))
  const index=useMemo(()=>new Map(fees.map(f=>[f.month+'@'+f.memberId,f])),[data.fees,year])
  const historicalName=useMemo(()=>new Map(fees.slice().sort((a,b)=>a.month.localeCompare(b.month)).map(f=>[f.memberId,f.name])),[data.fees,year])
  const members=data.members.filter(x=>months.some(m=>participates(x,m)&&m<=current)||historicalName.has(x.id)).sort((a,b)=>a.order-b.order)
    .map(m=>({...m,name:historicalName.get(m.id)||m.name}))
  const activeMonth=selected.startsWith(year)?selected:months[0]
  const activeRows=fees.filter(x=>x.month===activeMonth)
  return <><PageTitle title="年度总览" subtitle="横向滑动查看各月缴费，点击状态可编辑。" back={back}
    action={<IconButton label="导出年度矩阵 CSV" icon={Download} onClick={()=>download(year+'-会费矩阵.csv',matrixCsv(year,members,fees))}/>}/>
    <div className="toolbar"><Stepper label="年" previous={()=>setYear(String(Number(year)-1))} next={()=>setYear(String(Number(year)+1))}>
      <input type="number" aria-label="选择年份" min="1900" max="2200" value={year} onChange={e=>setYear(e.target.value)}/>
    </Stepper><Button kind="soft" onClick={()=>setYear(today.slice(0,4))}>今年</Button></div>
    {members.length?<div className="glass matrix-wrap"><table className="matrix"><thead><tr><th scope="col">成员</th>{months.map((m,i)=><th key={m} scope="col"><button className={m===activeMonth?'pick':''} onClick={()=>setSelected(m)}>{i+1}月</button></th>)}</tr></thead>
      <tbody>{members.map((member,i)=><tr key={member.id}><th scope="row"><button className="fee-person" onClick={()=>go('member',{id:member.id,year})}><Avatar name={member.name} tone={i}/><strong>{member.name}</strong></button></th>
        {months.map(m=>{
          const fee=index.get(m+'@'+member.id)
          const text=matrixValue(m,member,fee,current)
          const Icon=fee?statusIcons[fee.status]:null
          return <td key={m}>{fee&&m<=current?<button aria-label={member.name+' '+m+' '+text} className={'matrix-cell '+fee.status} onClick={()=>{setSelected(m);open('缴费详情',<FeeForm id={fee.id}/>)}}><Icon size={14}/></button>
            :<span className="matrix-cell blank" title={text||'未来月份'}>{text==='不适用'?'·':text==='未生成'?'○':''}</span>}</td>
        })}
      </tr>)}</tbody></table></div>:<Empty title="这个年度还没有成员记录" icon={CalendarDays}/>}
    <div className="matrix-legend">{statuses.map(([key,label])=><span key={key}><i className={'fee-mark '+key}/>{label}</span>)}<span>○ 未生成</span><span>· 不适用</span></div>
    <Section title={monthName(activeMonth)+'缴费情况'} action={<button className="text-btn" onClick={()=>go('fees',{month:activeMonth})}>查看月度</button>}>
      <FeeSummary rows={activeRows} withRing/>
    </Section>
  </>
}
