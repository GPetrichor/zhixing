import {useEffect,useState} from 'react'
import {Archive,CalendarDays,Flag,Layers3,ListChecks,Plus,Repeat2,Sprout,Target} from 'lucide-react'
import {useApp} from './app-state.jsx'
import {Add,Button,Empty,Form,IconButton,Input,LinkRow,PageTitle,Progress,Section,Segments,Select,Stepper,TextArea,values,fx} from './common.jsx'
import {RuleFields,ruleFromForm,TaskEditor,TaskList,WeekStrip,openTask,taskDefaults} from './tasks.jsx'
import {dateKey,daysBetween,monthKey,plusDays,plusMonths,weekStart,weekday} from '../domain/dates.ts'
import {habitStats,occurs,validateRule,validateTask,visibleTasks} from '../domain/schedule.ts'
import {goalProgress} from '../domain/activity.ts'
import {applyTemplate,editSeriesRule,materialize,saveCheckin} from '../data/planning.ts'
import {remove,write} from '../data/db.ts'

export function Plan() {
  const app=useApp()
  const {day,setDay,today,data,go,run}=app
  const [view,setView]=useState('month')
  const month=monthKey(day)
  const year=day.slice(0,4)
  useEffect(()=>{
    const from=view==='year'?year+'-01-01':view==='month'?weekStart(month+'-01'):view==='week'?weekStart(day):day
    const to=view==='year'?year+'-12-31':view==='month'?plusDays(from,41):view==='week'?plusDays(from,6):day
    void materialize(from,to).catch(()=>{})
  },[view,year,month,day])
  const shift=n=>setDay(view==='year'?String(Number(year)+n)+'-01-01':view==='month'?plusMonths(month,n)+'-01':plusDays(day,n*(view==='week'?7:1)))
  const week=weekStart(month+'-01')
  const selected=visibleTasks(data.tasks,day)
  return <>
    <PageTitle title="计划" subtitle="从当天日程，到更长远的目标。" action={<Add label="新增任务" onClick={()=>openTask(app,null,day)}/>}/>
    <section className="glass calendar panel">
      <Segments label="日历视图" value={view} onChange={setView} options={[[ 'day','日'],['week','周'],['month','月'],['year','年']]}/>
      <div className="calendar-head"><strong>{year}年{view!=='year'&&Number(month.slice(5))+'月'}{view==='day'&&Number(day.slice(8))+'日'}</strong>
        <Stepper label={ {day:'天',week:'周',month:'个月',year:'年'}[view]} previous={()=>shift(-1)} next={()=>shift(1)}><button className="text-btn" onClick={()=>setDay(today)}>今天</button></Stepper>
      </div>
      {view==='week'&&<WeekStrip day={day} onChange={setDay} showControls={false}/>}
      {view==='month'&&<div className="month-grid">
        {['一','二','三','四','五','六','日'].map(x=><span className="calendar-weekday" key={x}>{x}</span>)}
        {Array.from({length:42},(_,i)=>plusDays(week,i)).map(d=>{
          const tasks=visibleTasks(data.tasks,d)
          return <button key={d} aria-label={d} aria-pressed={day===d} className={(d===day?'pick ':'')+(d===today?'today ':'')+(monthKey(d)!==month?'outside':'')} onClick={()=>setDay(d)}>
            {Number(d.slice(-2))}<i className={tasks.length?(tasks.every(x=>x.state==='done')?'done':'has'):''}/>
          </button>
        })}
      </div>}
      {view==='year'&&<div className="year-grid">{Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0')).map((m,i)=>{
        const rows=data.tasks.filter(x=>x.day.startsWith(m)&&!x.deleted&&!x.archived)
        return <button key={m} onClick={()=>{setView('month');setDay(m+'-01')}}><strong>{i+1}月</strong><small>{rows.length?rows.filter(x=>x.state==='done').length+'/'+rows.length+' 项':'—'}</small></button>
      })}</div>}
      {view==='day'&&<Input label="跳转日期" type="date" value={day} onChange={e=>e.target.value&&setDay(e.target.value)}/>}
    </section>
    {view==='week'&&<div className="glass panel list">{Array.from({length:7},(_,i)=>plusDays(weekStart(day),i)).map(d=><LinkRow key={d} title={'星期'+weekday(d)+' · '+d.slice(5)} sub={visibleTasks(data.tasks,d).length+' 项任务'} onClick={()=>setDay(d)}/>)}</div>}
    <Section title={Number(day.slice(5,7))+'月'+Number(day.slice(-2))+'日日程'} action={<IconButton label="添加当日任务" icon={Plus} onClick={()=>openTask(app,null,day)}/>}>
      {selected.length?<TaskList tasks={selected}/>:<Empty title="这一天还没有安排" icon={CalendarDays}/>}
    </Section>
    <Section title="长期安排"><div className="glass list">
      {[[Target,'长期目标','goals','把进度拆成每一步'],[Layers3,'学习与修行项目','projects','管理项目、训练和笔记'],[Sprout,'习惯管理','habits','查看打卡与连续记录'],
        [Repeat2,'重复任务','series','管理周期与历史实例'],[CalendarDays,'日程模板','templates','应用到一天或一段日期'],[Archive,'已归档任务','archived','查看和恢复历史任务']].map(([icon,title,id,sub])=><LinkRow key={id} icon={icon} title={title} sub={sub} onClick={()=>go(id)}/>)}
    </div></Section>
  </>
}
function SeriesRuleForm({series}){
  const {close,toast}=useApp()
  return <Form submit={async f=>{
    const rule=ruleFromForm(values(f),series.rule.start)
    await editSeriesRule(series.id,rule)
    await materialize(dateKey(),plusDays(dateKey(),6))
    close();toast('重复规则已保存')
  }}><div className="form-grid"><RuleFields rule={series.rule} day={series.rule.start} habit/></div></Form>
}
export function SeriesPage(){
  const app=useApp()
  const {data,back,confirm,run}=app
  return <><PageTitle title="重复任务" subtitle="修改周期后保留已完成及已有投入的历史。" back={back}/>
    {data.series.filter(x=>!x.until).length?<div className="stack">{data.series.filter(x=>!x.until).map(s=><div className="glass panel stack" key={s.id}>
      <h3>{s.fields.name}</h3><p className="muted">{s.rule.start} 起 {s.rule.end?' · '+s.rule.end+' 结束':''}</p>
      <div className="button-grid"><Button kind="soft" onClick={()=>app.open('编辑重复规则',<SeriesRuleForm series={s}/>)}>编辑规则</Button>
      <Button kind="danger" onClick={()=>confirm('结束重复系列','已产生的实例会保留。只停止今后自动生成。',()=>write('series',{until:dateKey()},s.id))}>结束系列</Button></div>
    </div>)}</div>:<Empty title="还没有正在重复的任务" text="新增任务时，在重复规则中选择周期。"/>}</>
}
export function Archived(){
  const {data,back}=useApp()
  const rows=data.tasks.filter(x=>x.archived&&!x.deleted).sort((a,b)=>b.day.localeCompare(a.day))
  return <><PageTitle title="已归档任务" back={back}/>{rows.length?<TaskList tasks={rows}/>:<Empty title="还没有归档任务"/>}</>
}
const goalTemplates=[
  ['修行','一年念诵准提全咒100万遍',1000000,'遍','count'],['修行','每日打坐',365,'天','tasks'],['修行','道家功课',100,'次','count'],['修行','自定义念诵项目',1000,'遍','count'],
  ['学习','雅思 Academic 达到 7.5 分',7.5,'分数','manual'],['学习','英语听说读写训练',100,'小时','time'],['学习','佛学心理学学术训练',80,'小时','time'],
  ['学习','学术文献阅读',30,'本','manual'],['学习','西方占星学习',60,'小时','time'],['学习','八字学习',60,'小时','time'],['学习','风水命理学习',60,'小时','time'],['学习','钢琴练习',100,'小时','time'],['学习','其他自定义学习项目',10,'章节','manual'],
  ['事业','项目进度',20,'次','tasks'],['事业','工作时长',100,'小时','time'],['事业','收入目标',10000,'金额','manual'],['事业','自定义事业目标',100,'次','manual'],
]
function GoalForm({goal,preset}) {
  const {data,close,toast}=useApp()
  const [unit,setUnit]=useState(goal?.unit||preset?.[3]||'小时')
  const [method,setMethod]=useState(goal?.method||preset?.[4]||'time')
  return <Form submit={async f=>{
    const r=values(f)
    if (r.end&&r.end<r.start) throw new Error('截止日期不能早于起始日期')
    if (r.method==='time'&&!['小时','分钟'].includes(r.unit)) throw new Error('按时长汇总的目标请选择小时或分钟')
    if (r.unit==='自定义'&&!r.custom.trim()) throw new Error('请输入自定义单位')
    await write('goals',{name:r.name.trim(),categoryId:r.categoryId,start:r.start,end:r.end,target:Number(r.target),
      unit:unit==='自定义'?r.custom.trim():unit,method:r.method,notes:r.notes,complete:goal?.complete||false,archived:goal?.archived||false},goal?.id)
    close();toast('目标已保存')
  }}><div className="form-grid">
    <Input label="目标名称" name="name" required wide defaultValue={goal?.name||preset?.[1]}/>
    <Select label="所属分类" name="categoryId" items={fx(data.categories)} defaultValue={goal?.categoryId} wide/>
    <Input label="起始日期" type="date" name="start" required defaultValue={goal?.start||dateKey()}/>
    <Input label="截止日期" type="date" name="end" defaultValue={goal?.end||''}/>
    <Input label="目标数量" type="number" name="target" min="0.0001" step="any" required defaultValue={goal?.target||preset?.[2]}/>
    <Select label="单位" name="unit" items={[...new Set(['小时','分钟','遍','次','天','本','章节','分数','金额',unit,'自定义'])]} value={unit} onChange={e=>setUnit(e.target.value)}/>
    {unit==='自定义'&&<Input label="自定义单位" name="custom" required wide/>}
    <Select label="进度来源" name="method" wide value={method} onChange={e=>setMethod(e.target.value)} items={[[ 'time','汇总专注时长'],['count','汇总计数次数'],['tasks','计入已完成关联任务'],['manual','手动评估（最新值）']]}/>
    <TextArea label="目标说明" name="notes" defaultValue={goal?.notes}/>
  </div></Form>
}
const valueText=n=>Number(n.toFixed(2)).toLocaleString('zh-CN')
export function Goals(){
  const app=useApp()
  const {data,go,open,back}=app
  const [archive,setArchive]=useState(false)
  const list=data.goals.filter(x=>!!x.archived===archive)
  return <><PageTitle title="长期目标" subtitle="记录真正做到的每一步。" back={back} action={<Add label="新增长期目标" onClick={()=>open('新建目标',<GoalForm/>)}/>}/>
    <div className="toolbar"><Segments options={[[false,'进行中'],[true,'归档']]} value={archive} onChange={setArchive}/>
    <Button kind="soft" onClick={()=>open('选择目标模板',<div className="glass list">{goalTemplates.map(p=><LinkRow key={p[1]} title={p[1]} sub={p[0]} icon={Target} onClick={()=>open('从模板新建目标',<GoalForm preset={p}/>)}/>)}</div>)}>使用模板</Button></div>
    {list.length?<div className="stack">{list.map(goal=>{
      const g=goalProgress(goal,data)
      return <button key={goal.id} className="glass goal-card" onClick={()=>go('goal',{id:goal.id})}><span className="row-icon mint"><Target size={21}/></span>
        <div><strong>{goal.name}</strong><small>{valueText(g.current)} / {valueText(goal.target)} {goal.unit}{goal.complete?' · 已完成':''}</small><Progress rate={g.rate}/></div><b>{Math.round(g.rate*100)}%</b></button>
    })}</div>:<Empty title={archive?'暂无归档目标':'还没有长期目标'} text="可以自己创建，也可以从学习、修行或事业模板开始。" icon={Target}/>}
  </>
}
function GoalEntryForm({goal,entry}){
  const {close,toast}=useApp()
  return <Form submit={async f=>{
    const r=values(f)
    await write('goalEntries',{goalId:goal.id,day:r.day,amount:Number(r.amount),notes:r.notes},entry?.id)
    close();toast('进度已保存')
  }}><div className="form-grid"><Input label="日期" name="day" type="date" min={goal.start} max={goal.end||undefined} defaultValue={entry?.day||dateKey()} required/>
    <Input label={goal.method==='manual'?'评估结果':'补录数量'} name="amount" type="number" step="any" min="0" required defaultValue={entry?.amount}/>
    <TextArea label="备注" name="notes" defaultValue={entry?.notes}/></div></Form>
}
export function GoalDetail({id}) {
  const {data,back,open,run,confirmDelete}=useApp()
  const goal=data.goals.find(x=>x.id===id)
  if(!goal)return <><PageTitle title="目标" back={back}/><Empty title="找不到目标"/></>
  const g=goalProgress(goal,data)
  const entries=data.goalEntries.filter(x=>x.goalId===goal.id).sort((a,b)=>b.day.localeCompare(a.day))
  return <><PageTitle title={goal.name} subtitle={goal.start+(goal.end?' 至 '+goal.end:'')} back={back} action={<Button kind="soft" onClick={()=>open('编辑目标',<GoalForm goal={goal}/>)}>编辑</Button>}/>
    <div className="aurora panel stack"><span className="eyebrow">目标进度</span><div className="big-number">{valueText(g.current)} <small>/ {valueText(goal.target)} {goal.unit}</small></div><Progress rate={g.rate}/>
      <div className="metrics small"><span>尚需完成<b>{valueText(g.remaining)} {goal.unit}</b></span><span>剩余天数<b>{g.days??'—'}</b></span><span>每天所需<b>{g.average===null?'—':valueText(g.average)}</b></span></div>
      {goal.notes&&<p className="note-text">{goal.notes}</p>}
    </div>
    <div className="button-grid"><Button onClick={()=>open('录入目标进度',<GoalEntryForm goal={goal}/>)}><Plus size={17}/>记录进度</Button>
      <Button kind="soft" onClick={()=>run(()=>write('goals',{...goal,complete:!goal.complete},id))}>{goal.complete?'恢复进行':'标记完成'}</Button>
      <Button kind="soft" onClick={()=>run(()=>write('goals',{...goal,archived:!goal.archived},id))}>{goal.archived?'取消归档':'归档'}</Button></div>
    <Section title="进度历史">{entries.length?<div className="glass list">{entries.map(x=><LinkRow key={x.id} title={valueText(x.amount)+' '+goal.unit} sub={x.day+(x.notes?' · '+x.notes:'')} onClick={()=>open('修改进度记录',<><GoalEntryForm goal={goal} entry={x}/><Button kind="danger" onClick={()=>confirmDelete('删除进度记录','目标进度将重新计算。',()=>remove('goalEntries',x.id))}>删除记录</Button></>)}/>)}</div>:<p className="quiet">暂无手动登记。</p>}
      {g.trend.length>0&&<div className="trend-list">{g.trend.slice(-12).reverse().map((x,i)=><span key={i}>{x.day} <b>{valueText(x.amount)} {goal.unit}</b></span>)}</div>}
    </Section>
    <Section title="关联任务"><TaskList tasks={data.tasks.filter(x=>x.goalId===goal.id&&!x.deleted)}/></Section>
  </>
}
function ProjectForm({project}) {
  const {data,close,toast}=useApp()
  return <Form submit={async f=>{
    const r=values(f)
    await write('projects',{...r,mastery:Number(r.mastery||0),archived:project?.archived||false},project?.id)
    close();toast('项目已保存')
  }}><div className="form-grid"><Input label="项目名称" name="name" required wide defaultValue={project?.name}/>
    <Select label="项目图标" name="icon" items={[[ 'layers','项目'],['study','学习'],['practice','练习'],['work','事业']]} defaultValue={project?.icon}/>
    <Select label="分类" name="categoryId" items={fx(data.categories)} defaultValue={project?.categoryId}/>
    <Input label="项目目标" name="goal" wide defaultValue={project?.goal}/>
    <Input label="自评掌握程度（0–100）" name="mastery" type="number" min="0" max="100" defaultValue={project?.mastery}/>
    <Input label="客观测验结果" name="result" defaultValue={project?.result}/>
    <TextArea label="学习笔记" name="notes" defaultValue={project?.notes}/></div></Form>
}
export function Projects(){
  const {data,open,go,back}=useApp()
  const [archived,setArchived]=useState(false)
  const list=data.projects.filter(x=>x.archived===archived)
  return <><PageTitle title="学习与修行项目" back={back} action={<Add label="新增项目" onClick={()=>open('新增项目',<ProjectForm/>)}/>}/>
    <Segments options={[[false,'进行中'],[true,'已归档']]} value={archived} onChange={setArchived}/>
    {list.length?<div className="glass list">{list.map(x=><LinkRow key={x.id} title={x.name} sub={x.goal} icon={{study:ListChecks,practice:Sprout,work:Flag}[x.icon]||Layers3} onClick={()=>go('project',{id:x.id})}/>)}</div>:<Empty title="这个分组还没有项目" icon={Layers3}/>}</>
}
export function ProjectDetail({id}){
  const {data,open,back,run}=useApp()
  const p=data.projects.find(x=>x.id===id)
  if(!p)return <><PageTitle title="项目" back={back}/><Empty title="找不到项目"/></>
  const tasks=data.tasks.filter(x=>!x.deleted&&x.projectId===id)
  const sessions=data.sessions.filter(x=>x.projectId===id)
  const total=data.counts.filter(x=>x.projectId===id).reduce((s,x)=>s+x.amount,0)
  return <><PageTitle title={p.name} subtitle={p.goal} back={back} action={<Button kind="soft" onClick={()=>open('编辑项目',<ProjectForm project={p}/>)}>编辑</Button>}/>
    <div className="aurora panel stack"><div className="metrics small"><span>计划达成<b>{tasks.filter(x=>x.state==='done').length}/{tasks.length}</b></span><span>投入分钟<b>{Math.round(sessions.reduce((s,x)=>s+x.ms,0)/60000)}</b></span><span>累计计数<b>{total}</b></span></div>
      <div className="metrics small"><span>主观掌握<b>{p.mastery}%</b></span><span>客观测验<b>{p.result||'未记录'}</b></span></div></div>
    <Section title="学习笔记"><div className="glass panel note-text">{p.notes||'还没有记录。'}</div></Section>
    <Section title="投入历史"><div className="glass list">{sessions.slice().sort((a,b)=>b.day.localeCompare(a.day)).map(x=><div className="static-row" key={x.id}>{x.day}<b>{Math.round(x.ms/60000)} 分</b></div>)}</div></Section>
    <Section title="项目任务"><TaskList tasks={tasks}/></Section>
    <Button kind="soft" onClick={()=>run(()=>write('projects',{...p,archived:!p.archived},p.id))}>{p.archived?'取消归档':'归档项目'}</Button></>
}
function HabitForm({habit}) {
  const {close,toast}=useApp()
  return <Form submit={async f=>{
    const r=values(f);const rule=ruleFromForm(r,dateKey());validateRule(rule)
    await write('habits',{name:r.name.trim(),rule,target:Number(r.target),unit:r.unit.trim(),archived:habit?.archived||false},habit?.id)
    close();toast('习惯已保存')
  }}><div className="form-grid"><Input label="习惯名称" name="name" defaultValue={habit?.name} required wide/>
    <Input label="目标数量或分钟" name="target" type="number" min="0.01" step="any" defaultValue={habit?.target||1} required/>
    <Input label="单位" name="unit" defaultValue={habit?.unit||'次'} required/>
    <RuleFields rule={habit?.rule} day={dateKey()} habit/>
  </div></Form>
}
function CheckinForm({habit,day}){
  const {close,data}=useApp()
  const row=data.checkins.find(x=>x.habitId===habit.id&&x.day===day)
  return <Form submit={async f=>{
    const d=String(f.get('day'))
    await saveCheckin(habit.id,d,Number(f.get('amount')))
    close()
  }}><div className="form-grid">
    <Input label="打卡日期" name="day" type="date" defaultValue={day} max={dateKey()} required/>
    <Input label={'实际完成（'+habit.unit+'）'} name="amount" type="number" min="0" step="any" defaultValue={row?.amount??habit.target} required hint="填 0 可撤销"/>
  </div></Form>
}
export function Heatmap({days,marks,onClick,limit=1}){
  return <div className="heatmap" aria-label="日期热力图">{days.map(day=>{
    const value=marks[day]||0
    const level=value?Math.min(4,Math.max(1,Math.ceil(value/limit*4))):0
    return <button type="button" key={day} title={day+' · '+value} aria-label={day+' 完成 '+value} data-level={level} disabled={!onClick} onClick={()=>onClick?.(day)}/>
  })}</div>
}
export function Habits(){
  const {data,back,open,run,today,go}=useApp()
  const [archived,setArchived]=useState(false)
  return <><PageTitle title="习惯管理" subtitle="按自己的节奏留下一次次记录。" back={back} action={<Add label="新增习惯" onClick={()=>open('新增习惯',<HabitForm/>)}/>}/>
    <Segments options={[[false,'当前习惯'],[true,'已归档']]} value={archived} onChange={setArchived}/>
    {!data.habits.some(x=>x.archived===archived)&&<Empty title="还没有习惯" icon={Sprout}/>}
    <div className="stack">{data.habits.filter(x=>x.archived===archived).map(h=>{
      const checkins=data.checkins.filter(x=>x.habitId===h.id)
      const stats=habitStats(h.rule,checkins,h.target,today)
      const checked=checkins.find(x=>x.day===today)?.amount||0
      return <div className="glass panel stack" key={h.id}>
        <div className="inline"><span className="row-icon mint"><Sprout size={20}/></span><button className="text-btn title-text" onClick={()=>go('habit',{id:h.id})}>{h.name}</button></div>
        <div className="metrics small"><span>今日<b>{checked}/{h.target} {h.unit}</b></span><span>连续<b>{stats.streak} 天</b></span><span>累计<b>{stats.total} 天</b></span></div>
        <div className="button-grid"><Button kind="soft" disabled={!occurs(h.rule,today)&&!checked} onClick={()=>run(()=>saveCheckin(h.id,today,checked?0:h.target))}>{checked?'撤销今日打卡':'今日打卡'}</Button>
          <Button kind="soft" onClick={()=>open('补录打卡',<CheckinForm habit={h} day={today}/>)}>补录或修正</Button></div>
      </div>
    })}</div></>
}
export function HabitDetail({id}){
  const {data,back,open,run,today}=useApp()
  const [month,setMonth]=useState(monthKey(today))
  const h=data.habits.find(x=>x.id===id)
  if(!h)return <><PageTitle title="习惯" back={back}/><Empty title="找不到习惯"/></>
  const start=month+'-01'
  const days=daysBetween(start,plusDays(plusMonths(month,1)+'-01',-1))
  const rows=data.checkins.filter(x=>x.habitId===h.id)
  return <><PageTitle title={h.name} back={back} action={<Button kind="soft" onClick={()=>open('编辑习惯',<HabitForm habit={h}/>)}>编辑</Button>}/>
    <div className="glass panel stack"><Stepper label="个月" previous={()=>setMonth(plusMonths(month,-1))} next={()=>setMonth(plusMonths(month,1))}><strong>{month}</strong></Stepper>
      <Heatmap days={days} limit={h.target} marks={Object.fromEntries(rows.map(x=>[x.day,x.amount]))} onClick={d=>{if(d<=today)open('打卡详情',<CheckinForm habit={h} day={d}/>)}}/>
    </div><Button kind="soft" onClick={()=>run(()=>write('habits',{...h,archived:!h.archived},id))}>{h.archived?'恢复习惯':'归档习惯'}</Button></>
}
function TemplateForm({template}) {
  const {close,toast,open,day}=useApp()
  const [items,setItems]=useState(template?.items||[])
  const [name,setName]=useState(template?.name||'')
  const [edit,setEdit]=useState(null)
  if(edit!==null) return <><TaskEditor day={day} templateItem={items[edit]} onTemplateSave={item=>{
    validateTask(item.fields);if(item.rule)validateRule(item.rule)
    const next=[...items];next[edit]=item;setItems(next);setEdit(null)
  }}/><Button kind="soft" onClick={()=>setEdit(null)}>返回模板</Button></>
  return <Form submit={async()=>{
    if(!items.length)throw new Error('请至少添加一个模板任务')
    await write('templates',{name:name.trim(),items},template?.id);close();toast('模板已保存')
  }}>
    <Input label="模板名称" name="name" placeholder="学习日、修行日或休息日" required value={name} onChange={e=>setName(e.target.value)}/>
    <div className="list">{items.map((item,i)=><div key={i} className="static-row"><button type="button" className="text-btn" onClick={()=>setEdit(i)}>{item.fields.name} {item.fields.start}</button>
      <Button kind="soft" onClick={()=>setItems(items.filter((_,j)=>i!==j))}>移除</Button></div>)}</div>
    <Button kind="soft" onClick={()=>setEdit(items.length)}><Plus size={18}/>添加模板任务</Button>
  </Form>
}
function ApplyTemplate({template}){
  const {close,toast,day,confirm}=useApp()
  const [start,setStart]=useState(day)
  return <Form submit={async f=>{
    const r=values(f)
    const apply=async()=>{const result=await applyTemplate(template,r.start,r.end||r.start,r.strategy);close();toast('已处理 '+result.added+' 项，跳过 '+result.skipped+' 项')}
    if(r.strategy==='replace')confirm('确认替换冲突任务','与模板冲突且未完成的旧任务会归档或更新，已完成任务将保留。',apply)
    else await apply()
  }} label="应用日程"><div className="form-grid">
    <Input label="开始日期" type="date" name="start" value={start} onChange={e=>setStart(e.target.value)} required/>
    <Input label="结束日期（选填）" type="date" name="end" min={start}/>
    <Select label="遇到重复或时间冲突" name="strategy" items={[[ 'skip','跳过冲突'],['merge','合并同名任务，保留其他时间安排'],['replace','确认后替换冲突']]} wide/>
  </div></Form>
}
export function Templates(){
  const {data,back,open,confirmDelete}=useApp()
  return <><PageTitle title="日程模板" subtitle="把常用安排保存下来，再应用到选定的日期。" back={back} action={<Add label="新增模板" onClick={()=>open('新增日程模板',<TemplateForm/>)}/>}/>
    {!data.templates.length&&<Empty title="还没有自己的模板" text="可从学习日、工作日、修行日或休息日开始。" icon={CalendarDays}/>}
    <div className="stack">{data.templates.map(t=><div key={t.id} className="glass panel stack">
      <h3>{t.name}</h3><p className="muted">{t.items.map(x=>x.fields.name).join(' · ')}</p>
      <div className="button-grid"><Button onClick={()=>open('应用 '+t.name,<ApplyTemplate template={t}/>)}>应用</Button>
      <Button kind="soft" onClick={()=>open('编辑模板',<TemplateForm template={t}/>)}>编辑</Button>
      <Button kind="danger" onClick={()=>confirmDelete('删除模板','已应用到日历的任务会保留。',()=>remove('templates',t.id))}>删除</Button></div>
    </div>)}</div>
  </>
}
